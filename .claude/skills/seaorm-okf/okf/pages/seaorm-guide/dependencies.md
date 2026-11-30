---
type: "Page"
title: "Dependencies"
description: "Use SQLx drivers for all three databases and one async runtime. SeaORM permits enabling multiple database-driver features; `macros` is required for derived entities, while entity-first discovery..."
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-4"
    title: "Dependencies"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "0d5b2749b9c4999fd9dda9cc8219661ad9d112c1986e449b1ca611cee5df3ebc"
x-requires: [pages/seaorm-guide/capability-boundary]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "37-77"
x-topic: "seaorm-guide"
---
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

[^seaorm-guide-4]

[^seaorm-guide-4]: Dependencies — sources/seaorm-guide.md, lines 37-77.

