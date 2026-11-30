---
type: "Page"
title: "Entity registration"
description: "Two registration styles exist."
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-8"
    title: "Entity registration"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "eca37916cf9a9100ae940e42968f21a78227bd529cae876acd7cd826e9a96222"
x-requires: [pages/seaorm-guide/relations]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "335-369"
x-topic: "seaorm-guide"
---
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

[^seaorm-guide-8]

[^seaorm-guide-8]: Entity registration — sources/seaorm-guide.md, lines 335-369.

