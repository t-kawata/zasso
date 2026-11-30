---
type: "Page"
title: "Shared persistence matrix"
description: "Every product with persistence exposes five package entries. The port package owns the store contract; the four backend packages implement it."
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
x-content-sha256: "f7a84e1a991991535ef5366d71329fb531a6b17dc1a72fa8b67ff8b196da9948"
x-requires: [pages/seaorm-guide/purpose-and-hard-constraints]
x-source-alias: "sources/seaorm-okf-revision.md"
x-source-span: "21-64"
x-topic: "seaorm-guide"
---
## Shared persistence matrix

Every product with persistence exposes five package entries. The port package owns the store contract; the four backend packages implement it.

| Entry | Suffix | Status |
|---|---|---|
| Port package | free prefix | required |
| Memory backend | `-memory` | required |
| SQLite backend | `-sqlite` | required |
| PostgreSQL backend | `-postgres` | required or deferred |
| MySQL backend | `-mysql` | required or deferred |

- The backend suffixes are exact. `-postgresql` is invalid; `-mysql`, `-sqlite`, `-memory`, and `-postgres` are exact.
- The port package prefix is free.
- All five entries exist for every product with persistence, regardless of current relational use.
- The manifest records the matrix before any product integration.

Manifest policy fields:

```yaml
applicable: true
orm: SeaORM 2.x
rawSqlProhibited: true
required_engines: [SQLite, PostgreSQL, MySQL]
memory_backend: deterministic-test
backend_status:
  memory: required
  sqlite: required
  postgres: required|deferred
  mysql: required|deferred
authority_map: required
domain_store: relational|non-relational|external
operational_store: required|none|external
```

`memory_backend: deterministic-test` declares a deterministic, volatile backend with no durability claim. It is for tests, replay, and equivalence only. `additional_engines_allowed` is optional and never weakens the five mandatory entries. A missing field or an invalid value fails the persistence gate.

