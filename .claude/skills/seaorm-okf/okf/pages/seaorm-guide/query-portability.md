---
type: "Page"
title: "Query portability"
description: "SeaORM supports offset pagination, cursor pagination, composite-key cursors, partial models, and relation loading without handwritten SQL.[^23]"
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-12"
    title: "Query portability"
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
x-content-sha256: "df36309971a7571e51aa6645c3158fb6961217dc0fc35d3f38b7873acb1f9c4d"
x-requires: [pages/seaorm-guide/portable-crud]
x-revision-alias: "sources/seaorm-okf-revision.md"
x-revision-span: "95-108"
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "668-695"
x-topic: "seaorm-guide"
---
## Query portability

### Safe shared operations

- `find`, `find_by_id`, generated unique-key finders.
- `filter` with equality, inequality, `is_null`, `is_not_null`, ranges, `is_in`, and simple string predicates.
- Explicit `order_by_asc`/`order_by_desc`.
- `limit`, `offset`, paginator, and cursor APIs.
- Relation-generated joins and `has_related`.
- `DerivePartialModel` for typed projections.
- SeaQuery `Expr::value` for update expressions.
- Transactions through `ConnectionTrait`/`TransactionTrait`.

SeaORM supports offset pagination, cursor pagination, composite-key cursors, partial models, and relation loading without handwritten SQL.[^23]

### Operations requiring rejection or an adapter

- PostgreSQL `eq_any`, arrays, vector search, `inet`, custom enums, JSONB-only operations.
- MySQL full-text or dialect-specific functions.
- SQLite virtual tables, FTS, PRAGMA-driven application logic, or SQLite-only functions.
- Backend-specific locking clauses and isolation configuration.
- Case-insensitive matching whose result depends on backend collation.
- Null ordering assumptions.
- Unordered `first`/`one` selection when multiple rows can match.
- Database-generated timestamps where exact cross-backend representation matters.

Even when SeaQuery can render syntax for several engines, database semantics may differ. The portability contract concerns results and errors, not merely successful SQL generation.

[^seaorm-guide-12]

[^seaorm-guide-12]: Query portability — sources/seaorm-guide.md, lines 668-695.

### Persistence revision: portable subset

Shared code uses the intersection of SQLite, PostgreSQL, and MySQL. It uses no backend-native arrays, enums, operators, unsigned integers, returning-dependent flows, or engine-specific transaction configuration. Engine-specific DDL, PRAGMA, WAL, collation, and driver types stay inside the adapter. Application paths use ORM and query APIs only; raw SQL is prohibited. A fixed-engine product moves its SQLite DDL, PRAGMA, and migration into the adapter.

