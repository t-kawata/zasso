---
type: "Page"
title: "Engine mismatch refusal"
description: "- An engine-specific adapter validates the injected connection variant at construction."
sources: 
  - resource: "sources/seaorm-okf-revision.md"
    id: "seaorm-okf-revision-r4"
    title: "R4 Adapter construction and injection"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "2279a01f4298483529932e2f75c351a5503a4f9fa02b2bd3949778ade1630af4"
x-requires: [pages/seaorm-guide/connection-injection]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "75-93"
x-topic: "seaorm-guide"
---
## Engine mismatch refusal

- An engine-specific adapter validates the injected connection variant at construction.
- A variant mismatch fails closed at construction time.
- A schema mismatch is refused at the same boundary.
- Construction refusal precedes any port operation.

