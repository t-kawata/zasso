# seaorm-okf Revision Input

Target: `seaorm-okf` installed skill.
Route: `/build-okf-skill update seaorm-okf <this-doc>`.
Status: normative revision. Every rule below is mandatory. On conflict, this document wins.
Preserve existing SeaORM 2.x portable profile. Add, amend, or replace concepts to satisfy every rule.

## R0 Terms

| Term | Definition |
|---|---|
| StorePort | Domain-facing persistence trait. No ORM types. |
| Operational store | Auth, session, API key, audit, job/ops state. |
| Domain store | Product domain authority. May be relational or non-relational. |
| Backend adapter | Engine-specific StorePort implementation. |
| Package matrix | Port package plus `-memory`, `-sqlite`, `-postgres`, `-mysql` backends. |
| Injected connection | Caller-supplied `DatabaseConnection` at adapter construction. |
| required | Full RFC, tickets, implementation, conformance, product use allowed. |
| deferred | Manifest entry only. No tickets, no default build, no product dependency. |

## R1 Mandatory package matrix

workspacify-tree MUST emit and gate all entries below:

```text
<port-package>        # StorePort owner; no SeaORM types in signatures
<prefix>-memory
<prefix>-sqlite
<prefix>-postgres
<prefix>-mysql
```

- Exact suffixes. `-postgresql` is invalid. `-mysql`, `-sqlite`, `-memory`, and `-postgres` are exact.
- Port package prefix is free. Backend suffix is fixed.
- All five entries exist for every product with persistence, regardless of current RDB use.
- `-memory` and `-sqlite` status: `required` always.
- `-postgres` and `-mysql` status: `required` or `deferred`. Default `deferred`.
- `deferred` MUST carry a reason. No separate `unused` state.
- `deferred` means: manifest entry exists; no RFC implementation tickets; no default binary; no product dependency; feature-gated if later built.
- Flip `deferred` to `required` by ticket. No architecture change needed.

## R2 Manifest policy

`adapters.database_policy` MUST contain:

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

- `memory_backend` declares: deterministic, volatile, no durability claim, test/replay/equivalence only.
- `additional_engines_allowed` is optional. It never weakens the five mandatory entries.
- Missing field or invalid value -> workspacify-tree gate fail.

## R3 StorePort boundary

- StorePort signatures use only canonical or domain types.
- StorePort MUST NOT mention `sea_orm`, `sqlx`, `DatabaseConnection`, `DatabaseTransaction`, or any engine type.
- One StorePort per store role: domain store and operational store are separate ports.
- No port spans two stores.
- No backend reaches another backend.
- Adding an engine = new adapter package + shared conformance. No other package changes.

## R4 Adapter construction and injection

Every backend adapter MUST provide both entry points:

```rust
Adapter::open(config) -> Result<Adapter, AdapterError>
Adapter::from_connection(DatabaseConnection) -> Result<Adapter, AdapterError>
```

- Injection boundary is the adapter constructor. Never the StorePort.
- Both entry points produce the same adapter behavior and pass the same conformance suite.
- `DatabaseConnection` is cloneable and pool-sharing. Passing a clone is allowed.
- Engine-specific adapter MUST validate the `DatabaseConnection` variant at construction. Mismatch -> fail closed.
- Adapter MUST NOT close an injected connection. Caller owns pool, close, and health.
- Adapter created by `open` owns its pool and close.
- Adapter MUST NOT use a global singleton or ambient connection.
- Adapter MUST NOT accept or return `DatabaseTransaction` across crate boundaries.
- Each port operation obtains its own transaction. No ambient transaction inheritance.
- Tests MUST cover: injected in-memory SQLite, injected mock connection, mismatched engine refusal, injected connection not closed on drop.

## R5 Migration contract

- Two legal modes, declared per adapter:
  1. Caller migrates before injection.
  2. Adapter exposes `migrate(&DatabaseConnection)`.
- Adapter MUST verify schema version and migration checksum before first operation. Applies to injected and internally opened connections.
- Missing schema, stale version, checksum mismatch -> refuse. Never repair silently.
- Migration is schema change. It is never domain operation atomicity.
- Per-engine migrations are immutable snapshots.
- Shared code uses the portable subset: intersection of SQLite, PostgreSQL, MySQL.
- No backend-native arrays, enums, operators, unsigned integers, `RETURNING`-dependent flows, or engine-specific transaction config in shared code.
- Engine-specific DDL, PRAGMA, WAL, collation, and driver types stay inside the adapter.
- Application paths use ORM/query APIs only. Raw SQL prohibited.
- Fixed-engine product conversion: move SQLite DDL, PRAGMA, and migration into the adapter. No shared DDL.

## R6 Transaction and error rules

- Every backend error maps to exactly one port error through a total match. No `_ => Ok`.
- COMMIT failure -> `Unknown(CommitAmbiguous)`. Never fabricate success.
- Missing object -> `MissingContext` or declared equivalent. Never empty success.
- Engine mismatch -> construction-time configuration refusal.
- Schema mismatch -> refusal.
- No silent retry that changes observable semantics.

## R7 Authority map

Before product integration, manifest MUST declare an authority map.

