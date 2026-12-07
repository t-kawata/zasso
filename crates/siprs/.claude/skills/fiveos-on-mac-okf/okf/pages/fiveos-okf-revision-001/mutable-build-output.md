---
type: "Page"
title: "Mutable Build Output"
description: "The probe build directory is derived output. Its object files carry content-hash names and change on every rebuild. The asset manifest records the build root as mutable. Verification ignores files und"
sources: 
  - resource: "sources/fiveos-okf-revision-001.md"
    id: "fiveos-okf-revision-001-mutable-build-output"
    title: "Mutable Build Output"
generated: 
  by: "build-okf-skill"
  at: "2026-12-07"
verified: 
  - by: "machine"
    at: "2026-12-07"
status: "stable"
stale_after: "2027-12-07"
x-content-sha256: "50b53bcaaf4dac1b4589e704c4de091421d7b56d96643ac335af0b7943a2a62d"
x-requires: [pages/fiveos-okf-revision-001/long-running-stages]
x-source-alias: "sources/fiveos-okf-revision-001.md"
x-source-span: "776-779"
x-topic: "fiveos-okf-revision-001"
---
## Mutable Build Output

The probe build directory is derived output. Its object files carry content-hash names and change on every rebuild. The asset manifest records the build root as mutable. Verification ignores files under mutable roots, ignores missing mutable files, and still enforces size, hash, and mode for every immutable entry. A rebuild must not fail the boot gate.

