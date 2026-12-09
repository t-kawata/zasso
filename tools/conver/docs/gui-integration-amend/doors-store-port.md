# GUI Integration Amendment — doors-store-port

## Package

- Repository: `/Users/kawata/shyme/doors`
- Package path: `crates/doors-store-port`
- Role: shared connection contract
- RFC: `crates/doors-store-port/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.4
- Part 17.2
- Part 18.2 UP-SHARED-STORE

## Required RFC changes

- MUST: Add a constructor or port method that accepts the shared DatabaseConnection and tenant/client scope.
- MUST: Forbid an implementation that opens its own database path, pool or migration runner.
- MUST: Keep the tenant, client_key and db_id mapping inside the shared scope.

## Acceptance tests

- The trait is implementable by one shared connection.
- A conformance test proves no private pool.

## Cross-package impacts

- doors-core
- doors-store-sqlite
- doors-store-postgres
- doors-store-mysql

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
