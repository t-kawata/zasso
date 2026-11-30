---
type: "Page"
title: "Migration with an injected connection"
description: "Each adapter declares one of two legal migration modes:"
sources: 
  - resource: "sources/seaorm-okf-revision.md"
    id: "seaorm-okf-revision-r5"
    title: "R5 Migration contract"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "4889c456563fe362a1d6b22cbd998ed72ce69dcd1d2dc25ed7d6a7a2522e4cd0"
x-requires: [pages/seaorm-guide/connection-lifecycle-ownership]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "95-108"
x-topic: "seaorm-guide"
---
## Migration with an injected connection

Each adapter declares one of two legal migration modes:

1. The caller migrates before injection.
2. The adapter exposes `migrate(connection)`.

Before its first operation, the adapter verifies the schema version and the migration checksum. The rule covers injected and internally opened connections alike.

- Missing schema, stale version, or checksum mismatch is refused. The adapter never repairs silently.
- Migration is a schema change. It is never domain-operation atomicity.
- Per-engine migrations are immutable snapshots.
- Shared code uses the portable subset: the intersection of SQLite, PostgreSQL, and MySQL.
- Application paths use ORM and query APIs only. Raw SQL is prohibited.

