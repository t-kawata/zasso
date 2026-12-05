# FiveOS — Implementation Design and Execution Steps

Status: implemented. Local/static/unit/mock tests pass; target-machine verification is pending.
Scope: `5os-up.sh`, `5os-down.sh`, their helpers, payloads, probes, tests, README,
traceability matrix, and test report.
Language rule: this document and every generated artifact are English. Japanese
strings appear only as test data and as guest locale configuration.

Normative sources: `REQUIREMENTS.md` (specification) and `ORDER.md` (delivery
order). Requirement identifiers below refer to `REQUIREMENTS.md`.

---

## 1. Design outcome in one paragraph

`5os-up.sh` drives a durable, resumable state machine that turns a bare Apple
Silicon Mac Studio into five verified build/execution contexts: macOS ARM64 on
the host; Windows 11 ARM64 in one Fusion VM with two architecture-pinned
PowerShell entry points; Ubuntu 26.04 ARM64 in one Fusion VM; and Ubuntu 26.04
AMD64 userland in one persistent Docker container inside that Ubuntu VM. Four
real SSH aliases reach the four remote contexts. `5os-down.sh` gracefully stops
only the two managed VMs and the one managed container, preserving every disk,
container layer, package, key, and source tree. Success is printed as a
self-contained English Markdown operations document on stdout only after
G01–G14 evidence has been collected from the real execution paths.

---

## 2. Verified environment baseline (measured on this Mac Studio)

| Fact | Value | How measured |
|---|---|---|
| Model | Mac14,13 (Mac Studio, Apple Silicon) | `sysctl -n hw.model` |
| CPU / RAM | 12 cores / 34,359,738,368 B (32 GiB) | `sysctl hw.ncpu hw.memsize` |
| Host OS | macOS 26.5.2, build 25F84, Darwin 25.5.0 | `sw_vers`, `uname -a` |
| Free disk | 311 GiB on `/System/Volumes/Data` | `df -g /` |
| Baseline shell | `/bin/bash` 3.2.57 (system Bash) | `/bin/bash --version` |
| Rosetta | installed, `sysctl.proc_translated=0` | `sysctl`, `/Library/Apple/usr/libexec/oah` |
| VMware Fusion | **absent** | `/Applications/VMware*` empty |
| Virtual machines | **none** | `find ~ -name '*.vmwarevm'` empty |
| Docker / VM alternatives | **absent** (no docker, podman, colima, lima, qemu) | `command -v` |
| Xcode CLT | 26.6.0.0.1781586589, `/Library/Developer/CommandLineTools` | `pkgutil` |
| Host toolchain | git 2.50.1, node 26.5.0, npm 11.17.0, rustc/cargo 1.97.1, rustup 1.29.0, cmake 4.4.2, ninja 1.13.2, clang 21.0.0, pkg-config 3.0.3, python3 3.14.6, jq 1.7.1 | `--version` |
| Homebrew | 7.0.13 at `/opt/homebrew` | `brew --version` |
| `sshd` on host | loaded (`system/com.openssh.sshd`) | `launchctl print` |
| Host firewall | disabled (state 0) | `socketfilterfw --getglobalstate` |
| Audio devices | **output only**: "Mac Studioのスピーカー"; **no input device** | `system_profiler SPAudioDataType -json` |
| Fusion host-only network | absent until Fusion installs vmnet1 | `ifconfig vmnet1` |
| Virtual audio | **absent**: no BlackHole. Apple's `com.apple.audio.ParrotAudioPlugin` is loaded but exposes no user device | `brew list --cask`, `system_profiler`, `coreaudiod` |
| Utilities | `uuidgen`, `shasum`, `shlock`, `rsync`, `security`, `expect`, `swift`, `hdiutil` present; `gpg`, `shellcheck`, `timeout`, `pwsh` absent | `command -v` |

Consequences that shape the design:

1. This host is a **fresh install**: Fusion, both VMs, Docker, and all remote
   tooling are created by the first `5os-up.sh` run, guided where the
   specification permits human action.
2. The host has **no physical audio input endpoint**. The infrastructure gap can
   be closed with a host-retained virtual loopback: BlackHole 2ch 0.7.1 (official
   Homebrew cask) creates a CoreAudio input/output device, and Fusion 26H1 lets
   each VM select its Sound Card **Input Device** independently, so a VM can
   capture BlackHole without changing the Mac's global default input. This
   satisfies G12's enumeration/capture/playback/duplex infrastructure tests with
   a known-WAV injection. It does **not** prove physical-microphone acoustics,
   device-specific behavior, or VoIP quality; those remain separate checks that
   require a real microphone. BlackHole requires admin installation, explicit
   consent, and one host reboot. Without BlackHole or a physical input, G12
   cannot pass and the script must not fake capture with silence.
3. macOS system Bash is 3.2. The scripts target Bash 3.2 + POSIX utilities; no
   associative arrays, `mapfile`, `${x,,}`, `wait -n`, or `timeout(1)`.
4. Since `gpg` is absent, Ubuntu image signature verification either installs
   `gnupg` with consent or records a SHA-256-only verification limitation. It
   never claims more than it did.

---

## 3. Requirement decomposition driving the implementation

| Group | IDs / sections | Design owner |
|---|---|---|
| Artifacts | ART-001…007 | §4, §6, §16, §23 |
| Topology | §3.1–3.3 | §5, §11, §12, §13 |
| Preflight | §4 | §9 |
| State and persistence | §5, PER-001…010 | §6, §8 |
| Guided first setup | §6 | §9, §10, §21 |
| Network/SSH | §7 | §10 |
| Administration | §8 | §11.4, §12.5 |
| Tools/versions | §9 | §11.5, §12.6 |
| Japanese | §10 | §11.7, §12.7 |
| Audio | §11 | §14 |
| Startup/gates | §12, G01…G14 | §15, §16 |
| Markdown API | §13 | §16 |
| Shutdown | §14, AT-012…015 | §17 |
| CLI/exit codes | §15 | §7 |
| Security | §16 | §18 |
| Acceptance tests | §17, AT-001…015 | §20 |
| Research/DoD | §18, §19 | §22, §24 |

---

## 4. Deliverable inventory

All files live under `docs/fiveos/` and are executable or readable standalone.
The two lifecycle scripts locate helpers relative to their own path; no file
outside this tree and the managed state directory is required.

```text
docs/fiveos/
  5os-up.sh
  5os-down.sh
  README.md                         # compressed operational usage
  DESIGN.md                         # this file
  TRACEABILITY.md                   # requirement → code → test → status
  TEST-REPORT.md                    # executed vs not executed evidence
  lib/
    common.sh                       # logging, redaction, atomic write, JSON
    lock.sh                         # shlock + stale recovery
    state.sh                        # schema, migrations, stage machine
    cli.sh                          # argument parsing, exit codes, help
    preflight.sh                    # host/Fusion/resource/network checks
    fusion.sh                       # vmrun discovery and safe wrappers
    sshcfg.sh                       # key, config include, known_hosts
    windows.sh                      # Windows stage orchestration
    ubuntu.sh                       # Ubuntu stage orchestration
    container.sh                    # Docker/binfmt/persistent container
    audio.sh                        # audio gates and launcher probes
    report.sh                       # readiness JSON + Markdown renderer
    timeout.sh                      # portable bounded execution
    prompt.sh                       # MIP: manual steps, polling, denial, resume
  payload/
    windows/bootstrap.ps1           # one-time elevated guest bootstrap
    windows/FiveOSShell.cs          # architecture dispatcher (DefaultShell)
    windows/FiveOSAdminService.cs   # SYSTEM named-pipe broker
    windows/FiveOSAdminClient.cs    # admin client
    windows/FiveOSAudioAgent.cs     # interactive-session audio broker
    windows/FiveOSAudioClient.cs    # audio client
    windows/FiveOSPe.cs             # PE machine reader helper
    windows/env-*.ps1               # per-architecture environment loaders
    ubuntu/user-data                # Subiquity autoinstall
    ubuntu/meta-data
    ubuntu/bootstrap.sh             # idempotent Ubuntu provisioning
    ubuntu/Dockerfile               # persistent AMD64 container definition
    ubuntu/container-sshd_config
    ubuntu/fiveos-user.service      # user-session audio units (if needed)
    probes/audio/Cargo.toml         # cross-platform audio probe
    probes/audio/src/main.rs
    probes/arch/Cargo.toml          # architecture/PE/ELF evidence probe
    probes/arch/src/main.rs
    probes/tcc/main.swift           # AVCaptureDevice authorization status
    probes/unicode/                 # Rust/C/C++/Node/Git fixtures
  tests/
    run-tests.sh                    # single entry point
    test_common.sh
    test_state.sh
    test_lock.sh
    test_cli.sh
    test_report.sh
    test_shutdown.sh
    test_mock_integration.sh
    test_payload_static.sh
    fixtures/                       # fake vmrun/ssh/docker, Unicode bytes
```

---

## 5. System architecture

```text
macOS host (Claude Code, 5os-up.sh/5os-down.sh)
│
├─ CoreAudio: BlackHole 2ch (optional virtual loopback input; consent + reboot)
│
├─ Fusion (VMware Fusion Pro 26H1u1 or newer)
│   ├─ vmnet1 host-only  ─────────────── management path (no LAN exposure)
│   ├─ vmnet8 NAT        ─────────────── outbound guest path
│   └─ per-VM Sound Card: Input=BlackHole 2ch|physical, Output=host device
│
├─ VM: FiveOS-Windows11-ARM64  (.vmwarevm, persistent, vTPM + encryption)
│   ├─ sshd :22  (Win32-OpenSSH)
│   │   ├─ user fiveos-arm64 → DefaultShell dispatcher → pwsh ARM64
│   │   └─ user fiveos-amd64 → DefaultShell dispatcher → pwsh AMD64 (emulated)
│   ├─ FiveOSAdmin service (SYSTEM, named pipe)     → noninteractive admin
│   └─ FiveOSAudioAgent (interactive session, pipe) → audio-capable launcher
│
└─ VM: FiveOS-Ubuntu-2604-ARM64  (.vmwarevm, persistent)
    ├─ sshd :22 → fiveos (passwordless sudo), PULSE_SERVER set by sshd
    ├─ docker engine + qemu-user-static/binfmt (systemd-binfmt, persistent)
    └─ container fiveos-amd64-dev (Ubuntu 26.04 amd64, restart unless-stopped)
        ├─ sshd :22 published only on VM loopback 127.0.0.1:2222
        ├─ user fiveos (uid 1000, sudo NOPASSWD), persistent writable layer
        └─ PulseAudio socket bind-mounted from /run/user/1000/pulse

Host SSH config: ~/.ssh/config includes ~/.fiveos/ssh/config
Aliases: fiveos-win-arm64, fiveos-win-amd64,
         fiveos-ubuntu-arm64, fiveos-ubuntu-amd64
```

The Windows VM and Ubuntu VM each use a static address in the vmnet1 subnet
(read from `ifconfig vmnet1` after Fusion configures it): Windows `.10`, Ubuntu
`.11`. NAT (vmnet8) supplies outbound connectivity. No host forwarding listener
exists. The container's sshd is reachable only through the Ubuntu VM loopback,
via `ProxyJump fiveos-ubuntu-arm64`.

---

## 6. Managed state layout and manifest

Default root: `~/.fiveos` (override `--state-dir` or `FIVEOS_HOME`).
Default VM root: `~/FiveOS-VMs` (override `--vm-dir` or `FIVEOS_VM_DIR`).

