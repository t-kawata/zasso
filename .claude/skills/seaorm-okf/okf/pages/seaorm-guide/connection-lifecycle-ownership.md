---
type: "Page"
title: "Connection lifecycle ownership"
description: "- An adapter that receives an injected connection never closes it. The caller owns the pool, the close, and health."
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
x-content-sha256: "719c68abedc4922d7235435810e13f5abdeca0fdbe46fe6c2540525cae665d8a"
x-requires: [pages/seaorm-guide/connection-injection]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "75-93"
x-topic: "seaorm-guide"
---
## Connection lifecycle ownership

- An adapter that receives an injected connection never closes it. The caller owns the pool, the close, and health.
- An adapter created by `open` owns its pool and closes it.
- Each port operation obtains its own transaction. There is no ambient transaction inheritance.
- Tests cover an injected in-memory database, an injected mock connection, a mismatched engine refusal, and an injected connection that remains open after the adapter drops.

