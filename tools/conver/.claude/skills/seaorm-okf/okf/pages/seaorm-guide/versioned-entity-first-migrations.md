---
type: "Page"
title: "Versioned entity-first migrations"
description: "A migration must retain the schema definition that existed when the migration was authored. Importing `src/entity::*` into every migration makes old migrations change when live entities change,..."
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-9"
    title: "Versioned entity-first migrations"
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
x-content-sha256: "c85eb0a4c7d93ef35ee142cdb72d51bdc4a7c400f6d2eec4908ce7a692887eb7"
x-requires: [pages/seaorm-guide/entity-registration]
x-revision-alias: "sources/seaorm-okf-revision.md"
x-revision-span: "95-108"
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "370-509"
x-topic: "seaorm-guide"
---
## Versioned entity-first migrations

### Why snapshots are mandatory

A migration must retain the schema definition that existed when the migration was authored. Importing `src/entity::*` into every migration makes old migrations change when live entities change, destroying reproducibility. SeaORM explicitly recommends preserving an entity “time capsule” for entity-based migration initialization.[^6]

Rules:

- `snapshots/v0001` is immutable after merge.
- `snapshots/v0002` is a copied and modified schema state, not a re-export of live entities.
- Every migration references exactly one snapshot version.
- A fresh database must reach the latest schema by applying all migrations in chronological order.
- Existing databases must reach the same schema from every supported prior version.

### Initial migration

Use `apply`, not `sync`, for the initial snapshot. `apply` assumes objects do not already exist; the migration table guarantees that a migration is applied once.[^6]

```rust
use sea_orm_migration::prelude::*;
use crate::snapshots::v0001::{membership, project, user};

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        db.get_schema_builder()
            .register(user::Entity)
            .register(project::Entity)
            .register(membership::Entity)
            .apply(db)
            .await
    }

    async fn down(&self, _manager: &SchemaManager) -> Result<(), DbErr> {
        Err(DbErr::Custom(
            "entity-only migrations are forward-only".to_owned(),
        ))
    }
}
```

### Additive migration

Use `sync` against the next immutable full-schema snapshot:

```rust
use sea_orm_migration::prelude::*;
use crate::snapshots::v0002::{membership, project, user};

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        db.get_schema_builder()
            .register(user::Entity)
            .register(project::Entity)
            .register(membership::Entity)
            .sync(db)
            .await
    }

    async fn down(&self, _manager: &SchemaManager) -> Result<(), DbErr> {
        Err(DbErr::Custom(
            "entity-only migrations are forward-only".to_owned(),
        ))
    }
}
```

This pattern uses the migration ledger for version control and `sync` for idempotent difference application. The snapshot must register all entities involved so dependency ordering and relationship metadata remain complete.

### Renaming a column

Changing only the Rust field while retaining the physical name needs `column_name` and causes no schema migration:

```rust
#[sea_orm(column_name = "display_name")]
pub name: String,
```

To rename the physical column in an evolved snapshot, use `renamed_from`:

```rust
#[sea_orm(renamed_from = "display_name")]
pub name: String,
```

Without `renamed_from`, entity sync interprets the new field as a new column. The documented sync path emits a database column rename for `renamed_from`. Verify the operation on the minimum supported versions of SQLite, MySQL, and PostgreSQL before release.[^6]

### Adding a non-null column

Existing rows need a value. Within the strict entity-only policy, add a portable literal default:

```rust
#[sea_orm(default_value = "")]
pub display_name: String,
```

If the final schema should not retain that database default, or the value must be computed per row, use an expand/backfill/contract sequence. Backfill with SeaORM `ActiveModel` or `update_many`; do not use raw SQL. Schema contraction is outside strict entity-only sync and therefore requires the practical no-SQL policy.

### Adding a foreign key

Adding a new table with its relation lets the builder create the foreign key in dependency order. Adding a foreign key to an already existing SQLite table is not supported by the documented entity-sync route; relational SeaORM queries still work, but database-level enforcement is absent. For consistent enforcement on all three backends, create the relation with the table initially or perform a reviewed table-rebuild migration using SeaQuery builders.[^6]

### Removing unique/index declarations

Entity sync can drop an index when an entity no longer declares it; this is the documented exception to the general non-destructive policy. Treat this as a potentially destructive migration because duplicate values may subsequently be introduced.[^6]

### Unsupported entity-only changes

Reject or escalate these changes:

- Drop table or column.
- Change an existing column's SQL type, width, precision, or nullability.
- Add a foreign key to an existing SQLite table.
- Change primary-key shape or auto-increment strategy.
- Split/merge tables or columns.
- Backfill based on other rows, aggregates, or external services.
- Introduce a PostgreSQL custom enum, array, vector, network type, or operator.
- Depend on database-generated expressions not verified on all three engines.

The practical no-SQL alternative is SeaQuery's typed DDL API through `SchemaManager`; SeaORM explicitly warns that raw SQL loses multi-backend compatibility. Data transformations can use normal entities and ActiveModels inside the migration.[^18]

### Atomicity caveat

SeaORM migration execution is atomic on PostgreSQL, but the documented migration runner does not provide atomic migrations on MySQL or SQLite. Therefore:[^18]

- Keep each migration small and restart-safe.
- Avoid combining irreversible DDL and a large backfill in one step.
- Make data backfills idempotent.
- Test interruption after each logical phase.
- Never assume rollback restores pre-migration state on all three backends.

[^seaorm-guide-9]

[^seaorm-guide-9]: Versioned entity-first migrations — sources/seaorm-guide.md, lines 370-509.

### Persistence revision: verification with an injected connection

An adapter verifies the schema version and migration checksum before its first operation for both injected and internally opened connections. Missing schema, stale version, or checksum mismatch is refused, never repaired silently. Per-engine migrations are immutable snapshots. Shared code uses only the portable subset. Engine-specific DDL, PRAGMA, WAL, collation, and driver types stay inside the adapter. A fixed-engine product moves its SQLite DDL, PRAGMA, and migration into the adapter; no shared DDL remains.

