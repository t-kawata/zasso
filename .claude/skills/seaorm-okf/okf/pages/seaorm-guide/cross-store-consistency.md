---
type: "Page"
title: "Cross-store consistency"
description: "- Cross-store consistency uses an outbox, an idempotency key, or compensation."
sources: 
  - resource: "sources/seaorm-okf-revision.md"
    id: "seaorm-okf-revision-r7"
    title: "R7 Authority map"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "0fedb3891dc0831fe480e645472cf7c503e083c7cbafe41e48a4a2b6188ced25"
x-requires: [pages/seaorm-guide/authority-map]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "119-133"
x-topic: "seaorm-guide"
---
## Cross-store consistency

- Cross-store consistency uses an outbox, an idempotency key, or compensation.
- The recovery protocol is documented.
- No cross-store transaction exists.
- The operational relational store and a non-relational domain store may coexist. They never share a transaction.
- A fact has exactly one authority even when several stores hold a copy.

