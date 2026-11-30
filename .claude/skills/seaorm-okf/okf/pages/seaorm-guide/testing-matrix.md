---
type: "Page"
title: "Testing matrix"
description: "A portability claim is valid only after running the same black-box suite against all three engines."
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-17"
    title: "Testing matrix"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "2b940ab544989ea440b32308ae3626c6f21248d2497a073c35eecdec8d5ba7ce"
x-requires: [pages/seaorm-guide/hooks-and-validation]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "805-860"
x-topic: "seaorm-guide"
---
## Testing matrix

A portability claim is valid only after running the same black-box suite against all three engines.

### Required environments

- SQLite file database using the minimum supported SQLite version.
- MySQL using the minimum supported server version and chosen default charset/collation.
- PostgreSQL using the minimum supported server version.

### Required migration tests

1. Fresh database: apply all migrations.
2. Idempotence: rerun `Migrator::up`; no schema or data change.
3. Upgrade: restore each supported old schema snapshot, then migrate to latest.
4. Interruption: terminate after each non-atomic migration phase and verify safe recovery.
5. Drift: compare live schema with registered latest entities and fail on unexpected differences.
6. Constraints: primary, unique, composite unique, nullable, and foreign-key behavior.
7. SQLite foreign keys: explicitly prove enforcement; never infer it from successful relation queries.
8. Column rename: verify data preservation on every backend.

### Required behavior tests

- Insert and generated key retrieval through `ActiveModel::insert`.
- Empty and non-empty bulk insert.
- Unique conflict classification.
- Portable upsert/no-op behavior.
- Partial update preserves untouched columns.
- Delete affected-row checks and referential behavior.
- Null predicates and optional foreign keys.
- Stable ordering and pagination at ties.
- One-to-one, one-to-many, and many-to-many loading.
- Transaction commit, rollback, and nested savepoint behavior.
- Epoch timestamp round trips and boundary values.
- JSON round trips without backend-specific predicates.
- Unicode strings under the configured collation policy.

### CI outline

```yaml
strategy:
  matrix:
    backend: [sqlite, mysql, postgres]

steps:
  - checkout
  - install-rust
  - start-selected-database
  - run: cargo test --all-features --test portable
    env:
      TEST_BACKEND: ${{ matrix.backend }}
      DATABASE_URL: ${{ secrets-or-service-url }}
```

Do not use `--all-features` if it activates backend-specific model features in the persistence crate; instead define an explicit `portable-ci` feature set. The important invariant is that the same repository API and assertions execute for all three URLs.

[^seaorm-guide-17]

[^seaorm-guide-17]: Testing matrix — sources/seaorm-guide.md, lines 805-860.

