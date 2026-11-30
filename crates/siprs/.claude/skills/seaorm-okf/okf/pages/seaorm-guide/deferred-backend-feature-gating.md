---
type: "Page"
title: "Deferred backend feature gating"
description: "- A deferred backend is a manifest entry only."
sources: 
  - resource: "sources/seaorm-okf-revision.md"
    id: "seaorm-okf-revision-r1"
    title: "R1 Mandatory package matrix"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "12b0e62a720315dd6c9df4727c9a8ef2db3699d3da128631ab0633b57a9a8d56"
x-requires: [pages/seaorm-guide/backend-status-required-deferred]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "21-40"
x-topic: "seaorm-guide"
---
## Deferred backend feature gating

- A deferred backend is a manifest entry only.
- It has no implementation tickets, no default build, and no product dependency.
- If it is built later, it is feature-gated.
- Flipping the status to required is a ticket, not an architecture change.

