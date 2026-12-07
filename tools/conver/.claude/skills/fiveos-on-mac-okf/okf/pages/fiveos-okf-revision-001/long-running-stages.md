---
type: "Page"
title: "Long-Running Stages"
description: "A provisioning stage may exceed a single agent step. The stage runner accepts a step budget and writes an atomic progress record containing stage, step, elapsed seconds, last line, and update time. Bu"
sources: 
  - resource: "sources/fiveos-okf-revision-001.md"
    id: "fiveos-okf-revision-001-long-running-stages"
    title: "Long-Running Stages"
generated: 
  by: "build-okf-skill"
  at: "2026-12-07"
verified: 
  - by: "machine"
    at: "2026-12-07"
status: "stable"
stale_after: "2027-12-07"
x-content-sha256: "a7a297e8429bdd7493ff750b53e479f74296c6abe10d8baa2a6f2cc97d20c91d"
x-requires: [pages/fiveos-okf-revision-001/private-network-address-model]
x-source-alias: "sources/fiveos-okf-revision-001.md"
x-source-span: "772-775"
x-topic: "fiveos-okf-revision-001"
---
## Long-Running Stages

A provisioning stage may exceed a single agent step. The stage runner accepts a step budget and writes an atomic progress record containing stage, step, elapsed seconds, last line, and update time. Budget exhaustion returns a wait action with the progress record. The agent resumes the same stage on the next step. A silent multi-minute block is a defect.

