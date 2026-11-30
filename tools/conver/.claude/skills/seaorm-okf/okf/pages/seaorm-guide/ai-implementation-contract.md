---
type: "Page"
title: "AI implementation contract"
description: "An AI generating code from this document must follow this decision procedure:"
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-18"
    title: "AI implementation contract"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "b6b43a79297e5c549143b47006b8a7c9afb0d1a52364a331d22b0370f795923a"
x-requires: [pages/seaorm-guide/testing-matrix]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "861-898"
x-topic: "seaorm-guide"
---
## AI implementation contract

An AI generating code from this document must follow this decision procedure:

1. **Classify the request.** Determine whether it changes schema, data, query behavior, or transaction behavior.
2. **Check the portable subset.** Reject backend-only types, methods, functions, and returning clauses.
3. **Modify dense entities.** Keep scalar columns and relation pseudo-fields distinct; preserve `ActiveModelBehavior`.
4. **Create an immutable snapshot.** Copy the complete prior snapshot, make the intended entity changes, and never edit older snapshots.
5. **Choose migration mode.** Initial schema uses `apply`; additive/rename/index evolution uses `sync`; unsupported destructive evolution requires explicit approval for the practical no-SQL policy.
6. **Avoid raw SQL.** Do not generate SQL literals even inside a migration.
7. **Use generic connections.** Repository functions accept `&C where C: ConnectionTrait`.
8. **Make ordering and conflict behavior explicit.** Never depend on engine defaults.
9. **Return typed errors.** Preserve `DbErr`; normalize constraint categories only at a boundary.
10. **Add three-backend tests.** A change is incomplete until identical semantic assertions pass on SQLite, MySQL, and PostgreSQL.

### Forbidden API and feature checklist

```text
raw_sql!
Statement::from_string
Statement::from_sql_and_values
execute_unprepared
execute_raw
DatabaseBackend branching in shared repositories
eq_any
postgres-array
postgres-vector
with-ipnetwork
PostgreSQL native enum/type DDL
exec_with_returning* in shared code
unsigned entity integers
implicit result order
production startup sync against mutable live entities
old migrations importing current application entities
```

`build(DbBackend::...)` and `to_string()` are permitted only in tests/debugging to inspect generated statements; SeaORM documents these methods for obtaining backend-specific SQL representations, but execution code should remain builder-based.[^28]

[^seaorm-guide-18]

[^seaorm-guide-18]: AI implementation contract — sources/seaorm-guide.md, lines 861-898.

