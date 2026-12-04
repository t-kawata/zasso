# FiveOS Development Environment — Complete Implementation Requirements

Document type: Normative implementation and acceptance specification
Language: English
Status: Requirements specification; not an implementation or a claim of tested compatibility
Target host: One Apple Silicon Mac Studio
Deliverables: `5os-up.sh` and `5os-down.sh`, with managed supporting files generated or installed by those scripts

## 1. Purpose and authority

Build and operate a persistent five-target development and execution-test environment on one Mac Studio. Claude Code runs on the macOS host and controls the other environments over SSH. The workload includes Rust, C/C++, Node.js tooling, and VoIP applications requiring actual audio input and output through audio devices retained by the host Mac.

This document incorporates the user's corrections. In particular:

- Guest environments are persistent, not disposable. Rebuilding after damage is acceptable, but routine destruction, replacement, or loss of accumulated state is not.
- Guest administrative access must be frictionless for the host-side development agent. Do not impose interactive elevation prompts during normal automated work.
- Four directly usable SSH entry points are required, one for each Windows/Linux architecture target.
- Startup is successful only after end-to-end reachability and required readiness checks pass. A running VM or an open TCP port is insufficient.
- User-facing scripts, prompts, comments, diagnostics, and generated documentation must be English. Guest operating environments should support Japanese usage and correct multibyte processing.

Use MUST, MUST NOT, SHOULD, and MAY in their normative senses. A SHOULD deviation requires a recorded reason; it cannot silently weaken a MUST. Proposed mechanisms in this document are not assertions that they already work on every Fusion or guest release. The implementation must demonstrate the required behavior through its acceptance tests.

### 1.1 Priority of constraints

1. Preserve existing user data and unrelated host/guest resources.
2. Maintain truthful readiness reporting and explicit failure states.
3. Provide the five required build/execution contexts and four SSH entry points.
4. Provide persistent, noninteractive administrative guest access.
5. Provide the Japanese/multibyte and host-shared audio capabilities.
6. Optimize convenience and performance without weakening the preceding constraints.

No requirement authorizes exposing privileged SSH to untrusted networks, modifying unrelated SSH configuration, erasing disks, bypassing OS license terms, or disabling host security protections globally.

## 2. Required artifacts

| ID | Requirement |
|---|---|
| ART-001 | Deliver executable `5os-up.sh` and `5os-down.sh`. |
| ART-002 | The two scripts must contain or reliably provision all project-specific helpers, templates, guest bootstrap payloads, container definitions, probes, and documentation renderers needed for the workflow. They must not depend on unpublished manual setup instructions. |
| ART-003 | Supporting files must be versioned and owned by a clearly identified managed installation directory. |
| ART-004 | Provide usage/help and the selected command-line contract in English. |
| ART-005 | Provide a machine-readable state manifest and readiness report in addition to the human-readable startup document. |
| ART-006 | Provide implementation tests and a documented end-to-end acceptance procedure. |
| ART-007 | Deliver no credentials, private keys, licensed OS images, or personal VM disks in the script distribution. |

A single self-contained script per lifecycle action is preferred. Generated supporting files are allowed; requiring the user to find and assemble undocumented files is not.

## 3. Required topology and scope

### 3.1 Five target contexts

| Target ID | OS / architecture | Execution location | Default development model |
|---|---|---|---|
| `macos-arm64` | macOS / ARM64 | Host Mac Studio | Native host build and execution |
| `windows-arm64` | Windows 11 / ARM64 | One Fusion Windows VM | ARM64 PowerShell and ARM64 development tools |
| `windows-amd64` | Windows / AMD64 (x86-64) application context | The same Windows VM | AMD64 PowerShell and AMD64 development tools; x64 application execution under guest OS translation |
| `ubuntu-arm64` | Ubuntu 26.04 LTS / ARM64 | One Fusion Ubuntu VM | Native guest build and execution |
| `ubuntu-amd64` | Ubuntu 26.04 / AMD64 userland | Persistent container in the same Ubuntu VM | AMD64 userland and tools; transparent user-mode instruction translation |

Exactly one Windows VM and one Ubuntu VM are the intended managed VM topology. Do not create additional AMD64 VMs, a nested Docker Desktop VM, a cloud runner, or a second physical-machine dependency to satisfy a mandatory test.

The AMD64 contexts are application/userland targets. They do not imply AMD64 guest kernels or equivalent AMD64 hardware. Report this distinction clearly without presenting it as a reason to omit the requested userland build and execution tests.

### 3.2 Host orchestration

Claude Code remains on macOS. It must be able to run local host commands and use four SSH entry points without manually choosing a VM window, opening a terminal in a guest, selecting a container, answering an elevation dialog, or copying credentials each time.

First-time OS installation, licensing, permissions, or a necessary interactive audio confirmation may require guided human action. Those exceptions must be explicit and finite, not an undisclosed steady-state dependency.

### 3.3 Out of scope unless explicitly requested later

- AMD64 kernel drivers, kernel modules, or validation of an AMD64 kernel.
- Exact equivalence of timing, CPU instruction coverage, concurrency behavior, or performance to Intel/AMD hardware.
- Exhaustive certification of all VoIP hardware, Bluetooth profiles, or device-specific vendor drivers.
- Public Internet SSH exposure, production multi-tenant isolation, or enterprise identity integration.
- Shutdown of the host Mac.
- Automatic installation or operation of Claude Code itself.
- SIP infrastructure, public telephony service, or paid test accounts as mandatory dependencies.

