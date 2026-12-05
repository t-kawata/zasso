---
type: "Page"
title: "Persistence"
description: "Persistence is a property of the design, not of the shutdown mode."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-17"
    title: "Persistence"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "a9260a041ee88bc90288a0980576273c0bac41ff04f1ac671b8cedd79c53cf6d"
x-requires: [pages/fiveos-readme/network-and-ports]
x-source-span: "421-431"
x-topic: "fiveos-readme"
---
## Persistence

Persistence is a property of the design, not of the shutdown mode.

- VM disks, guest homes, repos, packages, SSH keys, aliases, container
  writable layer, and container host keys survive up/down.
- Container `fiveos-amd64-dev`: no `--rm`, no auto-recreate, `unless-stopped`.
- `5os-down.sh` stops; never removes. No hard power-off, no snapshot restore,
  no host shutdown, no unrelated Fusion/container action.
- First full provisioning runs a down/up sentinel round-trip (`G13`).
- Destructive repair/recreation is separate and explicitly confirmed.
