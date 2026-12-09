# GUI Integration Amendment — gaia-ports

## Package

- Repository: `/Users/kawata/shyme/gaia`
- Package path: `crates/ports/gaia-ports`
- Role: shared store and event source ports
- RFC: `crates/ports/gaia-ports/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.4
- Part 17.2
- Part 18.2 UP-GAIA-STORE

## Required RFC changes

- MUST: Add a LocalProjectionStorePort that accepts the shared DatabaseConnection and uses only its assigned table prefix or schema; do not collide with another owner.
- MUST: Add an OperationEventSourcePort with a durable source cursor and idempotent append.
- MUST: Forbid a port implementation that opens its own database path, pool or migration runner.
- MUST: If the store port requires a new adapter package, add `gaia-store-seaorm` to RFC-Dirs-Tree and Tickets.

## Acceptance tests

- gaia-core implements both ports against one shared connection.
- A conformance test proves no second pool and no second migration runner.

## Cross-package impacts

- gaia-core
- app-stores
- app-events

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