## 4. Host preflight and resource management

### 4.1 Required preflight checks

`5os-up.sh` MUST inspect and report:

- Host OS version, ARM64 capability, current shell architecture, and whether the script is running through translation.
- Availability and compatibility of the chosen Fusion release and its automation tools.
- RAM, available disk space, VM storage paths, and resource configuration.
- Availability of required host command-line tools and any developer tools needed to build the host probe.
- Internet connectivity to required software sources, proxies, and download/cache state.
- Whether another up/down invocation is in progress.
- Existing state manifests, managed VMs, candidate adoptable VMs, containers, SSH configuration, keys, ports, and network conflicts.

Resource values must be configurable. Do not silently overcommit all host CPU cores or RAM. State the selected allocations and disk-space budget before creating large disks or downloading large images. Base defaults on measured host resources, and label estimates as estimates.

Low resources, incompatible OS/Fusion versions, unavailable required images, unsupported CPU, or corrupt state must yield actionable failures rather than a false successful deployment.

### 4.2 Host changes

Explain and obtain approval for initial host-side package installation, developer tools, SSH configuration changes, privileged networking operations, or macOS permissions. Group predictable approvals into an understandable initial plan where possible.

Do not change the host language, region, login shell, global locale, security settings, default SSH configuration, or unrelated package-manager setup without explicit consent. Guest Japanese configuration does not authorize changing the Mac's existing language preferences.

## 5. Lifecycle state and persistence

### 5.1 Managed installation identity

Assign each installation an installation ID. Store at least:

- Schema version and implementation version.
- Canonical storage/configuration paths.
- Fusion VM identities and exact VM paths, not display names alone.
- Guest instance identities and expected SSH host keys.
- SSH alias mapping, key path references, network addresses/ports, and ownership markers.
- Selected OS releases, image provenance/checksums, package/tool versions, and installation dates.
- Container identity, image digest, volume/mount locations, and translation setup.
- Bootstrap stage completion, validation results, audio approvals, and pending actions.
- Which resources were created versus explicitly adopted.

No plaintext administrative password, authentication token, or private key content may appear in the manifest, public report, or generated AI document. Store necessary bootstrap secrets in a protected mechanism and retire them when possible.

### 5.2 Persistence invariants

| ID | Invariant |
|---|---|
| PER-001 | Windows and Ubuntu VM disks survive every normal up/down cycle. |
| PER-002 | Guest home directories, repositories, tool installations, OS settings, SSH identities, and user-installed packages survive. |
| PER-003 | The Ubuntu AMD64 environment preserves its home, source, configuration, additional packages, and other intended writable state. |
| PER-004 | Do not rely only on a home volume while routinely discarding the container writable root layer and its manually installed packages. |
| PER-005 | Reuse a persistent named container and its state, or implement an equally explicit preservation/migration mechanism that meets PER-003. |
| PER-006 | Do not use automatically removed throwaway containers for the persistent development entry point. Temporary disposable probes are allowed if they contain no user state. |
| PER-007 | Normal startup must not rebuild or replace persistent guest/container state. |
| PER-008 | Normal shutdown must not remove VMs, containers, volumes, images required by the persistent environment, keys, or development data. |
| PER-009 | Reinitialization, replacement, recovery from damage, and destructive migration are separate, explicitly confirmed operations. |
| PER-010 | Schema migrations must preserve state, be resumable, and retain a recoverable prior manifest. |

Backups and snapshots are optional configurable safeguards, not substitutes for persistence. Never silently restore a snapshot or roll back user work.

### 5.3 Idempotency and interruption recovery

Use a durable staged state machine. At minimum distinguish: absent, discovered, awaiting user action, provisioning, configured, starting, validating, ready, degraded/failed, stopping, stopped.

On rerun, verify recorded facts instead of blindly trusting completion flags. Resume incomplete stages safely. Handle cancellation, reboot, lost SSH, failed downloads, installer restarts, interrupted package managers, and host crashes. Keep a repairable partial installation rather than deleting it.

Serialize conflicting lifecycle operations. Use bounded retries and deadlines. A stalled command must not hang forever or loop without diagnosis.

### 5.4 Existing environment behavior

If an already managed environment is healthy, start it and verify it; do not reinstall or upgrade it on every invocation.

If unmanaged candidate VMs exist, offer explicit adoption after validating OS, architecture, ownership, available credentials, and compatibility. Do not adopt by guessing from a display name. Show intended changes before modifying an adopted guest. Declining adoption must not affect that VM.

Use new collision-free managed names and paths when coexistence is required. Never overwrite an unrelated VM or existing SSH alias.

## 6. Interactive initial setup

### 6.1 Interaction contract

The first interactive run must guide a user from no Fusion installation through a usable environment. Every manual step needs:

1. A reason and exact requested action.
2. The relevant official source or local UI location, resolved for the detected software version.
3. An explanation of any download, account, license, cost, storage, permission, or reboot implications.
4. A way to wait, retry, select an existing file, or cancel without losing progress.
5. A verification step that establishes completion.

Prompts must accept safe defaults and display the selected values. Never treat pressing Enter as approval for destructive actions. Never require the user to paste private keys or secrets into a public log.

A noninteractive invocation must not silently hang at a prompt. It should either use validated preseeded choices or exit with a clear list of required interactive steps.

### 6.2 Fusion installation

Detect an installed compatible Fusion first. If absent or incompatible:

