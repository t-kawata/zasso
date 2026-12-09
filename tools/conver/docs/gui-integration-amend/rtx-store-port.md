# GUI Integration Amendment — rtx-store-port

## Package

- Repository: `/Users/kawata/shyme/rtx`
- Package path: `crates/rtx-store-port`
- Role: shared connection contract
- RFC: `crates/rtx-store-port/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.4
- Part 17.2
- Part 18.2 UP-SHARED-STORE

## Required RFC changes

- MUST: Add a constructor or port method that accepts the shared DatabaseConnection and tenant scope.
- MUST: Forbid a private database path, pool or migration runner.
- MUST: Keep TenantScopedConnection and idempotency behavior.

## Acceptance tests

- One shared connection implements the port.
- No private pool is created.

## Cross-package impacts

- rtx-store-seaorm
- rtx-store-sqlite
- rtx-store-postgres
- rtx-store-mysql

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