```text
~/.fiveos/
  config.env                  # operator configuration (0600)
  state/
    manifest.json             # authoritative state (0600, atomic replace)
    manifest.json.bak         # previous manifest (PER-010)
    readiness.json            # last structured report
    FIVEOS_USAGE.md           # last successful startup document
    history/<utc>.json        # append-only evidence snapshots
  keys/
    id_ed25519_fiveos         # managed private key (0600)
    id_ed25519_fiveos.pub     # public key
  ssh/
    config                    # included from ~/.ssh/config
    known_hosts               # managed host keys only
  cache/
    downloads/                # verified installers/images (checksums kept)
  payload/                    # rendered payload tree delivered to guests
  logs/
    up-<utc>.log              # redacted (0600)
    down-<utc>.log
  run/
    up.lock                   # shlock file
    http/                     # one-time bootstrap server (closed after use)
```

Manifest schema (`schema_version` 1) mirrors §5.1 of the specification:

```json
{
  "schema_version": 1,
  "implementation_version": "1.0.0",
  "installation_id": "uuid",
  "created_at": "ISO8601+09:00",
  "updated_at": "ISO8601+09:00",
  "paths": { "state_root": "...", "vm_root": "...", "images": "...", "payload": "..." },
  "host": { "model": "...", "macos": "...", "arch": "arm64", "cpus": 12, "ram_bytes": 0, "disk_free_bytes": 0 },
  "fusion": { "version": "...", "build": "...", "app_path": "...", "vmrun": "...", "vmcli": "...", "verified": true },
  "network": { "vmnet1_subnet": "...", "host_gateway": "...", "windows_ip": "...", "ubuntu_ip": "..." },
  "vms": {
    "windows": { "path": "...", "vmx": "...", "uuid": "...", "ownership": "created|adopted", "state": "..." },
    "ubuntu":  { "path": "...", "vmx": "...", "uuid": "...", "ownership": "created|adopted", "state": "..." }
  },
  "ssh": {
    "key_path": "...", "known_hosts": "...", "config_file": "...",
    "aliases": { "win_arm64": "...", "win_amd64": "...", "ubuntu_arm64": "...", "ubuntu_amd64": "..." },
    "host_key_fingerprints": { "windows": "SHA256:...", "ubuntu": "SHA256:...", "container": "SHA256:..." }
  },
  "images": {
    "windows_iso": { "path": "...", "sha256": "...", "source": "microsoft|user", "license": "user-provided" },
    "ubuntu_iso":  { "url": "...", "sha256": "...", "signature": "gpg-verified|sha256-only", "release": "26.04.1" }
  },
  "tools": { "windows": {...}, "ubuntu": {...}, "container": {...}, "macos": {...} },
  "container": { "name": "...", "image": "...", "digest": "sha256:...", "volume": "...", "publish": "127.0.0.1:2222" },
  "stages": { "S00": {"state":"ready","evidence":{}}, "...": {} },
  "audio": { "host_devices": {}, "windows": {}, "ubuntu": {}, "container": {}, "approvals": {} },
  "ownership": { "created": [], "adopted": [] },
  "secret_refs": { "windows_bootstrap": "keychain:fiveos-bootstrap" }
}
```

No plaintext password, token, or private key content is written. The only
credential stored outside key material is the Windows auto-logon secret, which
lives in the LSA secret store via Microsoft Sysinternals Autologon, never in the
manifest, and only after explicit consent.

---

## 7. CLI, configuration, and exit-status contract

### 7.1 Commands

```sh
./5os-up.sh [options]
./5os-up.sh --help
./5os-down.sh [options]
./5os-down.sh --help
```

`5os-up.sh` options:

| Option | Meaning |
|---|---|
| `--state-dir DIR` | Managed state root (default `~/.fiveos`). |
| `--vm-dir DIR` | Managed VM root (default `~/FiveOS-VMs`). |
| `--config FILE` | Operator env file (default `$STATE/config.env`). |
| `--noninteractive` | Never prompt; fail with exit 3 listing required human actions. |
| `--plan` | Print the ordered action plan for the current state; change nothing. |
| `--check` | Diagnostic validation only; never prints the success document. |
| `--adopt-windows PATH` | Explicit adoption candidate (validated, not guessed). |
| `--adopt-ubuntu PATH` | Explicit adoption candidate. |
| `--alias-prefix P` | Conflict-free prefix (default `fiveos`). |
| `--upgrade` | Explicit tool upgrade path (not used on normal startup). |
| `--persistence-check` | Run the down/up persistence round-trip only. |
| `--json` | Emit the readiness report JSON to stdout in `--check` mode. |
| `--verbose` | Trace to stderr (redacted). |

`5os-down.sh` options:

| Option | Meaning |
|---|---|
| `--state-dir DIR`, `--config FILE` | Same resolution as up. |
| `--noninteractive` | Abort safely (exit 8) if active managed work is detected unless `--graceful-stop` is also given. |
| `--graceful-stop` | Drain managed work and continue without prompting. |
| `--status` | Report current managed state, then exit. |
| `--help` | Usage. |

`FIVEOS_*` configuration variables (documented in README and `config.env`):

```
FIVEOS_HOME                 state root
FIVEOS_VM_DIR               VM root
FIVEOS_WINDOWS_ISO          path to official Windows 11 ARM64 ISO
FIVEOS_UBUNTU_ISO           path to verified Ubuntu 26.04 ARM64 ISO (optional)
FIVEOS_FUSION_DMG           path to a legitimate Fusion DMG (optional)
FIVEOS_WINDOWS_CPUS         4
FIVEOS_WINDOWS_RAM_MB       12288
FIVEOS_WINDOWS_DISK_GB      100
FIVEOS_UBUNTU_CPUS          4
FIVEOS_UBUNTU_RAM_MB        10240
FIVEOS_UBUNTU_DISK_GB       80
FIVEOS_TZ                  Asia/Tokyo
FIVEOS_JA_LOCALE           ja_JP.UTF-8
FIVEOS_ALIAS_PREFIX        fiveos
FIVEOS_NODE_VERSION        26.13.1   (resolved at first provisioning)
FIVEOS_ALLOW_AUTOLOGON     0|1       (Windows audio-session restore)
FIVEOS_ENABLE_BLACKHOLE    0|1       (install virtual loopback input; needs consent + reboot)
FIVEOS_BLACKHOLE_DEVICE    BlackHole 2ch
FIVEOS_HTTP_BOOTSTRAP_PORT 0         (0 = ephemeral, loopback/host-only only)
```

Resource defaults are labeled estimates until measured: 12 host cores → 4 + 4
assigned, 4 reserved; 32 GiB → 12 + 10 assigned, 10 reserved; disk budget
100 + 80 + ~20 (container) + ~12 (images) ≈ 212 GiB against 311 GiB free.

### 7.2 Exit codes

| Code | Meaning |
|---|---|
| 0 | All requested mandatory work completed and all required gates passed. |
| 2 | Usage error. |
| 3 | User action required, declined, or cancelled. |
| 4 | Prerequisite failure (host, Fusion, image, network). |
| 5 | Provisioning failure (guest, toolchain, container). |
| 6 | Validation failure / not ready. |
| 7 | Lock conflict (another lifecycle operation running). |
| 8 | Unsafe or incomplete shutdown; resources may still be running. |
| 9 | Reduced-scope result (quick/diagnostic mode) — never claims full readiness. |
| 10 | Internal error. |

Signals `INT TERM HUP` set the current stage to `interrupted`, persist state,
release the lock, leave all persistent resources intact, and exit 130/143/129.

### 7.3 Interaction

Progress, prompts, installer noise, and diagnostics go to stderr or `/dev/tty`.
Only the final Markdown document goes to stdout, and only on exit 0. A
noninteractive run never waits at a prompt; it exits 3 with the exact list of
human actions still required. Pressing Enter never approves a destructive
action; destructive operations require a typed confirmation or an explicit flag
and are never part of ordinary startup.

Manual steps the script cannot perform, and macOS/Windows permissions it cannot
grant, follow the **MIP** in §9.6: one step at a time, exact UI path, functional
verification polling, denial detection, durable `awaiting_user` state, and no
advance until the predicate passes. The pending step IDs are part of the
noninteractive exit-3 output and of `readiness.json`.

---

## 8. Stage machine, idempotency, interruption, concurrency

### 8.1 Stages

| Stage | Name | Ready evidence |
|---|---|---|
| S00 | preflight | host facts, tools, Fusion, resources, conflicts recorded |
| S01 | fusion | app present, version supported, vmrun/vmcli executable, vmnet1 up |
| S02 | host_tools | required host commands present; JS/GPG decisions recorded |
| S03 | ssh_identity | managed key + known_hosts + config include installed |
| S04 | network | vmnet1 subnet read; static addresses free |
| S05 | images | Windows ISO supplied; Ubuntu ISO downloaded and verified |
| S06 | vm_discover | managed/adopted VM identities validated; no overwrite |
| S07 | windows_install | Windows OOBE complete; SSH reachable (human-guided) |
| S08 | ubuntu_install | autoinstall complete; SSH reachable |
| S09 | windows_bootstrap | dispatcher, broker, key, firewall installed (human-guided, one-time) |
| S10 | ubuntu_bootstrap | packages, locale, Docker, binfmt, static IP, SSH hardened |
| S11 | windows_toolchain | pwsh zips, Git, Node, Rust, MSVC, CMake, Ninja, Japanese |
| S12 | ubuntu_container | image built/pulled, container running, sshd reachable |
| S13 | audio | devices enumerated; capture/playback/duplex through real paths |
| S14 | validate | G01–G14 evaluated; persistence round-trip on first provisioning |
| S15 | publish | readiness JSON + Markdown written atomically; success only on pass |

Stage states: `absent, discovered, awaiting_user, provisioning, configured,
starting, validating, ready, degraded, failed, stopped`.

### 8.2 Idempotency rules

- Every stage begins by **verifying facts**, not trusting a prior `ready` flag:
  file hashes, executable `--version`, `vmrun list`, `ssh alias true`, Docker
  inspect, binfmt flags, key fingerprints.
- Rerun after interruption resumes at the first stage whose evidence fails.
- Package installation uses idempotent commands (`apt-get install -y`,
  `docker inspect` before `docker start`, `sc query` before `sc start`).
- Downloads are cached and verified by SHA-256; a partial file is deleted and
  re-fetched, never used.
- No stage deletes a VM, container, volume, key, or user file. Destructive repair
  is a separate, explicitly confirmed operation (not part of up/down).

### 8.3 Concurrency and timeouts

- `shlock -f ~/.fiveos/run/up.lock -p $$` serializes lifecycle operations. A
  stale lock (dead PID) is removed only after confirming the PID is not alive.
- Every network, SSH, installer, and shutdown wait uses `lib/timeout.sh`:
  background child, 1 s poll, TERM then KILL to the child process group, a
  diagnostic line on timeout. Defaults: SSH 15 s connect / 120 s command;
  downloads 900 s; Fusion power 300 s; Docker stop 30 s.
- Retries: SSH and HTTP use bounded exponential backoff (5 attempts, 2–30 s).
  Installer and package operations are not blindly retried; a failed package
  manager is diagnosed, not looped.

---

## 9. Host preparation (S00–S06)

### 9.1 Preflight checks (read-only)

- `sw_vers`, `uname -m`, `arch`, `sysctl.proc_translated` — reject non-arm64 or
  translated execution.
- Fusion: app path discovery (`/Applications/VMware Fusion.app`), `Info.plist`
  version/build, `codesign --verify --deep --strict`, `spctl --assess`,
  `vmrun`/`vmcli` presence, `vmrun -T fusion list`.
- Resources: `hw.ncpu`, `hw.memsize`, `df -g`, required free-space calculation
  from configured disk sizes plus 20 GiB headroom.
- Tools: `curl jq shasum ssh ssh-keygen scp security shlock hdiutil uuidgen
  clang rustc cargo node npm git`; `gpg` and `shellcheck` optional.