- Guide installation from an official authorized source, including any account/download steps.
- Allow selection of a previously downloaded legitimate installer.
- Verify publisher/signature and checksums when officially available.
- Guide first launch, license acceptance, macOS authorization, and required permission prompts.
- Re-discover actual installed app/helper paths after installation.
- Confirm supported VM-control operations before proceeding.

Do not invent a permanently valid download URL, bypass account requirements, automate acceptance of legal terms without consent, or claim installation merely because an application bundle exists.

### 6.3 Windows installation

Use an ARM64 Windows 11 release compatible with the chosen Fusion release. Prefer an official acquisition/install flow. Support a user-provided official ARM64 ISO.

Guide creation of persistent storage, required firmware/security settings, supported virtual devices, installation, guest tools/drivers, account setup, activation/license responsibilities, Japanese configuration, networking, SSH bootstrap, and reboots.

A Windows product license must not be assumed to be included with Fusion. Do not bypass licensing or unsupported setup restrictions. Handle changes in installer/OOBE behavior with verified guided steps rather than brittle undocumented bypasses.

### 6.4 Ubuntu installation

Use an official Ubuntu 26.04 LTS ARM64 image supported by the selected Fusion configuration. A server or desktop image may be selected, but the resulting environment must satisfy Japanese, SSH, and audio-session requirements. A minimal server install without a working audio stack is not completion.

Verify image identity and integrity. Automate installation with a supported reproducible mechanism where feasible, otherwise guide the user. If an unattended seed contains temporary credentials, protect, rotate, and remove it after bootstrap.

## 7. Network and SSH boundary

### 7.1 Intended exposure

Provide host-to-guest connectivity without requiring a fixed external LAN, router configuration, or Internet-facing port forwarding.

Prefer a host-only management path plus a separate outbound-capable guest path, or another verified Fusion topology that achieves equivalent behavior. If NAT or bridged networking is used, demonstrate actual exposure and host reachability rather than assuming their properties.

Bind any host forwarding listener to loopback where possible. Restrict guest firewall rules to the necessary management path. Do not open administrative SSH to the whole LAN by default.

Host-side Claude Code is trusted to administer the managed guests. This is not permission to mount the whole host filesystem writable in a root container or to grant unnecessary host root access.

### 7.2 Identity and authentication

- Use dedicated managed SSH key authentication, protected file permissions, and explicit key selection.
- Maintain expected guest host keys. Do not globally disable host-key checking or silently accept changed keys.
- Initial trust establishment must be bounded to the just-provisioned/adopted instance and be documented.
- A changed identity during normal startup must stop with a clear diagnosis and explicit recovery path.
- Isolate managed SSH configuration in a dedicated file or clearly bounded block without disturbing unrelated entries.
- Standard `ssh ALIAS` must work from the normal host account after provisioning; do not require a hidden shell function or special wrapper command in place of SSH.

### 7.3 Four mandatory entry points

Use these stable default aliases, or allow an explicit conflict-free prefix while printing the exact resulting commands:

```sh
ssh fiveos-win-arm64
ssh fiveos-win-amd64
ssh fiveos-ubuntu-arm64
ssh fiveos-ubuntu-amd64
```

Each alias must support both interactive login and remote command execution. `ssh ALIAS 'command'` must reach the correct architecture context without an additional manual container entry or toolchain-selection step.

Default Windows command syntax is PowerShell. Default Ubuntu command syntax is the documented POSIX-compatible shell or Bash. Explain the difference and provide correctly quoted macOS command examples.

### 7.4 Architecture is a contract, not an alias name

| Alias | Required session behavior |
|---|---|
| `fiveos-win-arm64` | ARM64 PowerShell process and default ARM64 toolchain/runtime selection. |
| `fiveos-win-amd64` | AMD64 PowerShell process running under supported x64 translation, with default AMD64 toolchain/runtime selection. |
| `fiveos-ubuntu-arm64` | ARM64 Ubuntu userland with default ARM64 toolchain/runtime selection. |
| `fiveos-ubuntu-amd64` | AMD64 Ubuntu userland in the persistent container with default AMD64 toolchain/runtime selection. |

Both Windows aliases share the same OS instance and storage unless an explicitly documented target-local directory is used. Both Ubuntu contexts share the same VM kernel. Use distinct target directories/caches where architecture-dependent contents may conflict.

The implementation may use separate SSH services/ports, bounded server-side dispatch, architecture-specific accounts, SSH routing, or another robust mechanism. It must not present four aliases that all enter the same default environment.

For Ubuntu AMD64, either a real container SSH endpoint or a verified SSH-to-container dispatch is acceptable. A dispatch must preserve the complete original command safely, stream input/output correctly, allocate a terminal when requested, and propagate exit status. Do not concatenate untrusted command text into host/guest command templates with broken quoting.

Do not advertise SFTP, SCP, file synchronization, port forwarding, or multiplexing as supported unless tested through that alias. At least one documented, tested way to transfer source and artifacts to/from each context is required. If modern SCP's SFTP transport does not work through a dispatch, provide and test a real alternative instead of hiding the limitation.

### 7.5 Shell and process correctness

Validate:

- Correct handling of spaces, quotes, dollar signs, backslashes, newlines, and Japanese paths/text.
- Binary-safe file transfer through the documented transfer method.
- stdin EOF behavior and stdout/stderr separation.
- Exit status, including a known nonzero exit.
- Cancellation, timeouts, and prevention/detection of orphaned long-running tests.
- Noninteractive operation without a TTY.
- Reasonable behavior with a TTY for an interactive shell.
- Correct HOME/USERPROFILE, working directory, PATH, locale, and target-specific toolchain selection.

