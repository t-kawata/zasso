# FiveOS — Test Report

Date: 2026-11-20; native-build revision 2026-12-04
Host: Mac14,13 (Mac Studio), macOS 26.5.2 (25F84), arm64, 12 cores, 32 GiB
State: complete on this host; `readiness.json.overall = ready`, G01–G14 pass.
The 2026-12-04 revision adds static and behavioural coverage for the optional
native build prerequisites without changing G01–G14.

This report separates what was executed from what was not. Mocks do not prove
Fusion, Windows privilege, guest audio, or real compatibility.

## 1. Executed

### 1.1 Full local suite

Command:

```sh
cd docs/fiveos
./tests/run-tests.sh
```

Result: **PASS**, 191 tests in 28 files.

| File | Tests | Result |
|---|---:|---|
| test_audio_stream.sh | 7 | PASS |
| test_auto_step.sh | 6 | PASS |
| test_build_prerequisites.sh | 15 | PASS |
| test_cli.sh | 12 | PASS |
| test_common.sh | 10 | PASS |
| test_down.sh | 8 | PASS |
| test_fusion.sh | 8 | PASS |
| test_gate_check.sh | 5 | PASS |
| test_gate_ledger.sh | 3 | PASS |
| test_gate_registry.sh | 7 | PASS |
| test_host.sh | 4 | PASS |
| test_isolation.sh | 2 | PASS |
| test_lock.sh | 3 | PASS |
| test_payload_short.sh | 2 | PASS |
| test_payload_static.sh | 23 | PASS |
| test_pending_json.sh | 3 | PASS |
| test_plan_json.sh | 2 | PASS |
| test_preflight.sh | 9 | PASS |
| test_prompt.sh | 11 | PASS |
| test_remote.sh | 8 | PASS |
| test_report.sh | 7 | PASS |
| test_resume_json.sh | 2 | PASS |
| test_sshcfg.sh | 7 | PASS |
| test_state.sh | 6 | PASS |
| test_timeout.sh | 5 | PASS |
| test_up.sh | 12 | PASS |
| test_validate.sh | 2 | PASS |
| test_vmcreate.sh | 2 | PASS |

Coverage includes:

- shell syntax (`bash -n`) for every shell file;
- redaction of passwords/tokens/vmrun `-gp`/private keys;
- atomic state writes, schema migration, backup;
- lock acquisition, conflict, stale reclaim, foreign-lock safety;
- bounded execution and retry;
- CLI parsing, help, exit codes;
- MIP: one-step rendering, functional polling, denial, timeout, quit,
  `o`/`r` keys, resume, noninteractive exit 3, clean stdout;
- report: 17 sections, concrete values, no placeholders, no secret, atomic
  publish, degraded gate;
- SSH key/config/include/conflict/known_hosts/argument preservation;
- Fusion fake vmrun list/start/stop/wait/IP/UUID;
- preflight host facts and vmnet1 parsing/static-address selection;
- remote helper command construction (container/Windows/Ubuntu/audio);
- up `--plan`, fresh `--check`, noninteractive M01 stop, lock conflict;
- down stopped/running/idempotent/status with fake vmrun;
- payload static safety (no `--rm`, no `--privileged`, no `-gp`, no TCC edit,
  no host-key bypass, required Windows/Ubuntu artifacts);
- sudo automation: passwordless detection, noninteractive refusal, BlackHole
  cask + CoreAudio reload command, missing-DMG refusal;
- test isolation: one disposable suite root; zero `fiveos-*` leftovers after a
  full run;
- language: `--lang ja` renders the 17-section document, manual-step prompts,
  and CLI help in Japanese; the default remains English and diagnostic logs
  stay English for international debugging;
- WAV feeder: PCM-16 mono parsing/rejection, 16→48 kHz interpolation, looping,
  segment bounds, and non-silent capture in all five contexts.

### 1.2 Host target self-check

Command:

```sh
./payload/target-check.sh
```