- Connectivity: `curl -sS -m 10 -o /dev/null -w '%{http_code}'` against
  `nodejs.org`, `static.rust-lang.org`, `cdimage.ubuntu.com`,
  `download.docker.com`, `github.com`, `aka.ms`, `microsoft.com`; proxy
  variables honored; failures are actionable (exit 4), not fatal until the
  relevant stage needs that source.
- Conflicts: existing SSH aliases, key filenames, vmnet1 address collisions,
  managed VM paths, containers named `fiveos-amd64-dev`, host-only listeners.
- Existing manifests: schema version, installation ID, ownership.
- Interrupted state: lock and stage states.

### 9.2 Fusion installation (guided, S01)

Detection first. If absent or older than the supported floor:

1. Reason/action/source: Broadcom Support Portal → VMware Cloud Foundation →
   Free Software Downloads → VMware Fusion Pro (latest stable; verified
   current release 26H1u1, build 25689522, 2026-09-03). Fusion Pro is free for
   personal, educational, and commercial use; a Broadcom account is required.
2. Accept a user-supplied DMG via `FIVEOS_FUSION_DMG`.
3. Verify publisher: `codesign -dv --verbose=4` shows a VMware/Broadcom
   Developer ID authority and `codesign --verify --deep --strict` passes;
   notarization assessed with `spctl -a -t open --context
   context:primary-signature`. The observed authority string is recorded.
4. Guide first launch: license acceptance, macOS authorization, and the
   System Settings microphone permission for Fusion. These are human actions.
5. Re-discover actual app/helper paths after install; confirm `vmrun -T fusion
   list` and `vmcli --help` execute; confirm `vmnet1` exists.
6. Version floor: Fusion 25H2 or newer for macOS 26 hosts; older versions cause
   an actionable failure, never a forced upgrade.

No download URL is hard-coded because the Broadcom portal is session-bound. The
only script-fetched Microsoft URL is the official evergreen VS Build Tools
bootstrapper (`https://aka.ms/vs/stable/vs_BuildTools.exe`), whose redirect was
verified, and whose Authenticode signature is checked in-guest.

### 9.3 Host package and configuration changes (consent-gated)

Grouped into one approval plan shown before any change:

- Create `~/.fiveos` (0700), `~/FiveOS-VMs`, key (`ssh-keygen -t ed25519 -a 100`
  with comment `fiveos-managed`), managed SSH config, and known_hosts.
- Append exactly one marked line to `~/.ssh/config` if absent:
  `Include ~/.fiveos/ssh/config` (backup written first). Do not alter any other
  entry. If a conflicting alias exists, fail with a rename/`--alias-prefix`
  instruction.
- Optionally install `gnupg` via Homebrew for Ubuntu signature verification;
  otherwise record `sha256-only` truthfully.
- Optionally install `blackhole-2ch` (0.7.1) plus `switchaudio-osx` for the
  virtual loopback input (see §14.1). The cask is a signed pkg installed with
  admin rights and requires a host reboot. Record the pkg receipt and device
  list before and after. Decline leaves G12 blocked unless a physical input is
  attached.
- Do not change host language, region, login shell, locale, security settings,
  default SSH configuration, or **global default audio devices**. Fusion's
  per-VM Input Device selects BlackHole without changing host defaults.

### 9.4 Images (S05)

Ubuntu 26.04.1 ARM64 server:

```
https://cdimage.ubuntu.com/ubuntu/releases/26.04.1/release/ubuntu-26.04.1-live-server-arm64.iso
SHA-256 af78753c94b924c85c4964c670692a853f7c80299a4064e317edad95462e3168
SHA256SUMS + SHA256SUMS.gpg from the same directory
```

The ARM64 ISO is not published under `releases.ubuntu.com/26.04/`; it is on
`cdimage.ubuntu.com`, verified during design. With `gpg` present, import the
Ubuntu CD Image Automatic Signing Key (fingerprint checked against Ubuntu's
published key) and verify `SHA256SUMS.gpg`; otherwise verify SHA-256 and record
the signature as unverified. Never invent a checksum: it is read from the
official `SHA256SUMS` at run time and compared with the recorded value.

Windows 11 ARM64:

- Preferred: Fusion's built-in Windows 11 download on Apple Silicon, or
  `https://www.microsoft.com/software-download/windows11arm64` (official page,
  verified live). The user supplies or selects the ISO.
- Script records SHA-256 and provenance; Microsoft's session-bound hash is not
  fetched automatically, so hash comparison is "recorded, not independently
  published-hash-verified" unless the user supplies the official hash.
- License responsibility and activation remain the user's. The script never
  bypasses licensing or OOBE restrictions.

### 9.5 VM creation / adoption (S06–S08)

Fusion VM creation uses the Fusion UI wizard with an exact checklist rendered by
the script. Rationale: `vmcli` VM-creation syntax changes across releases and
cannot be verified without Fusion installed; guided creation is explicitly
permitted and is safer than an unverified synthesized VMX.

Windows VM settings:

| Setting | Value |
|---|---|
| Name/path | `~/FiveOS-VMs/FiveOS-Windows11-ARM64.vmwarevm` |
| Guest OS | Windows 11 ARM64, firmware UEFI, Secure Boot, vTPM |
| Encryption | "Only the files needed to support TPM" (fast encryption) |
| CPU / RAM / disk | 4 vCPU / 12 GiB / 100 GiB (configurable) |
| NIC 1 | host-only (vmnet1) — management |
| NIC 2 | NAT (vmnet8) — outbound |
| ISO | Windows 11 ARM64 (Microsoft) |
| Tools | VMware Tools installed after OOBE |

Ubuntu VM settings: `FiveOS-Ubuntu-2604-ARM64`, Ubuntu 64-bit ARM, UEFI, 4 vCPU,
10 GiB, 80 GiB, host-only + NAT, two CD drives: installer ISO and the generated
CIDATA seed ISO. The install ISO and seed are attached in the wizard.

Adoption: only after validating `.vmx` `guestOS`, firmware, architecture,
ownership markers, SSH reachability, and credentials. The intended changes are
printed before modification; declining changes nothing. Display names are never
used as identity; `uuid.bios` and the absolute `.vmx` path are the identity.

Windows OOBE and Ubuntu autoinstall are the only OS-install human steps.

### 9.6 Manual intervention and permission protocol (MIP)

The specification permits guided human action, but it forbids pretending that an
action happened. This protocol is therefore normative for every step the script
cannot complete itself. It is the answer to "wait until the user finished, and
advance only after the Mac has actually granted the permission."

#### 9.6.1 Principles

1. **One step at a time.** The script prints one manual step, not a wall of
   instructions. Later steps are not shown until the current one is verified or
   the run is stopped.
2. **Every step states:** ID, what is missing, why it is required, the exact
   action, the authoritative UI path (and a convenience deep link), the impact
   (admin, reboot, security scope, download, license), what the script will
   check, and how to cancel.
3. **The script never assumes Enter means "done".** It polls a verification
   predicate. Enter only reprints the step; `q` stops safely; `r` repeats.
4. **The script never reads, echoes, or stores a password.** `sudo` and installers
   prompt the terminal directly. The script does not use `sudo -S`, does not
   capture stdin for credentials, and never logs the prompt.
5. **No hidden retries after denial.** A detectable denial (TCC `.denied`,
   "Don't Allow", "Deny" registry value) produces a blocked report and exit 3;
   the script does not loop forever or silently downgrade the requirement.
6. **State is durable.** The step ID and verification evidence are written to the
   manifest before and after the wait, so a cancellation, crash, or reboot
   resumes at the same step.
7. **Noninteractive never hangs.** With no TTY or `--noninteractive`, the script
   prints the pending step IDs and exact actions to stderr, writes them into the
   JSON report, and exits 3.
8. **Permission scope is minimal.** Nothing here disables SIP, disables the
   firewall, grants Full Disk Access, enables Accessibility for UI automation, or
   adds a global SSH bypass. If a step would weaken host security, it is
   separately consented, narrowly scoped, and recorded; refusal is a valid
   terminal state, not a reason to work around it.

Convenience deep links (the menu path remains authoritative if a link lands on
the top-level pane):

| Pane | Command |
|---|---|
| Microphone | `open "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone"` |
| Local Network | `open "x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork"` |
| Privacy & Security (blocked software) | `open "x-apple.systempreferences:com.apple.preference.security?General"` |
| Login Items & Extensions | `open "x-apple.systempreferences:com.apple.LoginItems-Settings.extension"` |
| Windows microphone | `ms-settings:privacy-microphone` (from an elevated or normal guest prompt) |

#### 9.6.2 Prompt shape

```text
[MANUAL M06] Fusion microphone permission is not granted.
Why: Fusion must read the host input device to give the guest a microphone.
Do:  System Settings > Privacy & Security > Microphone > enable "VMware Fusion".
     (Convenience: press "o" to open that pane. The menu path is authoritative.)
Impact: no reboot. Does not change the default input device.
Checking: a real capture in the Linux guest through the Fusion sound card.
          I will re-check every 2 s for up to 10 min.
Keys: [r] repeat  [o] open settings  [q] stop safely
Elapsed: 00:00  Last check: permission not effective yet
```

Only the CHECK line and elapsed time change while waiting. Progress and prompts
go to stderr/`/dev/tty`; stdout stays reserved for the final Markdown document.

#### 9.6.3 Verification loop

- Poll with backoff: every 2 s for the first 60 s, then every 5 s. Default
  deadlines: 600 s for UI permissions, 7200 s for OS installers and guest
  reboots (both configurable). The prompt shows elapsed time and keeps the
  reason visible; `q` stops without losing state.
- Each predicate is **functional**, not a flag: a VM is ready when SSH executes;
  a sound card is ready when a capture returns frames; an extension is ready when
  `vmnet1` exists and `vmrun` works.
- After a reboot, compare `sysctl -n kern.boottime` with the recorded value,
  re-run preflight, and re-verify the step; the user is not asked to confirm "I
  rebooted".
- On deadline: exit 3, current step `awaiting_user`, exact next action printed.
- On explicit denial: exit 3 with the remediation and the affected gate; no
  success document.

#### 9.6.4 Manual-step catalog