PowerShell errors must translate to meaningful SSH exit status. A script that logs an error but exits zero must not pass validation.

## 8. Administrative access

### 8.1 General

After one-time bootstrap, host-side automated work must not require typing passwords, confirming UAC, clicking elevation prompts, or approving sudo for each command.

### 8.2 Ubuntu

Root SSH with dedicated keys and bounded network exposure, or a normal account with passwordless administrative access, is acceptable. If using sudo, `sudo -n` must succeed. If commands default to root, document that fact clearly.

The AMD64 container must permit package installation and administrative container operations without further interaction. Its privilege must not automatically include unnecessary privileged access to the macOS host or Ubuntu VM.

### 8.3 Windows

Administrative group membership is not proof of an elevated usable token. Verify the effective session can perform the required administrative operations noninteractively.

If direct SSH sessions cannot provide this reliably, implement a persistent, restricted, host-key-authenticated administrative execution mechanism and wire the SSH entry points to it. Merely telling Claude Code to open an elevated GUI terminal is not acceptable.

Do not globally disable UAC or other security features without explaining the exact scope and obtaining explicit consent. Prefer a narrowly scoped working design. The requirement is frictionless effective administrative control, not a specific Windows security workaround.

## 9. Development tools and version policy

### 9.1 Latest stable on initial provisioning

At first installation, resolve the latest production/stable releases available through official supported distribution mechanisms. Do not use prerelease, nightly, or an old hard-coded tutorial version. Record resolved versions and immutable identifiers where available.

For Node.js, the user's unqualified latest request means latest stable Current, not automatically LTS. If the latest release is incompatible, report the conflict and obtain explicit consent for an alternative; never silently substitute an older version.

Routine startup must not perform surprise upgrades. Provide an explicit documented upgrade path that preserves data and allows post-upgrade validation. Do not claim the recorded installed version remains the latest indefinitely.

### 9.2 Minimum tool inventory

Each applicable context must expose:

- Git.
- Node.js and its supported npm installation.
- rustup, stable rustc, Cargo, rustfmt, and Clippy where supported.
- A usable C and C++ compiler, linker, build system, and platform headers/runtime.
- CMake, Ninja or an explicitly justified equivalent, and pkg-config where applicable.
- Basic download/archive/certificate tools needed for dependencies.
- SSH support and the documented file-transfer mechanism.
- UTF-8/Japanese-capable terminal and filesystem behavior.

Use official installers/package repositories where possible. Do not blindly pipe mutable remote scripts into a privileged shell. Document provenance, validate authenticity where practical, and separate download from privileged execution.

On the Mac, detect existing tools and ask before adding/replacing them. The host must also be able to build and execute the required macOS probe; guest provisioning alone does not satisfy the fifth target.

### 9.3 Windows requirements

Install a supported MSVC toolchain, Windows SDK, C/C++ runtime dependencies, and components needed for both ARM64 and AMD64 builds. Resolve actual component IDs and compatibility for the selected Visual Studio/Build Tools release rather than assuming IDs from a historical version.

Ensure both architecture sessions select correct Rust host/target configuration, compiler/linker, PowerShell executable, Node.js architecture, native libraries, and PATH. Avoid installer architecture collisions. Side-by-side portable or per-context installations are allowed when necessary.

At minimum validate Rust targets `aarch64-pc-windows-msvc` and `x86_64-pc-windows-msvc` and C/C++ outputs for both architectures. Do not accidentally use ARM64EC when ordinary AMD64 output was requested.

### 9.4 Ubuntu ARM64 requirements

Install the native development toolchain and stable Rust/Node.js/Git. Supply any additional cross-linker/sysroot support used by the selected accelerated cross-build path. A target standard library alone is not sufficient for native-library cross-linking.

### 9.5 Ubuntu AMD64 requirements

Use a persistent Ubuntu 26.04 AMD64 userland. Install its AMD64 development tools and dependencies. Configure and verify user-mode translation for normal container execution, not just BuildKit build steps.

Do not assume `docker run --platform linux/amd64` enables translation on an otherwise unconfigured ARM64 Docker Engine host. Provision the required executable-format handlers and ensure they are restored after guest restart. Verify both direct container execution and SSH-dispatched execution.

Run Docker Engine inside the Ubuntu VM; Docker Desktop and nested virtualization are not needed for this design. Use a reproducible Dockerfile/definition for reconstruction while preserving the actual development container's accumulated state during routine operation.

### 9.6 Shared source and dependencies

Document a canonical source synchronization method that can preserve the same commit across all targets. Keep OS/architecture-specific artifacts and native dependencies separate. Do not share incompatible node_modules, compiler object directories, Cargo target output, or SDK binaries indiscriminately.

Any host bind mounts must be explicit and limited. Default to guest-local filesystems for guest build trees unless a shared mount's semantics and performance are tested.

## 10. Japanese and multibyte requirements

### 10.1 Guest configuration

Configure Japanese language support, Japanese fonts as needed, Japanese regional settings, and a UTF-8-capable development workflow. Guide GUI language-pack installation where required. State the selected locale, encoding, and timezone; default timezone may be Asia/Tokyo but must be shown and configurable.

On Windows, distinguish display language, user culture, system locale for legacy non-Unicode programs, terminal/PowerShell encoding, file encodings, and code pages. Do not imply that one setting fixes them all. The legacy system-wide UTF-8 beta setting must not be enabled silently; make any such choice explicit and compatibility-tested.

