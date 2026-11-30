<!-- pre-okf-baseline: sources/seaorm-guide.md sha256=ade65ab5f25c6c2b18a064b4f4466e211736ab868ef7fe10a9c649a0a2b61e86 bytes=45091 -->
# SeaORM 2.x Cross-Database, Entity-First Guide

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

## Capability boundary

SeaORM's entity-first `sync` compares registered entities with the live schema, creates missing tables, columns, keys, and indexes, and is idempotent. It generally does not drop tables, columns, or foreign keys; dropping an index is the documented exception.[^6]

Consequently, **arbitrary schema evolution cannot be implemented by entity definitions alone**. Additive changes, supported renames, indexes, unique keys, and some foreign-key additions fit the entity-first mechanism. Dropping columns/tables, changing existing column types, reshaping primary keys, data-dependent transformations, and some SQLite foreign-key alterations require an explicit SeaQuery migration, a table-rebuild procedure, or an application-level data migration. SeaORM 2.0 additionally warns when a live column type diverges from the entity rather than automatically changing the type.[^7][^6]

This yields two valid policies:

| Policy | Mechanism | Properties |
|---|---|---|
| Strict entity-only | Immutable entity snapshots plus `SchemaBuilder::apply`/`sync` | No handwritten DDL; supports only the non-destructive entity-first evolution set; irreversible/destructive changes are prohibited. |
| Practical no-SQL | Entity snapshots for normal changes; SeaQuery DDL builders and SeaORM data APIs for exceptional changes | Still contains no SQL strings; supports broader migrations, but exceptional DDL is not inferred solely from structs. |

For the stated requirements, use **strict entity-only by default** and explicitly fail design review when a requested change falls outside its supported set. Do not silently claim that `sync` performs destructive convergence.

## Dependencies

Use SQLx drivers for all three databases and one async runtime. SeaORM permits enabling multiple database-driver features; `macros` is required for derived entities, while entity-first discovery and synchronization require `entity-registry` and `schema-sync`.[^8][^6]

```toml
[package]
name = "portable_store"
version = "0.1.0"
edition = "2024"

[dependencies]
sea-orm = { version = "=2.0.4", default-features = false, features = [
  "macros",
  "entity-registry",
  "schema-sync",
  "sqlx-sqlite",
  "sqlx-mysql",
  "sqlx-postgres",
  "runtime-tokio-rustls",
  "with-json",
  "with-chrono",
  "with-uuid",
  "sqlite-use-returning-for-3_35"
] }
sea-orm-migration = { version = "=2.0.4", default-features = false, features = [
  "sqlx-sqlite",
  "sqlx-mysql",
  "sqlx-postgres",
  "runtime-tokio-rustls"
] }
tokio = { version = "1", features = ["macros", "rt-multi-thread"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
chrono = "0.4"
uuid = { version = "1", features = ["v4", "serde"] }
```

`runtime-tokio` without TLS is sufficient only for SQLite; a three-backend binary should use `runtime-tokio-rustls` or `runtime-tokio-native-tls`. Remove unneeded value-type features. In particular, do not enable `postgres-array`, `postgres-vector`, or `with-ipnetwork` in a portable persistence crate because they expose PostgreSQL-only storage concepts.[^4][^8]

The migration crate must itself have the necessary runtime and database-driver features when it is executable as a CLI; features on an unrelated workspace member are not a substitute.[^9][^10]

## Recommended layout

```text
portable_store/
├── Cargo.toml
├── src/
│   ├── lib.rs
│   ├── db.rs
│   ├── repository.rs
│   └── entity/
│       ├── mod.rs
│       ├── prelude.rs
│       ├── user.rs
│       ├── project.rs
│       └── membership.rs
├── migration/
│   ├── Cargo.toml
│   └── src/
│       ├── lib.rs
│       ├── main.rs
│       ├── m20261001_000001_initial.rs
│       ├── m20261002_000001_add_user_display_name.rs
│       └── snapshots/
│           ├── v0001/
│           │   ├── mod.rs
│           │   ├── user.rs
│           │   ├── project.rs
│           │   └── membership.rs
│           └── v0002/
│               ├── mod.rs
│               ├── user.rs
│               ├── project.rs
│               └── membership.rs
└── tests/
    └── portable.rs
```

SeaORM recommends separating application and migration crates in a Cargo workspace. Its migration runner records applied migrations in `seaql_migrations` by default and can be embedded by calling `Migrator::up(&connection, None)`.[^9]

## Entity definition

### Dense format

Every table is represented by a dense entity. `DeriveEntityModel` generates `Entity`, `Model`, `ActiveModel`, `Column`, `PrimaryKey`, relation metadata, and the strongly typed `COLUMN` constant. Keep the `ActiveModelBehavior` implementation even when empty.[^11][^12]

```rust
use sea_orm::entity::prelude::*;

#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "user_account")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i64,

    #[sea_orm(unique)]
    pub email: String,

    pub display_name: String,
    pub enabled: bool,
    pub created_at_ms: i64,

    #[sea_orm(has_many)]
    pub memberships: HasMany<super::membership::Entity>,
}

impl ActiveModelBehavior for ActiveModel {}
```

