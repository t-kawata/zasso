---
type: "Page"
title: "Start/stop/repair"
description: "These are the routine lifecycle commands."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-21"
    title: "Start/stop/repair"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "6d0ec034d43d000f7053aa2575b048c6c79b4ac4fa35708cf91335ef18851890"
x-requires: [pages/fiveos-readme/removal-and-reset]
x-source-span: "499-513"
x-topic: "fiveos-readme"
---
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