| ID | What the script cannot do | Exact user action / UI path | Verification predicate | Denial / timeout |
|---|---|---|---|---|
| M01 | Obtain Fusion (Broadcom account, license) | Sign in to Broadcom Support Portal → VMware Cloud Foundation → Free Software Downloads → Fusion Pro; save the DMG, or set `FIVEOS_FUSION_DMG` | DMG exists; `codesign --verify --deep --strict`; signer authority recorded; version ≥ desired | exit 3; no substitute download |
| M02 | Install Fusion with admin rights | Open the DMG, run the installer, authenticate | `/Applications/VMware Fusion.app` exists; `Info.plist` version/build; `vmrun` executable | exit 4 |
| M03 | Gatekeeper "Open Anyway" if blocked | System Settings → Privacy & Security → "Open Anyway" for VMware Fusion | app launches; `vmrun -T fusion list` returns (even empty) | exit 4 with the Gatekeeper diagnosis |
| M04 | Approve Fusion's system extension/kext | The macOS prompt → "Open Security Preference" → System Settings → General → Login Items & Extensions → System Extensions (or Privacy & Security → Security) → Allow "VMware, Inc."; reboot if prompted | `systemextensionsctl list` shows the VMware extension activated/enabled, **or** `kmutil showloaded --list-only`/`kextstat` shows the VMware kext, **and** `ifconfig vmnet1` exists, **and** `vmrun` works | exit 4; networking impossible |
| M05 | Apple Silicon boot-security change, **only if** Fusion still requires a kext | Explicit typed consent (`REDUCED SECURITY`); shut down → hold power → Options → Startup Security Utility → Reduced Security + "Allow user management of kernel extensions from identified developers" → restart | `ifconfig vmnet1` exists; `vmrun` works after reboot; `csrutil status` recorded (not used as sole proof) | refusal = blocker (exit 4); never attempted silently |
| M06 | Grant Fusion microphone access | System Settings → Privacy & Security → Microphone → enable VMware Fusion | functional: a guest capture through the Fusion sound card returns frames; TCC DB is not read | exit 3; G12 blocked |
| M07 | Grant the probe process microphone access | First GUI run of the probe triggers the prompt; if denied, System Settings → Privacy & Security → Microphone → enable Terminal/Claude/the probe | Swift helper: `AVCaptureDevice.authorizationStatus(.audio) == .authorized`; then a real capture | exit 3; no headless prompt loop |
| M08 | Install BlackHole with admin rights | Approve the explicit plan; the script runs `brew install --cask blackhole-2ch` on a TTY; authenticate in Terminal. If Homebrew is unavailable, download the official signed pkg, verify with `pkgutil --check-signature`, then `sudo installer -pkg` | `pkgutil --pkg-info audio.existential.BlackHole2ch`; `system_profiler SPAudioDataType` lists `BlackHole 2ch` | exit 3; physical input remains the alternative |
| M09 | Reboot macOS so the audio driver/extension loads | Script prints `sudo shutdown -r now` (or the Apple menu); it never reboots the host itself | `kern.boottime` changed; BlackHole device present; `vmnet1`/extension still present | stay `awaiting_user`; resume on next invocation |
| M10 | Windows license, account, OOBE | Create the VM, install Windows 11 ARM64, complete OOBE, install VMware Tools, note the account name | `vmrun` shows the VM running; host-only address responds; the guest account exists; VMware Tools service present | exit 3 |
| M11 | Run the one-time elevated Windows bootstrap | Open Terminal (Admin) in the guest; run the two printed commands (download + SHA-256 verify + execute) | `C:\fiveos\state\bootstrap.json` exists; dispatcher/service installed; both SSH users authenticate | exit 3; the rest of Windows provisioning cannot start |
| M12 | Grant Windows microphone privacy | Settings → Privacy & security → Microphone → "Let desktop apps access your microphone" → On (deep link `ms-settings:privacy-microphone`) | registry ConsentStore value is `Allow`; functional capture through the audio agent returns frames | exit 3; G12 blocked |
| M13 | Opt in to Windows auto-logon for audio/session restore | Approve the LSA-secret plan; the script runs Sysinternals Autologon once; or decline | scheduled audio agent running in session 1; `query session` shows an active console session | decline is valid; audio gate then requires a human login after each reboot and the report says so |
| M14 | Ubuntu installer / autoinstall | Create the VM with installer + CIDATA seed; boot; if no autoinstall, the one-time GRUB edit `autoinstall ds=nocloud;s=/cdrom/` | `ssh fiveos-ubuntu-arm64 true`; locale `ja_JP.UTF-8`; static address applied | exit 3; installer UI is never scripted |
| M15 | Set each VM's Fusion Sound Card Input Device | VM Settings → Removable Devices → Sound Card → Connect; Input Device = `BlackHole 2ch` (or the physical microphone); Output = intended host output | guest enumerates the expected input endpoint; injected tone is captured with expected frames/RMS | exit 3; audio tests do not run |
| M16 | Physical microphone, if BlackHole is declined | Connect a host-retained microphone/headset; select it in the same Sound Card Input Device list; grant TCC | host probe enumerates the physical input; capture returns frames | G12 remains blocked; report says physical input absent |
| M17 | macOS Local Network permission for the terminal/Claude Code/Fusion | System Settings → Privacy & Security → Local Network → enable the responsible app (the one that runs `ssh`/Fusion) | `ssh` to the guest's vmnet1 address succeeds; loopback and host-only routes work | exit 3; no alternative route is fabricated |
| M18 | Host firewall allowing the one-time Windows payload listener | If the macOS firewall is enabled, allow incoming connections for the serving process when prompted; declining selects the payload-ISO fallback instead | guest fetches `bootstrap.ps1`; SHA-256 matches; or the ISO is attached and the same hash is verified | fallback ISO; no firewall change without consent |

Two additional boundaries matter:

- TCC is attributed to the **responsible process**, not necessarily to the
  `bash` script. Running from Terminal, Claude Code, or a different terminal can
  produce a different grant. The script names the actual responsible app in the
  M07 prompt and re-checks after the process identity changes.
- `FIVEOS_HOME` and `FIVEOS_VM_DIR` must not live under TCC-protected locations
  (Desktop, Documents, Downloads, removable volumes). The preflight rejects such
  paths or asks for explicit Files & Folders permission; the default
  `~/.fiveos` and `~/FiveOS-VMs` avoid the prompt.

`M05` is the only step that changes a machine-wide security posture. It is never
attempted by default. The script first checks whether Fusion 26H1 on this macOS
release needs it at all (`systemextensionsctl`, `vnet` presence). If it does, the
step is presented with the exact scope and is skipped only by explicit consent;
without it, Fusion networking cannot work and the run stops as blocked.

If the extension/kext is allowed but `vmnet1` is still absent, the script
presents a separate admin step: `sudo "/Applications/VMware Fusion.app/Contents/Library/vmnet-cli" --configure` (then `--stop`/`--start` only if required),
verifies `ifconfig vmnet1`, and records the exact command and result. It never
runs `vmnet-cli` without that approval and never edits Fusion's networking files
by hand.

#### 9.6.5 What the script may automate, and what it may not

| Item | Script may | Script must not |
|---|---|---|
| Fusion app | detect, verify signature, launch, run `vmrun` | accept the license, enter the Broadcom account, bypass Gatekeeper |
| Fusion extension | detect, deep-link the pane, verify | click Allow, disable SIP, run `spctl kext-consent add`, use Recovery |
| Microphone | inspect own TCC status, request access in a GUI session, verify capture | edit TCC.db, use `tccutil` to fake consent, record silence as success |
| BlackHole | run the cask with a TTY, verify the device | install silently, reboot the host, change global default audio |
| Windows | everything after M11, through SSH/broker | accept the license, complete OOBE, approve UAC automatically |
| Ubuntu | everything after M14, through SSH | script the installer UI or GRUB menu |

#### 9.6.6 Acceptance for the prompt experience

- `--plan` lists every M-step in order with its current verification state;
  `--check` reports the pending M-IDs and never waits or prints the success
  document.
- Every M-step has a recorded `verified_at` and evidence in the manifest.
- A cancelled run resumes at the same M-step; no earlier verified step is redone
  destructively.
- A denial is distinguishable from "not yet done" and is reported as blocked.
- No stdout corruption: prompts never leak into the Markdown document.
- A noninteractive run exits 3 with the complete pending list and never waits.
- After any reboot, permissions and devices are re-checked before proceeding.

---

## 10. Network and SSH contract

### 10.1 Address plan

Read the host-only subnet from `ifconfig vmnet1` (fallback:
`/Library/Preferences/VMware Fusion/networking`, `VNET_1_HOSTONLY_SUBNET`).
Never assume `172.16.250.0/24`; Fusion randomizes the third octet.

- Host gateway: `.1`; Windows `.10`; Ubuntu `.11` (configurable, collision-tested
  with `ping -c1 -W1` and `arp -an`).
- Guests keep NAT for outbound. Guest firewalls (Windows Firewall / ufw) allow
  TCP 22 only from the vmnet1 subnet, plus container loopback.
- Container publishes sshd on `127.0.0.1:2222` inside the Ubuntu VM only.
- No LAN-wide exposure; no host port forwarding; no router configuration.

### 10.2 Keys and known_hosts

- One managed Ed25519 key (`~/.fiveos/keys/id_ed25519_fiveos`, 0600) used by all
  four aliases; Windows `administrators_authorized_keys` ACL restricts write to
  Administrators + SYSTEM; Ubuntu `authorized_keys` 0600.
- Host keys are recorded during the just-provisioned instance (bounded
  trust-on-first-use), fingerprints stored in the manifest, and subsequent
  runs use `StrictHostKeyChecking yes` with `UserKnownHostsFile
  ~/.fiveos/ssh/known_hosts`. A changed key fails closed with a recovery
  procedure; no global bypass.
- Initial Ubuntu key injection is via autoinstall; Windows key injection is via
  the one-time elevated bootstrap (the key is public and printed for
  verification).

### 10.3 Aliases

```sshconfig
Host fiveos-win-arm64
  HostName <windows_ip>
  User fiveos-arm64
  Port 22
  IdentityFile ~/.fiveos/keys/id_ed25519_fiveos
  IdentitiesOnly yes
  UserKnownHostsFile ~/.fiveos/ssh/known_hosts
  StrictHostKeyChecking yes
  ServerAliveInterval 15

Host fiveos-win-amd64
  HostName <windows_ip>
  User fiveos-amd64
  Port 22
  ... same identity/policy ...

Host fiveos-ubuntu-arm64
  HostName <ubuntu_ip>
  User fiveos
  Port 22
  ... same identity/policy ...

Host fiveos-ubuntu-amd64
  HostName 127.0.0.1
  User fiveos
  Port 2222
  ProxyJump fiveos-ubuntu-arm64
  ... same identity/policy; known_hosts entry [127.0.0.1]:2222 ...
```

Windows command syntax is PowerShell; Ubuntu syntax is Bash. The dispatcher
chooses the architecture from the username; `ssh` itself is unmodified, so
`scp`/`sftp` behavior is tested explicitly before being advertised.

### 10.4 Quoting and transport rules

- Multi-line remote scripts travel on stdin:
  `ssh -T alias -- bash -s < script` for Ubuntu;
  `ssh -T alias -- '& ([ScriptBlock]::Create([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String("<b64>"))))'`
  for PowerShell 7. No user command text is concatenated into a host shell
  template.
- Ad-hoc commands pass as a single argument to `ssh alias -- "$cmd"`.
- Binary-safe transfer: `scp` (SFTP transport) tested through each alias,
  including the ProxyJump container path; fallback `sftp` batch mode; no rsync
  claim unless tested.
- Exit status is propagated by `ssh`; PowerShell errors must yield nonzero:
  the dispatcher returns the child exit code, and scripts use
  `$ErrorActionPreference='Stop'` plus explicit `exit`.
- TTY: `ssh -t` allocates a PTY; without `-t`, no PTY. Both are tested.

---

## 11. Windows guest design

### 11.1 One-time human steps

1. Complete OOBE (supported Microsoft account or supported local-account flow;
   no undocumented bypasses). Record the chosen user name.
2. Open an elevated PowerShell (Terminal (Admin)) once.
3. Download the verified payload from the host's short-lived, host-only HTTP
   server, verify its SHA-256, and run `bootstrap.ps1`. The server binds to the
   vmnet1 address, uses an ephemeral port and a random path token, serves only
   the payload directory, and is closed by the script afterwards. The two
   commands are printed with the real address and hash; no `irm | iex`.
   If the macOS firewall or Local Network privacy blocks the listener (M17/M18),
   the script offers the payload-ISO fallback: build a small read-only ISO,
   attach it to the VM in Fusion, run the same hash-verified script from the
   drive, then eject it. Firewall rules are never disabled globally.

`bootstrap.ps1` performs, idempotently:

- Create `C:\fiveos` tree and ACLs; disable inheritance and grant the two
  managed users + SYSTEM.
- Install OpenSSH Server capability (`OpenSSH.Server~~~~0.0.1.0`), set `sshd`
  to Automatic, start it, and add the firewall rule limited to the vmnet1
  subnet.
- Write `C:\ProgramData\ssh\administrators_authorized_keys` (0600-equivalent
  ACL: Administrators + SYSTEM) with the managed public key.
- Create local users `fiveos-arm64` and `fiveos-amd64` with random passwords,
  add to Administrators, create home directories, grant access to `C:\fiveos`.