Prefer explicit physical table names. Default column names are snake case; `column_name` remaps a Rust field to an existing physical column without changing the database.[^11]

### Keys and indexes

```rust
#[sea_orm(primary_key)]
pub id: i64,

#[sea_orm(primary_key, auto_increment = false)]
pub external_id: Uuid,

#[sea_orm(unique)]
pub email: String,

#[sea_orm(indexed)]
pub created_at_ms: i64,

#[sea_orm(unique_key = "tenant_slug")]
pub tenant_id: i64,
#[sea_orm(unique_key = "tenant_slug")]
pub slug: String,
```

A single primary key is auto-incrementing by default unless `auto_increment = false` is specified. Multiple `primary_key` fields form a composite key and are non-auto-incrementing; SeaORM supports primary-key tuples up to arity 12. A shared `unique_key` name forms one composite unique index, whereas separate `unique` attributes form separate unique indexes.[^13][^11]

Use a composite primary key for pure junction tables:

```rust
#[sea_orm::model]
#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "membership")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub user_id: i64,

    #[sea_orm(primary_key, auto_increment = false)]
    pub project_id: i64,

    pub role: String,

    #[sea_orm(belongs_to, from = "user_id", to = "id")]
    pub user: BelongsTo<super::user::Entity>,

    #[sea_orm(belongs_to, from = "project_id", to = "id")]
    pub project: BelongsTo<super::project::Entity>,
}

impl ActiveModelBehavior for ActiveModel {}
```

### Portable types

Use this conservative mapping in shared entities:

| Rust field type | Use | Notes |
|---|---|---|
| `i32`, `i64` | IDs, counters, integer values | Portable signed integer domain. |
| `String` | Text and constrained symbolic values | Do not rely on backend collation being identical. |
| `bool` | Boolean values | Physical representation differs but SeaORM maps it. |
| `f32`, `f64` | Approximate numbers | Do not use for money or exact equality-sensitive values. |
| `Vec<u8>` | Opaque binary data | Maps to backend binary/blob types. |
| `Json` or a `FromJsonQueryResult` wrapper | Portable structured data | Maps to SQLite JSON text and native JSON on MySQL/PostgreSQL. |
| `i64` milliseconds since Unix epoch | Maximum timestamp consistency | Avoids differing timestamp/time-zone semantics. |
| `Uuid` | Logical UUID | Physical storage differs; compare through SeaORM values, not backend functions. |
| `Option<T>` | Nullable column | Null semantics remain SQL three-valued logic. |

SeaORM's documented mappings differ physically among SQLite, MySQL, and PostgreSQL. Unsigned integer types are unavailable in PostgreSQL, and `u64` is unsupported by SQLite's signed 64-bit integer storage/driver, so unsigned fields are forbidden in portable entities. `Json` is portable at the storage level, but backend-specific JSON operators are not; deserialize and evaluate advanced JSON logic in Rust unless an intentionally backend-specific adapter exists.[^4]

For a portable vector/array value, store a typed JSON wrapper rather than a PostgreSQL array:

```rust
use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, FromJsonQueryResult)]
pub struct StringList(pub Vec<String>);

// In an entity:
pub labels: Option<StringList>,
```

The official type guide recommends a `FromJsonQueryResult` wrapper as the cross-database alternative to PostgreSQL arrays.[^4]

### Dates and times

For identical cross-backend comparison and ordering, the safest schema is an integer epoch:

```rust
pub created_at_ms: i64,
pub updated_at_ms: i64,
```

SeaORM 2.0 also provides Unix timestamp wrapper types that map chrono/time values to `BigInteger`, which is portable across all three databases. If native date/time fields are required, acknowledge that the physical mappings differ: SQLite uses text representations, MySQL uses date/time types, and PostgreSQL distinguishes timestamp types; notably SeaORM's `DateTimeUtc`/`Timestamp` mapping is not available for PostgreSQL in the documented table, whereas `DateTimeWithTimeZone` maps across the three with differing semantics.[^4]

### Defaults

Prefer application-supplied defaults in `ActiveModelBehavior::new()` or constructors:

```rust
use sea_orm::{ActiveModelTrait, ActiveValue::Set};

impl ActiveModelBehavior for ActiveModel {
    fn new() -> Self {
        Self {
            enabled: Set(true),
            created_at_ms: Set(current_unix_ms()),
            ..ActiveModelTrait::default()
        }
    }
}
```

Entity attributes support `default_value` and `default_expr`, but SQL expressions can differ by backend. The entity-first documentation explicitly notes that a current-timestamp default expression shown there does not work in SQLite. Therefore, use literal database defaults only when they have been verified on all three engines; otherwise set values in Rust.[^6]

## Relations

### One-to-many

Put the physical foreign-key field and `belongs_to` relation on the child. Use `BelongsTo<Entity>` for a non-null foreign key and `BelongsTo<Option<Entity>>` for a nullable foreign key; declare `has_many` on the parent.[^14][^15]

