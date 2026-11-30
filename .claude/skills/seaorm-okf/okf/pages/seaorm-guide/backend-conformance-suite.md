---
type: "Page"
title: "Backend conformance suite"
description: "- One shared conformance suite covers all four backends."
sources: 
  - resource: "sources/seaorm-okf-revision.md"
    id: "seaorm-okf-revision-r9"
    title: "R9 Backend conformance"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "b868b73cd5e37b82c251047f6c225a5db6f306927006a16199b87e0bb7f90b6d"
x-requires: [pages/seaorm-guide/store-port-boundary]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "148-156"
x-topic: "seaorm-guide"
---
## Backend conformance suite

- One shared conformance suite covers all four backends.
- The same suite source passes unchanged for memory, SQLite, PostgreSQL, and MySQL.
- The suite covers byte preservation, key ordering, put and get, range scan, compare-and-swap, atomic batch, transaction commit and rollback, error mapping, and migration checksum.
- Engine-specific tests may extend the suite. They never alter or weaken it.
- The memory backend passes every deterministic case and declares no durability.
- A backend that fails the suite is not a valid StorePort and is not registered.
- A deferred backend has no conformance run until its status flips to required.

