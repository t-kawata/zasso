---
type: "Page"
title: "Portable CRUD"
description: "`ActiveModel::insert` returns a fresh `Model` with generated fields populated. For bulk inserts, `insert_many` returns `InsertManyResult`; in SeaORM 2.0 an empty input is valid and yields..."
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-11"
    title: "Portable CRUD"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "0fe8c7528840d7ba99f071f136c9e62818235b5b0f52023e08d16b2b21f1e1ea"
x-requires: [pages/seaorm-guide/connection-handling]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "551-667"
x-topic: "seaorm-guide"
---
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

[^seaorm-guide-11]

[^seaorm-guide-11]: Portable CRUD — sources/seaorm-guide.md, lines 551-667.