- Compile `FiveOSShell.exe`, `FiveOSAdminService.exe`, `FiveOSAdminClient.exe`,
  `FiveOSAudioAgent.exe`, `FiveOSAudioClient.exe`, `FiveOSPe.exe` with the
  in-box .NET Framework `csc.exe` (fallback: `Add-Type`), verify the PE
  machine is ARM64.
- Register `FiveOSAdmin` as a Windows service (SYSTEM, auto-start) with a
  named-pipe ACL limited to the two user SIDs and SYSTEM.
- Register `FiveOSAudioAgent` as a logon task for the interactive user.
- Set HKLM `SOFTWARE\OpenSSH\DefaultShell` to the dispatcher and
  `DefaultShellCommandOption` to `-c` (recorded; scoped to this managed VM).
- Configure hostname, static host-only address, Japanese locale/language pack,
  timezone, and SSH UTF-8 console behavior. System-wide UTF-8 beta is **not**
  enabled.
- Write a completion marker `C:\fiveos\state\bootstrap.json` with versions,
  hashes, and artifacts for host verification.
- Eject/ignore the payload source; no credentials are written to disk except
  the LSA auto-logon secret if the operator opted in.

The elevated step is finite: after it, all provisioning and administration is
noninteractive over SSH.

### 11.2 Architecture dispatch (G05)

Win32-OpenSSH exposes only a machine-wide `DefaultShell`; per-user
`DefaultShell` and reliable `Match`/`ForceCommand` shell switching are not
supported for this use case (verified in Microsoft documentation and the
Win32-OpenSSH issue tracker). The design therefore uses a compiled dispatcher:

- `HKLM\SOFTWARE\OpenSSH\DefaultShell = C:\fiveos\bin\FiveOSShell.exe`.
- sshd launches `FiveOSShell.exe -c "<command>"` for remote commands and with
  no arguments for interactive sessions.
- `FiveOSShell` maps `Environment.UserName`:
  `fiveos-arm64` → `C:\fiveos\tools\pwsh-arm64\pwsh.exe`,
  `fiveos-amd64` → `C:\fiveos\tools\pwsh-amd64\pwsh.exe`.
- It loads the cached environment captured from `VsDevCmd.bat`
  (`-host_arch=arm64 -arch=arm64|x64`), sets `PATH`, `INCLUDE`, `LIB`,
  `LIBPATH`, `FIVEOS_TARGET`, and `CARGO_BUILD_TARGET`, sets console code page
  65001, then spawns PowerShell with inherited stdio and a kill-on-close job.
- Interactive: no arguments → interactive `pwsh -NoLogo`.
- Remote: `-c` argument → `pwsh -NoLogo -NoProfile -Command <argument>`,
  preserving the original string as one argument (no shell re-concatenation),
  and returning the child exit code.
- `scp`/`sftp` use the OpenSSH `sftp-server` subsystem directly and are
  unaffected by the dispatcher; both are tested.

Verification: `[RuntimeInformation]::ProcessArchitecture`, `node -p
process.arch`, `rustc -vV` host/target, and PE machine (`0xAA64` vs `0x8664`)
read by `FiveOSPe` from the actual child executables. Environment variables
alone are never accepted as proof.

### 11.3 Toolchain layout (S11)

```
C:\fiveos\
  bin\      FiveOSShell.exe, FiveOSAdminService.exe, FiveOSAdminClient.exe,
            FiveOSAudioAgent.exe, FiveOSAudioClient.exe, FiveOSPe.exe
  tools\pwsh-arm64\   PowerShell 7.7.0 win-arm64 ZIP
  tools\pwsh-amd64\   PowerShell 7.7.0 win-x64 ZIP
  tools\git-arm64\    Git for Windows 2.56.1 ARM64
  tools\git-amd64\    Git for Windows 2.56.1 x64
  tools\node-arm64\   Node 26.13.1 win-arm64
  tools\node-amd64\   Node 26.13.1 win-x64
  tools\cmake-{arm64,amd64}\  CMake 4.5.0
  tools\ninja-{arm64,amd64}\  Ninja 1.13.2
  rust\               one ARM64 rustup; targets aarch64 + x86_64-pc-windows-msvc
  src\                shared source checkout
  build\{arm64,amd64}\ per-architecture build trees and caches
  state\              bootstrap.json, env caches
  logs\               redacted logs
```

MSVC: Build Tools 2026 via `https://aka.ms/vs/stable/vs_BuildTools.exe`,
Authenticode-verified, components `Microsoft.VisualStudio.Workload.VCTools`,
`Microsoft.VisualStudio.Component.VC.Tools.ARM64`,
`Microsoft.VisualStudio.Component.VC.Tools.x86.x64`,
`Microsoft.VisualStudio.Component.Windows11SDK.26100`; verified with
`vswhere -latest -products * -requires ...`. Native ARM64-hosted tools are used
when present (`Hostarm64`); otherwise the x64-hosted toolset runs under
emulation and the fallback is recorded. ARM64EC is never selected for AMD64
output; PE machine is checked.

Node and PowerShell are per-architecture portable ZIPs, eliminating installer
architecture collisions. Rust uses one rustup with both targets and per-context
`CARGO_TARGET_DIR`. Git is per-architecture. npm prefix, CMake, and Ninja are
per-architecture.

LLVM/`libclang` is required for bindgen, which loads `libclang.dll` in-process.
Both Windows architectures therefore receive a matching DLL. The official LLVM
release MSIs (`LLVM-<version>-woa64.msi` and `LLVM-<version>-win64.msi`) are the
primary source. A pinned SHA-256 is cross-checked against the Sigstore
attestation published beside each MSI; the Authenticode status is recorded
(official LLVM MSIs are `NotSigned`, and any invalid or untrusted status is
fatal). Administrative installs land in `C:\fiveos\tools\llvm-arm64` and
`C:\fiveos\tools\llvm-amd64`. `LIBCLANG_PATH` is written to `env-arm64.env` and
`env-amd64.env`, and `state\toolchain.json` records both DLL paths and the LLVM
version. The VS component `Microsoft.VisualStudio.Component.VC.Llvm.Clang` is a
fallback only when its `libclang.dll` PE machine matches the target
architecture (`0xAA64` or `0x8664`).

The optional native build gate (`./5os-up.sh --build-check`) checks Build
Tools, `libclang`, Rust targets, Ubuntu packages, and host RAM/disk. It is
registered as `buildGate` with `blocksReadiness: false`, and G01-G14 never call
it. The Windows lab alias `192.168.83.12` and the lab routes/firewall/forwarding
prerequisites are documented but are not part of readiness.

### 11.4 Administration (G06)

Direct SSH sessions are filtered (UAC) admin tokens. The design provides a
persistent, restricted, host-key-authenticated mechanism instead of disabling
UAC or prompting:

- `FiveOSAdmin` service runs as SYSTEM, listens only on the local named pipe
  `\\.\pipe\fiveos-admin`, and verifies the connecting process token's user SID
  against the two managed SIDs.
- Protocol: framed JSON request `{v, exe, args[], cwd, env{}, timeout_ms,
  stdin_b64}`; framed stdout/stderr/exit responses. Jobs run in a job object
  with kill-on-close, bounded timeout, and tree termination.
- Client `fiveos-admin -- <exe> <args...>` streams output and returns the
  exit code. Upload scripts with `scp`, run them with
  `fiveos-admin -- pwsh -NoProfile -File C:\fiveos\scripts\<name>.ps1 ...`.
- No network listener, no TCP Docker-style API, no blank-password account.
- Evidence: `fiveos-admin -- whoami /user` resolves to `NT AUTHORITY\SYSTEM`
  and an administrative probe creates/removes a protected marker resource.

Ubuntu requires no broker: passwordless `sudo -n` is configured; the container
user has passwordless sudo; the container itself is reachable only via loopback.

### 11.5 Japanese (G11)

- `Install-Language ja-JP` (LanguagePackManagement, requires network) and a
  display-language choice; `Set-WinUserLanguageList ja-JP`, `Set-Culture ja-JP`,
  `Set-WinSystemLocale ja-JP`, timezone `Tokyo Standard Time`.
- Do not enable "Beta: Use Unicode UTF-8 for worldwide language support"
  silently. Document the distinction between display language, user culture,
  system locale, console code page, and file encoding.
- SSH sessions: dispatcher sets code page 65001 and PowerShell output encoding
  UTF-8; fixtures verify bytes, not appearance.

### 11.6 Audio (G12)

Windows OpenSSH processes run in session 0, which has no interactive audio
endpoint. The design does not claim direct audio from SSH. The VM's Fusion
Sound Card is configured once with **Input Device = BlackHole 2ch** (or a
physical input if the operator attached one) and the intended output device;
the guest sees a normal audio endpoint, and the launcher runs probes in the
interactive session where that endpoint exists.

The design provides the explicitly permitted launcher:

- `FiveOSAudioAgent` runs in the auto-logged-in interactive session (consent
  required; Sysinternals Autologon stores the secret in the LSA store, never in
  manifests/logs). It listens on `\\.\pipe\fiveos-audio` with an ACL for the two
  user SIDs and runs arbitrary specified executables with stdout/stderr/exit
  status, deadlines, and cancellation.
- `fiveos-audio -- <exe> <args...>` is the documented client.
- The generated document states exactly: the developer's SSH process does not
  get direct audio; audio runs through the interactive-session launcher.
- If no user is logged in, the gate fails with a specific diagnosis; it does not
  report success.
- Microphone privacy ("Let desktop apps access your microphone") is inspected
  and, if denied, reported as a blocked prerequisite; it is not altered
  silently. TCC/registry bypass is prohibited.

---

## 12. Ubuntu guest design

### 12.1 Autoinstall

`user-data` (Subiquity `autoinstall` v1):

- `locale: ja_JP.UTF-8`, `keyboard.layout: jp`, `timezone: Asia/Tokyo`.
- `identity`: hostname `fiveos-ubuntu`, user `fiveos`, locked or random
  password, SSH public key from the managed key; `ssh.allow-pw: false`.
- `packages`: `open-vm-tools`, `openssh-server`, `curl`, `ca-certificates`,
  `locales`, `fonts-noto-cjk`.
- `late-commands`: write `/etc/sudoers.d/90-fiveos`
  (`fiveos ALL=(ALL) NOPASSWD:ALL`, 0440), enable `open-vm-tools`, set
  `PasswordAuthentication no`, `PermitRootLogin no`, and a marker file.
- Storage: guided default entire disk (single ext4), no encryption by default
  (configurable; encryption would add a boot prompt and break unattended
  restart; the choice is recorded).
- `shutdown: reboot`.

The seed ISO is created with:
`hdiutil makehybrid -iso -joliet -default-volume-name CIDATA -o seed.iso seed/`
(verified to produce a CIDATA volume). If Subiquity does not auto-detect the
NoCloud datasource, the documented one-time GRUB edit is
`autoinstall ds=nocloud;s=/cdrom/`. The installer UI is not automated beyond
this point; the script waits with a bounded deadline and reports the exact
remaining step.

### 12.2 Bootstrap over SSH (S10)

Idempotent `ubuntu/bootstrap.sh`, run via stdin:

- apt update; install build-essential, git, curl, ca-certificates, cmake, ninja,
  pkg-config, locales, fonts-noto-cjk, qemu-user-static, binfmt-support,
  docker.io prerequisites, pipewire, pipewire-pulse, wireplumber,
  pulseaudio-utils, ufw, rsync, xz-utils.
- Docker Engine from `download.docker.com/linux/ubuntu` (the `resolute` suite
  exists) with the official keyring and pinned package versions; fallback to
  Ubuntu `docker.io` 29.1.3 if the repository is unavailable, with the reason
  recorded. No TCP API; daemon listens on the Unix socket only.