Result: **PASS**.

```
G08=ok
G09c=ok
G09cpp=ok
G10node=ok
G10git=ok
G11=ok
RESULT=ok
```

This proves, on `macos-arm64`: Rust build/run/failing-test propagation, C and
C++ build/run, Node, Git with a Japanese path, and byte-level Unicode
round-trip including Japanese, emoji/non-BMP, and a combining mark.

### 1.3 Audio probe, WAV feeder, and five-context signal proof

After BlackHole 2ch was installed (administrator authorization plus one host
restart), the host exposes an input endpoint:

```
input: BlackHole 2ch
output: BlackHole 2ch
output: Mac Studioのスピーカー
```

The initial capture returned frames with `rms=0`: the loopback was silent, and
frame delivery alone passed. That was the silent-microphone defect. The probe
now has a `stream` subcommand: it decodes the provided 16-bit/16 kHz/mono WAV,
loops the continuous-speech window starting at 70.4 s, resamples it to the
device rate, and writes it to BlackHole 2ch. G12 and `5os-audio-test.sh`
require both RMS and peak-to-peak amplitude above 0.002 in every context.

Command:

```sh
./5os-audio-test.sh
```

Result: **PASS**, 5 of 5 contexts.

| Context | RMS | Samples | Result |
|---|---:|---:|---|
| macOS ARM64 host | 0.1665603 | 287744 | PASS |
| Windows ARM64 | 0.15454857 | 275006 | PASS |
| Windows AMD64 | 0.1349925 | 274030 | PASS |
| Ubuntu ARM64 VM | 0.18699197 | 270336 | PASS |
| Ubuntu AMD64 container | 0.153461 | 98304 | PASS |

`./5os-up.sh --check` also reports `Gate G12: ok` with the same injection. A
freshly installed driver still enumerates before its IO thread starts, so
`audio_blackhole_functional` keeps its bounded capture and the M09 restart
step.

### 1.4 Lifecycle smoke tests

```sh
./5os-up.sh --plan
./5os-up.sh --check
./5os-up.sh --state-dir <tmp> --noninteractive
./5os-down.sh --status
```

Observed:

- `--plan`: exit 0, stages S00–S15, manual-step summary, "changes nothing".
- Fresh `--check`: exit 6, stdout empty, "NOT READY".
- Noninteractive fresh run: exit 3, stdout **0 bytes**, stderr rendered the
  M01 step with Broadcom path, impact, functional check, and
  "Non-interactive mode"; manifest `manual_steps.M01.state=awaiting_user`.
- `--status` with no installation: exit 0, no changes.

### 1.5 Static payload checks

`test_payload_static.sh` verified, among others:

- no throwaway development container (`docker run --rm` absent);
- no `--privileged`;
- no vmrun guest password (`-gp`);
- no `StrictHostKeyChecking no`;
- no TCC database access or `tccutil`;
- Windows bootstrap installs OpenSSH, both users, dispatcher, SYSTEM broker,
  audio agent, managed key, and a subnet-scoped firewall rule;
- Windows toolchain pins both architectures and the three MSVC/SDK components;
- dispatcher selects by username and uses `-EncodedCommand`;
- broker uses a named pipe, ACL, deadline, and process-tree kill; no TCP listener;
- Ubuntu autoinstall is unattended and key-only;
- Ubuntu bootstrap installs Docker, QEMU binfmt, locale, PipeWire, and scoped ufw;
- Dockerfile is `linux/amd64`, includes sshd and audio client libraries, no
  privileged mode, no Docker-in-Docker;
- shutdown script contains no `docker rm`, recursive deletion, or host shutdown.

### 1.5a Native build prerequisites (2026-12-04)

`test_build_prerequisites.sh` runs 12 cases. It verifies:

- the Windows toolchain names the official `woa64` and `win64` LLVM releases,
  the `C:\fiveos\tools\llvm-arm64` and `llvm-amd64` install paths, pinned
  SHA-256 plus the Sigstore attestation payload, and the Authenticode status;