On Ubuntu, generate/install the selected Japanese UTF-8 locale and ensure it exists in all relevant SSH and container sessions, including root/admin sessions. Do not merely export a locale that is not installed.

### 10.2 Implementation language versus test data

Prompts, script comments, diagnostics, generated Markdown, and helper documentation must be English. Japanese sample strings, path names, and expected test fixtures are allowed and necessary; they are data rather than a violation of the English implementation requirement.

### 10.3 Mandatory probes

Verify through each execution entry point:

- Japanese, ASCII, emoji/non-BMP, and combining-character strings can pass stdin/stdout and round-trip to files without replacement or mojibake.
- Japanese directory/file names and names containing spaces can be created, opened, transferred, compiled from, and removed.
- UTF-8 source literals survive Rust and C/C++ build/execution, with explicit compiler source/execution encoding where necessary.
- Git preserves file bytes and handles the fixture paths correctly under the documented workflow.
- Node.js can read/write the fixtures correctly.
- Expected Unicode normalization differences are documented rather than incorrectly treated as universal byte equality of filenames.

Compare defined encodings/bytes or defined normalized strings as appropriate. Visual appearance alone is not a sufficient automated test.

## 11. VoIP audio requirements

### 11.1 Required model

Retain physical audio devices on the Mac. Use Fusion virtual sound hardware to route guest input/output through the host audio system. USB passthrough is not the default and must not seize the user's microphone/headset from macOS.

Windows and Ubuntu guests must enumerate working input and output endpoints. Required ARM64 guest drivers and guest audio services must be installed and functioning. Audio endpoints must remain usable by both native ARM64 and translated AMD64 application contexts.

### 11.2 Permissions and host selection

Guide and verify required macOS microphone permissions for Fusion and guest OS application permissions. Explain which host input/output devices are selected and how to change them. Avoid assuming the Mac Studio has a particular built-in microphone; inspect available hardware and request a real input device if needed.

A user denying microphone permission is a blocked audio prerequisite, not a successful full deployment. Do not bypass TCC or modify host privacy databases through unsupported means.

Do not change the user's global default audio devices without consent. Record required choices and diagnose missing/disconnected devices.

### 11.3 Ubuntu audio integration

Install a working selected audio stack and keep it available in the required noninteractive execution context. If a user-session sound server is used, explicitly provision its lifetime, user identity, socket permissions, and restart behavior. Setting an environment variable without a running authorized service is insufficient.

For the AMD64 container, implement one documented route to the guest audio service, for example a narrowly exposed compatible audio-server socket. Provide necessary AMD64 client libraries. Mount only required sockets/devices/configuration with appropriate permissions.

Do not assume a sound-server socket exists merely because `/dev/snd` exists. Do not solve access by exposing the entire VM filesystem or indiscriminately using a privileged container. Validate the selected route under QEMU and through the final SSH alias.

### 11.4 Windows SSH/session integration

Validate actual capture and playback from both final Windows SSH entry points. Device enumeration in an interactive console does not prove availability in an SSH-created process/session.

If session isolation prevents direct operation, provide a persistent audio-capable agent in the proper guest user session, automatically restore that session/agent as required, and expose a documented control API reachable through SSH. Report clearly whether the developer's arbitrary process gets direct audio or must use a session launcher.

A launcher, if necessary, must support running arbitrary specified test executables in the audio-capable context, collecting stdout/stderr/artifacts, obtaining exit status, enforcing deadlines, and cancellation. It cannot be only a canned audio demo.

Do not falsely describe a service/session workaround as a normal elevated interactive PowerShell session. The generated documentation must describe its exact semantics.

### 11.5 Audio acceptance

For every target, run a minimal test using the same OS audio backend intended for development where feasible:

1. Enumerate input/output endpoints and record identifiers.
2. Open the selected input/output streams.
3. Capture a bounded PCM sample and report format, frames, and signal statistics.
4. Play a bounded test signal/sample after warning the user and applying conservative volume policy.
5. Exercise full duplex for a bounded interval and detect stream failures.
6. Confirm the path is functional through the actual SSH/launcher workflow, not only a VM GUI.

Silent PCM must not automatically be classified as a broken microphone. Combine technical stream results with a first-run guided human signal/loopback check. Do not record indefinitely or retain private microphone recordings by default. Clean temporary recordings; retain only non-sensitive diagnostics unless the user explicitly requests artifacts.

Distinguish infrastructure readiness from full VoIP quality certification. Echo cancellation, packet loss behavior, NAT traversal, long-call stability, low-latency tuning, Bluetooth profile switching, and device-specific behavior remain application/product tests, not claims established by a short bootstrap probe.

If concurrent microphone use by both VMs is advertised, test it explicitly. Sequential five-target testing is the minimum mandatory mode; simultaneous five-target calls are not silently assumed.

### 11.6 Readiness and missing hardware

Do not report unqualified full readiness when mandatory audio has not passed. Allow a clearly labelled partial/degraded report for diagnostics, but return nonzero and do not print the normal successful startup document as if all scope requirements passed.

Audio state is mutable. Recheck endpoint presence and stream access on normal startup. A prior manual confirmation may be recorded, but must not conceal a newly missing device, revoked permission, or failed stream open.

## 12. Startup behavior and success gates

### 12.1 Suggested stage order

