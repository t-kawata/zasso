# GUI Integration Amendment — gaia-core

## Package

- Repository: `/Users/kawata/shyme/gaia`
- Package path: `crates/core/gaia-core`
- Role: dispatcher, OperationEvent tap and local projection store
- RFC: `crates/core/gaia-core/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.4
- Part 17.2
- Part 17.6
- Part 18.2 UP-GAIA-STORE

## Required RFC changes

- MUST: Add a local projection store contract that accepts the application host shared DatabaseConnection; gaia must not create a second pool or a second database.
- MUST: Add an OperationEvent append/tap in the same transaction that commits the operation; expose a source cursor for replay.
- MUST: Expose identity proof verification types and current lease/trust-epoch checks needed by the application identity binder.
- MUST: Keep the CoreOperation dispatcher as the single semantic entry; adapters only decode, authenticate, invoke and encode.
- MUST: If the local projection store is a separate package, add `gaia-store-seaorm` to RFC-Dirs-Tree and Tickets; do not hide the store inside gaia-core.
- MUST: Do not redefine `GaiaSubjectRef` or proof verification; reexport the `gaia-soul` and `gaia-certificates` types.

## Acceptance tests

- The store constructor receives the shared connection and creates no second pool.
- Every committed CoreOperation appears in the event tap; replay from the source cursor deduplicates by tenant and event ID.
- Identity binding accepts a verified proof and rejects a stale lease or trust epoch.

## Cross-package impacts

- gaia-operation
- gaia-ports
- gaia-soul
- gaia-certificates
- loom-binding-gaia
- app-stores
- app-identity
- app-events

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
