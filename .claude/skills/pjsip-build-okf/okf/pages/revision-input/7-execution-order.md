---
type: "Page"
title: "7. Execution order"
description: "1. Restore or verify the `pjsip-build-okf` baseline."
sources: 
  - resource: "sources/revision-input.md"
    id: "revision-input-7-execution-order"
    title: "7. Execution order"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "2c5faeada972163a93a2c3f1c7c3f6ca254627fb931ab64888256e98fec90a7d"
x-requires: [pages/pjsip-build-guide/preamble]
x-source-alias: "sources/revision-input.md"
x-source-span: "607-615"
x-topic: "revision-input"
---
## 7. Execution order

1. Restore or verify the `pjsip-build-okf` baseline.
2. Update the guide source with the ARM64 lanes.
3. Rebuild the OKF bundle via the installed skill's safe update path.
4. Verify dev and installed.
5. Record the lane matrix and source hashes.
6. Use the guide to execute the Linux ARM64 and Windows ARM64 lanes; record evidence outside the guide.

