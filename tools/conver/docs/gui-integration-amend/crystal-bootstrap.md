# GUI Integration Amendment — crystal-bootstrap

## Package

- Repository: `/Users/kawata/shyme/crystal`
- Package path: `crates/crystal-bootstrap`
- Role: composition with shared store and event sink
- RFC: `crates/crystal-bootstrap/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.4
- Part 17.7
- Part 18.2 UP-CRYSTAL-STORE

## Required RFC changes

- MUST: Accept the application host shared store, event sink and identity binder during startup; do not create a private database.
- MUST: Initialize the RDB store, LadyBugDB manager and OutputFrame sink in a deterministic order.
- MUST: Expose the startup result and health state to the application host.
- MUST: Add the new `crystal-store-seaorm` package ticket to RFC-Dirs-Tree and Tickets when the store is separate.

## Acceptance tests

- Startup with injected dependencies creates no second pool.
- A missing shared store or sink fails closed with a typed error.

## Cross-package impacts

- crystal-core
- app-host
- app-stores
- app-events

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
