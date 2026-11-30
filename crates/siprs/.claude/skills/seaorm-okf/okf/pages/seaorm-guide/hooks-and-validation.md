---
type: "Page"
title: "Hooks and validation"
description: "`ActiveModelBehavior` supports `new`, `before_save`, `after_save`, `before_delete`, and `after_delete` hooks. Use hooks only for deterministic, database-independent invariants:[^11]"
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-16"
    title: "Hooks and validation"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "0687456b541182cc2b3329f337f2824b3b1d5cfd64805f2d1ab98cca17c8296f"
x-requires: [pages/seaorm-guide/error-handling]
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "784-804"
x-topic: "seaorm-guide"
---
## Hooks and validation

`ActiveModelBehavior` supports `new`, `before_save`, `after_save`, `before_delete`, and `after_delete` hooks. Use hooks only for deterministic, database-independent invariants:[^11]

```rust
#[async_trait::async_trait]
impl ActiveModelBehavior for ActiveModel {
    async fn before_save<C>(self, _db: &C, _insert: bool) -> Result<Self, DbErr>
    where
        C: ConnectionTrait,
    {
        if self.email.as_ref().trim().is_empty() {
            return Err(DbErr::Custom("email must not be empty".into()));
        }
        Ok(self)
    }
}
```

Avoid hidden network calls, current-time reads, random values, and cross-row uniqueness checks in hooks. Supply such values explicitly and enforce race-sensitive invariants with database constraints.

[^seaorm-guide-16]

[^seaorm-guide-16]: Hooks and validation — sources/seaorm-guide.md, lines 784-804.

