---
type: "Page"
title: "Capability boundary"
description: "SeaORM's entity-first `sync` compares registered entities with the live schema, creates missing tables, columns, keys, and indexes, and is idempotent. It generally does not drop tables, columns,..."
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-3"
    title: "Capability boundary"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "254a1f210ee863d9b77a134bc22a964c459c52230c0b1ea3a1a0fe70c86ebc14"
x-requires: [pages/seaorm-guide/purpose-and-hard-constraints]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "22-36"
x-topic: "seaorm-guide"
---
## Capability boundary

SeaORM's entity-first `sync` compares registered entities with the live schema, creates missing tables, columns, keys, and indexes, and is idempotent. It generally does not drop tables, columns, or foreign keys; dropping an index is the documented exception.[^6]

Consequently, **arbitrary schema evolution cannot be implemented by entity definitions alone**. Additive changes, supported renames, indexes, unique keys, and some foreign-key additions fit the entity-first mechanism. Dropping columns/tables, changing existing column types, reshaping primary keys, data-dependent transformations, and some SQLite foreign-key alterations require an explicit SeaQuery migration, a table-rebuild procedure, or an application-level data migration. SeaORM 2.0 additionally warns when a live column type diverges from the entity rather than automatically changing the type.[^7][^6]

This yields two valid policies:

| Policy | Mechanism | Properties |
|---|---|---|
| Strict entity-only | Immutable entity snapshots plus `SchemaBuilder::apply`/`sync` | No handwritten DDL; supports only the non-destructive entity-first evolution set; irreversible/destructive changes are prohibited. |
| Practical no-SQL | Entity snapshots for normal changes; SeaQuery DDL builders and SeaORM data APIs for exceptional changes | Still contains no SQL strings; supports broader migrations, but exceptional DDL is not inferred solely from structs. |

For the stated requirements, use **strict entity-only by default** and explicitly fail design review when a requested change falls outside its supported set. Do not silently claim that `sync` performs destructive convergence.

[^seaorm-guide-3]

[^seaorm-guide-3]: Capability boundary — sources/seaorm-guide.md, lines 22-36.

