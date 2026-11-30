---
type: "Page"
title: "Connection handling"
description: "SeaORM accepts `mysql:`, `postgres:`, and `sqlite:` protocols and owns an underlying SQLx pool. Representative URLs are:[^19]"
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-10"
    title: "Connection handling"
  - resource: "sources/seaorm-okf-revision.md"
    id: "seaorm-okf-revision-r4"
    title: "R4 Adapter construction and injection"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "77d1a918f8b5bb4de2e96c6794b54f1d17a742cfce0bd0714600e7c8b8850a5d"
x-requires: [pages/seaorm-guide/versioned-entity-first-migrations]
x-revision-alias: "sources/seaorm-okf-revision.md"
x-revision-span: "84-93"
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

### Persistence revision: injected connections

A backend adapter accepts a caller-supplied connection at construction. Both `open` and `from_connection` are mandatory and produce the same behavior. An injected connection is never closed by the adapter; the caller owns the pool and its health. The adapter validates the connection engine variant at construction and fails closed on a mismatch. A global singleton or ambient connection is prohibited.

Each port operation obtains its own transaction. A transaction object never crosses a crate boundary.

