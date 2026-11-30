---
type: "Page"
title: "Connection injection"
description: "Every backend adapter provides both construction entry points:"
sources: 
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
x-content-sha256: "898262264a71148e46f0fd513f02cc95d2f450376062d367816a679c4ff6cdac"
x-requires: [pages/seaorm-guide/store-port-boundary]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "75-93"
x-topic: "seaorm-guide"
---
## Connection injection

Every backend adapter provides both construction entry points:

```rust
Adapter::open(config) -> Result<Adapter, AdapterError>
Adapter::from_connection(connection) -> Result<Adapter, AdapterError>
```

- The injection boundary is the adapter constructor, never the StorePort.
- Both entry points produce the same adapter behavior and pass the same conformance suite.
- The caller may pass a clone of a cloneable, pool-sharing connection.
- The adapter created by `open` owns its pool and its close.
- The adapter never uses a global singleton or an ambient connection.
- The adapter accepts and returns no transaction type across a crate boundary.

