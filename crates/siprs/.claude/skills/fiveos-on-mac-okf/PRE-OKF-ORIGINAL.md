<!-- pre-okf-baseline: sources/fiveos-readme.md sha256=4619342795fcc07106946c01ddbc5859bc1245a18f756e335456c16005adf37e bytes=35544 -->
# FiveOS

Persistent five-target dev/exec env on one Apple Silicon Mac Studio.

Japanese version: `README-JA.md`.

Status: complete and verified on this Mac Studio. `readiness.json.overall =
ready`; G01–G14 pass. Audio uses the BlackHole virtual loopback because this
host has no physical microphone. See `TEST-REPORT.md`.

## What you can do

FiveOS provides five addressable targets on one Mac:

- Build and test the same code natively on macOS ARM64, Windows ARM64, and
  Ubuntu ARM64.
- Build and test the AMD64 variants on the same machines: Windows AMD64 through
  Windows' x64 emulation, and Ubuntu AMD64 through QEMU user-mode emulation in
  a persistent container.
- Run commands non-interactively over SSH on all five targets, and copy files
  with `scp` or `sftp`.
- Reach administrator privileges on every target without an extra tool: `sudo`
  on Ubuntu and in the container, the `fiveos-admin` broker on Windows, and host
  `sudo` on macOS.
- Keep the environment between sessions. VM disks, guest home directories,
  installed packages, the container writable layer, SSH keys, and aliases
  survive `5os-down.sh` followed by `5os-up.sh`.
- Capture microphone audio in all five contexts, including a supplied WAV file
  streamed into the virtual loopback.
- Provision, resume, verify, and diagnose with one script and structured
  readiness output.

It does not provide an AMD64 kernel or AMD64 hardware; both AMD64 targets are
userland environments. It does not provide a physical microphone, public SSH
exposure, or automated Windows licensing. See “Limitations”.

## How it works

FiveOS connects a host control plane, two Fusion VMs, and a persistent container.

- The control plane is `5os-up.sh`, `5os-down.sh`, and `lib/` in this
  directory. It records state under `~/.fiveos` and is safe to rerun.
- VMware Fusion runs two VMs: the existing Windows 11 ARM64 VM (adopted, not
  reinstalled) and a Ubuntu 26.04 ARM64 VM created by the script.
- Windows exposes both architectures through one VM and two SSH users. The
  username selects the PowerShell process architecture: `fiveos-arm64` runs
  ARM64 PowerShell, and `fiveos-amd64` runs AMD64 PowerShell under Windows'
  x64 emulation.
- Ubuntu runs the native ARM64 guest plus the persistent AMD64 container
  `fiveos-amd64-dev`. The container uses QEMU `binfmt` registration, so AMD64
  binaries execute without an AMD64 kernel.
- Networking uses Fusion's private NAT: gateway 192.168.83.1, Windows
  192.168.83.10, Ubuntu 192.168.83.11. The container's sshd is published only
  on the Ubuntu VM's loopback at port 2222 and is reached with SSH
  `ProxyJump`.
- Audio flows from the host's BlackHole 2ch loopback into each VM's virtual
  sound-card input. Windows captures through an interactive-session agent
  because SSH sessions have no audio endpoint; the container shares the Ubuntu
  VM's PulseAudio socket.
- The provisioner advances through stages S00–S15, stops for manual steps
  M01–M18, and evaluates functional gates G01–G14. A failed or blocked step
  stops the run; a later run resumes at the first incomplete item.
- `5os-down.sh` stops VMs and the container but never deletes disks,
  containers, keys, or state.

## Measured environment (2026-11-20, this Mac Studio)

These are the facts observed on the verification machine; another Mac may differ.

- Fusion 26.0.1, build 25689522; vmrun/vmcli available.
- Windows 11 ARM64 VM already installed in the Fusion library (the exact localized bundle path is recorded in `~/.fiveos/state/manifest.json`), 4 vCPU, 8192 MB, encrypted vTPM, NAT.
- Ubuntu 26.04 ARM64 VM created automatically at `~/FiveOS-VMs/FiveOS-Ubuntu-2604-ARM64.vmx`; its AMD64 container is `fiveos-amd64-dev`.
- `vmnet1` is absent; Fusion 26 exposes NAT as `bridge101` at 192.168.83.1. The script detects this and uses static addresses 192.168.83.10 (Windows) and .11 (Ubuntu) on the NAT network. NAT is private to the Mac.
- Windows 11 Home is accepted. The existing VM is auto-adopted; the M10 installation guide is skipped.
- Ubuntu VM creation is automated with `vmcli`; the Ubuntu ISO is remastered with the `autoinstall` kernel argument so the installer does not ask for confirmation.
- The Windows bootstrap is one elevated PowerShell command that installs OpenSSH, both users, the dispatcher, the SYSTEM broker, the key, the firewall rule, the static address, and auto-logon for the audio session.
- BlackHole 2ch is installed as the host input loopback; the Ubuntu and Windows sound cards forward it. No physical microphone exists on this Mac.
- Fusion stores the VM encryption password in the login Keychain; vmrun power operations trigger one Keychain access prompt (choose Always Allow).
- The Ubuntu VM is created headlessly; Fusion lists it after one **File → Open** (see “Fusion library”).


## Targets

Each target has one identity, one shell, and one default toolchain.

