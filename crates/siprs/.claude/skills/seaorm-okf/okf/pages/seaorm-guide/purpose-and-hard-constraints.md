---
type: "Page"
title: "Purpose and hard constraints"
description: "This guide defines a conservative SeaORM 2.x profile for one Rust codebase that behaves consistently on SQLite, MySQL, and PostgreSQL. It intentionally excludes handwritten SQL: application..."
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-2"
    title: "Purpose and hard constraints"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "dedef31c316b818c50b35666ef2e2857aa525e0017416a6f74910a2011129976"
x-requires: [pages/seaorm-guide/preamble]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "3-21"
x-topic: "seaorm-guide"
---
## Purpose and hard constraints

This guide defines a conservative SeaORM 2.x profile for one Rust codebase that behaves consistently on SQLite, MySQL, and PostgreSQL. It intentionally excludes handwritten SQL: application queries use SeaORM/SeaQuery APIs, and schema creation/evolution starts from Rust entity structures. SeaORM 2.0 is stable, and the current published crate line is 2.0.x; pin all SeaORM-family crates to the same exact version in a real project to prevent accidental behavior drift.[^1][^2]

The portable subset is not the union of all three backends; it is their intersection. Backend-native arrays, PostgreSQL enums and operators, unsigned SQL integers, `RETURNING`-dependent workflows, and backend-specific transaction configuration must not appear in shared code.[^3][^4][^5]

### Non-negotiable rules for code generators

1. Use dense entities: `#[sea_orm::model]` plus `DeriveEntityModel`.
2. Treat entity modules as the logical schema source of truth.
3. Use `SchemaBuilder` through an explicit, versioned migrator; do not run unrestricted schema synchronization on every production startup.
4. Never call `raw_sql!`, `Statement::from_string`, `execute_unprepared`, `execute_raw`, or inject SQL fragments.
5. Use only signed integer identifiers (`i32` or `i64`) in shared entities.
6. Use portable query-builder operations only; reject PostgreSQL-only, MySQL-only, and SQLite-only operators or types.
7. Do not depend on `exec_with_returning*` for cross-backend behavior.
8. Put every schema version used by a migration in an immutable snapshot module. Never import mutable live application entities into an old migration.
9. Run the same integration test suite against all three databases.
10. Make result ordering explicit whenever order matters.

[^seaorm-guide-2]

[^seaorm-guide-2]: Purpose and hard constraints — sources/seaorm-guide.md, lines 3-21.

