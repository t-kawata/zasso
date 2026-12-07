---
type: "Page"
title: "Recovery Matrix"
description: "| Condition | Recovery |"
sources: 
  - resource: "sources/fiveos-okf-revision-001.md"
    id: "fiveos-okf-revision-001-recovery-matrix"
    title: "Recovery Matrix"
generated: 
  by: "build-okf-skill"
  at: "2026-12-07"
verified: 
  - by: "machine"
    at: "2026-12-07"
status: "stable"
stale_after: "2027-12-07"
x-content-sha256: "2082222977e2ae8f4d244d751857d239cdf78eb1e1c94d712425b8e2dc438ee9"
x-requires: [pages/fiveos-okf-revision-001/evidence-and-diagnostics]
x-source-alias: "sources/fiveos-okf-revision-001.md"
x-source-span: "784-796"
x-topic: "fiveos-okf-revision-001"
---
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