```rust
// project.rs
#[sea_orm(has_many)]
pub memberships: HasMany<super::membership::Entity>,

// membership.rs
pub project_id: i64,
#[sea_orm(belongs_to, from = "project_id", to = "id")]
pub project: BelongsTo<super::project::Entity>,
```

Nullable form:

```rust
pub owner_id: Option<i64>,
#[sea_orm(belongs_to, from = "owner_id", to = "id")]
pub owner: BelongsTo<Option<super::user::Entity>>,
```

### One-to-one

A one-to-one relation is a foreign key with a unique constraint on the child, plus `has_one` on the parent.[^16]

```rust
// profile.rs
#[sea_orm(unique)]
pub user_id: i64,
#[sea_orm(belongs_to, from = "user_id", to = "id")]
pub user: BelongsTo<super::user::Entity>,

// user.rs
#[sea_orm(has_one)]
pub profile: HasOne<super::profile::Entity>,
```

### Many-to-many

Model the junction table as a real entity with two foreign keys and usually a composite primary key. Each endpoint uses `has_many` with `via`.[^17]

```rust
// user.rs
#[sea_orm(has_many, via = "membership")]
pub projects: HasMany<super::project::Entity>,

// project.rs
#[sea_orm(has_many, via = "membership")]
pub users: HasMany<super::user::Entity>,
```

### Composite foreign keys

Tuple syntax is supported, and the target tuple should be a primary or unique key:

```rust
#[sea_orm(
    belongs_to,
    from = "(tenant_id, project_code)",
    to = "(tenant_id, code)"
)]
pub project: BelongsTo<super::project::Entity>,
```

SeaORM documents tuple-based composite foreign keys in dense entities.[^14]

### Referential actions

If `on_delete` or `on_update` is used, select only behavior supported and tested on all three engines. Prefer `Restrict`/`NoAction` semantics and explicit application deletes unless database cascades are a deliberate invariant. Do not assume that client-side relation definitions alone make legacy SQLite tables acquire a new foreign key: SQLite cannot add a foreign key after table creation through this entity-sync path.[^6]

## Entity registration

Two registration styles exist.

### Explicit registration — recommended

```rust
use sea_orm::{DatabaseConnection, DbErr, SchemaBuilderTrait};

pub async fn sync_schema(db: &DatabaseConnection) -> Result<(), DbErr> {
    db.get_schema_builder()
        .register(entity::user::Entity)
        .register(entity::project::Entity)
        .register(entity::membership::Entity)
        .sync(db)
        .await
}
```

Explicit registration is deterministic and makes the complete schema visible to code review. SeaORM computes a dependency graph and topologically orders table creation, which is important because SQLite cannot add foreign keys after table creation.[^6]

### Registry discovery

```rust
pub async fn sync_schema(db: &DatabaseConnection) -> Result<(), DbErr> {
    db.get_schema_registry("portable_store::entity::*")
        .sync(db)
        .await
}
```

The prefix must match the crate/module path. Registered entities are collected at compile/link time through `inventory`; there is no source-file scanning. Manual registration remains fully supported.[^6]

For AI-generated code, prefer explicit registration. Use registry discovery only if the project has a test that fails when an expected entity is absent.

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

## Connection handling

```rust
use sea_orm::{ConnectOptions, Database, DatabaseConnection, DbErr};
use std::time::Duration;

pub async fn connect(url: &str) -> Result<DatabaseConnection, DbErr> {
    let mut options = ConnectOptions::new(url.to_owned());
    options
        .max_connections(20)
        .min_connections(1)
        .connect_timeout(Duration::from_secs(10))
        .acquire_timeout(Duration::from_secs(10))
        .sqlx_logging(false);

    Database::connect(options).await
}
```

SeaORM accepts `mysql:`, `postgres:`, and `sqlite:` protocols and owns an underlying SQLx pool. Representative URLs are:[^19]

```text
mysql://user:password@127.0.0.1:3306/app
postgres://user:password@127.0.0.1:5432/app
sqlite://data/app.sqlite?mode=rwc
sqlite::memory:
```

SQLite file creation requires `mode=rwc`; `mode=ro` opens read-only. PostgreSQL schema selection can be encoded in the URL or set through `ConnectOptions::set_schema_search_path`. For strict three-backend portability, use the default schema/database namespace and do not put `schema_name` on shared entities.[^19]

Run migrations separately or at controlled startup:

```rust
use migration::{Migrator, MigratorTrait};

let db = connect(&database_url).await?;
Migrator::up(&db, None).await?;
```

Do not also call live-entity `sync` after the migrator in production. Doing both creates two schema authorities and bypasses migration review. Full schema discovery occurs on every `sync`, and the feature is intentionally gated because that cost and behavior may be undesirable in production.[^6]

## Portable CRUD

### Insert

```rust
use sea_orm::{ActiveModelTrait, ActiveValue::Set, DbErr};

pub async fn create_user<C>(
    db: &C,
    email: String,
    display_name: String,
    now_ms: i64,
) -> Result<user::Model, DbErr>
where
    C: sea_orm::ConnectionTrait,
{
    user::ActiveModel {
        email: Set(email),
        display_name: Set(display_name),
        enabled: Set(true),
        created_at_ms: Set(now_ms),
        ..Default::default()
    }
    .insert(db)
    .await
}
```