| Fact class | Authority |
|---|---|
| credential, session, API key, auth audit, ops job state | operational RDB |
| invocation, control commit, fence, projection, domain state | domain store |
| domain fence or commit | never operational RDB |

- One fact has one authority. Same fact in two stores -> gate fail.
- No cross-store transaction.
- Cross-store consistency uses outbox, idempotency key, or compensation. Recovery protocol MUST be documented.
- RDB presence does not make RDB authoritative for domain state.
- Package presence does not authorize RDB use. Product integration requires authority map approval.

## R8 Domain store vs operational store

- Domain store engine choice is design-doc authoritative.
- Design-doc-specified domain store is out of scope for the SeaORM matrix: graph DB, KVS, document store, object store, or non-relational serverless store.
- This is not a blanket exclusion of design-doc DB requirements. Classify by role and engine model.
- Operational store covers auth, session, API key, audit, and ops state. If it exists, R1-R7 apply.
- Serverless relational DB (managed PostgreSQL/MySQL) is relational. It remains in scope for the operational matrix.
- Non-relational serverless or KVS used as operational store: declare `operational_store: external`. Manifest keeps all five entries. SQL backends may be `deferred`. Authority map remains required.
- Non-relational domain store keeps its own binding, seam, conformance, and probe/memory backend.
- RDB operational store and non-relational domain store may coexist. They never share a transaction.
- No SQL abstraction over a graph or KVS engine. No fake relational port.
- Manifest declares `domain_store` and `operational_store` explicitly.

## R9 Backend conformance

- One shared conformance suite for all four backends.
- Same suite source passes unchanged for memory, sqlite, postgres, mysql.
- Suite covers: byte preservation, key ordering, put/get, range scan, compare-and-swap, atomic batch, transaction commit/rollback, error mapping, migration checksum.
- Engine-specific tests may extend. They MUST NOT alter or weaken the shared suite.
- Memory backend MUST pass all deterministic cases and declare no durability.
- Backend that fails the suite is not a valid StorePort and MUST NOT be registered.
- Deferred backend has no conformance run until status flips to required.

## R10 workspacify-tree gate

Fail closed when any check fails.

| Check | Pass |
|---|---|
| Five manifest entries | port + memory + sqlite + postgres + mysql |
| Backend suffix | exact `-memory`, `-sqlite`, `-postgres`, `-mysql` |
| Policy fields | R2 complete and valid |
| Backend status | `required` or `deferred`; deferred has reason |
| Deferred isolation | no tickets, no default build, no product dependency |
| StorePort purity | no SeaORM or SQL engine type in signatures |
| Shared conformance | suite package exists and is referenced |
| Authority map | present before any product integration |
| Domain store declaration | `domain_store` present and valid |
| Operational store declaration | `operational_store` present and valid |
| Design-doc domain engine | not forced into SeaORM matrix; own seam and conformance |
| Design-doc operational engine | classified; matrix status reflects it |
| Serverless classification | relational in scope; non-relational follows R8 |
| Non-relational product | domain store declared; SQL matrix scoped to operational store |
| Backend independence | no backend names another backend |

## R11 Skill acceptance checks

Machine checks:

- Bundle contains concepts for R1-R10.
- Traversal answers: package matrix, backend status, injection, lifecycle, migration with injected connection, transaction boundary, authority map, non-relational exclusion, conformance, gate failures.
- Port purity: scan StorePort signatures for `sea_orm`, `sqlx`, `DatabaseConnection`, `DatabaseTransaction`. Any hit -> fail.
- Injection: both `open` and `from_connection` documented as mandatory.
- Lifecycle: injected connection not closed stated.
- Migration: version and checksum verification with injected connection stated.
- Authority: one-fact-one-authority and no cross-store transaction stated.
- Scope: `domain_store` and `operational_store` declarations required; design-doc domain engine not forced into SQL matrix; serverless relational in scope; serverless non-relational follows R8.
- Gate: all R10 rows present.
- No CJK. No project name. No absolute path.
- Deterministic build: identical input -> identical lock, OKF, bundle.

## R12 Concepts to add or amend

Add:

- `shared-persistence-matrix`
- `workspacify-tree-persistence-gate`
- `store-port-boundary`
- `backend-status-required-deferred`
- `connection-injection`
- `connection-lifecycle-ownership`
- `migration-with-injected-connection`
- `transaction-boundary-across-crates`
- `authority-map`
- `cross-store-consistency`
- `non-relational-domain-store`
- `backend-conformance-suite`
- `engine-mismatch-refusal`
- `deferred-backend-feature-gating`

Amend:

- `connections`
- `migrations`
- `transactions`
- `errors`
- `testing`
- `review-gates`
- `portability`

## R13 Non-goals

- No SeaORM abstraction over LadybugDB or any graph or KVS engine.
- No blanket exclusion of design-doc DB requirements. Only the design-doc domain store engine is out of the SQL matrix.
- No exclusion based on the word `serverless` alone. Classify by store role and engine model.
- No forced RDB persistence target in every product.
- No dual authority for one fact.
- No cross-store transaction.
- No raw SQL in application paths.
- No ambient transaction across crate boundaries.
- No table schema prescribed here. Schema design remains per product, subject to R6 and R7.
