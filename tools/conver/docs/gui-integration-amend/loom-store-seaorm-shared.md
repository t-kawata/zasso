# GUI Integration Amendment — loom-store-seaorm-shared

## Package

- Repository: `/Users/kawata/shyme/loom`
- Package path: `crates/loom-store-seaorm-shared`
- Role: shared connection and single migration runner
- RFC: `crates/loom-store-seaorm-shared/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.4
- Part 17.2
- Part 18.2 UP-SHARED-STORE

## Required RFC changes

- MUST: Accept the shared SeaORM connection and tenant scope; do not create a private pool.
- MUST: Contribute loom migrations to the single ordered migration runner.
- MUST: Use the assigned table prefix or a dedicated schema; do not collide with another owner.
- MUST: Keep the 28 entity definitions and evidence chain.

## Acceptance tests

- The adapter uses one shared pool.
- The migration order includes the app, gaia, crystal, rtx, doors and loom migrations.

## Cross-package impacts

- loom-store
- loom-core
- app-stores

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