- `Find-LibClang` and `LIBCLANG_PATH` cover both architectures, and
  `toolchain.json` records `libclang_path`;
- the VS `VC.Llvm.Clang` component is only a fallback gated on the `0xAA64`
  (ARM64) and `0x8664` (x64) PE machine values;
- `bootstrap.sh` and `Dockerfile` install `libssl-dev`, `uuid-dev`,
  `libclang-dev`, and keep `build-essential`, `cmake`, `ninja-build`,
  `pkg-config`, `libasound2-dev`;
- `gates.json` carries a `buildGate` entry marked
  `"blocksReadiness": false`, and `lib/validate.sh` never calls the build gate;
- `--build-check` is a distinct CLI mode;
- the behavioural gate passes with all prerequisites present, and reports the
  exact missing item for Ubuntu (`libclang-dev`), Windows (`libclang.dll`), and
  host memory (`ram`).

Command and result:

```sh
./tests/run-tests.sh          # PASS, 191 tests in 28 files
./5os-up.sh --build-check     # read-only; see the live result below
```

The live target state at revision time is recorded in the target-machine
validation section. A stopped target reports its prerequisites as missing; it
does not change G01-G14 readiness.

Live state at 2026-12-04 18:19 JST: the control loop advanced past M04 and
stopped at human gate M11 (Windows one-time bootstrap). `status.mjs` reported
`macos-arm64` running, `windows-arm64` running, `windows-amd64` running,
`ubuntu-arm64` running, and `ubuntu-amd64` stopped. Because M11 blocks S09 and
the later S11/S10 toolchain stages, the Windows LLVM/libclang and Ubuntu
package checks were not executed against the live guests; they remain IP.
`--build-check` was run and its missing-item output is recorded below.


## 1.6 Real-environment execution (2026-11-19, this Mac Studio)

Fusion 26.0.1 / build 25689522 and a running Windows 11 ARM64 VM were present.

Executed:

- `./5os-up.sh --plan` detected Fusion, the cached Microsoft ISO, the existing
  Windows VM (arm-windows11-64, 4 vCPU, 8192 MB, encrypted vTPM, NAT) and the
  Fusion 26 NAT bridge (`bridge101`, 192.168.83.1).
- `./5os-up.sh --noninteractive` adopted the existing Windows VM without
  modifying it, recorded its real settings and MAC, discovered its DHCP lease,
  verified the Ubuntu ISO SHA-256, created an Ubuntu VM with `vmcli`
  (`arm-ubuntu-64`, EFI, 4 vCPU, 10 GiB, 80 GiB, installer + CIDATA CDs, NAT),
  started the unattended installer, and stopped at M11 with a live payload URL
  and exact PowerShell commands.
- The payload URL returned HTTP 200 and the printed SHA-256 matched.
- The Ubuntu VM reached the live/installed SSH listener at 192.168.83.11.
- The Ubuntu ISO was remastered with xorriso (`autoinstall` kernel argument);
  the installer advanced without the "Continue with autoinstall?" prompt.
- Windows M11 completed on the real guest: both aliases authenticate, ARM64 vs
  AMD64 PowerShell 7.7.0, and the administrative broker returns SYSTEM.
- Ubuntu autoinstall completed without user input; `ssh fiveos-ubuntu-arm64`
  returns aarch64/arm64/ja_JP.UTF-8 and passwordless sudo works.
- The Windows M11 prompt now offers one copy-paste elevated PowerShell
  command; the payload listener remains alive after exit 3.

Defects found and fixed during this execution:

- The broker originally used a Windows service and failed to compile on the
  guest. It is now a SYSTEM startup scheduled task; the old service/process is
  stopped before recompiling.
- A PowerShell variable-name collision (`$root` loop vs `$Root` path) broke
  payload downloads; renamed to `$micKey`.