1. Acquire lock; discover host and managed state.
2. Perform preflight; show plan and resolve required approvals.
3. Install/validate Fusion and host build dependencies.
4. Create or explicitly adopt persistent VMs.
5. Complete guest OS setup and initial bootstrap.
6. Establish private management networking and authenticated SSH.
7. Install Japanese support and development tools.
8. Provision Windows architecture dispatch and persistent Ubuntu AMD64 container/translation.
9. Configure shared host audio and remote execution contexts.
10. Start all required services/containers and wait with deadlines.
11. Run all mandatory probes from the host through actual final entry points.
12. Atomically publish ready state, machine-readable report, and Markdown usage document.

The exact stage graph may differ if dependency ordering is preserved and recovery is safe.

### 12.2 Mandatory gates

| Gate | Required evidence |
|---|---|
| G01 Host | Supported ARM64 host and usable host build tools. |
| G02 VM identity | Correct managed/adopted Windows and Ubuntu VM identities. |
| G03 VM operation | Both VMs running with required guest services. |
| G04 SSH | Four final aliases execute noninteractively with verified identities. |
| G05 Architecture | Effective process, toolchain, runtime, and output binary architectures match each target. |
| G06 Administration | Effective noninteractive guest/container administrative operations pass. |
| G07 Tools | Required tools are executable and their installed versions are recorded. |
| G08 Rust | A minimal Rust binary builds and executes for all five targets. |
| G09 C/C++ | Minimal C and C++ binaries build and execute for all five targets. |
| G10 Node/Git | Node/npm and Git operations succeed in each context. |
| G11 Unicode | Required Japanese/multibyte fixtures round-trip through the real execution paths. |
| G12 Audio | Required endpoint enumeration and bounded capture/playback/full-duplex infrastructure tests pass in all contexts, with necessary guided first-run confirmation. |
| G13 Persistence | Required storage paths/identities and container persistence policy are valid; initial provisioning includes a persistence round-trip test. |
| G14 Documentation | Generated document contains actual verified connection information, versions, commands, limitations, and probe results. |

Do not use one weak architecture signal such as an environment variable or alias name as proof. On Windows query process/native machine architecture through appropriate APIs and validate PE outputs. On Linux validate ELF outputs and userland/tool architecture; document that `uname` may describe the kernel/emulation view rather than independently proving all layers. Node's process architecture and compiler metadata are useful corroborating checks.

Administrative probes must be bounded and reversible: create/remove a dedicated protected test resource rather than altering unrelated services or security policies.

### 12.3 Routine versus full validation

First successful provisioning requires all mandatory gates and a restart/persistence exercise. Normal startup must at least rerun connectivity, architecture, effective privilege, tool availability, build/execute smoke probes, Unicode, and audio accessibility. Longer stress/quality tests may be separate explicitly documented operations.

If a faster check mode is supplied, it must label its reduced coverage and must not print the same full-readiness claim unless all required evidence remains valid under an explicitly justified policy.

## 13. Generated AI-oriented Markdown

### 13.1 Output contract

On successful `5os-up.sh` completion, stdout must contain a self-contained English Markdown document suitable for ingestion by host-side Claude Code. Send progress, prompts, installer noise, and diagnostic logs to stderr or the controlling terminal so they do not corrupt the document.

Save the same document and the detailed JSON readiness report in the managed state directory. Write final files atomically. Do not leak secrets in either output.

On failure, return nonzero, produce a clear stderr summary and structured failed/degraded report, and do not emit a misleading successful document. A diagnostic Markdown document is allowed only if unmistakably marked not ready.

### 13.2 Required document sections

1. Overall readiness, installation ID, timestamp/timezone, and last verification time.
2. Topology: five target contexts, two VMs, one persistent AMD64 Ubuntu development container.
3. Exact copy/paste SSH commands for all four remote targets; local macOS command convention.
4. SSH identity/host-key configuration locations, authentication model, network boundary, and administrative authority.
5. Default shells, process architectures, default compiler targets, working directories, and startup semantics for each alias.
6. Installed OS versions, kernel/userland distinction, Fusion version, tools/SDKs/compilers/runtimes and exact installed versions.
7. Source checkout/synchronization paths and the tested transfer mechanism for each context.
8. Rust, C, C++, Node.js, Git, and test command examples for each target.
9. Correct remote quoting examples for PowerShell and Bash, Unicode examples, and exit-status behavior.
10. Additional package installation commands for Windows, Ubuntu ARM64, and Ubuntu AMD64, including noninteractive administrative forms.
11. Architecture selection for package managers/installers/native libraries; commands must not install an ARM64 dependency into an AMD64 context accidentally.
12. Tool upgrade procedures and differences between installed version and latest available version.
13. Audio routing, guest-visible device semantics, selected endpoints, permissions, any remote session launcher, and capture/playback examples.
14. Persistent state locations, which layers are shared, container recreation warning, caches and artifact boundaries.
15. Starting/stopping/status, logs, repair/resume guidance, and recovery without destructive reset.
16. Known limitations and unverified items, especially AMD64 userland versus actual kernel/hardware and VoIP quality scope.
17. A concise machine-actionable command table and links/paths to the local structured report.

Rendered documentation must use actual resolved aliases, paths, versions, endpoints, and verified commands. Placeholders such as `WINDOWS_VM_IP`, `<username>`, or `your-container-name` are not acceptable for core operations after successful setup.

Example operations must have been tested in the installed environment. Do not advertise a package manager or installer command merely because it is commonly available on other Windows editions/accounts.

## 14. Shutdown requirements

### 14.1 Managed shutdown sequence

`5os-down.sh` must:

