---
type: "Page"
title: "Relations"
description: "Put the physical foreign-key field and `belongs_to` relation on the child. Use `BelongsTo<Entity>` for a non-null foreign key and `BelongsTo<Option<Entity>>` for a nullable foreign key; declare..."
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-7"
    title: "Relations"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "2a0c83b5196e6c164cae51399720bca10468c5d50686a4571642b3a1ed76acc5"
x-requires: [pages/seaorm-guide/entity-definition]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "261-334"
x-topic: "seaorm-guide"
---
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

[^seaorm-guide-7]

[^seaorm-guide-7]: Relations — sources/seaorm-guide.md, lines 261-334.

