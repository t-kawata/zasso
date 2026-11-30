---
type: "Page"
title: "Connection handling"
description: "SeaORM accepts `mysql:`, `postgres:`, and `sqlite:` protocols and owns an underlying SQLx pool. Representative URLs are:[^19]"
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-10"
    title: "Connection handling"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "158c6c33ca460ca47bddda1a694c6711c2b61b8abb4959166133f14e5f378570"
x-requires: [pages/seaorm-guide/versioned-entity-first-migrations]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "510-550"
x-topic: "seaorm-guide"
---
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

[^seaorm-guide-10]

[^seaorm-guide-10]: Connection handling — sources/seaorm-guide.md, lines 510-550.

