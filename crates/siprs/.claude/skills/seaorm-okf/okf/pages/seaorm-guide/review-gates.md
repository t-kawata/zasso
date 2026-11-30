---
type: "Page"
title: "Review gates"
description: "Before accepting generated persistence code, verify:"
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-20"
    title: "Review gates"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "1939d680d36e540d40cb59b83f0c20345dfbde2904f002613035555e958a2012"
x-requires: [pages/seaorm-guide/minimal-end-to-end-skeleton]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "938-961"
x-topic: "seaorm-guide"
---
## Review gates

Before accepting generated persistence code, verify:

- All SeaORM-family versions are pinned and aligned.
- All three SQLx drivers and exactly one Tokio runtime/TLS mode are enabled.
- Every table has an explicit name and primary key.
- No unsigned integer appears in an entity.
- Every FK has matching Rust types and nullability.
- Every one-to-one FK is unique.
- Every many-to-many relation has a junction entity.
- Explicit entity registration includes the complete schema.
- Migrations reference immutable snapshots only.
- Initial migration uses `apply`; later supported changes use `sync`.
- No code assumes that `sync` drops columns/tables or changes types.
- No shared code uses returning APIs or backend-only operations.
- Every multirow read with observable order has an explicit order.
- Every exactly-one update/delete checks the result.
- The same migration and behavior tests pass on all three backends.

The central invariant is simple: **Rust entities define the portable logical schema; immutable entity snapshots define migration history; SeaORM builders define all database operations; three-backend tests define “same behavior.”**

---

[^seaorm-guide-20]

[^seaorm-guide-20]: Review gates — sources/seaorm-guide.md, lines 938-961.

