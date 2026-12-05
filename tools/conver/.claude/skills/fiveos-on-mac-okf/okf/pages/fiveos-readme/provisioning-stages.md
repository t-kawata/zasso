---
type: "Page"
title: "Provisioning stages"
description: "`5os-up.sh` records one state per stage in `~/.fiveos/state/manifest.json`. The stage list is stable and is the vocabulary used by `--plan`, `--verbose`, and the logs."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-9"
    title: "Provisioning stages"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "b1b00b5ef610604e5a60340e35f624d72b5b0dab51b1575033dbca43529ba441"
x-requires: [pages/fiveos-readme/manual-steps-mip]
x-source-span: "182-205"
x-topic: "fiveos-readme"
---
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
