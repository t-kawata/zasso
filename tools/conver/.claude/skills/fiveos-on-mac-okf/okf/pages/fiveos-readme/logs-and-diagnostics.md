---
type: "Page"
title: "Logs and diagnostics"
description: "Read-only diagnostics are separate from provisioning."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-13"
    title: "Logs and diagnostics"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "354cc5da09b01c1c529ffb79325631afd6e9cf0c663602a4ac0b6394c37e5daf"
x-requires: [pages/fiveos-readme/state]
x-source-span: "267-281"
x-topic: "fiveos-readme"
---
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
