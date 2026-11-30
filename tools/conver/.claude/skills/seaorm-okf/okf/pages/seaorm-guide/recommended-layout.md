---
type: "Page"
title: "Recommended layout"
description: "SeaORM recommends separating application and migration crates in a Cargo workspace. Its migration runner records applied migrations in `seaql_migrations` by default and can be embedded by calling..."
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-5"
    title: "Recommended layout"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "66ad02be76de2c62842be4f47f6967cefd379a65f8ccec5f457f78691b3943d2"
x-requires: [pages/seaorm-guide/dependencies]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "78-116"
x-topic: "seaorm-guide"
---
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

[^seaorm-guide-5]

[^seaorm-guide-5]: Recommended layout — sources/seaorm-guide.md, lines 78-116.