`ActiveModel::insert` returns a fresh `Model` with generated fields populated. For bulk inserts, `insert_many` returns `InsertManyResult`; in SeaORM 2.0 an empty input is valid and yields `last_insert_id: None`.[^20]

Do not use `exec_with_returning`, `exec_with_returning_keys`, or update/delete returning in shared repositories. The documented support differs: PostgreSQL and SQLite support model returning, while MySQL does not provide the same generic behavior.[^21][^22][^20]

### Select

Prefer the generated strongly typed `COLUMN` constant for compile-time value checking:

```rust
use sea_orm::{ColumnTrait, EntityTrait, QueryFilter, QueryOrder};

let users = user::Entity::find()
    .filter(user::COLUMN.enabled.eq(true))
    .filter(user::COLUMN.email.contains("@example.com"))
    .order_by_asc(user::COLUMN.id)
    .all(db)
    .await?;
```

SeaORM 2.0's `COLUMN` exposes methods appropriate to each field type and catches mismatched value types at compile time; the older `Column` enum remains available. Use `find_by_id`, generated `find_by_<unique-field>`, and generated composite-unique helpers where applicable.[^23]

### Update one

```rust
use sea_orm::{ActiveModelTrait, ActiveValue::Set, EntityTrait, IntoActiveModel};

let model = user::Entity::find_by_id(id)
    .one(db)
    .await?
    .ok_or_else(|| DbErr::RecordNotFound(format!("user {id}")))?;

let mut active = model.into_active_model();
active.display_name = Set(new_name);
let updated = active.update(db).await?;
```

Only fields in the `Set` state are included in an ActiveModel update; unchanged fields are not overwritten. Use `reset(column)` or `reset_all()` only when intentionally forcing unchanged values into an update.[^21]

### Update many

```rust
use sea_orm::{ColumnTrait, EntityTrait, QueryFilter};

let result = user::Entity::update_many()
    .col_expr(user::Column::Enabled, sea_orm::sea_query::Expr::value(false))
    .filter(user::COLUMN.id.is_in(ids))
    .exec(db)
    .await?;
```

Use portable predicates such as `is_in`; do not use `eq_any`, which is PostgreSQL-only.[^21]

### Delete

```rust
let result = user::Entity::delete_by_id(id).exec(db).await?;
if result.rows_affected != 1 {
    return Err(DbErr::RecordNotFound(format!("user {id}")));
}
```

SeaORM also supports generated delete-by-unique-key helpers and filtered `delete_many`. Never assume a delete without explicit ordering or referential policy produces backend-identical cascades; define and test the intended foreign-key behavior.[^22]

### Upsert

`on_conflict_do_nothing()` provides a cross-backend abstraction: SeaORM emits an `ON DUPLICATE KEY UPDATE` polyfill for MySQL and `ON CONFLICT ... DO NOTHING` for PostgreSQL/SQLite.[^20]

```rust
use sea_orm::{EntityTrait, TryInsertResult};

let result = user::Entity::insert(active)
    .on_conflict_do_nothing()
    .try_insert()
    .exec(db)
    .await?;

match result {
    TryInsertResult::Inserted(_) => { /* created */ }
    TryInsertResult::Conflicted => { /* already existed */ }
    TryInsertResult::Empty => { /* no input */ }
}
```

Use `try_insert()` when a no-op conflict is an expected success; otherwise a statement that inserts or updates no row can yield `DbErr::RecordNotInserted`. Upsert semantics can differ when multiple unique constraints conflict, so keep the conflict target simple and cover every backend in tests.[^20]

### Save

`ActiveModel::save` inserts when the primary key is `NotSet` and updates when it is `Set` or `Unchanged`. Prefer explicit `insert` or `update` in repositories because operation intent is clearer; reserve `save` for graph-persistence or generic code that intentionally accepts both states.[^24]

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

## Relations and loading

Use the entity loader for nested reads:

```rust
let project = project::Entity::load()
    .filter_by_id(project_id)
    .with(membership::Entity)
    .one(db)
    .await?;
```

In SeaORM 2.0, the entity loader joins one-to-one relations and batch-loads one-to-many or many-to-many relations, avoiding N+1 queries; nested paths consolidate IDs for subsequent batched queries.[^25]

For an already loaded collection, use `LoaderTrait`:

```rust
use sea_orm::LoaderTrait;

let projects = project::Entity::find()
    .order_by_asc(project::COLUMN.id)
    .all(db)
    .await?;

let members = projects.load_many(user::Entity, db).await?;
```

`load_many` works for one-to-many and many-to-many relations and avoids duplicating parent rows over the wire. Use lazy `find_related` only when conditional access outweighs additional round trips.[^26][^23]

## Transactions

Write repository functions against a generic connection so they accept either a pool connection or a transaction:

```rust
pub async fn operation<C>(db: &C) -> Result<(), DbErr>
where
    C: sea_orm::ConnectionTrait,
{
    // SeaORM operations only
    Ok(())
}
```

