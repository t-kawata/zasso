---
type: "Page"
title: "Non-relational domain store"
description: "The domain store engine choice is authoritative in the design document. The manifest declares `domain_store` and `operational_store` explicitly."
sources: 
  - resource: "sources/seaorm-okf-revision.md"
    id: "seaorm-okf-revision-r8"
    title: "R8 Domain store vs operational store"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "a0612c3acffe2c84441c9c35f16956c099de45baf2bddba0663924b175697fa8"
x-requires: [pages/seaorm-guide/authority-map]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "135-146"
x-topic: "seaorm-guide"
---
## Non-relational domain store

The domain store engine choice is authoritative in the design document. The manifest declares `domain_store` and `operational_store` explicitly.

- A design-doc-specified domain store that is a graph database, key-value store, document store, object store, or non-relational serverless store is outside the SQL matrix. It keeps its own binding, seam, conformance, and probe or memory backend.
- This is not a blanket exclusion of design-doc database requirements. Classify by store role and engine model.
- The operational store covers authentication, session, API key, audit, and operations state. When it exists, the relational matrix rules apply.
- A serverless relational database is relational and remains in scope for the operational matrix.
- A non-relational serverless or key-value operational store declares `operational_store: external`. The manifest keeps all five entries; SQL backends may be deferred; the authority map remains required.
- No SQL abstraction wraps a graph or key-value engine. No fake relational port is created.

