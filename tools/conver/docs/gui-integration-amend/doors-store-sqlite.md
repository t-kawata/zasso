# GUI Integration Amendment — doors-store-sqlite

## Package

- Repository: `/Users/kawata/shyme/doors`
- Package path: `crates/doors-store-sqlite`
- Role: SQLite adapter with shared connection
- RFC: `crates/doors-store-sqlite/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.4
- Part 17.2
- Part 18.2 UP-SHARED-STORE

## Required RFC changes

- MUST: Accept the shared SeaORM connection and tenant scope; do not open ~/.doors/data.db when the host injects a store.
- MUST: Keep WAL, foreign keys, busy timeout and schema checksum behavior.
- MUST: Use the assigned table prefix or a dedicated schema; do not collide with another owner.

## Acceptance tests

- The adapter uses one shared pool.
- Migration checksum and busy timeout remain tested.

## Cross-package impacts

- doors-core
- app-stores

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