| ID | OS / arch | Where | Shell | Default toolchain |
|---|---|---|---|---|
| `macos-arm64` | macOS ARM64 | host | zsh/bash | host clang/Rust/Node |
| `windows-arm64` | Windows 11 ARM64 (Home or Pro) | Fusion VM | PowerShell 7 ARM64 | `aarch64-pc-windows-msvc` |
| `windows-amd64` | Windows AMD64 userland | same VM, x64 translation | PowerShell 7 AMD64 | `x86_64-pc-windows-msvc` |
| `ubuntu-arm64` | Ubuntu 26.04 ARM64 | Fusion VM | Bash | `aarch64-unknown-linux-gnu` |
| `ubuntu-amd64` | Ubuntu 26.04 AMD64 | persistent container in Ubuntu VM | Bash | `x86_64-unknown-linux-gnu` |

Readiness is independent of the optional native build toolchain. S11 installs
LLVM/`libclang` for both Windows architectures, and the Ubuntu contexts install
`libssl-dev`, `uuid-dev`, and `libclang-dev`; the separate build gate in
[Native build prerequisites](#native-build-prerequisites-optional) checks those
artifacts without changing G01-G14.

## Prerequisites

The host must satisfy these requirements before the first run.

- Mac Studio, Apple Silicon, macOS 15+; tested baseline macOS 26.5.2.
- 12+ cores, 32 GiB RAM, 300+ GiB free disk. The default budget is ≈212 GiB
  (Windows 100, Ubuntu 80, container ≈20, images ≈12).
- Default VM allocation is 4 vCPU and 8 GiB for Windows (measured) and 4 vCPU
  and 10 GiB for Ubuntu. `--plan` budgets up to 12 GiB for Windows, keeping at
  least 10 GiB for the host.
- First provisioning usually takes 1–3 hours; Windows and Visual Studio
  downloads dominate. Later runs reuse the installed state.
- VMware Fusion Pro 26H1u1 / 26.0.1 or newer. Free personal/educational/
  commercial license; no key.
- Windows 11 ARM64 ISO + valid Windows license. Fusion can download it.
  Windows 11 Home is acceptable; Professional is preferable with a key.
- Ubuntu 26.04.1 ARM64 ISO. Downloaded + SHA-256 verified by the script.
- Host commands: `bash` 3.2, `curl`, `jq`, `shasum`, `ssh`, `ssh-keygen`,
  `scp`, `shlock`, `hdiutil`, `uuidgen`, `security`, `python3`, `openssl`,
  `cargo` (audio probe), `swift` (optional TCC helper).
- Optional: `gnupg` (Ubuntu signature), `blackhole-2ch` (virtual audio input).

## First run

Provisioning is resumable; the same command both starts and resumes.

```sh
cd docs/fiveos
./5os-up.sh --plan        # read-only: detected facts, phases, human steps,
                          # safety limits, resources, time, resume point
./5os-up.sh               # provision or resume; prompts at stderr
```

One manual step at a time. Each step prints: ID, why, exact action/UI path,
impact, the functional check, elapsed wait, keys. `o` opens the settings pane,
`r` repeats, `q` stops safely. Enter is not approval. The script polls the real
check and advances only after it passes.

Noninteractive:

```sh
./5os-up.sh --noninteractive   # exits 3 with pending M-IDs; never hangs
```

Diagnostics:

```sh
./5os-up.sh --check            # read-only; NOT READY; no success doc
./5os-up.sh --check --json     # structured result where applicable
```

Resume: run the same command. State and evidence are durable. Nothing persistent
is deleted. Host reboot is never issued by the script; it instructs and exits 3.

## Manual steps (MIP)

The MIP renders one manual step at a time and advances only on a functional check.

| ID | Action | Verified by |
|---|---|---|
| M01 | Download Fusion DMG from Broadcom portal; save to `~/.fiveos/cache/downloads/` | DMG present / Fusion installed |
| M02 | Launch Fusion; accept license (installation automated) | app + version + `vmrun` |
| M03 | Gatekeeper "Open Anyway" if blocked | app launch / `vmrun` |
| M04 | Allow VMware system software/extension | `systemextensionsctl`/`kextstat` + `vmnet1` + `vmrun` |
| M05 | Reduced Security **only if** a kext is required; explicit consent | `vmnet1` + `vmrun` after restart |
| M06 | Fusion microphone TCC | real guest capture |
| M07 | Probe-process microphone TCC | `AVCaptureDevice` status + capture |
| M08 | Install BlackHole 2ch (automatic; sudo once if needed) | pkg receipt + CoreAudio device |
| M09 | Reboot macOS for audio driver/extension | boot time + device |
| M10 | Install Windows 11 ARM64; OOBE; VMware Tools | SSH |
| M11 | One-time elevated Windows bootstrap (single copy-paste command) | `bootstrap.json` + both SSH users |
| M12 | Windows microphone privacy (automated in bootstrap) | ConsentStore + capture |
| M13 | Windows auto-logon for audio session | automated via the generated password; security tradeoff recorded |
| M14 | Ubuntu autoinstall (VM created by vmcli; autoinstall kernel arg; CIDATA seed) | SSH + locale |
| M15 | Fusion Sound Card Input Device per VM | guest capture |
| M16 | Physical microphone alternative | host input capture |
| M17 | macOS Local Network permission | `ssh` to vmnet1 address |
| M18 | Host firewall allow for payload listener, or payload ISO fallback | fetch + SHA-256 |

Denial ≠ pending. A denied TCC/ConsentStore/permission stops as blocked (exit 3).
No TCC database edit, no UAC disable, no SIP/kext bypass, no global SSH bypass.

## Provisioning stages

`5os-up.sh` records one state per stage in `~/.fiveos/state/manifest.json`. The
stage list is stable and is the vocabulary used by `--plan`, `--verbose`, and
the logs.

| Stage | Purpose |
|---|---|
| S00 | Preflight: host facts, required commands, Fusion, resources, conflicts |
| S01 | Fusion: app, version, `vmrun`/`vmcli`, private network |
| S02 | Host tools: required commands; optional JS/GPG decisions |
| S03 | SSH identity: managed key, known_hosts, config include |
| S04 | Network: private subnet and static addresses |
| S05 | Images: Windows ISO supplied, Ubuntu ISO downloaded and verified |
| S06 | VM discovery: managed or adopted VM identity validated without overwrite |
| S07 | Windows install: OOBE complete, SSH reachable |
| S08 | Ubuntu install: autoinstall complete, SSH reachable |
| S09 | Windows bootstrap: dispatcher, broker, key, firewall, users |
| S10 | Ubuntu bootstrap: packages, locale, Docker, binfmt, static address, SSH |
| S11 | Windows toolchain: PowerShell, Git, Node, Rust, MSVC, LLVM/libclang, CMake, Ninja, Japanese |
| S12 | Container: image, running container, sshd reachable |
| S13 | Audio: devices enumerated, capture path verified |
| S14 | Validation: G01–G14, plus the persistence round-trip on first provisioning |
| S15 | Publish: readiness JSON and Markdown written atomically |

## CLI

`5os-up.sh`:

```
--state-dir DIR   --vm-dir DIR   --config FILE
--noninteractive  --plan  --check  --persistence-check
--build-check
--adopt-windows PATH  --adopt-ubuntu PATH
--alias-prefix P  --upgrade  --json  --verbose
--lang en|ja  --help
```

`5os-down.sh`:

```
--state-dir DIR   --config FILE   --noninteractive
--graceful-stop   --status        --verbose
--lang en|ja      --help
```

## Exit status

Every script exit is a stable contract for automation.

| Code | Meaning |
|---|---|
| 0 | all mandatory work + gates passed |
| 2 | usage |
| 3 | user action required/declined/cancelled |
| 4 | prerequisite failure |
| 5 | provisioning failure |
| 6 | validation failure / not ready |
| 7 | lifecycle lock conflict |
| 8 | unsafe/incomplete shutdown |
| 9 | reduced-scope result |
| 10 | internal error |

## State

Default root `~/.fiveos`; VM root `~/FiveOS-VMs`.

```
~/.fiveos/state/manifest.json      authoritative state (0600, atomic)
~/.fiveos/state/readiness.json     structured gates/report
~/.fiveos/state/FIVEOS_USAGE.md    last success document
~/.fiveos/keys/id_ed25519_fiveos   managed SSH key (0600)
~/.fiveos/ssh/config               Include'd from ~/.ssh/config once
~/.fiveos/ssh/known_hosts          strict host keys
~/.fiveos/logs/                    redacted logs
~/.fiveos/cache/downloads/         images/installers
~/.fiveos/run/lifecycle.lock       shlock
```

`FIVEOS_*` config: `FIVEOS_HOME`, `FIVEOS_VM_DIR`, `FIVEOS_WINDOWS_ISO`,
`FIVEOS_UBUNTU_ISO`, `FIVEOS_FUSION_DMG`, `FIVEOS_WINDOWS_CPUS/RAM_MB/DISK_GB`,
`FIVEOS_UBUNTU_CPUS/RAM_MB/DISK_GB`, `FIVEOS_TZ`, `FIVEOS_JA_LOCALE`,
`FIVEOS_ALIAS_PREFIX`, `FIVEOS_NODE_VERSION`, `FIVEOS_ENABLE_BLACKHOLE`,
`FIVEOS_BLACKHOLE_DEVICE`, `FIVEOS_ALLOW_AUTOLOGON`.

## Logs and diagnostics

Read-only diagnostics are separate from provisioning.

- `~/.fiveos/logs/` holds redacted logs. `--verbose` increases console detail.
- `./5os-up.sh --check` is read-only and prints NOT READY when a gate fails; it
  never writes a success document.
- `./5os-up.sh --check --json` returns structured output where applicable.
- `~/.fiveos/state/readiness.json` records each gate result and `overall`
  (`ready` or `degraded`). `~/.fiveos/state/manifest.json` is authoritative.
- `./5os-up.sh --plan` prints detected facts, phases, manual steps, what will
  not happen, resources, estimated time, and the resume point.
- `~/.fiveos/run/lifecycle.lock` serializes lifecycle operations. A lock owned
  by a live process returns exit 7; a stale lock is reclaimed automatically.
- `./5os-down.sh --status` reports what is running without changing anything.

## SSH

All four aliases are real SSH destinations defined in one managed file.

```sh
ssh fiveos-win-arm64       # PowerShell 7 ARM64
ssh fiveos-win-amd64       # PowerShell 7 AMD64 under x64 translation
ssh fiveos-ubuntu-arm64    # Bash ARM64
ssh fiveos-ubuntu-amd64    # Bash AMD64 in persistent container (ProxyJump)
```

Config: `~/.fiveos/ssh/config`, included by one line in `~/.ssh/config`.
Strict host keys. IdentitiesOnly. No global bypass. Aliases are real SSH
destinations, not shell functions. On this Mac the private path is Fusion NAT
(`bridge101`), not vmnet1; Windows is 192.168.83.10 and Ubuntu is
192.168.83.11 after their one-time bootstrap. `scp`/`sftp` are implemented
through each alias and were exercised during provisioning; all four aliases
execute commands on the real guests.

Examples:

```sh
ssh fiveos-win-arm64 'node -p process.arch'
ssh fiveos-win-amd64 'node -p process.arch'
ssh fiveos-ubuntu-arm64 'dpkg --print-architecture'
ssh fiveos-ubuntu-amd64 'dpkg --print-architecture'
ssh fiveos-ubuntu-amd64 'exit 7'; echo $?
scp file fiveos-ubuntu-arm64:/home/fiveos/
```

### Fusion library

Both guests are real Fusion VMs. The Ubuntu VM is created headlessly by
`vmcli` under `~/FiveOS-VMs`, so Fusion's library does not list it until it is
registered. VMware offers no CLI registration. Once, in Fusion: **File → Open**
→ `~/FiveOS-VMs/FiveOS-Ubuntu-2604-ARM64.vmx` (or drag it onto the library).
This affects the library display only, never SSH or the running VM.

Windows administrative work:

```powershell
fiveos-admin -- whoami /user
fiveos-admin -- winget install --id <Package.Id> -e
```

Windows audio work runs in the interactive session:

```powershell
fiveos-audio -- C:\fiveos\bin\fiveos-audio-probe-arm64.exe capture --seconds 2 --json
```

SSH processes are session 0 and have no audio endpoint. The launcher is
mandatory and its semantics are documented, not hidden.

## Accounts and administrator access

SSH authenticates with the managed key only (`PasswordAuthentication no`), and
no alias opens a root shell. Administrator access is explicit:

| Context | Login | Administrator path |
|---|---|---|
| macOS host | your macOS user | `sudo` in Terminal; FiveOS never stores the host password |
| Windows ARM64 | `fiveos-arm64` | `fiveos-admin -- <command>` |
| Windows AMD64 | `fiveos-amd64` | `fiveos-admin -- <command>` |
| Ubuntu ARM64 | `fiveos` | `sudo -n <command>` |
| Ubuntu AMD64 container | `fiveos` (uid 1000) | `sudo -n <command>` |

Administrator commands from the Mac:

```sh
sudo whoami                                             # macOS host
ssh fiveos-win-arm64 'fiveos-admin -- whoami /user'     # Windows ARM64
ssh fiveos-win-amd64 'fiveos-admin -- whoami /user'     # Windows AMD64
ssh fiveos-ubuntu-arm64 'sudo -n id'                    # Ubuntu ARM64
ssh fiveos-ubuntu-amd64 'sudo -n id'                    # Ubuntu AMD64 container
```

Windows details:

- `fiveos-arm64` and `fiveos-amd64` are local members of Administrators, but
  Windows OpenSSH gives an administrative SSH session a filtered token.
  `fiveos-admin` sends the command to a broker that runs as SYSTEM through a
  scheduled task. The named pipe ACL allows only SYSTEM and the two managed
  users.
- `ssh fiveos-win-arm64 'fiveos-admin -- whoami /user'` reports
  `NT AUTHORITY\SYSTEM`. This is the supported way to install machine-wide
  software or change protected settings over SSH.
- `fiveos-audio -- ...` is a separate broker bound to the interactive session.
  It is required for microphone capture because SSH sessions are session 0 and
  have no audio endpoint.
- The managed users' passwords are regenerated by the bootstrap. The plaintext
  is written only to the Windows auto-logon registry value for `fiveos-arm64`;
  it is not written to the manifest or the report. The bootstrap can be rerun to
  regenerate it.
- The managed SSH key is `~/.fiveos/keys/id_ed25519_fiveos`. Its public key is
  installed in Windows `administrators_authorized_keys` and in Ubuntu
  `authorized_keys`.

Ubuntu details:

- `/etc/sudoers.d/90-fiveos` grants `fiveos ALL=(ALL) NOPASSWD:ALL` on the
  Ubuntu VM and in the container.
- `ssh fiveos-ubuntu-arm64 'sudo -n id'` proves passwordless sudo.
- `ssh -t fiveos-ubuntu-arm64 'sudo -i'` opens a root shell.
- The container uses the same path: `ssh fiveos-ubuntu-amd64 'sudo -n id'`.
- The container is reached through the Ubuntu VM and has no address of its own
  on the NAT.

## Network and ports

The addresses are static inside Fusion’s private NAT.

| Item | Value |
|---|---|
| Private network | Fusion NAT, 192.168.83.0/24, gateway 192.168.83.1 (`bridge101` on this Mac) |
| Windows VM | 192.168.83.10:22 |
| Windows lab alias | 192.168.83.12 (second address; idempotent and reversible) |
| Ubuntu VM | 192.168.83.11:22 |
| AMD64 container | 127.0.0.1:2222 inside the Ubuntu VM, reached through `ProxyJump` |

- The NAT network is private to the Mac and is not bridged to the LAN. FiveOS
  opens no public SSH listener.
- Guests reach the internet through NAT.
- The Docker daemon is local to the Ubuntu VM; there is no Docker TCP API and
  no privileged container.
- macOS Local Network permission is required before the host can reach the VM
  addresses (M17). Denial is blocked, not success.
- Windows Firewall blocks ICMP by default, so `ping 192.168.83.10` can fail
  while `ssh fiveos-win-arm64` works. Test TCP port 22, not ping.
- The Windows lab alias `192.168.83.12` is a second address on the same VM.
  Alias and route changes are idempotent and reversible, and the primary
  management address stays `192.168.83.10`.
- Lab firewall rules for SIP/RTP/TURN/P2P are limited to the lab prefixes and
  the two Windows client aliases (`.10` and `.12`). The Ubuntu VM enables IPv4
  forwarding for AMD64 container lab traffic and does not masquerade
  `10.0.0.0/8`. These are lab prerequisites; normal readiness does not require
  the lab services to run.

## Persistence

Persistence is a property of the design, not of the shutdown mode.

- VM disks, guest homes, repos, packages, SSH keys, aliases, container
  writable layer, and container host keys survive up/down.
- Container `fiveos-amd64-dev`: no `--rm`, no auto-recreate, `unless-stopped`.
- `5os-down.sh` stops; never removes. No hard power-off, no snapshot restore,
  no host shutdown, no unrelated Fusion/container action.
- First full provisioning runs a down/up sentinel round-trip (`G13`).
- Destructive repair/recreation is separate and explicitly confirmed.

## Audio

Audio is a virtual loopback path on this host; it is not a physical microphone.

- Physical devices retained by macOS; Fusion virtual sound; no USB passthrough
  default.
- No physical input on this Mac Studio. `blackhole-2ch` provides a host-retained
  virtual loopback (one admin authorization and one host restart).
- Per-VM Sound Card Input Device: BlackHole 2ch or physical. Global host audio
  defaults unchanged.
- Probe: `probes/audio` Rust (`cpal`) → macOS CoreAudio, Windows WASAPI, Linux
  ALSA→Pulse. It prefers the ALSA `default` route; the Ubuntu guest maps that to
  PipeWire through `libasound2-plugins`. Reports devices, frames, min/max/RMS,
  stream errors.
- All five contexts capture in sequence: macOS host, Windows ARM64/AMD64 through
  the interactive-session agent, Ubuntu ARM64, and Ubuntu AMD64 in the
  container. G12 now injects `wav/sample.wav` into BlackHole and requires a
  non-silent waveform, not merely delivered frames.
- `./5os-audio-test.sh` runs the same path test on demand. It streams a
  continuous-speech window from the provided 16-bit/16 kHz/mono WAV and checks
  RMS and peak-to-peak amplitude in all five contexts. The stream targets
  BlackHole, so it is inaudible on the host. The sample is
  `wav/sample.wav`; if it is absent, G12 falls back to frame delivery and the
  signal test exits 1 rather than claiming success. For another file or
  window, run the probe directly:
  `probes/audio/target/release/fiveos-audio-probe stream --file <wav> --device "BlackHole 2ch" --start <s> --duration <s> --loop --seconds <n>`.
  Physical-microphone acoustics and VoIP quality remain separate, unverified
  claims.

## Shutdown

Shutdown is graceful by default and never destroys state.

```sh
./5os-down.sh --status
./5os-down.sh
./5os-down.sh --noninteractive --graceful-stop
```

Detects managed builds/tests/audio where technically possible. Interactive:
confirmation. Noninteractive without `--graceful-stop`: exit 8, no change.
Graceful guest shutdown via vmrun soft, then SSH poweroff fallback, bounded
waits. Incomplete shutdown = exit 8 with truthful report; resources left intact.

## Removal and reset

`5os-down.sh` only stops. FiveOS has no purge command, and nothing deletes
persistent data automatically. Full removal is manual and destructive; perform
each step only when you intend to lose that state:

1. Run `./5os-down.sh --graceful-stop`.
2. Remove the container and its writable layer:
   `ssh fiveos-ubuntu-arm64 'docker rm -f fiveos-amd64-dev'`.
3. Delete the Ubuntu VM bundle from `~/FiveOS-VMs/` after it is powered off,
   and remove it from the Fusion library.
4. The Windows VM is an adopted, pre-existing VM. FiveOS does not own or delete
   it; remove it through Fusion only if you no longer need it. The bootstrap's
   users, scheduled tasks, and broker remain inside that VM.
5. Delete `~/.fiveos` (state, keys, logs, cache, and readiness output).
6. Remove the `Include ~/.fiveos/ssh/config` line from `~/.ssh/config`.
7. Optionally uninstall BlackHole using its vendor procedure and remove the
   remaining audio routing.

A reset that keeps data is just a rerun of `./5os-up.sh`; repair re-verifies
facts and reinstalls missing pieces without wiping user state.

## Start/stop/repair

These are the routine lifecycle commands.

```sh
./5os-up.sh --plan
./5os-up.sh --check
./5os-up.sh
./5os-down.sh
./5os-audio-test.sh
```

Logs: `~/.fiveos/logs/`. Interrupted stages resume. Repair re-verifies facts and
reinstalls missing pieces; never wipes user state. Explicit upgrades only:
`./5os-up.sh --upgrade`.

## Verification

Verification combines a local suite, live readiness gates, and a focused audio test.

```sh
./tests/run-tests.sh              # local suite
./5os-up.sh --check               # read-only readiness
./5os-up.sh --persistence-check   # shutdown/startup round-trip only
./5os-audio-test.sh               # five-context microphone path
```

The local suite covers shell syntax, state/lock/timeout, MIP prompt UX,
redaction, report rendering, SSH config, fake Fusion/Docker/SSH, shutdown
non-destructiveness, stdout discipline, payload static safety, the WAV
microphone feeder, and the optional native build prerequisites. On 2026-12-04 it
ran 191 tests in 28 files, all passing, and the live run verified S00–S15,
G01–G14, all four SSH entry points, and non-silent microphone input in all five
contexts; see `TEST-REPORT.md`. Tests create their own temporary state and
remove it; they do not modify the real environment.

Readiness gates:

| Gate | Functional check |
|---|---|
| G01 | Host is macOS on Apple Silicon |
| G02 | Both managed VM `.vmx` identities exist |
| G03 | Both VMs are running |
| G04 | All four SSH aliases execute a command |
| G05 | Each target reports the expected architecture |
| G06 | Admin path works: Ubuntu/container sudo, Windows SYSTEM broker |
| G07 | Node, npm, Git, Rust, and Cargo exist on Windows and Ubuntu |
| G08 | Rust target check passes on all five targets |
| G09 | C/C++ target check passes on all five targets |
| G10 | Node/Git target check passes on all five targets |
| G11 | Unicode target check passes on all five targets |
| G12 | Microphone input carries a non-silent waveform in all five contexts |
| G13 | Container and `binfmt` persist across a down/up round-trip |
| G14 | The readiness document renders from state |

`~/.fiveos/state/readiness.json` has `overall=ready` only when G01–G14 pass.
`--check` reports and writes no success document. The success document
`~/.fiveos/state/FIVEOS_USAGE.md` (or `.ja.md` with `--lang ja`) is written only
after a passing run.

## Native build prerequisites (optional)

Normal readiness G01-G14 does not require a native build toolchain. These
artifacts let bindgen and native build systems work on every target; the
separate gate reports a missing item and never changes readiness.

| Target | Installed by | Required for a native build |
|---|---|---|
| `windows-arm64` | `payload/windows/toolchain.ps1` | MSVC `cl.exe`, ARM64 `libclang.dll`, Rust target `aarch64-pc-windows-msvc` |
| `windows-amd64` | same toolchain | MSVC `cl.exe`, x64 `libclang.dll`, Rust target `x86_64-pc-windows-msvc` |
| `ubuntu-arm64` | `payload/ubuntu/bootstrap.sh` | `build-essential`, `cmake`, `ninja-build`, `pkg-config`, `libssl-dev`, `uuid-dev`, `libclang-dev`, `libasound2-dev` |
| `ubuntu-amd64` | `payload/ubuntu/Dockerfile` | the same package set |
| `macos-arm64` | host | at least 16 GiB RAM and 40 GiB free disk |

Windows LLVM comes from the official LLVM release (`woa64` and `win64` MSIs),
verified by pinned SHA-256 and the Sigstore attestation digest. The release
MSIs are not Authenticode-signed; the script records the status and rejects a
signature that is invalid or untrusted. The VS component
`Microsoft.VisualStudio.Component.VC.Llvm.Clang` is only a fallback, and only
when it carries a `libclang.dll` whose PE machine matches the target
architecture.

Install paths and environment:

```text
C:\fiveos\tools\llvm-arm64\...\bin\libclang.dll
C:\fiveos\tools\llvm-amd64\...\bin\libclang.dll
C:\fiveos\state\env-arm64.env   LIBCLANG_PATH=<ARM64 bin directory>
C:\fiveos\state\env-amd64.env   LIBCLANG_PATH=<x64 bin directory>
C:\fiveos\state\toolchain.json  both libclang paths and LLVM versions
```

Run the optional gate (read-only, idempotent):

```sh
./5os-up.sh --build-check          # text result on stderr
./5os-up.sh --build-check --json   # fiveos-build-gate/v1 payload on stdout
```

A stopped target reports its prerequisites as missing. The command changes no
state and does not block `--check` or a normal `5os-up.sh` run. The registry
entry `buildGate` in `gates.json` marks it `optional` and
`blocksReadiness: false`.

## Troubleshooting

Start with the gate result and the log, then change one thing at a time.

| Symptom | Action |
|---|---|
| A Keychain dialog appears when a VM powers on | Choose “Always Allow”; Fusion stores the VM encryption password in the login Keychain. |
| Fusion's library does not list the Ubuntu VM | Use File → Open on the `.vmx` once; this affects display only. |
| `5os-up.sh` exits 3 with an M-ID | Perform that manual step. Denial is blocked, not pending. |
| Exit 7 | Another lifecycle operation holds `~/.fiveos/run/lifecycle.lock`; wait for it. A stale lock is reclaimed automatically. |
| Exit 6, or `--check` says NOT READY | Run `--check --json`, read the failing gate in `~/.fiveos/state/readiness.json`, then inspect `~/.fiveos/logs/`. |
| SSH to a guest fails | Confirm the VM is running and the address is correct. Grant macOS Local Network permission (M17) if prompted. Test port 22; Windows blocks ping. |
| Ubuntu or container `sudo` fails | Confirm the alias and that `fiveos` exists. The bootstrap installs passwordless sudo. |
| A Windows command is not elevated | Use `fiveos-admin -- <command>`, not a bare command. SSH sessions carry a filtered token. |
| Audio captures silence | Confirm `wav/sample.wav` exists, run `./5os-audio-test.sh`, confirm each VM's Sound Card input is BlackHole (M15), and check the TCC/privacy grants (M06, M07, M12). |
| Provisioning was interrupted | Rerun the same command; it resumes at the first incomplete stage or manual step. |
| You need a clean state | Do not delete blindly; follow “Removal and reset” and keep a backup. |

## Performance expectations

Performance follows from where each architecture actually executes.

- macOS, Windows ARM64, and Ubuntu ARM64 execute natively.
- Windows AMD64 executes under Windows' x64 emulation; Ubuntu AMD64 executes
  under QEMU user-mode emulation. Both are functional but slower than native.
  No benchmark, timing, or instruction-equivalence claim is made.
- All five targets can run concurrently; the two VMs are the resource ceiling.
- This build measured 4 vCPU and 8 GiB for Windows and 4 vCPU and 10 GiB for
  Ubuntu. `--plan` budgets up to 12 GiB for Windows and keeps at least 10 GiB
  for the host.
- Disk budget is about 212 GiB: 100 Windows, 80 Ubuntu, ≈20 container, ≈12
  images.
- First provisioning usually takes 1–3 hours, dominated by Windows and Visual
  Studio downloads and installation. Later runs reuse the installed state and
  are much shorter.

## Security model

The security posture is intentional and local-only.

- FiveOS is a local development environment, not a hardened multi-tenant
  system.
- The Fusion NAT is private to the Mac; no SSH listener is exposed to the LAN,
  and there is no Docker TCP API or privileged container.
- SSH is key-only with strict host keys and `IdentitiesOnly`.
- Windows auto-logon stores the generated `fiveos-arm64` password in the
  registry so the audio agent has an interactive session. This is a deliberate
  automation tradeoff; the password is not written to the manifest or the
  report.
- The Windows administrative broker runs as SYSTEM, and its named pipe is
  restricted to SYSTEM and the two managed users.
- Ubuntu and the container grant passwordless sudo to `fiveos`.
- FiveOS does not edit the TCC database, disable UAC, disable SIP, bypass kext
  approval, or add a global SSH bypass.
- Do not expose the VM addresses to untrusted networks or treat this setup as a
  security boundary.

## Limitations

These are the boundaries of the claim, not defects to hide.

- AMD64 userland ≠ AMD64 hardware/kernel; timing/instruction equivalence not
  claimed.
- Windows OOBE/licensing and one elevated bootstrap are human steps.
- Windows auto-logon is automated by storing the generated session password in
  the Windows auto-logon registry value. This is a deliberate automation-over-
  secrecy tradeoff; the password is not written to the manifest or report.
- Fusion may require system-software approval; Reduced Security only with
  explicit consent, otherwise blocked.
- Guest audio requires TCC/privacy grants; denial is blocked, not success.
- Audio on this host is a virtual loopback, not a physical microphone.
- No public SSH exposure; no Docker TCP API; no privileged container.

## Glossary

The documentation uses these terms consistently.

| Term | Meaning |
|---|---|
| Target | One of the five addressable environments: `macos-arm64`, `windows-arm64`, `windows-amd64`, `ubuntu-arm64`, or `ubuntu-amd64`. |
| Context | A target when discussing audio capture; the five contexts are the five targets. |
| Stage | A provisioning step `S00`–`S15`, recorded in the manifest. |
| Manual step | A human action `M01`–`M18`, rendered by the MIP with an exact functional check. |
| Gate | A functional readiness check `G01`–`G14`. |
| MIP | Manual intervention and permission protocol: one step at a time, exact UI path, functional polling, and explicit denial handling. |
| Readiness | `~/.fiveos/state/readiness.json`; `overall=ready` only when every gate passes. |
| Managed key | The ed25519 key at `~/.fiveos/keys/id_ed25519_fiveos`, used by all four aliases. |
| Container | `fiveos-amd64-dev`, the persistent AMD64 Ubuntu 26.04 container in the Ubuntu VM. |
| Sentinel round-trip | The first-provisioning down/up test that proves persistence (G13). |
| BlackHole | The virtual loopback audio device that provides the host input on this Mac. |

## Files

The tree separates control, payload, probes, and tests.

```
5os-up.sh  5os-down.sh  README.md  README-JA.md  DESIGN.md  TRACEABILITY.md  TEST-REPORT.md
lib/       state, CLI, MIP, preflight, Fusion, SSH, guest ops, validation, report
payload/   Windows bootstrap/toolchain/C#, Ubuntu autoinstall/Dockerfile
probes/    audio probe (Rust), target checks
tests/     unit, mock integration, payload static
```

Document map:

- `README.md` is the operational manual for setup, use, verification, and
  recovery.
- `README-JA.md` is the Japanese translation of this manual.
- `DESIGN.md` records the design and its rationale.
- `TRACEABILITY.md` maps requirements to implementation and tests.
- `TEST-REPORT.md` records the measured test and live-run results.
- `FIVEOS_USAGE.md` is generated by a successful run under `~/.fiveos/state/`.

## Agent integration

An agent can drive provisioning without parsing terminal prose:

- `./5os-up.sh --gate-check ID --json` evaluates one manual step and writes
  nothing. Exit 0 is passed, 2 denied, 3 pending, 4 unknown.
- `./5os-up.sh --pending --json` joins the pending ids with `gates.json`.
- `./5os-up.sh --plan --json` returns host facts, stages, prerequisites, the
  pending queue, and the resume point.
- `./5os-up.sh --resume --json` returns the first incomplete stage and whether
  a host reboot is required.
- `./5os-up.sh --auto-step ID --json` runs only the safe automatic part of a
  step. Consent, GUI, portal, OOBE, reboot, hardware, and external classes are
  never executed automatically.

`gates.json` is the machine-readable registry. Its classes are `auto`,
`consent`, `gui`, `portal`, `oobe`, `reboot`, `hardware`, and `external`.
Existing exit codes and the stdout contract are unchanged; the JSON modes write
JSON to stdout only when `--json` is present.
<!-- pre-okf-revision: sources/fiveos-okf-revision-001.md sha256=2940275265e161e3063704ede07148fbaba661e9ceda758888e70057a9c8fae8 bytes=7348 date=2026-12-07 -->
# FiveOS Operation Revision 001

This revision records the operational contract for a five-target Apple Silicon development environment. It defines prerequisites, consent boundaries, recovery procedures, and verification predicates. It replaces earlier statements that conflict with these claims.

## Human Language Contract

Human-facing gate cards, manual intervention prompts, reinstrutions, and final readiness reports render in Japanese. Machine logs, structured JSON keys, exit codes, and error identifiers remain English. The runtime selects Japanese by default and allows an English fixture mode only for automated tests. A missing Japanese entry is a localization defect, not a fallback to English.

## Fusion License and First Launch

Fusion requires a vendor account, a first launch, and license acceptance before any virtual machine operation. The skill cannot accept a license on the human's behalf. The readiness predicate requires the application bundle, a readable version, and a successful `vmrun` query. A blocked first launch is resolved by the human through the system privacy and security settings; Gatekeeper is never disabled globally.

## Encryption Keychain Consent

Fusion stores an encrypted virtual machine password in the login Keychain. The service attribute is the canonical virtual machine path; the label is the vendor's generic encryption label. The skill resolves the item by service first and falls back to label plus account. Reading the item may trigger a system consent dialog. The first read must present a human gate that instructs the human to choose Always Allow. The read is bounded by a configurable timeout, never prints the value, uses a mode-0600 temporary file, and removes the file on every exit path. A denied or timed-out read is a consent gate, not an unclassified blocker.

## Headless Virtual Machine and GUI Console

A virtual machine started without a graphical console cannot be attached to the graphical application after the fact. The library may show the machine with zero processor and zero memory, and double-click may do nothing. A console-required step must start the machine with a graphical console. When the machine is already running headless, the recovery is a state-preserving suspend followed by opening the machine path in the graphical application and polling until the machine is running again. A hard power-off is never the recovery. When a graphical console cannot be obtained, the documented image fallback is offered instead.

## Installer Remaster Prerequisite

An unattended Linux installation requires an installer image whose boot catalog is preserved and whose answer seed is embedded. The remaster tool is a hard prerequisite, not an optional warning. When the tool is absent, the stage installs it through the host package manager or presents a Japanese consent gate; it never continues with an unmodified image and waits for an interactive confirmation. A failed remaster blocks the stage. If the installer still prompts, a console gate presents the exact confirmation step and the SSH reachability predicate decides completion. A silent multi-minute wait for an installer window is a defect.

## Bootstrap Short URL

The one-time guest bootstrap is delivered through a short URL served by a temporary private listener. The address is derived from the recorded private interface address and the recorded listener port, never from a hardcoded default or a stale console transcript. The short document contains the payload base, the expected payload hash, the host subnet, the public key, the static guest address, the prefix length, the gateway, and the payload base URL. A missing address or port is an explicit repair condition. The listener binds only to the private interface and never to a public address.

## SSH Host Key Trust

The guest bootstrap installs an SSH server and two managed accounts. The first managed connection may occur before any host key is recorded. The marker predicate performs a bounded trust-on-first-use step for the guest address when the failure indicates an unknown host key, then retries once. Strict host key checking remains enabled. A host key failure is an infrastructure repair condition and does not consume a human retry.

## Private Network Address Model

The environment records one canonical network model: interface name, private subnet, host address, gateway, Windows guest address, and Ubuntu guest address. The model is validated before any listener, route, or static address is used. Interface names are discovered, not assumed; the platform may present a bridge interface rather than a named virtual network interface. Hardcoded subnets are forbidden. A missing or invalid model is a repair condition with a Japanese gate.

## Long-Running Stages

A provisioning stage may exceed a single agent step. The stage runner accepts a step budget and writes an atomic progress record containing stage, step, elapsed seconds, last line, and update time. Budget exhaustion returns a wait action with the progress record. The agent resumes the same stage on the next step. A silent multi-minute block is a defect.

## Mutable Build Output

The probe build directory is derived output. Its object files carry content-hash names and change on every rebuild. The asset manifest records the build root as mutable. Verification ignores files under mutable roots, ignores missing mutable files, and still enforces size, hash, and mode for every immutable entry. A rebuild must not fail the boot gate.

## Evidence and Diagnostics

Download commands suppress progress output and preserve error text. The temporary payload listener writes an access log with request lines and mode 0600. A blocker records the full log path and a bounded, filtered evidence excerpt; progress bars never occupy the excerpt. Diagnostics report host key presence, keychain readability as a boolean, listener state, console attachment, network validity, pending gate, and progress. Diagnostics never print secret values.

## Recovery Matrix

| Condition | Recovery |
|---|---|
| Unknown SSH host key | Bounded trust-on-first-use, retry once, strict checking stays enabled |
| Keychain consent missing | Japanese consent gate, bounded read, resume after Always Allow |
| Headless console required | Suspend, open machine in graphical application, poll running state |
| Graphical console unavailable | Documented image fallback |
| Stale bootstrap address | Recompute from recorded network and listener state |
| Mutable build output extra | Ignore under mutable root |
| Long stage budget exhausted | Wait action with progress record, resume next step |
| Infrastructure predicate failure | Repair action, human attempt counter unchanged |

## Verification Predicates

The asset verifier passes after a probe rebuild. Every gate identifier has Japanese copy and renders without English headings. The bootstrap card contains a live private short URL and no placeholder. The host key predicate passes with an initially empty known-hosts file. The keychain predicate returns readable, denied, or pending without printing the value. The stage runner returns a wait action with progress when the budget expires. The human language predicate rejects English card headings. The graph requires every claim in this revision to remain reachable from the index.