- `loginctl enable-linger fiveos`; enable and start `pipewire`,
  `pipewire-pulse`, `wireplumber` user units; verify `pactl info` over SSH.
- `sshd_config.d/60-fiveos.conf`: `PasswordAuthentication no`,
  `PermitRootLogin no`, `SetEnv PULSE_SERVER=unix:/run/user/1000/pulse/native`
  and `SetEnv XDG_RUNTIME_DIR=/run/user/1000`.
- ufw: default deny incoming; allow 22 from the vmnet1 subnet only.
- Static address on the host-only interface (interface name discovered with
  `ip -o link`; netplan file written, `netplan try`/`apply`, SSH re-verified).
- Node 26.13.1 official linux-arm64 tarball (SHA-256 from SHASUMS256.txt) into
  `/opt/fiveos/tools/node`; rustup 1.29.3 official `aarch64-unknown-linux-gnu`
  binary (SHA-256 verified), stable toolchain + rustfmt + clippy into
  `/opt/fiveos/tools/rust`; Git from apt; CMake/Ninja from apt.
- Japanese locale generated (`locale-gen ja_JP.UTF-8`, `update-locale`), not
  merely exported.

### 12.3 binfmt persistence (G05, §9.5)

`qemu-user-static` provides the binfmt registrations consumed by
`systemd-binfmt.service` at boot. The bootstrap verifies
`/proc/sys/fs/binfmt_misc/qemu-x86_64` is `enabled` with the `F` flag after a
guest reboot. If the package does not register it, the script registers the
entry explicitly and creates a persistent `/etc/binfmt.d/qemu-x86_64.conf`,
then re-verifies. `docker run --platform linux/amd64` without registration is
never assumed to work.

### 12.4 Persistent container (S12)

- `docker pull --platform linux/amd64 ubuntu:26.04`, record the image digest.
- Build `fiveos-amd64-dev:1` from the delivered Dockerfile (no `--rm`):
  `ubuntu:26.04` (amd64), packages build-essential, git, curl, ca-certificates,
  cmake, ninja-build, pkg-config, locales, fonts-noto-cjk, openssh-server,
  sudo, pulseaudio-utils, libasound2-plugins, libasound2-dev, nodejs deps.
  User `fiveos` uid/gid 1000, passwordless sudo, SSH key, sshd on 22,
  `PULSE_SERVER` exported by the container environment.
- Run once, never destroyed by up/down:
  `docker run -d --name fiveos-amd64-dev --restart unless-stopped
   -p 127.0.0.1:2222:22 -v fiveos-amd64-home:/home/fiveos
   -v /run/user/1000/pulse:/run/user/1000/pulse
   fiveos-amd64-dev:1`.
- The writable layer is preserved: no `--rm`, no recreate on startup, no
  volume-only substitute (PER-004/005/006).
- Container sshd host keys are generated once and persist in the container
  filesystem; known_hosts records the fingerprint.
- Audio: the Pulse socket is shared, not `/dev/snd`; the whole VM filesystem is
  not mounted; the container is not privileged.

### 12.5 Administration (G06)

`fiveos` has `sudo -n` in the VM and in the container; the container SSH user is
`fiveos` (uid 1000) with NOPASSWD sudo. Root SSH is disabled. The container's
privilege is confined to itself plus the Pulse socket; no host or VM filesystem
is mounted writable.

### 12.6 Toolchain and Japanese

Per-architecture: `dpkg --print-architecture` (`arm64` vs `amd64`), ELF class
and machine, `node -p process.arch`, `rustc -vV` host, and compiler output
inspection. Japanese: locale generated and present in SSH and container
sessions (`locale` output includes `ja_JP.UTF-8`), fonts installed, timezone
Asia/Tokyo, `LANG`/`LC_ALL` set via `/etc/environment` and
`/etc/profile.d/90-fiveos.sh` (login and non-login paths tested).

---

## 13. macOS host target

The host is a first-class target, not an assumption:

- Probes build and run with the installed clang, rustc/cargo, node/npm, git,
  cmake, ninja.
- Host tools are detected; nothing is replaced without consent. Existing Node
  26.5.0 is recorded as-is; the latest stable version (26.13.1) is recorded as
  available, not silently installed.
- Unicode fixtures run natively with the same byte-level assertions.
- Audio: CoreAudio probe. Output exists; no physical input exists on this Mac
  Studio. With BlackHole 2ch installed (consent + reboot), the host probe can
  enumerate the virtual input, inject a known WAV into BlackHole's output, and
  capture it from BlackHole's input, proving the host path and providing the
  signal source for guest tests. The report labels it **virtual loopback**, not
  a physical microphone.
- The host is never shut down, never globally reconfigured, and never granted
  new security exceptions.

---

## 14. Audio design and probes

### 14.1 Virtual input device (BlackHole 2ch)

The Mac Studio has output but no input. A host-retained virtual cable closes the
infrastructure gap without a physical microphone:

- Install `blackhole-2ch` 0.7.1 from the official Homebrew cask
  (`brew install --cask blackhole-2ch`; signed pkg, admin action) only after
  explicit consent. The cask requires a host reboot; the script records
  `awaiting_user`, instructs the reboot, and resumes in a later invocation. It
  never reboots the host itself.
- Optional `switchaudio-osx` 1.2.2 is used only for diagnostics and explicit
  default-device changes; the normal path does not change host defaults.
- In each VM: Settings → Removable Devices → Sound Card → Connect Sound Card →
  **Input Device = BlackHole 2ch**, separate Output Device = the intended host
  output. This is a per-VM selection, so macOS's global default input/output
  remain untouched. The selection is recorded in the manifest and verified by
  guest-side enumeration.
- macOS still requires microphone/TCC permission for Fusion and for the process
  opening the input. BlackHole does not bypass TCC. A denied permission is a
  blocked prerequisite with a specific diagnosis. The first approval must be
  performed from a GUI-launched process (System Settings → Privacy & Security →
  Microphone); a headless/SSH-launched probe that has never been approved fails
  with "input permission not granted" rather than hanging.
- Host injection: the Rust probe selects the `BlackHole 2ch` **output** by name
  and plays a deterministic 48 kHz mono tone/WAV (1 kHz, low amplitude, bounded
  seconds). The guest probe captures its Fusion virtual input concurrently. The
  host probe then captures BlackHole's **input** to prove the loopback itself.
- Known limitation: this validates CoreAudio/Fusion/WASAPI/ALSA-Pulse transport,
  stream open/close, format/frames/statistics, and full duplex. It does not
  validate physical microphone acoustics, gain, noise, device-specific drivers,
  or VoIP quality. Those remain separate and are labeled accordingly.

### 14.2 Model

Host physical devices stay retained by macOS. Fusion virtual sound routes guest
audio to the host. USB passthrough is not used. The probe is a Rust binary
(`probes/audio`) using `cpal` (WASAPI on Windows, ALSA→Pulse on Linux,
CoreAudio on macOS) with subcommands:

```
fiveos-audio-probe devices --json
fiveos-audio-probe capture --seconds N --json
fiveos-audio-probe play    --seconds N --json
fiveos-audio-probe duplex  --seconds N --json
```

Each command reports endpoint identifiers, sample format, channels, sample rate,
frames, min/max/RMS, and stream errors. Playback is a bounded low-amplitude
signal, announced on stderr, after a first-run human confirmation. No
indefinite recording; temporary captures are deleted unless the operator asked
for artifacts; no private audio is retained by default.

### 14.3 Per-context route

| Context | Route | Expected evidence |
|---|---|---|
| macOS ARM64 | CoreAudio host | BlackHole input/output enumerate; injected tone captured; loopback RMS/format |
| Windows ARM64 | SSH → audio agent → session 1 → WASAPI | agent required; Fusion Input = BlackHole; capture matches injected tone |
| Windows AMD64 | same agent, x64 probe | PE x64 process in session 1; same tone/frames |
| Ubuntu ARM64 | SSH → PipeWire user session | `pactl info`; capture matches injected tone |
| Ubuntu AMD64 | container → Pulse socket → PipeWire | amd64 probe under QEMU, same socket, same tone |

Failure cases are explicit: no input route (BlackHole not installed and no
physical device); permission denied; guest audio service stopped; Fusion sound
card disconnected or wrong Input Device; SSH process outside the interactive
session; missing container socket/client library; PipeWire sample-rate mismatch
with Fusion; concurrent-VM capture only if advertised (it is not).

Ubuntu 26.04 uses PipeWire. Apple Silicon Fusion has a known history of
sample-rate mismatch stutter; the bootstrap reads the guest-visible Fusion
device rate and sets `default.clock.rate`/`allowed-rates` to match (48 kHz
default), re-verifies, and records the result. If stutter persists, the
documented fallback is PulseAudio with `pipewire` masked, recorded as a
compatibility deviation.

G12 is a mandatory gate. With neither BlackHole nor a physical input, the result
is a truthful nonzero/degraded report and no success document. With BlackHole,
the report says "virtual loopback passed; physical microphone not verified"
rather than claiming a working microphone.

---

## 15. Readiness gates and evidence

| Gate | Evidence recorded |
|---|---|
| G01 Host | `sw_vers`, `uname -m`, host probe build/run, tool paths |
| G02 VM identity | `.vmx` path + `uuid.bios` + `guestOS` + ownership |
| G03 VM operation | `vmrun list` contains both; SSH reachable |
| G04 SSH | all four aliases run `true` noninteractively; identities/fingerprints |
| G05 Architecture | PE machine / ELF machine / Mach-O + runtime arch + toolchain arch per target |
| G06 Administration | `sudo -n true`; container `id -u`+sudo; Windows broker SYSTEM proof |
| G07 Tools | version commands and absolute paths per context |
| G08 Rust | build + execute structured program per target; failing test propagates |
| G09 C/C++ | build + execute per target; output architecture inspected |
| G10 Node/Git | `node -p process.arch`, npm install; Git Unicode commit/checkout |
| G11 Unicode | byte-level round-trip of Japanese, emoji/non-BMP, combining, spaces, quotes, newlines |
| G12 Audio | devices/capture/playback/duplex through the final paths; BlackHole loopback labeled virtual; physical mic separate |
| G13 Persistence | paths/identities valid; first provisioning down/up sentinel round-trip |
| G14 Documentation | rendered doc validated against live state; no placeholders/secrets |

Routine validation reruns G01, G03-G12 (connectivity, architecture, effective
privilege, tools, build/execute smoke, Unicode, audio accessibility) and skips
the long persistence round-trip unless first provisioning or explicitly asked.
Quick mode is labeled and never prints a full-readiness claim.

---

## 16. Startup document contract (stdout API)

On exit 0, stdout is a single self-contained English Markdown document rendered
from `manifest.json`, `readiness.json`, and live probe results. Progress goes to
stderr. Sections, in order (all required by §13.2):

1. Readiness, installation ID, timestamp/timezone, last verification.
2. Topology: five contexts, two VMs, one persistent container.
3. Exact SSH commands for the four targets; local macOS convention.
4. SSH identity/known_hosts paths, auth model, network boundary, admin authority.
5. Default shell, process architecture, compiler target, working directory,
   startup semantics per alias.
6. OS versions, kernel/userland distinction, Fusion version, tools and versions.
7. Source sync paths; tested transfer method per context.
8. Rust/C/C++/Node/Git/test examples per target.
9. Quoting examples (PowerShell/Bash), Unicode examples, exit-status behavior.
10. Package-install commands per context, including noninteractive forms.
11. Architecture selection for package managers/installers/libraries.
12. Upgrade procedure and installed-vs-latest distinction.
13. Audio routing, selected endpoints, permissions, launcher, examples.
14. Persistent locations, shared layers, container-recreation warning, caches.
15. Start/stop/status/logs/repair/resume guidance without destructive reset.
16. Known limitations, especially AMD64 userland vs kernel/hardware and VoIP scope.
17. Machine-actionable command table and local report paths.

