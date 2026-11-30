---
type: "Page"
title: "StorePort boundary"
description: "A StorePort is the domain-facing persistence trait. It uses only canonical or domain types."
sources: 
  - resource: "sources/seaorm-okf-revision.md"
    id: "seaorm-okf-revision-r3"
    title: "R3 StorePort boundary"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "7cbfa97798ab84035d65948eca25f665d34c52e234114937f5551e0413d8056d"
x-requires: [pages/seaorm-guide/shared-persistence-matrix]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "66-73"
x-topic: "seaorm-guide"
---
## StorePort boundary

A StorePort is the domain-facing persistence trait. It uses only canonical or domain types.

- One StorePort exists per store role. The domain store and the operational store are separate ports.
- No port spans two stores.
- No backend reaches another backend.
- Adding an engine adds one adapter package and its shared conformance run. No other package changes.

Port signature:

```rust
pub trait DomainStore {
    fn load(&self, key: &RecordKey) -> Result<Option<Record>, StoreError>;
    fn save(&self, record: &Record) -> Result<(), StoreError>;
    fn compare_and_swap(&self, key: &RecordKey, expected: &Version, next: &Record) -> Result<(), StoreError>;
}
```

The signature mentions no engine module, connection type, or transaction type. Engine names and driver types stay inside the backend adapter.