1. Lock against conflicting lifecycle operations and read/verify ownership state.
2. Discover the actual state, including partially provisioned/running resources.
3. Detect managed builds/tests/audio agents and other relevant in-flight development work as far as technically possible.
4. Warn about detectable active work and obtain interactive confirmation, or fail safely in noninteractive mode unless an explicit graceful-stop policy was selected.
5. Gracefully terminate/drain managed test processes and audio streams where possible.
6. Stop the persistent AMD64 development container and its managed services with sufficient grace periods.
7. Request normal guest OS shutdown through the verified management mechanism.
8. Wait for Fusion to report both VMs powered off, with a bounded timeout.
9. Record final stopped/partial-failure state and return the appropriate exit status.

Do not require all four SSH aliases to be healthy before attempting a safe shutdown. Provide a bounded guest-tools shutdown fallback when SSH fails, if supported and verified for the selected configuration.

### 14.2 Safety rules

- Never power off the host Mac.
- Never terminate all Fusion processes merely to stop the managed VMs.
- Never shut down unrelated VMs or unrelated Ubuntu containers.
- Never silently use hard power-off, kill a VM process, delete lock files, discard a suspended state, roll back a snapshot, or remove storage.
- A timeout must produce a clear partial-failure report with the VMs still running if necessary.
- Any optional force action must be separately explicit, identify affected resources and data-loss risk, and require fresh approval unless an equally explicit force option was supplied by the user.
- Guest OS shutdown, not suspend, is the default.
- Preserve keys, SSH aliases, installed tools, disks, containers, volumes, and persistent state.
- Repeated down on already stopped managed resources succeeds without damage.

Do not promise perfect detection of all user processes or unsaved GUI documents. Report detection limits and honor OS shutdown inhibitors where available; do not translate inability to detect work into permission to kill it.

### 14.3 Guest restart configuration

Persist/restablish SSH services, architecture routing, Docker, translation handlers, container configuration, and any required audio-session infrastructure across guest reboot. Starting a VM must not require repeating a one-time manual terminal command.

## 15. Command-line and process interface

At minimum support:

```sh
./5os-up.sh
./5os-up.sh --help
./5os-down.sh
./5os-down.sh --help
```

Provide an explicitly documented way to select a state directory/configuration and to run preseeded noninteractive startup/shutdown with no surprise prompts. Optional modes may include status, validate, plan, repair, and explicit upgrade. Do not include an implicit reset in ordinary startup.

Define stable exit statuses, for example:

- 0: all requested mandatory work completed successfully.
- Nonzero distinct statuses: user action/cancellation, prerequisite failure, provisioning failure, validation failure, lock conflict, unsafe/incomplete shutdown.

Choose exact numeric values in the implementation and document them. Signals must trigger cleanup of temporary resources and durable state updates without deleting persistent user data.

## 16. Implementation quality and security hygiene

- Target a documented shell baseline. If macOS's system Bash is unsupported, bootstrap or require a compatible shell explicitly before relying on newer syntax.
- Use strict error handling deliberately; account for pipelines, command substitutions, expected failures, and child-process cleanup.
- Quote paths and arguments; never use unsafe eval for user-provided names, paths, or remote commands.
- Validate privileged target paths and ownership to prevent symlink/path substitution attacks.
- Use protected temporary directories and atomic file replacement.
- Bound all network/SSH/installer waits and retry operations with useful backoff.
- Log stage transitions, commands in a redacted form, errors, and remediation. Never log passwords, tokens, private keys, or captured private audio.
- Separate host administrative privilege from guest administrative privilege. Minimize host sudo usage.
- Pin downloaded container/image/tool identifiers after resolving the desired release; record provenance and verify authenticity as available.
- Redact network/account details appropriately in shareable diagnostics while retaining local actionable state.
- Do not use blanket firewall disablement, global SSH host-key-check bypass, or world-writable audio/SSH sockets as convenience fixes.
- Do not automatically enable unauthenticated Docker TCP APIs.
- Keep process/user-session requirements explicit. Environment variables alone do not prove service availability.

## 17. Required acceptance test suite

### 17.1 Installation and lifecycle tests

| Test ID | Scenario and required outcome |
|---|---|
| AT-001 | Fresh supported Mac with no Fusion: guided setup reaches verified readiness or clearly reports an actual blocking prerequisite; no fake completion. |
| AT-002 | Fusion already installed, guests absent: reuse Fusion and create only the required managed guests. |
| AT-003 | Healthy installation already present: up starts/reuses it without reinstalling or replacing persistent data. |
| AT-004 | Existing unrelated VMs, containers, keys, aliases: preserve them and resolve naming conflicts explicitly. |
| AT-005 | Interrupted at every provisioning stage: rerun resumes safely without duplicate resources or lost state. |
| AT-006 | Offline/failed download/invalid image/signature problem: actionable nonzero failure with resumable state. |
| AT-007 | SSH host identity changes unexpectedly: fail closed and require explicit recovery. |
| AT-008 | Concurrent up/down: locking prevents corruption. |
| AT-009 | Up, create persistence sentinels and install a harmless extra package in each remote context, down, up: all sentinels/packages/configuration remain. |
| AT-010 | Ubuntu reboot: Docker, translation, persistent container, SSH entry, and required audio service recover. |
| AT-011 | Windows reboot: both PowerShell architecture entries and effective administrative access recover. |
| AT-012 | Down while idle: normal guest shutdown, both VMs off, no resource deletion. |
| AT-013 | Down during active tests: documented confirmation/draining behavior, no silent data-loss action. |
| AT-014 | SSH/guest tools failure during down: bounded fallback or truthful incomplete-shutdown report; no implicit hard power-off. |
| AT-015 | Down twice: safe idempotent result. |

