---
type: "Reference"
title: "TRACEABILITY.md"
description: "Execution asset shipped with the FiveOS bundle: TRACEABILITY.md."
sources: 
  - resource: "TRACEABILITY.md"
    id: "exec-asset-traceability-md"
    title: "TRACEABILITY.md"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-kind: "text"
x-asset-path: "TRACEABILITY.md"
x-asset-sha256: "dd7ae9fef6b1b7178db907ad185ed76ef115fc8d1dac54e21cf1fa01d36a79be"
x-content-sha256: "d7d559cd8e3f883de89827273815de7087e179889976d2a5b405ef03b0e80929"
x-requires: [pages/fiveos-readme/verification]
x-source-span: "1-210"
x-topic: "assets"
---
## TRACEABILITY.md

Execution asset shipped with the FiveOS bundle: TRACEABILITY.md.

- role: Reference
- governing concept: [Verification](../fiveos-readme/verification.md) (pages/fiveos-readme/verification)
- asset hash: `dd7ae9fef6b1b7178db907ad185ed76ef115fc8d1dac54e21cf1fa01d36a79be`
- source span: lines 1-210

```markdown
# FiveOS — Requirements to Implementation Traceability

Status vocabulary (only these labels are used):

- **IT** — implemented and tested locally (unit/static/mock).
- **IP** — implemented; target-machine verification pending.
- **PI** — partially implemented; gap stated.
- **BL** — blocked by an unmet prerequisite; prerequisite stated.
- **NI** — not implemented; reason stated.

Local evidence: `tests/run-tests.sh` (133 tests, PASS), `payload/target-check.sh`
(macOS, PASS), `cargo build --release` for `probes/audio` (PASS), and the
noninteractive `5os-up.sh` M01 smoke test (exit 3, stdout empty), and a
completed live run on 2026-11-20 (`readiness.json.overall=ready`, G01–G14).

## 1. Artifacts (ART)

| ID | Implementation | Verification | Status |
|---|---|---|---|
| ART-001 | `5os-up.sh`, `5os-down.sh` (executable) | syntax + behavioural tests | IT |
| ART-002 | `lib/*`, `payload/*`, `probes/*`; scripts resolve `PROJECT_DIR` relative to themselves | static payload tests; path resolution in tests | IT |
| ART-003 | managed root `~/.fiveos`; versioned `manifest.json` | state tests; migration test | IT |
| ART-004 | `lib/cli.sh` help/usage in English | CLI tests | IT |
| ART-005 | `state/readiness.json` + `manifest.json` | report tests | IT |
| ART-006 | `tests/` + `TEST-REPORT.md` + target procedure | this document; test report | IT |
| ART-007 | no key/credential/ISO committed; key generated at runtime | payload static tests; `git status` inspection | IT |

## 2. Topology and scope

| Requirement | Implementation | Status |
|---|---|---|
| Five contexts, one Windows VM, one Ubuntu VM, one persistent AMD64 container | `lib/stages.sh` S06–S12; `DESIGN.md` §5 | IT (live) |
| `macos-arm64` native | host toolchain + `payload/target-check.sh` | IT (local) |
| `windows-arm64` | `FiveOSShell.cs`, `pwsh-arm64` | IT (live) |
| `windows-amd64` | `FiveOSShell.cs`, `pwsh-amd64`, x64 targets | IT (live) |
| `ubuntu-arm64` | `payload/ubuntu/*`, `lib/ubuntu.sh` | IT (live) |
| `ubuntu-amd64` | `payload/ubuntu/Dockerfile`, `lib/container.sh` | IT (live) |
| No extra AMD64 VM / Docker Desktop / cloud runner | architecture; payload static test | IT (design) |
| Host orchestration from Claude Code | four real SSH aliases | IT (live) |

## 3. Persistence (PER)

| ID | Implementation | Verification | Status |
|---|---|---|---|
| PER-001 | VM disks under `~/FiveOS-VMs`; down never deletes | down tests | IT (live) |
| PER-002 | guest homes/packages/keys untouched | down tests; design | IT (logic) |
| PER-003 | container writable layer + named home volume | `container_run_persistent` | IT (live) |
| PER-004 | container is not a home-volume-only substitute | Dockerfile + `-v` home while keeping layer | IT (design/static) |
| PER-005 | named persistent container `fiveos-amd64-dev` | `container_ensure` | IT (live) |
| PER-006 | no `docker run --rm`; static test forbids it | payload static tests | IT |
| PER-007 | up reuses existing container; never recreates | `container_ensure` | IT (logic) |
| PER-008 | down stops only; no `docker rm`/`rm -rf` | down tests + static tests | IT |
| PER-009 | destructive recovery is not part of up/down | design; no such command | IT |
| PER-010 | schema migration keeps backup | state migration test | IT |
| G13 round-trip | `5os-up.sh --persistence-check` | executed on the real guests | IT |

## 4. State, idempotency, interruption

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| Stage state machine | `lib/state.sh`, `lib/stages.sh` | state tests | IT |
| Verify facts on rerun | preflight + stage predicates | unit/mock | IT |
| Safe interruption | traps in `5os-up.sh`; durable state | design; not fault-injected on target | IP |
| Serialized lifecycle | `lib/lock.sh` (shlock, stale reclaim) | lock tests | IT |
| Bounded waits/retries | `lib/timeout.sh` | timeout/retry tests | IT |
| Atomic state/report writes | `atomic_write` | common/report tests | IT |
| Redacted logs | `redact_text` | common tests | IT |

## 5. Guided setup and permissions

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| One-step prompts with reason/action/impact/check | `lib/prompt.sh`, `lib/manual.sh` | 10 MIP tests | IT |
| Functional wait, no Enter approval | `mip_wait` predicate loop | MIP tests | IT |
| Denial vs pending | predicate status 2 | denial test | IT |
| Timeout/resume, noninteractive exit 3 | `mip_wait`, state | timeout/noninteractive tests | IT |
| Fusion acquisition/install | M01/M02 | live install on this host | IT |
| System-software Allow | M04 | live install is functional | IT |
| Reduced Security only with consent | M05 | live install is functional | IT |
| TCC microphone (Fusion/probe) | M06/M07 | M07 completed; host capture returns frames | IT |
| Local Network / firewall | M17/M18 | four aliases work over NAT | IT |
| Windows OOBE/bootstrap/UAC | M10/M11 | completed; broker returns SYSTEM | IT |
| Ubuntu autoinstall | M14 + CIDATA seed | completed unattended | IT |
| No TCC.db edit / UAC disable / SIP bypass | static tests; design | static tests | IT |

## 6. Network and SSH

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| Host-only management + NAT | `preflight_network`; design | parse/selection tests | IT (logic) |
| No LAN-wide SSH | ufw + Windows firewall scoped | static/design | IP |
| Managed key, 0600 | `ssh_key_ensure` | ssh tests | IT |
| Strict known_hosts | `ssh_config_render` | ssh tests | IT |
| Four aliases | `lib/sshcfg.sh` | ssh tests + live execution | IT |
| Windows PowerShell vs Ubuntu Bash | aliases + dispatcher | live target checks | IT |
| Container direct entry | ProxyJump + port 2222 | live amd64 SSH | IT |
| Quoting/stdin/exit status | `quote_sh`, `ssh_run`, encoded commands | unit tests + live execution | IT |
| Tested transfer method | scp through aliases | scp used throughout provisioning | IT |

## 7. Administration

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| Ubuntu passwordless sudo | autoinstall late-command + bootstrap | live `sudo -n` | IT |
| Container administrative access | Dockerfile sudoers + binfmt C flag | live uid 0 | IT |
| Windows effective admin without UAC | `FiveOSAdminService`, SYSTEM pipe, client | live `nt authority\system` | IT |
| Bounded/reversible admin probe | `whoami /user` in G06 | live G06 ok | IT |
| No global UAC disable | design/static | IT |

## 8. Tools and versions

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| Latest stable at first provisioning | Node 26.13.1, rustup stable, Git 2.56.1, CMake 4.5.0, Ninja 1.13.2, VS 2026 | live versions recorded | IT |
| Record exact versions | manifest + report + markers | report tests | IT |
| Rust/C/C++/Node/Git per target | `target-check.sh`, `target-check.ps1` | all five PASS | IT |
| MSVC ARM64 + x64 | `toolchain.ps1` component IDs | both target checks PASS | IT |
| No ARM64EC for AMD64 | PE machine check in target checks | `ARCH=X64` PASS | IT |
| No surprise upgrades | `--upgrade` only | CLI tests | IT |

## 9. Japanese / multibyte

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| Ubuntu locale/fonts/timezone | autoinstall + bootstrap | live ja_JP.UTF-8 | IT |
| Windows language/culture/timezone | `bootstrap.ps1` | live locale/tz | IT |
| No host locale change | design | IT |
| Byte-level Unicode probes | `target-check.sh`, `target-check.ps1`, report §9 | all five PASS | IT |
| Git/Node/compiler Unicode | target checks | all five PASS | IT |
| Normalization documented | design §10; README limitations | IT |

## 10. Audio

| Requirement | Implementation | Verification | Status |
|---|---|---|---|
| Host-retained audio; no USB default | design; Fusion Sound Card | IT (design) |
| BlackHole virtual loopback | M08/M09; `audio_blackhole_functional` | installed; WAV stream yields non-silent capture | IT |
| Per-VM input selection | M15 | completed for both guests | IT |
| Probe: devices/capture/play/duplex/stream | `probes/audio` | all five contexts captured | IT |
| Arbitrary WAV microphone feed | `stream` subcommand; `5os-audio-test.sh` | live 5/5, RMS 0.135–0.187 | IT |
| Windows session-1 launcher | `FiveOSAudioAgent`, `FiveOSClient` | live session-1 capture | IT |
| Ubuntu PipeWire / container socket | bootstrap + Dockerfile | live five-context capture | IT |
| TCC/privacy denial → blocked | M06/M07/M12 | not executed | IP |
| No private audio retained | bounded capture; design | IT (design) |
| VoIP quality out of scope | README/DESIGN | IT |

## 11. Gates (G01–G14)

| Gate | Implementation | Status |
|---|---|---|
| G01 Host | `validate_g01_host`, preflight | IT (local facts) |
| G02 VM identity | `validate_g02_identity` | live G02 ok | IT |
| G03 VM operation | `validate_g03_running` | live G03 ok | IT |
| G04 SSH | `validate_g04_ssh` | live G04 ok | IT |
| G05 Architecture | `validate_g05_architecture` + PE/ELF | live G05 ok | IT |
| G06 Administration | `validate_g06_admin` | live G06 ok | IT |
| G07 Tools | `validate_g07_tools` | live G07 ok | IT |
| G08 Rust | `target-check.sh`/`.ps1` | all five PASS | IT |
| G09 C/C++ | same | all five PASS | IT |
| G10 Node/Git | same | all five PASS | IT |
| G11 Unicode | same | all five PASS | IT |
| G12 Audio | `validate_g12_audio`, probes, WAV feeder | live G12 ok; 5/5 non-silent | IT |
| G13 Persistence | `--persistence-check` | live G13 ok | IT |
| G14 Documentation | `report_render` + validation | live G14 ok | IT |

## 12. Acceptance tests (AT)

| ID | Scenario | Coverage | Status |
|---|---|---|---|
| AT-001 | Fresh Mac, no Fusion | M01 flow; noninteractive smoke exits 3 | IP |
| AT-002 | Fusion present, guests absent | S01–S08 | IP |
| AT-003 | Healthy installation reused | stage fact checks; container reuse | IT (live reruns) |
| AT-004 | Unrelated resources preserved | conflict checks; down tests | IT (logic) |
| AT-005 | Interrupted provisioning resumes | state/MIP resume tests | IT (logic) |
| AT-006 | Offline/bad image | checksum failure path | IT (logic) |
| AT-007 | SSH host key changed | strict known_hosts | IT (config) |
| AT-008 | Concurrent up/down | lock tests | IT |
| AT-009 | Persistence sentinels | `--persistence-check` | IP |
| AT-010 | Ubuntu reboot recovery | design/bootstrap persistence | IT (host restart) |
| AT-011 | Windows reboot recovery | services/task/dispatcher; auto-logon registry | IT (live reboot) |
| AT-012 | Idle down | down tests (fake vmrun) | IT (logic) |
| AT-013 | Down during active work | detection/confirmation logic | IP |
| AT-014 | Down with SSH failure | bounded fallback; exit 8 | IT (logic) |
| AT-015 | Down twice | idempotency test | IT |

## 13. Shutdown, CLI, security, docs

| Requirement | Implementation | Status |
|---|---|---|
| Graceful, scoped, non-destructive down | `5os-down.sh` + tests | IT (logic); IP (real VMs) |
| Exit codes | `lib/cli.sh`, README | IT |
| No host shutdown / no unrelated kills | design + static | IT |
| Pre/Post/Invariant checks | stage predicates, gates | live S00–S15 | IT |
| Least privilege / no secrets | static tests + redaction | IT |
| Generated 17-section document | `lib/report.sh` | IT |
| No placeholders in core commands | `_report_require` + tests | IT |
| Honest limitations | README/DESIGN/TEST-REPORT | IT |

## 14. Known residual gaps

1. Fusion/VM creation, Windows OOBE, Ubuntu autoinstall: human-guided and not
   executed on this host (Fusion absent).
2. C# and PowerShell payloads are not compiled here (no .NET Framework/pwsh);
   static checks only.
3. Audio input is blocked until BlackHole is installed with consent and the host
   is rebooted, or a physical microphone is attached.
4. Fusion 26H1 may require system-software approval or Reduced Security; the
   design branches, but the actual requirement is unverified.
5. Live `scp`/ProxyJump/exit-status/Unicode transport through the four aliases
   is not executed.
```

[^exec-asset-traceability-md]

[^exec-asset-traceability-md]: TRACEABILITY.md — lines 1-210.
