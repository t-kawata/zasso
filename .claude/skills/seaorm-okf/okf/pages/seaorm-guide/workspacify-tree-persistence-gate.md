---
type: "Page"
title: "Workspacify tree persistence gate"
description: "The workspace tree emitter fails closed when any persistence check fails."
sources: 
  - resource: "sources/seaorm-okf-revision.md"
    id: "seaorm-okf-revision-r10"
    title: "R10 workspacify-tree gate"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "6769f189112a26df6b809c5132de99055cb67266cbc652f57d81abf11159c492"
x-requires: [pages/seaorm-guide/engine-mismatch-refusal, pages/seaorm-guide/non-relational-domain-store, pages/seaorm-guide/backend-conformance-suite, pages/seaorm-guide/deferred-backend-feature-gating]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "158-194"
x-topic: "seaorm-guide"
---
## Workspacify tree persistence gate

The workspace tree emitter fails closed when any persistence check fails.

| Check | Pass condition |
|---|---|
| Five manifest entries | port, memory, sqlite, postgres, mysql |
| Backend suffix | exact `-memory`, `-sqlite`, `-postgres`, `-mysql` |
| Policy fields | complete and valid |
| Backend status | `required` or `deferred`; every deferred entry carries a reason |
| Deferred isolation | no tickets, no default build, no product dependency |
| StorePort purity | no engine type in a port signature |
| Shared conformance | suite package exists and is referenced |
| Authority map | present before any product integration |
| Domain store declaration | `domain_store` present and valid |
| Operational store declaration | `operational_store` present and valid |
| Design-doc domain engine | not forced into the SQL matrix; own seam and conformance |
| Design-doc operational engine | classified; matrix status reflects it |
| Serverless classification | relational in scope; non-relational follows the domain-store rule |
| Non-relational product | domain store declared; SQL matrix scoped to the operational store |
| Backend independence | no backend names another backend |

