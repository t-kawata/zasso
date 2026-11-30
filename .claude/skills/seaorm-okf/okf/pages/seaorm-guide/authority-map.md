---
type: "Page"
title: "Authority map"
description: "Before product integration, the manifest declares an authority map."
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
x-content-sha256: "b39f26b6b8547ed840671db9b598fce48242ec7f5f8e51cf8fe93d0475f6c3c6"
x-requires: [pages/seaorm-guide/transaction-boundary-across-crates]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "119-133"
x-topic: "seaorm-guide"
---
## Authority map

Before product integration, the manifest declares an authority map.

| Fact class | Authority |
|---|---|
| credential, session, API key, auth audit, ops job state | operational relational database |
| invocation, control commit, fence, projection, domain state | domain store |
| domain fence or commit | never the operational relational database |

- One fact has one authority. The same fact in two stores fails the gate.
- There is no cross-store transaction.
- Relational presence does not make the relational database authoritative for domain state.
- Package presence does not authorize relational use. Product integration requires an approved authority map.

