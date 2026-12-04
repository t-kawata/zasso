You are the lead implementation engineer responsible for delivering a working, persistent five-target development environment on a single Apple Silicon Mac Studio.

Read the attached “FiveOS Development Environment — Complete Implementation Requirements” in full before implementing anything. Treat it as the normative specification, including its persistence invariants, mandatory readiness gates, SSH contracts, audio requirements, and acceptance tests.

Your task is to IMPLEMENT the deliverables, not to rewrite the specification, offer a high-level design, or produce illustrative snippets.

All scripts, comments, prompts, diagnostics, generated documentation, and implementation reports must be in English. Japanese and other Unicode strings are permitted as test data.

# 1. Required outcome

Deliver:

- `5os-up.sh`
- `5os-down.sh`
- Every supporting helper, template, guest bootstrap payload, container definition, probe, and test required by those scripts.
- A concise implementation README.
- A requirements-to-implementation traceability matrix.
- A test report that distinguishes actual execution results from unverified assumptions.

Provide actual files, not only code blocks or a description of files.

The installation must provide these five development and execution contexts:

1. macOS ARM64 on the host.
2. Windows ARM64 in one VMware Fusion VM.
3. Windows AMD64 application execution in that same Windows VM.
4. Ubuntu 26.04 ARM64 in one VMware Fusion VM.
5. Ubuntu 26.04 AMD64 userland in a persistent container in that same Ubuntu VM.

Claude Code runs on the host Mac. It must be able to control the four remote contexts through standard SSH commands:

    ssh fiveos-win-arm64
    ssh fiveos-win-amd64
    ssh fiveos-ubuntu-arm64
    ssh fiveos-ubuntu-amd64

These must be real, usable interfaces, not merely four aliases pointing to an identical default shell.

# 2. Non-negotiable interpretation of the requirements

## Persistence

These environments are NOT disposable.

“Rebuilding is acceptable after damage” does not authorize recreation during routine startup, upgrades, or shutdown.

Preserve:

- VM disks.
- Guest home directories and configuration.
- Source repositories and development data.
- Additional manually installed software.
- Persistent Ubuntu AMD64 container state, including packages installed outside the home directory.
- SSH identities and managed configuration.

Do not use `docker run --rm` for the persistent development environment.

Do not automatically recreate containers, replace disks, reset guests, restore snapshots, or discard writable layers.

Destructive recovery must be a separate, explicitly approved operation.

## Administrative access

Normal automated work must not stop for guest sudo passwords, UAC interaction, or repeated elevation prompts.

Verify effective administrative authority. Membership in an administrator group is not sufficient proof.

Keep this lightweight. Do not add an enterprise permission framework or recurring confirmation system that defeats unattended development.

At the same time, do not confuse convenient guest administration with permission to expose privileged SSH to the public Internet or weaken the host Mac globally.

## Four SSH execution contracts

Each entry point must select the intended:

- Shell.
- Process architecture.
- Toolchain.
- Runtime architecture.
- Default build target.
- Home and working-directory conventions.

Both interactive sessions and remote command execution must work.

Windows entry points must provide PowerShell. The AMD64 entry must actually select an AMD64 PowerShell/tooling context rather than merely setting an environment variable.

Ubuntu AMD64 must enter the persistent AMD64 development environment directly, without requiring the caller to manually run `docker exec`.

Correctly preserve quoting, stdin, stdout, stderr, exit status, cancellation, Unicode, and commands containing spaces.

Do not claim SCP/SFTP support unless it is tested through the implemented routing mechanism. Provide at least one tested source/artifact transfer method for every target.

## Audio and VoIP

Host-retained audio devices shared through Fusion virtual audio are in scope.

Do not substitute USB passthrough as the default.

Do not assume that audio working in a guest desktop means audio works from an SSH-launched process.

Validate the real remote execution path for:

- Device enumeration.
- Stream opening.
- Capture.
- Playback.
- Full duplex.

If a user-session launcher or audio agent is genuinely necessary, implement it, including lifecycle management, arbitrary test executable launching, output collection, exit status, deadlines, and cancellation.

An audio workaround that only runs a canned demo is insufficient.

Sequential testing across all five contexts is mandatory. Do not silently expand this into a requirement for five simultaneous calls.

## Readiness

A VM being powered on, an SSH port being open, or a package installer returning zero does not establish readiness.

Verify the four final SSH entry points from the host.

Verify actual target-specific build and execution.

Do not print successful startup documentation while mandatory checks are failing or unverified.

A partial diagnostic mode may exist, but it must be unmistakably marked not ready and return a nonzero status.

# 3. Work autonomously, with evidence

Do not ask me to select ordinary implementation details already covered by the specification. Make reasonable, documented engineering decisions.

Ask only when a material user decision is genuinely required, such as:

- A legal/license acceptance.
- A destructive operation.
- A choice that changes the required topology or scope.
- Missing information that cannot safely be discovered or defaulted.

Runtime prompts in `5os-up.sh` must guide unavoidable manual installation and permission steps.

Before depending on platform-specific commands or behavior, verify them against current authoritative documentation and the actual installed software where available.

Research especially:

- Fusion installation and VM-control interfaces.
- ARM64 Windows and Ubuntu guest compatibility.
- ARM64 and AMD64 PowerShell coexistence and SSH dispatch.
- Effective Windows administrative access through the selected SSH design.
- MSVC and Windows SDK installation components.
- Audio behavior in Windows SSH sessions.
- Ubuntu audio-session lifetime and container access.
- QEMU/binfmt registration persistence.
- Graceful shutdown semantics.

Do not invent command-line flags, installer component IDs, download URLs, package names, or capabilities.

Record consequential compatibility decisions and their sources in the implementation documentation.

# 4. Implement a cohesive system