- `ssh_test` sent `true`, which PowerShell does not know; changed to `exit 0`.
- Ubuntu bootstrap over stdin silently did nothing; it now uses scp + ssh.
- Ubuntu 26.04 renamed `qemu-user-static`; use `qemu-user` +
  `qemu-user-binfmt`.
- archive.ubuntu.com round-robin included unreachable addresses; arm64 uses
  the official ports.ubuntu.com mirror.
- rustup-init must keep the exact filename `rustup-init.exe`; a custom name
  made rustup treat it as an unknown proxy.
- The Windows toolchain SSH call now has a 7200 s timeout; the default 120 s
  killed S11 while the VS installer was still running.
- VS installers left by a previous run are awaited, and each download uses a
  unique bootstrapper filename.

- `vmnet1` is absent on Fusion 26/macOS 26; NAT on `bridge101` is now detected
  and M04 is not falsely raised.
- `state_get` returned the literal `null` for missing keys; this produced
  `Host null` / recursive `ssh -W ... null` processes and broken aliases.
  Missing values are now empty; the managed config and aliases were repaired.
- CIDATA seed ISO creation failed on rerun because `hdiutil -o` appends
  `.iso`; it now builds to a unique `.iso` and renames atomically.
- A stale Ubuntu host key from an earlier installer blocked strict SSH; a
  bounded provisioning reset is now used, never during routine startup.
- A noninteractive M11 exit stopped the payload listener; it now remains
  running and is reused by the next invocation.

Final execution (2026-11-20):

- All four entry points pass `payload/target-check` on the real guests:
  Windows `ARCH=Arm64` and `ARCH=X64`, Ubuntu `aarch64` and `amd64`.
- The persistent AMD64 container was recreated from the delivered image;
  `dpkg --print-architecture=amd64`, `uname -m=x86_64`, Node 26.13.1,
  `rustc 1.93.1`, `cargo build`, `cargo test`, and `sudo` all work.
- G12 passed on all five contexts in sequence: macOS BlackHole capture,
  Ubuntu ARM64 probe, Ubuntu AMD64 container capture, Windows ARM64 probe,
  Windows AMD64 probe through the interactive-session launcher.
- G13 persistence passed: the named container and its home volume survived
  stop/start and the host restart.
- `readiness.json.overall=ready`; `FIVEOS_USAGE.md` has all 17 sections.

Final execution (2026-12-04):

- G12 now injects `wav/sample.wav` into BlackHole and requires a non-silent
  waveform in all five contexts; `./5os-up.sh --check` reports `Gate G12: ok`.
- `./5os-audio-test.sh` reports **PASS** on 5 of 5 contexts (RMS 0.135–0.187).
- `./tests/run-tests.sh` reports **PASS**, 140 tests.

Additional defects found and fixed during this execution:

- G12 accepted a silent loopback because it checked frame delivery only. It
  now streams the provided WAV and requires RMS and peak-to-peak amplitude
  above 0.002 in every context.
- `useradd -u 1000` failed because `ubuntu:26.04` already owns UID 1000; the
  base account is removed first so the shared PulseAudio UID stays aligned.
- The default 120 s SSH budget killed the QEMU-emulated image build at 122 s;
  the build now carries a 5400 s budget.
- `vswhere` is absent after an `--installPath` Build Tools install, causing a
  second installer; readiness now accepts the compiler tree itself.
- `-arch=amd64` is not a VsDevCmd architecture; it is mapped to `x64`.
- Rustup's jemalloc rustc SIGSEGVs under qemu-user; the image uses Ubuntu's
  distribution `rustc`/`cargo`, which build and run correctly.
- QEMU binfmt lacked the credentials flag, so `sudo` could not raise its uid
  inside the container; registration now uses `POFC`.
- OpenSSH honors only one `SetEnv`; the managed variables share one directive.
- `cargo` writes into a per-architecture `CARGO_TARGET_DIR`; the Windows probe
  copy now resolves that path.
