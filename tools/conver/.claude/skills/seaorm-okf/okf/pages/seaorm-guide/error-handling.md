---
type: "Page"
title: "Error handling"
description: "Return `DbErr` from the persistence layer and map it once at the service boundary. For constraint classification, SeaORM offers `DbErr::sql_err()` to normalize common unique-constraint and..."
sources: 
  - resource: "sources/seaorm-guide.md"
    id: "seaorm-guide-15"
    title: "Error handling"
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
x-content-sha256: "d43f1e68b18664fcffef1cffc6887855d49dbaafc62e3d67d3cad025546e629a"
x-requires: [pages/seaorm-guide/transactions]
x-revision-alias: "sources/seaorm-okf-revision.md"
x-revision-span: "110-117"
x-source-alias: "sources/seaorm-guide.md"
x-source-span: "766-783"
x-topic: "seaorm-guide"
---
## Error handling

Return `DbErr` from the persistence layer and map it once at the service boundary. For constraint classification, SeaORM offers `DbErr::sql_err()` to normalize common unique-constraint and foreign-key violations; backend codes remain available through runtime database errors.[^27]

```rust
match err.sql_err() {
    Some(sea_orm::SqlErr::UniqueConstraintViolation(_)) => {
        DomainError::AlreadyExists
    }
    Some(sea_orm::SqlErr::ForeignKeyConstraintViolation(_)) => {
        DomainError::InvalidReference
    }
    _ => DomainError::Storage(err),
}
```

Do not match backend error-message text. Also check `rows_affected` when exactly-one update/delete semantics matter. SeaORM 2.0 replaced several panic cases with typed errors such as `DbErr::PrimaryKeyNotSet` and `DbErr::BackendNotSupported`.[^27]

[^seaorm-guide-15]

[^seaorm-guide-15]: Error handling — sources/seaorm-guide.md, lines 766-783.

### Persistence revision: total error mapping

Every backend error maps to exactly one port error through a total match. A catch-all success branch is prohibited. A commit failure maps to an ambiguous outcome. A missing object maps to a missing-context error, never empty success. Engine and schema mismatches are refused at construction. No silent retry changes observable semantics.

