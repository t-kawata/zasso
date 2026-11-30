---
type: "Page"
title: "Transaction boundary across crates"
description: "- No adapter accepts or returns a transaction object across a crate boundary."
sources: 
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
x-content-sha256: "8a6d9f252b488489de13d3b4cd4bf0a7478997d56586ff31b1deff847a626682"
x-requires: [pages/seaorm-guide/migration-with-injected-connection]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "110-117"
x-topic: "seaorm-guide"
---
## Transaction boundary across crates

- No adapter accepts or returns a transaction object across a crate boundary.
- Every port operation obtains its own transaction.
- There is no ambient transaction inheritance.
- Every backend error maps to exactly one port error through a total match. No catch-all success branch exists.
- A commit failure maps to an ambiguous outcome. The adapter never fabricates success.
- A missing object maps to a declared missing-context error. It never returns empty success.
- No silent retry changes observable semantics.

