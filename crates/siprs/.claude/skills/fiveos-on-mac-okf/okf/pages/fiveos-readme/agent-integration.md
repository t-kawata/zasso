---
type: "Page"
title: "Agent integration"
description: "An agent can drive provisioning without parsing terminal prose:"
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-30"
    title: "Agent integration"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "6e51d5e2f9ed1ac898a101a644b87fc0d814a713a495f0660044a1911ba02f69"
x-requires: [pages/fiveos-readme/files]
x-source-span: "716-734"
x-topic: "fiveos-readme"
---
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
