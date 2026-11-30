---
type: "Page"
title: "Minimal end-to-end skeleton"
description: "The connection URL alone selects SQLite, MySQL, or PostgreSQL; the entities, migrator entry point, and repository calls remain unchanged.[^19]"
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-19"
    title: "Minimal end-to-end skeleton"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "b6f70b893f6dad5f2bd42c0b0448fd3e680c9151d6ad34d31f34a45a4abd882a"
x-requires: [pages/seaorm-guide/ai-implementation-contract]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "899-937"
x-topic: "seaorm-guide"
---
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

[^seaorm-guide-19]

[^seaorm-guide-19]: Minimal end-to-end skeleton — sources/seaorm-guide.md, lines 899-937.