Renderers assert: no `WINDOWS_VM_IP`, `<username>`, `your-container-name`, or
other placeholders in core commands; every printed alias was executed; every
version came from a live command; no secret pattern appears.

`readiness.json` (schema 1) and the Markdown are written to temp files in the
same directory, `fsync`ed where available, then renamed atomically. On failure,
no success document is printed; a clearly marked NOT READY diagnostic may be
written to stderr and to `state/`.

---

## 17. Shutdown design (`5os-down.sh`)

Sequence:

1. Acquire the same lifecycle lock; verify installation ID and manifest.
2. Discover actual state: `vmrun list`, `.vmx` identity, Docker container
   inspect, SSH reachability. Handle partial states.
3. Detect active managed work: run markers written by probes; guest processes
   matching managed build/test paths (`pgrep -f /opt/fiveos`, cargo/ninja under
   managed dirs); container `docker top`; audio agent streams.
   - Interactive: warn and require confirmation.
   - Noninteractive without `--graceful-stop`: exit 8, change nothing.
4. Drain: stop managed test processes and audio streams with grace;
   `docker stop --time 30 fiveos-amd64-dev` (container kept).
5. Guest shutdown: `vmrun -T fusion stop <vmx> soft`; if guest-tools shutdown is
   unavailable, SSH `sudo systemctl poweroff` / `shutdown /s /t 0`; bounded 300 s.
6. Wait for `vmrun list` to omit both managed paths; record final state.
7. Preserve everything: no VM deletion, no container removal, no volume/key/
   disk/snapshot changes, no host shutdown, no killing unrelated Fusion or
   Docker resources.
8. Exit 0 when both are off; exit 8 with a truthful partial report otherwise.
   Never hard-power-off implicitly. Repeated down is idempotent.
9. Guest-side restart durability is provisioned by S10/S11: sshd auto-start,
   Docker enabled, binfmt service enabled, container `unless-stopped`, audio
   units enabled, Windows services automatic, auto-logon opt-in.

---

## 18. Security model

| Area | Decision |
|---|---|
| Host privilege | No host sudo in normal operation; Homebrew installs are user-scope; VM networking is Fusion's |
| Guest privilege | Ubuntu passwordless sudo; container passwordless sudo (self-scoped); Windows SYSTEM broker restricted by pipe ACL + token SID check |
| Network | host-only management + NAT; guest firewall restricted to vmnet1; container sshd bound to VM loopback; no public exposure |
| SSH | dedicated key, IdentitiesOnly, strict host-key checking, bounded TOFU, fail closed on change |
| Secrets | no passwords/tokens/keys in manifest, docs, or logs; redaction filter; `security` Keychain for any optional operator secret; no `vmrun -gp` |
| Downloads | HTTPS + SHA-256; GitHub asset digest; Authenticode for VS bootstrapper; official Ubuntu checksum/signature; no `curl \| sh` for privileged execution |
| Files | managed dirs 0700, keys 0600, atomic writes, protected temp dirs, symlink/path validation for privileged targets |
| Containers | no `--privileged`, no host FS mount, no Docker TCP API, only the Pulse socket |
| Logs | redacted commands, no private audio, no credentials |

---

## 19. Failure, timeout, and recovery matrix

| Condition | Behavior |
|---|---|
| No Fusion | S01 awaiting_user with exact portal/download/install steps; exit 3 or 4 |
| Unsupported Fusion/macOS | actionable exit 4; no download replacement |
| No Windows ISO | awaiting_user; `FIVEOS_WINDOWS_ISO` accepted |
| Ubuntu download/checksum failure | delete partial, bounded retry, exit 4; state resumable |
| SSH host key changed | fail closed; recovery instructions (verify, then remove one known_hosts entry) |
| Locked concurrent run | exit 7 |
| Interrupted stage | state `interrupted`; rerun verifies and resumes |
| Guest reboot mid-provision | reconnect with backoff; verify stage evidence |
| Package manager failure | capture logs, stop, exit 5; no blind retry |
| SSH unreachable during down | bounded guest-tools fallback; else exit 8, VMs left running |
| Audio device missing/permission denied | specific diagnosis; G12 fails; no success doc |
| No TTY / noninteractive prompt | exit 3 with required action list |
| Secret leaked to log | redaction test fails the build |

---

## 20. Test plan

### 20.1 Executable now (no Fusion required)

- `bash -n` on every script and payload `.sh`.
- Unit tests with stubs: argument parsing, exit codes, lock acquire/conflict/
  stale, atomic write, JSON merge, manifest migration, redaction, timeout,
  quote helpers, stage transitions, interrupted resume, report rendering
  (including placeholder/secret assertions), down idempotency and
  non-destructiveness against fake `vmrun`/`docker`.
- Mock integration: fake `vmrun` state machine, fake `ssh` with exit/Unicode/
  binary fixtures, fake `docker` container lifecycle; AT-004/005/008/012/014/015
  logic; concurrent up/down.
- MIP tests with fake predicates: one-step rendering; `r`/`q` handling; poll
  backoff; deadline; denial vs pending; reboot detection; noninteractive exit 3
  with the pending M-ID list; no prompt text on stdout; no credential capture;
  resume at the same M-step after cancel.
- Host probes: build/run Rust, C, C++, Node, Git, Unicode fixtures on macOS
  (audio output only; input absence asserted as a diagnosis).
- Static payload checks: C# sources are scanned for forbidden patterns; the
  PowerShell bootstrap is checked for `-gp`, plaintext secrets, unverified
  execution, and idempotent guards. C#/PowerShell compilation is **not**
  executable here (no .NET Framework, no pwsh); marked not executed.

### 20.2 Requires the target environment (not executable here)

AT-001…AT-015, G01–G14 end-to-end, Windows session/audio broker, Windows
effective admin, Fusion automation, QEMU container audio, persistence
round-trip, Japanese OS integration. `TEST-REPORT.md` will list each as
"not executed — target-machine verification pending", with the exact
procedure and expected evidence.

Mocks never establish Fusion, Windows privilege, audio, or guest compatibility.

---

## 21. Human action checklist (finite, explicit)

1. Create/sign in to a Broadcom account; download Fusion Pro (or provide the
   DMG path); accept the license; authorize macOS permissions; grant Fusion
   microphone access.
2. Provide a Windows 11 ARM64 ISO (Fusion built-in download or Microsoft page)
   and a valid license; complete OOBE in the VM.
3. Run the single elevated Windows bootstrap command (download + hash verify +
   execute), once.
4. Start the Ubuntu installer; confirm autoinstall (or perform the documented
   one-time GRUB autoinstall edit).
5. Audio input: choose one of
   (a) approve `blackhole-2ch` 0.7.1 installation, reboot the host once when
   prompted, then set each VM's Sound Card Input Device to `BlackHole 2ch`
   (recommended for automated infrastructure tests), or
   (b) connect a physical microphone/headset, select it in Fusion, and confirm
   macOS privacy permission. BlackHole does not remove the TCC requirement.
   Physical-microphone acoustics remain unverified in case (a).
6. Approve the grouped host plan (managed dirs/key/SSH include, optional gnupg,
   disk/RAM allocations, static addresses).
7. Opt in or out of Windows auto-logon for audio-session restoration. Declining
   means audio requires a human login after each Windows reboot; the report says
   so.

No steady-state password, UAC, or sudo prompt remains after these steps.

Each item is an M-step in §9.6.4 and is advanced only after its functional
verification predicate passes. The permission-specific steps are M02–M07 (host),
M11–M13 (Windows), and M14 (Ubuntu installer). In particular:

- Fusion's **system extension/kext Allow** (M04) and, only if Fusion 26H1 still
  requires it on Apple Silicon, **Reduced Security** (M05) are separate,
  explicitly scoped steps. The script waits for `vmnet1`/`vmrun`, not for a
  button click, before proceeding.
- **Microphone TCC** for Fusion (M06) and for the probe process (M07) are
  separate grants. The script checks its own `AVCaptureDevice` authorization
  and uses a real guest capture for Fusion; it never edits TCC.db.
- **Windows microphone privacy** (M12) is checked in the ConsentStore registry
  and by a real capture; a denied value is a blocked prerequisite.
- A host reboot for BlackHole or an extension (M09) is never issued by the
  script; it records the boot time, instructs the user, and resumes.

---

## 22. Compatibility decisions and risks

| # | Decision | Source / status |
|---|---|---|
| 1 | Fusion Pro 26H1u1 (build 25689522) is current; host macOS 26 needs ≥25H2 | Broadcom release notes, verified |
| 2 | Ubuntu 26.04 LTS is a supported Fusion guest | Fusion 26H1 release notes |
| 3 | Windows 11 ARM64 supported on Apple Silicon with vTPM + encryption | Broadcom Fusion docs, verified |
| 4 | Ubuntu ARM64 ISO is on `cdimage.ubuntu.com`, not `releases.ubuntu.com` | verified live; SHA-256 recorded |
| 5 | PowerShell 7.7.0 has no MSI; use per-arch ZIPs | GitHub release assets, verified |
| 6 | VS 2026 has no versioned aka.ms; use `aka.ms/vs/stable` | verified redirect + Microsoft docs |
| 7 | Win32-OpenSSH has no per-user DefaultShell; custom dispatcher via HKLM + usernames | Microsoft docs + Win32-OpenSSH issues |
| 8 | SSH session 0 cannot do interactive audio; use a session-1 broker | Microsoft WASAPI/session-0 docs |
| 9 | Node latest stable = 26.13.1 (27.0.0 is prerelease) | nodejs.org dist index |
| 10 | Docker CE publishes `resolute`; `docker.io` 29.1.3 is the fallback | download.docker.com / packages.ubuntu.com |
| 11 | qemu-user-static binfmt is kernel-level and must be verified after reboot | Ubuntu/systemd-binfmt docs |
| 12 | NATIVE ARM64-hosted MSVC → x64 is not documented; fallback to x64-hosted tools under emulation, recorded | Microsoft docs; runtime verification |
| 13 | Host has no physical input; BlackHole 2ch 0.7.1 provides a virtual loopback, and Fusion 26H1 lets each VM pick its Sound Card Input Device | measured `system_profiler`; BlackHole release/cask; Fusion 26H1 sound-card docs |
| 14 | BlackHole cask requires admin and a host reboot; TCC permission remains mandatory; virtual loopback ≠ physical microphone validation | cask caveats; Apple microphone-permission docs |
| 15 | Manual permissions are verified functionally (capture frames, SSH, vmnet1), not by editing/reading TCC.db or trusting a click | design decision; TCC.db is protected on this host |
| 16 | Fusion may require system-extension/kext Allow (M04) and, on Apple Silicon, Reduced Security (M05); M05 is explicit, consented, and refusal is a blocker | Apple Startup Security Utility; VMware system-extension/kext guidance |

Open risks: Fusion UI wording changes; Windows 26H2 OOBE/language-pack changes;
Fusion 26H1 may not offer BlackHole in the Sound Card Input Device list, or may
route it at an unexpected sample rate; PipeWire/Fusion sample-rate stutter;
QEMU-user shared-memory behavior with PipeWire; slow emulated builds; first-run
duration dominated by Windows/VS installation; macOS TCC prompts; BlackHole
installation requires admin and a host reboot.

---

## 23. Implementation sequence (executed)

Strict TDD order per project law. Each step: failing tests first, then
implementation, then refactor. The sequence below was executed; see
`TEST-REPORT.md` for actual results.

1. `lib/common.sh`, `lib/timeout.sh`, `lib/lock.sh`, `lib/state.sh`,
   `lib/cli.sh` + unit tests.
