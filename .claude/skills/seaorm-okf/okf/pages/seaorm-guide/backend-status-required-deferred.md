---
type: "Page"
title: "Backend status: required and deferred"
description: "Every backend entry carries exactly one status."
sources: 
  - resource: "sources/seaorm-okf-revision.md"
    id: "seaorm-okf-revision-r1"
    title: "R1 Mandatory package matrix"
generated: 
  by: "build-okf-skill"
  at: "2026-11-30"
verified: 
  - by: "machine"
    at: "2026-11-30"
status: "stable"
stale_after: "2027-11-30"
x-content-sha256: "21b6e8b8fa1558b56854b12ac67a5117f51a706d9b0f71464f59403f3c875cca"
x-requires: [pages/seaorm-guide/shared-persistence-matrix]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "21-40"
x-topic: "seaorm-guide"
---
## Backend status: required and deferred

Every backend entry carries exactly one status.

- `required`: full RFC, tickets, implementation, conformance, and product use are allowed.
- `deferred`: the manifest entry exists, but there are no implementation tickets, no default binary, and no product dependency.
- `deferred` always carries a reason. There is no separate `unused` state.
- `-memory` and `-sqlite` are required always.
- `-postgres` and `-mysql` are `required` or `deferred`; the default is `deferred`.
- A later ticket flips `deferred` to `required`. No architecture change is needed.

