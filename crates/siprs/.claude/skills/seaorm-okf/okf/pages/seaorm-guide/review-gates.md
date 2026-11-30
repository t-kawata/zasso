---
type: "Page"
title: "Review gates"
description: "Before accepting generated persistence code, verify:"
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-20"
    title: "Review gates"
  - resource: "sources/seaorm-okf-revision.md"
    id: "seaorm-okf-revision-r10"
    title: "R10 workspacify-tree gate"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "0e9dd12c233ab817169725fe57b525ce7de905ca96ced0025e11b367e4ee36a0"
x-requires: [pages/seaorm-guide/minimal-end-to-end-skeleton]
x-revision-alias: "sources/seaorm-okf-revision.md"
x-revision-span: "158-194"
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

### Persistence revision: matrix gates

Add these checks before accepting persistence code:

- All five manifest entries exist with exact backend suffixes.
- The backend status is `required` or `deferred`; every deferred entry carries a reason and has no tickets, default build, or product dependency.
- No StorePort signature mentions an engine module, connection type, or transaction type.
- A shared conformance suite exists and is referenced.
- The authority map is present before product integration and assigns one authority per fact.
- `domain_store` and `operational_store` are declared and valid.
- A design-doc domain engine is not forced into the SQL matrix.
- Serverless storage is classified by role and engine model.
- No backend names another backend.