2. `lib/report.sh` renderer + placeholder/secret tests.
3. `lib/preflight.sh` + mocked host facts tests.
4. `lib/sshcfg.sh` + key/config/known_hosts tests.
5. `lib/fusion.sh` + fake-vmrun tests.
6. `lib/prompt.sh` (MIP engine: one-step renderer, poll/backoff, denial and
   timeout, resume) + `lib/windows.sh`, `lib/ubuntu.sh`, `lib/container.sh`,
   `lib/audio.sh` with mock integration tests.
7. Payloads: Windows C# + `bootstrap.ps1`; Ubuntu autoinstall/Dockerfile/
   bootstrap; probes. Static tests; compilation deferred to target.
8. `5os-up.sh` and `5os-down.sh` orchestration + end-to-end mock tests for
   AT-004/005/008/012/014/015.
9. README (compressed telegraphic English), TRACEABILITY.md, TEST-REPORT.md.
10. Host-executed tests: `bash -n`, unit/mock suite, macOS probes; record results
    honestly. Everything requiring Fusion/Windows/Ubuntu remains marked
    "target-machine verification pending".

Definition of Done is not claimed until §19 of the specification is satisfied on
the target hardware. On the current host, with no Fusion and no built-in audio
input, the verified status will be "implemented; target-machine verification
pending". G12
infrastructure becomes reachable only after the consent-gated BlackHole install
and host reboot (or a physical input); physical-microphone verification stays
pending until real hardware is attached.

---

## 24. Status labels to be used in delivery

- Implemented and tested (local/static/unit/mock).
- Implemented; target-machine verification pending.
- Partially implemented (with the exact gap).
- Blocked (with the precise prerequisite).
- Not implemented (with the reason).

No other wording is permitted in `TRACEABILITY.md` or `TEST-REPORT.md`.

---

## 25. Operator execution runbook (ordered, with checkpoints)

This is the exact order a successful first run follows. Every checkpoint is
evidence-based; a failed checkpoint stops the run with the stated exit code and
leaves a resumable state. Every human action is an **M-step** governed by §9.6:
the script shows the exact UI path, polls a functional predicate, and advances
only after the predicate passes.

### Phase A — host (no prompts beyond the grouped approval)

1. `cd docs/fiveos && ./5os-up.sh --plan`
   Expected: state root, VM root, resource estimate, detected Fusion state,
   detected images, detected conflicts, required human actions. Exit 0, no
   changes.
2. `./5os-up.sh`
   - S00–S06 run. If Fusion is absent, the script prints the Broadcom portal
     path, the expected installer name, the verification commands, and waits
     (interactive) or exits 3 (noninteractive).
   - Human: install Fusion, accept license, authorize macOS, grant microphone
     permission, then press Enter after the script's `vmrun -T fusion list`
     probe is asked to re-run.
   - Permission checkpoint (M04/M05): if macOS blocks VMware's system
     extension/kext, the script deep-links the system-extension pane, waits for
     `systemextensionsctl`/`kextstat` plus `vmnet1`, and instructs a reboot if
     required. Only if Fusion still needs a kext on Apple Silicon does M05 ask
     for typed consent to Reduced Security; refusal stops as blocked.
   - Checkpoint: Fusion version/build recorded; `vmrun` and `vmcli` execute;
     `vmnet1` exists.
3. Human: supply `FIVEOS_WINDOWS_ISO` or let Fusion download Windows 11 ARM64.
   The Ubuntu ISO is downloaded and verified automatically (SHA-256; GPG if
   `gnupg` was approved).
   - Checkpoint: both images present; Ubuntu hash matches the official
     `SHA256SUMS`; Windows hash recorded with provenance.
   - Audio input decision: if no physical input exists and
     `FIVEOS_ENABLE_BLACKHOLE=1`, the script prints the consent plan, installs
     `blackhole-2ch` only after approval, records `awaiting_user`, and exits 3.
     Human reboots the host; the next invocation verifies `BlackHole 2ch` in
     the device list and prints the exact per-VM Sound Card Input Device step.
     The script never reboots the host and never changes global audio defaults.

### Phase B — guest creation

4. Script prints the exact Windows VM wizard checklist and waits.
   Human: create the VM, install Windows 11 ARM64, install VMware Tools,
   complete OOBE.
   - Checkpoint: the VM path and `uuid.bios` match the manifest; the VM is
     running; the host-only address responds.
5. Script starts the one-time payload HTTP server, prints two elevated
   PowerShell commands (download + hash verify + execute), and waits.
   Human: run them once in the Windows VM.
   - Checkpoint: `ssh fiveos-win-arm64 '...'` and
     `ssh fiveos-win-amd64 '...'` succeed; the dispatcher reports ARM64 vs
     AMD64 process architecture; the admin broker runs as SYSTEM.
6. Script prints the Ubuntu VM wizard checklist and the CIDATA seed path.
   Human: create the VM with installer ISO + seed ISO, boot, let autoinstall
   run (or apply the documented GRUB edit if the datasource is not detected).
   - Checkpoint: `ssh fiveos-ubuntu-arm64 true` succeeds; locale is ja_JP.UTF-8;
     static address is applied and re-verified.

### Phase C — toolchains and container

7. Script provisions Ubuntu packages, Docker, binfmt, Node, Rust, locale, audio
   user services; then pulls/builds/runs the persistent AMD64 container.
   - Checkpoint: `/proc/sys/fs/binfmt_misc/qemu-x86_64` enabled with `F`;
     `docker inspect fiveos-amd64-dev` is running with `unless-stopped`;
     `ssh fiveos-ubuntu-amd64 true` succeeds; `dpkg --print-architecture`
     returns `amd64`.
8. Script provisions Windows tools through the admin broker: PowerShell ZIPs,
   Git, Node, Rust, VS Build Tools, CMake, Ninja, Japanese support.
   - Checkpoint: `cl` exists for both architectures; `libclang.dll` exists
     under both `llvm-<arch>` roots and `LIBCLANG_PATH` is set in both env
     files; `rustc -vV` host is `aarch64-pc-windows-msvc`; targets installed;
     `node -p process.arch` differs correctly between aliases; PE machines
     differ.
9. Script configures audio routes and runs the probes.
   - Permission steps: M06 (Fusion microphone TCC), M07 (probe process TCC),
     M12 (Windows microphone privacy), M15 (per-VM Sound Card Input Device).
     Each polls a functional predicate; a denied TCC/ConsentStore value stops as
     blocked and is never rewritten.
   - Checkpoint: each VM's Sound Card Input Device is BlackHole (or a physical
     mic); device enumeration and stream opens; host injects a known tone into
     BlackHole and each guest captures it; playback/duplex outcomes recorded.
     Results are labeled "virtual loopback"; physical-microphone acoustics are
     separately unverified. No input route at all is a hard G12 failure, not
     silence.

### Phase D — gates and publication

10. Script runs G01–G14 through the four aliases and the host.
    - Any failed gate: exit 6, structured NOT READY report; no success document.
11. First provisioning only: persistence round-trip.
    - Write sentinels and a harmless package in each remote context.
    - `5os-down.sh --graceful-stop` internally (container stop + guest
      shutdowns, no deletion).
    - Start both VMs and the container again; verify sentinels, packages, SSH,
      binfmt, audio service.
    - Failure: exit 6 with the exact surviving state; never roll back.
12. On full success: ready state published atomically; Markdown to stdout;
    `readiness.json`, `FIVEOS_USAGE.md`, and `manifest.json` saved.
13. Normal rerun: `./5os-up.sh` reuses everything, reruns routine gates, and
    prints a freshly rendered document. `./5os-up.sh --check` prints a
    diagnostic and never the success document.
14. Shutdown: `./5os-down.sh` (interactive) or
    `./5os-down.sh --noninteractive --graceful-stop`. Never removes state.

### Phase E — verification of the design itself before coding

Before implementation begins, confirm:

- [ ] Bash 3.2 feature audit of every planned script construct.
- [ ] Every external URL/asset used by the scripts resolves to the recorded
      digest or is human-supplied (no invented flags/IDs).
- [ ] Windows one-time bootstrap can compile the C# helpers with in-box
      `csc.exe`; if not, the documented `Add-Type` fallback is exercised.
- [ ] The Ubuntu installer actually auto-detects CIDATA; the GRUB fallback is
      documented and tested if not.
- [ ] The QEMU-user Pulse path is proven with `parec`/`pacat` before claiming
      container audio.
- [ ] BlackHole is verified as a Fusion Sound Card Input Device on the actual
      Fusion release before G12 is claimed.
- [ ] The report distinguishes virtual-loopback success from physical-microphone
      verification before any readiness claim.

---

## 26. Sources verified during design

- VMware Fusion 26H1 release notes (Broadcom TechDocs): OS support, Ubuntu 26.04
  guest support, vmrun/vmcli availability, free licensing, macOS 26 host support.
- VMware Fusion vmrun syntax (Broadcom TechDocs): `start/stop/getGuestIPAddress`.
- VMware Fusion Windows 11 on Apple Silicon (Broadcom TechDocs): ARM64 ISO,
  vTPM, encryption.
- Microsoft Windows 11 Arm64 download page: official ISO acquisition.
- Microsoft Win32-OpenSSH configuration: registry `DefaultShell`,
  `administrators_authorized_keys`, session behavior.
- Microsoft VS Build Tools component IDs and `vs/stable` bootstrapper; vswhere.
- PowerShell GitHub releases: 7.7.0 ZIP assets and digests.
- Git for Windows releases: 2.56.1 ARM64 assets.
- Node.js dist index and SHASUMS256: 26.13.1 and per-arch assets.
- rustup release channel: 1.29.3 and per-target binaries.
- Ubuntu cdimage 26.04.1: ARM64 ISO, SHA256SUMS, signature.
- Docker CE apt repository: `resolute` suite; Ubuntu `docker.io` 29.1.3.
- Microsoft WASAPI/session-0 and community analysis of SSH audio isolation.
- systemd-binfmt/qemu-user-static persistence documentation.
- BlackHole 2ch v0.7.1 (Existential Audio) and its official Homebrew cask
  `blackhole-2ch` (signed pkg, reboot caveat).
- VMware Fusion 26H1 "Connect the Sound Card": per-VM Output Device and Input
  Device selection.
- Apple microphone/audio-input permission guidance (TCC applies to virtual
  input devices as well).
- Apple "Change security settings on the startup disk of a Mac with Apple
  silicon" (Startup Security Utility, Reduced Security, kext management).
- Apple "System extensions and macOS" (System Settings → General → Login Items
  & Extensions → System Extensions) and the blocked-software Allow flow.
- Broadcom/VMware guidance on approving VMware's blocked system software and on
  verifying VMware kexts (`systemextensionsctl`, `kmutil`/`kextstat`, `vmnet1`).

URLs are resolved at run time where they are session-bound or version-drifting;
no mutable download URL is hard-coded as a permanent fact.

## Agent integration and gate classes

`gates.json` is the single machine-readable owner of the manual-step text,
class, verification name, timeout, fallbacks, and safety notes. The MIP and the
agent both read it; neither duplicates the other's copy.

A gate class is a policy declaration, not a label:

- `auto` may be executed by `--auto-step` when the action is idempotent and
  needs no consent.
- `consent`, `gui`, `portal`, `oobe`, `reboot`, `hardware`, and `external` are
  human gates. The agent may prepare the pane, the command, or the file, but
  only the human completes the step.

`--gate-check` runs the same predicate as the MIP and never mutates state.
`--pending`, `--resume`, and `--plan --json` are read-only. The Human Gate
Protocol around these primitives is: render one English card, wait for a human
message, verify with `--gate-check`, re-instruct on failure, and resume only on
exit 0. A denial is a blocker; it is never retried as if it were pending.