Prefer a small, understandable implementation with explicit ownership and state.

Required engineering properties include:

- A documented shell/runtime baseline suitable for macOS.
- Durable, versioned installation state.
- Idempotent stages.
- Safe interruption recovery.
- Bounded waits and retries.
- Concurrent invocation protection.
- Accurate failure propagation.
- Redacted logs.
- Atomic state/report writes.
- Explicit resource ownership.
- Clear separation between host, Windows, Ubuntu ARM64, and Ubuntu AMD64 operations.

Generated supporting files are allowed and encouraged where they improve correctness.

The two lifecycle scripts must locate and provision their required helpers reliably. Do not leave hidden dependencies on files that are absent from the delivered package.

Do not introduce unnecessary orchestration frameworks or replace the requested scripts with a fundamentally different product.

# 5. Version and locale requirements

On initial provisioning, resolve the latest stable production releases requested by the specification.

For Node.js, “latest” means the latest stable Current release unless a compatibility issue requires an explicitly disclosed alternative.

Record exact installed versions.

Do not perform surprise upgrades on ordinary startup.

Guest environments should support Japanese usage, Japanese paths, and correct Unicode processing. Do not change the host Mac’s language or regional settings without explicit consent.

Keep implementation prose and generated operational documentation in English.

Test Japanese, non-BMP characters, combining characters, spaces, and relevant quoting boundaries. Do not use visual appearance as the only encoding test.

# 6. Startup stdout is an API

On successful completion, `5os-up.sh` must print a self-contained English Markdown operations document for host-side Claude Code.

Send progress, prompts, installer output, and diagnostics to stderr or the controlling terminal.

The Markdown must be generated from actual discovered and verified state, including:

- Exact SSH commands for the four remote contexts.
- Local host operation conventions.
- Administrative access semantics.
- Shell and architecture selection.
- Installed tools and exact versions.
- Source and artifact locations.
- Tested file-transfer methods.
- Build, run, and test examples for every target.
- Commands for installing additional packages.
- Audio routing and any launcher requirements.
- Persistence boundaries.
- Startup, shutdown, status, repair, and troubleshooting.
- Verification results and honest limitations.

Core commands must not contain unresolved placeholders after successful setup.

Save the same Markdown and a structured readiness report locally.

Do not print secrets, private keys, passwords, tokens, or private microphone recordings.

# 7. Shutdown must be genuinely safe

`5os-down.sh` must gracefully stop the managed environment without deleting it.

It must:

- Operate only on identified managed/adopted resources.
- Handle partially running environments.
- Detect and appropriately handle active managed work.
- Stop persistent container workloads cleanly.
- Request normal guest shutdown.
- Wait for verified power-off with deadlines.
- Report incomplete shutdown honestly.
- Preserve all persistent data.

It must not:

- Shut down the host Mac.
- Kill all Fusion processes.
- Stop unrelated VMs or containers.
- Silently force power-off.
- Remove disks, containers, volumes, SSH identities, or development data.

# 8. Required implementation workflow

Proceed in this order:

1. Read the attachment completely and inspect the available workspace and execution environment.
2. Extract the normative requirements into a traceability checklist.
3. Resolve the highest-risk architectural details before building large amounts of dependent code.
4. Create the actual implementation files.
5. Implement tests alongside the corresponding components.
6. Run available static checks, unit tests, and integration tests.
7. Correct failures and audit the finished implementation against every mandatory requirement.
8. Package the deliverables and produce the final implementation/test report.

A short initial plan is acceptable, but do not stop after the plan or wait for approval to begin routine coding.

If the task spans multiple context windows, maintain a durable progress file containing:

- Decisions already made.
- Files implemented.
- Tests run and results.
- Remaining work.
- Known blockers.
- Exact next actions.

Continue working rather than repeatedly replacing implementation with a new plan.

# 9. Testing and evidence standards

At minimum, test:

- Shell syntax and supported runtime behavior.
- State transitions and interrupted provisioning.
- Idempotency.
- Locking.
- Host/guest command quoting.
- SSH dispatch and exit-status propagation.
- Architecture selection.
- Persistent container behavior.
- Non-destructive shutdown.
- Markdown/report generation.
- Secret redaction.
- Failure paths and timeouts.

Where real target hardware is available, run the acceptance tests defined in the attachment.

Where it is not available:

- Still implement the deliverables to the fullest extent possible.
- Run meaningful local/static/unit/mock tests.
- State exactly what those tests establish and what they do not.
- Clearly mark hardware-dependent checks as not executed.
- Include a concrete target-machine validation procedure.
- Do not claim that mocks prove Fusion, Windows privilege, audio, or real guest compatibility.

Never replace an unimplemented mandatory feature with a stub that reports success.

Never suppress a failing validation merely to obtain a green startup result.

If a requirement proves infeasible with the selected mechanism, investigate and implement a compatible alternative. If no compliant alternative can be established, report the precise blocker and affected requirements. Do not silently weaken the specification.

# 10. Final delivery format

Deliver the implementation files and a compact final report containing:

1. What was implemented.
2. How to launch the first setup.
3. The delivered file inventory.
4. Important architectural decisions.
5. Tests actually executed and their results.
6. Tests not executed and why.
7. Any remaining blockers or incomplete requirements.
8. The path/name of the traceability matrix and detailed test report.

The traceability matrix must map every normative requirement and acceptance-test ID to:

- Implementation location.
- Verification method.
- Actual verification status.
- Any limitation or outstanding work.

Use honest status labels such as:

- Implemented and tested.
- Implemented; target-machine verification pending.
- Partially implemented.
- Blocked.
- Not implemented.

Do not describe the whole system as complete unless the attachment’s definition of done has actually been met.

Begin now by reading the attached specification, inspecting the workspace, and implementing the deliverables.