Closure transaction:

```rust
use sea_orm::TransactionTrait;

let value = db
    .transaction::<_, Output, DbErr>(|txn| {
        Box::pin(async move {
            operation(txn).await?;
            Ok(output)
        })
    })
    .await?;
```

Manual transaction:

```rust
let txn = db.begin().await?;
operation(&txn).await?;
txn.commit().await?;
```

The closure commits on `Ok` and rolls back on `Err`; a manually begun transaction rolls back if dropped without commit. Nested transactions use savepoints. `transaction_with_config` and `begin_with_config` isolation/access-mode settings are documented only for MySQL and PostgreSQL, so shared code targeting SQLite must use ordinary transactions.[^3]

Do not promise identical concurrency behavior across the engines. Locking, isolation defaults, write concurrency, deadlock reporting, and serialization failure behavior differ. Define business invariants through unique constraints, foreign keys, compare-and-set updates, and retryable service logic, then test contention separately per backend.

## Error handling

Return `DbErr` from the persistence layer and map it once at the service boundary. For constraint classification, SeaORM offers `DbErr::sql_err()` to normalize common unique-constraint and foreign-key violations; backend codes remain available through runtime database errors.[^27]

```rust
match err.sql_err() {
    Some(sea_orm::SqlErr::UniqueConstraintViolation(_)) => {
        DomainError::AlreadyExists
    }
    Some(sea_orm::SqlErr::ForeignKeyConstraintViolation(_)) => {
        DomainError::InvalidReference
    }
    _ => DomainError::Storage(err),
}
```

Do not match backend error-message text. Also check `rows_affected` when exactly-one update/delete semantics matter. SeaORM 2.0 replaced several panic cases with typed errors such as `DbErr::PrimaryKeyNotSet` and `DbErr::BackendNotSupported`.[^27]

## Hooks and validation

`ActiveModelBehavior` supports `new`, `before_save`, `after_save`, `before_delete`, and `after_delete` hooks. Use hooks only for deterministic, database-independent invariants:[^11]

```rust
#[async_trait::async_trait]
impl ActiveModelBehavior for ActiveModel {
    async fn before_save<C>(self, _db: &C, _insert: bool) -> Result<Self, DbErr>
    where
        C: ConnectionTrait,
    {
        if self.email.as_ref().trim().is_empty() {
            return Err(DbErr::Custom("email must not be empty".into()));
        }
        Ok(self)
    }
}
```

Avoid hidden network calls, current-time reads, random values, and cross-row uniqueness checks in hooks. Supply such values explicitly and enforce race-sensitive invariants with database constraints.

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

## Minimal end-to-end skeleton

```rust
use sea_orm::{Database, DbErr, EntityTrait, QueryOrder};
use migration::{Migrator, MigratorTrait};

pub async fn run(database_url: &str) -> Result<(), DbErr> {
    let db = Database::connect(database_url).await?;
    Migrator::up(&db, None).await?;

    let created = user::ActiveModel {
        email: sea_orm::Set("alice@example.com".to_owned()),
        display_name: sea_orm::Set("Alice".to_owned()),
        enabled: sea_orm::Set(true),
        created_at_ms: sea_orm::Set(1_799_712_000_000),
        ..Default::default()
    }
    .insert(&db)
    .await?;

    let loaded = user::Entity::find_by_id(created.id)
        .one(&db)
        .await?;

    let all = user::Entity::find()
        .order_by_asc(user::COLUMN.id)
        .all(&db)
        .await?;

    assert_eq!(loaded, Some(created));
    assert!(!all.is_empty());

    db.close().await?;
    Ok(())
}
```

The connection URL alone selects SQLite, MySQL, or PostgreSQL; the entities, migrator entry point, and repository calls remain unchanged.[^19]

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

## References