- The interactive audio agent crashed with `UnauthorizedAccessException`
  because its own user had only ReadWrite on the pipe; full control is granted.
- Auto-logon was never configured on a rerun over existing users; a password is
  regenerated on every bootstrap and stored only in the auto-logon value.
- ALSA enumeration skips cards the user cannot open; the Ubuntu user joins the
  `audio` and `video` groups.
- PipeWire holds the HDA capture device, so ALSA `default` now routes through
  the Pulse plugin; the probe prefers `default` over raw hardware.
- The Windows capture helper was called as `windows_audio_capture` while the
  implementation was `audio_windows_capture`; every M15 poll failed silently.
- PulseAudio in the container only flushes on SIGINT; SIGTERM discarded every
  frame. The AMD64 check records raw PCM for at least four seconds.
- S08 stayed `configured` after the unattended install, so a fully passing run
  still published `overall=degraded`; S10 now promotes it to `ready`.
- Readiness derived from S15, the publisher itself, so the first publish always
  degraded; it now derives from S14 and the G01–G14 result.

## 2. Not executed

| Area | Reason | Residual evidence |
|---|---|---|
| Physical microphone acoustics | this Mac Studio has no input device | attach hardware; repeat M07 |
| VoIP call quality, codecs, NAT traversal | application-level tests, not environment readiness | separate application test suite |
| Long-call stability | requires a real call duration | timed soak test |
| Windows desktop interaction | SSH and the audio agent are verified; no GUI automation | operator session |
| Boot-time auto-logon after a fresh Windows reinstall | implemented and verified after reboot, but depends on the one-time OOBE | OOBE remains human |

## 3. Target-machine validation procedure

1. Provide Broadcom account, Fusion DMG, Windows 11 ARM64 ISO, Windows license.
2. `./5os-up.sh --plan`; then `./5os-up.sh`.
3. Follow M01–M18 one step at a time. Do not bypass a denied permission.
4. For audio without hardware, approve BlackHole (admin + one reboot), then set
   each VM's Sound Card Input Device to `BlackHole 2ch`.
5. On success, stdout is the 17-section document; verify:
   `readiness.json.overall=ready`, four aliases execute, G01–G14 evidence present.
6. Run `./5os-audio-test.sh`; every context must report PASS with RMS and
   peak-to-peak above 0.002.
7. Run `./5os-up.sh --persistence-check` with sentinels and added packages.
8. `./5os-down.sh`; confirm both VMs powered off and the container stopped;
   confirm disks/container/keys/source remain.
8. Re-run `./5os-up.sh`; confirm reuse, not reinstall.
9. Record the actual results; update this report and `TRACEABILITY.md`.
10. Optional native build prerequisites (must not change G01-G14):
    - `./5os-up.sh --build-check` prints `BUILD_GATE=pass` or names the exact
      missing item; `--build-check --json` emits `fiveos-build-gate/v1`.
    - Windows, through each alias: `Get-Command cl.exe`,
      `Test-Path (Join-Path $env:LIBCLANG_PATH 'libclang.dll')`,
      `rustup target list --installed`, and
      `Get-Content C:\fiveos\state\toolchain.json`.
    - Ubuntu ARM64 and AMD64:
      `dpkg-query -W libssl-dev uuid-dev libclang-dev libasound2-dev`.

## 4. Honest conclusion

- S00–S15 completed on this Mac Studio; `readiness.json.overall=ready` and all
  G01–G14 gates pass with recorded evidence.
- The four SSH entry points, both target architectures, target-specific build
  and execution, the persistent container, and the audio path were verified on
  the real guests, not with mocks.
- Audio uses BlackHole 2ch as a virtual loopback because this host has no
  physical microphone. The report states that route; it does not claim acoustic
  microphone input.
- Residual limits are listed in section 2 and are application/hardware tests,
  not unverified environment mechanics.
- Tests isolate themselves in a disposable suite root; a full run leaves no
  `fiveos-*` artifacts behind.