### 17.2 Per-target execution tests

For all five target contexts:

- Build and execute a Rust program printing structured target and Unicode data.
- Build and execute C and C++ equivalents with required platform libraries.
- Run a small Rust test suite, including a deliberately failing test to verify failure propagation.
- Check Node.js runtime architecture and npm usability.
- Initialize a temporary Git repository and verify Unicode file content/path behavior.
- Confirm executable architecture through binary inspection, not just a label.
- Verify runtime file creation, subprocess execution, network loopback, stdin/stdout/stderr, timeout, and exit status.
- Run the required bounded audio infrastructure probes through the actual automation path.

For the four remote contexts additionally verify no credential/elevation prompt, target-specific environment selection, administrative operations, and the documented source/artifact transfer method.

### 17.3 SSH command fixtures

Include fixture commands containing:

- Spaces in paths and arguments.
- Single/double quotes and literal shell metacharacters.
- Backslashes, Unicode paths, and multiline data.
- A command that succeeds with no stdout.
- A command writing stderr and returning a specific nonzero code.
- A command consuming stdin until EOF.
- A long-running command canceled by the orchestrator.

The tests must detect command injection or argument corruption at each host/SSH/PowerShell/container boundary.

### 17.4 Audio failure cases

Exercise at least:

- No physical input device.
- Microphone permission denied/revoked.
- Guest audio service stopped.
- Audio endpoint disconnected or host default changed.
- SSH process lacking session access.
- AMD64 container missing sound-server access/client libraries.
- Two VMs requesting audio concurrently if that capability is advertised.

Each case must yield a specific diagnosis and not a false full-readiness result.

### 17.5 Report and documentation tests

Capture stdout and parse it as the intended Markdown artifact without installer noise. Validate all four printed SSH commands against the running installation. Validate package/tool paths and sample build commands. Confirm no secrets or private audio appear. Verify the JSON report agrees with the Markdown and process exit status.

## 18. Compatibility research required before implementation is declared complete

The implementation team must resolve and record these details for the exact selected versions:

1. Supported Fusion/macOS/ARM64 Windows/Ubuntu 26.04 combinations and actual automation capabilities.
2. Current legitimate Fusion and Windows image acquisition steps, including non-automatable account/license/UI actions.
3. ARM64 and AMD64 PowerShell availability and robust SSH architecture dispatch.
4. Actual effective Windows administrative token behavior in final SSH sessions.
5. Current MSVC/SDK component selection and native-library architecture support.
6. Side-by-side Rust, Node.js, Git, and other architecture-sensitive tool installation behavior.
7. Windows capture/playback availability from SSH versus a user-session launcher.
8. Ubuntu audio service lifetime, permissions, and AMD64 container integration.
9. Persistent translation registration after reboot and its behavior for `docker run`, not only image building.
10. Guest shutdown behavior and timeout/fallback semantics.
11. Japanese Windows/Ubuntu installation/locale behavior and Unicode transport across all shell boundaries.
12. Whether concurrent host/Windows/Ubuntu capture works on the actual selected hardware and configuration, if advertised.

A missing answer cannot be filled with an optimistic comment, guessed command, or unverified success flag. Document an explicit blocker or implement and test a working alternative consistent with the required topology and user experience.

## 19. Definition of done

The implementation is complete only when:

- Both lifecycle scripts and every required helper are delivered.
- Fresh setup and existing-environment startup behavior have passed acceptance testing on the target class of hardware.
- The five build/execution contexts and four direct SSH entry points work as specified.
- Noninteractive effective administration and correct architecture selection are proven.
- Guest/container state and additional installed software survive normal shutdown/startup.
- Japanese/multibyte tests and required VoIP audio infrastructure tests pass through the final remote execution paths.
- The startup document is generated from measured state after successful validation.
- Normal shutdown is safe, bounded, scoped, and non-destructive.
- Remaining product/hardware limitations are accurately described, with no implication that AMD64 translation equals AMD64 hardware validation.

Until then, label the deliverable as incomplete, experimental, or blocked according to the actual evidence. Do not substitute this specification, syntax-only script checks, or a plausible design for proof of a working environment.

## 20. Requirement-to-user-intent checklist

- [ ] One Apple Silicon Mac Studio; Claude Code on the host.
- [ ] Five target contexts, with only one Windows VM and one Ubuntu VM.
- [ ] Guided first setup beginning with Fusion installation.
- [ ] Existing environments reused; resumable/idempotent provisioning.
- [ ] Four direct SSH entry commands, including target-correct PowerShell sessions.
- [ ] Lightweight, noninteractive administrative guest access.
- [ ] Persistent disks, container state, additional packages, and development data.
- [ ] Rust/Rustup, Node.js, Git, C/C++ prerequisites and AMD64 execution support.
- [ ] Latest stable releases resolved at initial installation; actual versions recorded.
- [ ] Japanese guest configuration and verified multibyte handling.
- [ ] Host-retained audio devices routed through Fusion; VoIP infrastructure in scope.
- [ ] Verified remote audio accessibility, with an explicit launcher only if required.
- [ ] All mandatory paths checked before successful startup output.
- [ ] Detailed English AI-oriented Markdown on stdout with exact usable commands.
- [ ] Safe graceful shutdown without deleting user state or stopping the Mac.
- [ ] English scripts, prompts, diagnostics, comments, and documentation.
