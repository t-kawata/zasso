---
type: "Page"
title: "Transactions"
description: "Write repository functions against a generic connection so they accept either a pool connection or a transaction:"
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-14"
    title: "Transactions"
  - resource: "sources/seaorm-okf-revision.md"
    id: "seaorm-okf-revision-r6"
    title: "R6 Transaction and error rules"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "5985c06844872f6522c9243d64819ca4ba5e8d501618ed215e8acfdce7accbd3"
x-requires: [pages/seaorm-guide/relations-and-loading]
x-revision-alias: "sources/seaorm-okf-revision.md"
x-revision-span: "110-117"
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "725-765"
x-topic: "seaorm-guide"
---
## Transactions

Write repository functions against a generic connection so they accept either a pool connection or a transaction:

```rust
pub async fn operation<C>(db: &C) -> Result<(), DbErr>
where
    C: sea_orm::ConnectionTrait,
{
    // SeaORM operations only
    Ok(())
}
```

Closure transaction:

```rust
use sea_orm::TransactionTrait;

let value = db
    .transaction::<_, Output, DbErr>(|txn| {
        Box::pin(async move {
            operation(txn).await?;
            Ok(output)
        })
    })
    .await?;
```

Manual transaction:

```rust
let txn = db.begin().await?;
operation(&txn).await?;
txn.commit().await?;
```

The closure commits on `Ok` and rolls back on `Err`; a manually begun transaction rolls back if dropped without commit. Nested transactions use savepoints. `transaction_with_config` and `begin_with_config` isolation/access-mode settings are documented only for MySQL and PostgreSQL, so shared code targeting SQLite must use ordinary transactions.[^3]

Do not promise identical concurrency behavior across the engines. Locking, isolation defaults, write concurrency, deadlock reporting, and serialization failure behavior differ. Define business invariants through unique constraints, foreign keys, compare-and-set updates, and retryable service logic, then test contention separately per backend.

[^seaorm-guide-14]

[^seaorm-guide-14]: Transactions — sources/seaorm-guide.md, lines 725-765.

### Persistence revision: transaction boundary

- No transaction object crosses a crate boundary.
- Each port operation obtains its own transaction; ambient inheritance is prohibited.
- Every backend error maps to exactly one port error through a total match. No catch-all success branch exists.
- A commit failure is ambiguous, never a fabricated success.
- A missing object returns a declared missing-context error, never empty success.
- No silent retry changes observable semantics.