1. [Blog | SeaQL](https://www.sea-ql.org/blog/) - SeaORM 2.0 is now stable. It arrives after 43 release candidates, and it is the largest release in t...

2. [sea-orm 2.0.4 - Docs.rs](https://docs.rs/crate/sea-orm/latest) - See full list on docs.rs

3. [Transaction | SeaORM An async & dynamic ORM for Rust - SeaQL](https://www.sea-ql.org/SeaORM/docs/advanced-query/transaction/) - A transaction is a group of SQL statements executed with ACID guarantee. There are two transaction A...

4. [Column Types | SeaORM 🐚 An async & dynamic ORM for ...](https://www.sea-ql.org/SeaORM/docs/generate-entity/column-types/) - The column type will be derived automatically with the following mapping. ... The type mappings of M...

5. [ActiveEnum | SeaORM An async & dynamic ORM for Rust - SeaQL](https://www.sea-ql.org/SeaORM/docs/generate-entity/enumeration/) - You can use Rust enums in models where the values are mapped to a database string, integer or native...

6. [Entity First Workflow | SeaORM 🐚 An async & dynamic ...](https://www.sea-ql.org/SeaORM/docs/generate-entity/entity-first/) - The second feature, schema-sync , compares the in‑memory entity definitions with the live database s...

7. [sea-orm/changelog/2.0.0-rc.42.md at master](https://github.com/SeaQL/sea-orm/blob/master/changelog/2.0.0-rc.42.md) - SchemaBuilder::sync() logs a warning when a live column's type diverges from the entity definition i...

8. [Database & Async Runtime | SeaORM 🐚 An ...](https://www.sea-ql.org/SeaORM/docs/install-and-config/database-and-async-runtime/) - schema-sync - enable SchemaBuilder for Entity-first workflow. with-chrono - support chrono types; wi...

9. [Setting Up Migration | SeaORM 🐚 An async & dynamic ...](https://www.sea-ql.org/SeaORM/docs/migration/setting-up-migration/) - SeaORM provides a powerful migration system that lets you create tables, modify schemas, and seed da...

10. ["The connection string ... has no supporting driver" · SeaQL sea-orm · Discussion #514](https://github.com/SeaQL/sea-orm/discussions/514) - Hey there, I've had a lot of experience using ORM's in Javascript, this is my first step into it wit...

11. [Entity Format | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/generate-entity/entity-format/) - Entity​. The DeriveEntityModel macro does all the heavy lifting of defining an Entity with associati...

12. [sea_orm::entity - Rust - Docs.rs](https://docs.rs/sea-orm/latest/sea_orm/entity/index.html) - Entity files are usually generated for you with sea-orm-cli against an existing database. See the cr...

13. [Create Index | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/schema-statement/create-index/) - You can create indices from entities using Schema::createindexfromentity, or construct IndexCreateSt...

14. [One to Many | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/relation/one-to-many/) - Defining the Relation​. This is almost identical to defining a one-to-one relation; the only differe...

15. [Announcing SeaORM 2.0 | SeaQL](https://www.sea-ql.org/blog/2026-07-27-sea-orm-2.0/) - SeaORM was first introduced in 2021 as an async ORM for Rust, built on top of SeaQuery. 1.0 landed i...

16. [One to One | SeaORM An async & dynamic ORM for Rust - SeaQL](https://www.sea-ql.org/SeaORM/docs/relation/one-to-one/) - Our stickers are made with a premium water-resistant vinyl with a unique matte finish.

17. [Many to Many | SeaORM 🐚 An async & dynamic ORM for ...](https://www.sea-ql.org/SeaORM/docs/relation/many-to-many/) - A many-to-many relation is formed by three tables, where two tables are related via a junction table...

18. [Writing Migration | SeaORM An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/migration/writing-migration/) - In this chapter we will illustrate a schema first approach: you write migrations first and then gene...

19. [Database Connection | SeaORM 🐚 An async & dynamic ...](https://www.sea-ql.org/SeaORM/docs/install-and-config/connection/) - Entity First Workflow · Basic CRUD · Basic Schema · Select · ActiveModel ... protocol can be mysql: ...

20. [Insert | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/basic-crud/insert/) - Insert an active model and get back a fresh Model . Its value is retrieved from database, so any aut...

21. [Update | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/basic-crud/update/) - You will get a Model from find result. If you want to save the model back into the database, you nee...

22. [Delete | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/basic-crud/delete/) - Delete. Version: 2.0.x. On this page. Delete. Delete One​. Find a Model from the database, then dele...

23. [Select | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/basic-crud/select/) - Once you have defined the entity, you are ready to retrieve data from the database. Each row of data...

24. [Save | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/basic-crud/save/) - This is a helper method to save (insert / update) ActiveModel into the database.

25. [Entity Loader | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/relation/entity-loader/) - The Entity Loader uses join and data loader strategies for different relation types, eliminating the...

26. [Model Loader | SeaORM An async & dynamic ORM for Rust - SeaQL](https://www.sea-ql.org/SeaORM/docs/relation/model-loader/) - The LoaderTrait provides an API to load related entities in batches.

27. [Error Handling | SeaORM 🐚 An async & dynamic ORM for ...](https://www.sea-ql.org/SeaORM/docs/advanced-query/error-handling/) - Error Variants Added in 2.0​. Since 2.0.0. SeaORM 2.0 replaced several panics with proper error vari...

28. [Raw SQL | SeaORM 🐚 An async & dynamic ORM for Rust](https://www.sea-ql.org/SeaORM/docs/basic-crud/raw-sql/) - Insert · Update · Save · Delete · JSON · Raw SQL · Custom Active Model ... Raw SQL. Since 2.0.0. A n...

<!-- pre-okf-revision: sources/seaorm-okf-revision.md sha256=169eb8777af772a1cc09a704dc9b55acdbb796190f077f1a5d81be2bf6a36382 bytes=11407 date=2026-11-30 -->
# seaorm-okf Revision Input

Target: `seaorm-okf` installed skill.
Route: `/build-okf-skill update seaorm-okf <this-doc>`.
Status: normative revision. Every rule below is mandatory. On conflict, this document wins.
Preserve existing SeaORM 2.x portable profile. Add, amend, or replace concepts to satisfy every rule.

## R0 Terms

| Term | Definition |
|---|---|
| StorePort | Domain-facing persistence trait. No ORM types. |
| Operational store | Auth, session, API key, audit, job/ops state. |
| Domain store | Product domain authority. May be relational or non-relational. |
| Backend adapter | Engine-specific StorePort implementation. |
| Package matrix | Port package plus `-memory`, `-sqlite`, `-postgres`, `-mysql` backends. |
| Injected connection | Caller-supplied `DatabaseConnection` at adapter construction. |
| required | Full RFC, tickets, implementation, conformance, product use allowed. |
| deferred | Manifest entry only. No tickets, no default build, no product dependency. |

## R1 Mandatory package matrix

workspacify-tree MUST emit and gate all entries below:

```text
<port-package>        # StorePort owner; no SeaORM types in signatures
<prefix>-memory
<prefix>-sqlite
<prefix>-postgres
<prefix>-mysql
```

- Exact suffixes. `-postgresql` is invalid. `-mysql`, `-sqlite`, `-memory`, and `-postgres` are exact.
- Port package prefix is free. Backend suffix is fixed.
- All five entries exist for every product with persistence, regardless of current RDB use.
- `-memory` and `-sqlite` status: `required` always.
- `-postgres` and `-mysql` status: `required` or `deferred`. Default `deferred`.
- `deferred` MUST carry a reason. No separate `unused` state.
- `deferred` means: manifest entry exists; no RFC implementation tickets; no default binary; no product dependency; feature-gated if later built.
- Flip `deferred` to `required` by ticket. No architecture change needed.

## R2 Manifest policy

`adapters.database_policy` MUST contain:

```yaml
applicable: true
orm: SeaORM 2.x
rawSqlProhibited: true
required_engines: [SQLite, PostgreSQL, MySQL]
memory_backend: deterministic-test
backend_status:
  memory: required
  sqlite: required
  postgres: required|deferred
  mysql: required|deferred
authority_map: required
domain_store: relational|non-relational|external
operational_store: required|none|external
```

- `memory_backend` declares: deterministic, volatile, no durability claim, test/replay/equivalence only.
- `additional_engines_allowed` is optional. It never weakens the five mandatory entries.
- Missing field or invalid value -> workspacify-tree gate fail.

## R3 StorePort boundary

- StorePort signatures use only canonical or domain types.
- StorePort MUST NOT mention `sea_orm`, `sqlx`, `DatabaseConnection`, `DatabaseTransaction`, or any engine type.
- One StorePort per store role: domain store and operational store are separate ports.
- No port spans two stores.
- No backend reaches another backend.
- Adding an engine = new adapter package + shared conformance. No other package changes.

## R4 Adapter construction and injection

Every backend adapter MUST provide both entry points:

```rust
Adapter::open(config) -> Result<Adapter, AdapterError>
Adapter::from_connection(DatabaseConnection) -> Result<Adapter, AdapterError>
```

- Injection boundary is the adapter constructor. Never the StorePort.
- Both entry points produce the same adapter behavior and pass the same conformance suite.
- `DatabaseConnection` is cloneable and pool-sharing. Passing a clone is allowed.
- Engine-specific adapter MUST validate the `DatabaseConnection` variant at construction. Mismatch -> fail closed.
- Adapter MUST NOT close an injected connection. Caller owns pool, close, and health.
- Adapter created by `open` owns its pool and close.
- Adapter MUST NOT use a global singleton or ambient connection.
- Adapter MUST NOT accept or return `DatabaseTransaction` across crate boundaries.
- Each port operation obtains its own transaction. No ambient transaction inheritance.
- Tests MUST cover: injected in-memory SQLite, injected mock connection, mismatched engine refusal, injected connection not closed on drop.

## R5 Migration contract

- Two legal modes, declared per adapter:
  1. Caller migrates before injection.
  2. Adapter exposes `migrate(&DatabaseConnection)`.
- Adapter MUST verify schema version and migration checksum before first operation. Applies to injected and internally opened connections.
- Missing schema, stale version, checksum mismatch -> refuse. Never repair silently.
- Migration is schema change. It is never domain operation atomicity.
- Per-engine migrations are immutable snapshots.
- Shared code uses the portable subset: intersection of SQLite, PostgreSQL, MySQL.
- No backend-native arrays, enums, operators, unsigned integers, `RETURNING`-dependent flows, or engine-specific transaction config in shared code.
- Engine-specific DDL, PRAGMA, WAL, collation, and driver types stay inside the adapter.
- Application paths use ORM/query APIs only. Raw SQL prohibited.
- Fixed-engine product conversion: move SQLite DDL, PRAGMA, and migration into the adapter. No shared DDL.

## R6 Transaction and error rules

- Every backend error maps to exactly one port error through a total match. No `_ => Ok`.
- COMMIT failure -> `Unknown(CommitAmbiguous)`. Never fabricate success.
- Missing object -> `MissingContext` or declared equivalent. Never empty success.
- Engine mismatch -> construction-time configuration refusal.
- Schema mismatch -> refusal.
- No silent retry that changes observable semantics.

## R7 Authority map

Before product integration, manifest MUST declare an authority map.

| Fact class | Authority |
|---|---|
| credential, session, API key, auth audit, ops job state | operational RDB |
| invocation, control commit, fence, projection, domain state | domain store |
| domain fence or commit | never operational RDB |

- One fact has one authority. Same fact in two stores -> gate fail.
- No cross-store transaction.
- Cross-store consistency uses outbox, idempotency key, or compensation. Recovery protocol MUST be documented.
- RDB presence does not make RDB authoritative for domain state.
- Package presence does not authorize RDB use. Product integration requires authority map approval.

## R8 Domain store vs operational store

- Domain store engine choice is design-doc authoritative.
- Design-doc-specified domain store is out of scope for the SeaORM matrix: graph DB, KVS, document store, object store, or non-relational serverless store.
- This is not a blanket exclusion of design-doc DB requirements. Classify by role and engine model.
- Operational store covers auth, session, API key, audit, and ops state. If it exists, R1-R7 apply.
- Serverless relational DB (managed PostgreSQL/MySQL) is relational. It remains in scope for the operational matrix.
- Non-relational serverless or KVS used as operational store: declare `operational_store: external`. Manifest keeps all five entries. SQL backends may be `deferred`. Authority map remains required.
- Non-relational domain store keeps its own binding, seam, conformance, and probe/memory backend.
- RDB operational store and non-relational domain store may coexist. They never share a transaction.
- No SQL abstraction over a graph or KVS engine. No fake relational port.
- Manifest declares `domain_store` and `operational_store` explicitly.

## R9 Backend conformance

- One shared conformance suite for all four backends.
- Same suite source passes unchanged for memory, sqlite, postgres, mysql.
- Suite covers: byte preservation, key ordering, put/get, range scan, compare-and-swap, atomic batch, transaction commit/rollback, error mapping, migration checksum.
- Engine-specific tests may extend. They MUST NOT alter or weaken the shared suite.
- Memory backend MUST pass all deterministic cases and declare no durability.
- Backend that fails the suite is not a valid StorePort and MUST NOT be registered.
- Deferred backend has no conformance run until status flips to required.

## R10 workspacify-tree gate

Fail closed when any check fails.

| Check | Pass |
|---|---|
| Five manifest entries | port + memory + sqlite + postgres + mysql |
| Backend suffix | exact `-memory`, `-sqlite`, `-postgres`, `-mysql` |
| Policy fields | R2 complete and valid |
| Backend status | `required` or `deferred`; deferred has reason |
| Deferred isolation | no tickets, no default build, no product dependency |
| StorePort purity | no SeaORM or SQL engine type in signatures |
| Shared conformance | suite package exists and is referenced |
| Authority map | present before any product integration |
| Domain store declaration | `domain_store` present and valid |
| Operational store declaration | `operational_store` present and valid |
| Design-doc domain engine | not forced into SeaORM matrix; own seam and conformance |
| Design-doc operational engine | classified; matrix status reflects it |
| Serverless classification | relational in scope; non-relational follows R8 |
| Non-relational product | domain store declared; SQL matrix scoped to operational store |
| Backend independence | no backend names another backend |

## R11 Skill acceptance checks

Machine checks:

- Bundle contains concepts for R1-R10.
- Traversal answers: package matrix, backend status, injection, lifecycle, migration with injected connection, transaction boundary, authority map, non-relational exclusion, conformance, gate failures.
- Port purity: scan StorePort signatures for `sea_orm`, `sqlx`, `DatabaseConnection`, `DatabaseTransaction`. Any hit -> fail.
- Injection: both `open` and `from_connection` documented as mandatory.
- Lifecycle: injected connection not closed stated.
- Migration: version and checksum verification with injected connection stated.
- Authority: one-fact-one-authority and no cross-store transaction stated.
- Scope: `domain_store` and `operational_store` declarations required; design-doc domain engine not forced into SQL matrix; serverless relational in scope; serverless non-relational follows R8.
- Gate: all R10 rows present.
- No CJK. No project name. No absolute path.
- Deterministic build: identical input -> identical lock, OKF, bundle.

## R12 Concepts to add or amend

Add:

- `shared-persistence-matrix`
- `workspacify-tree-persistence-gate`
- `store-port-boundary`
- `backend-status-required-deferred`
- `connection-injection`
- `connection-lifecycle-ownership`
- `migration-with-injected-connection`
- `transaction-boundary-across-crates`
- `authority-map`
- `cross-store-consistency`
- `non-relational-domain-store`
- `backend-conformance-suite`
- `engine-mismatch-refusal`
- `deferred-backend-feature-gating`

Amend:

- `connections`
- `migrations`
- `transactions`
- `errors`
- `testing`
- `review-gates`
- `portability`

## R13 Non-goals

- No SeaORM abstraction over LadybugDB or any graph or KVS engine.
- No blanket exclusion of design-doc DB requirements. Only the design-doc domain store engine is out of the SQL matrix.
- No exclusion based on the word `serverless` alone. Classify by store role and engine model.
- No forced RDB persistence target in every product.
- No dual authority for one fact.
- No cross-store transaction.
- No raw SQL in application paths.
- No ambient transaction across crate boundaries.
- No table schema prescribed here. Schema design remains per product, subject to R6 and R7.
