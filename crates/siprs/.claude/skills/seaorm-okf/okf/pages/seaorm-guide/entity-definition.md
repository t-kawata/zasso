---
type: "Page"
title: "Entity definition"
description: "Every table is represented by a dense entity. `DeriveEntityModel` generates `Entity`, `Model`, `ActiveModel`, `Column`, `PrimaryKey`, relation metadata, and the strongly typed `COLUMN` constant...."
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-6"
    title: "Entity definition"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "deb9aa842629762c80ac26a6260f2bc22f3e7561a6b9df0ebd7b703ce8b2baf5"
x-requires: [pages/seaorm-guide/recommended-layout]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "117-260"
x-topic: "seaorm-guide"
---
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

[^seaorm-guide-6]

[^seaorm-guide-6]: Entity definition — sources/seaorm-guide.md, lines 117-260.

