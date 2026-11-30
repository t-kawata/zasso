---
type: "Page"
title: "Relations and loading"
description: "Use the entity loader for nested reads:"
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-13"
    title: "Relations and loading"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "c6cc4b109adcece3c0de0a5a534b243df8b95576122d2511601b1e2ae73dc23b"
x-requires: [pages/seaorm-guide/query-portability]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "696-724"
x-topic: "seaorm-guide"
---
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

[^seaorm-guide-13]

[^seaorm-guide-13]: Relations and loading — sources/seaorm-guide.md, lines 696-724.

