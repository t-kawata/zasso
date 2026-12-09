# GUI Integration Amendment — rtx-core

## Package

- Repository: `/Users/kawata/shyme/rtx`
- Package path: `crates/rtx-core`
- Role: composition with shared store and event bus
- RFC: `crates/rtx-core/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.4
- Part 17.7
- Part 18.2 UP-SHARED-STORE

## Required RFC changes

- MUST: Accept the shared store and event bus during startup; do not create a private database.
- MUST: Initialize the operation registry, store and event bus in a deterministic order.
- MUST: Expose health and startup state to the application host.

## Acceptance tests

- Startup with injected dependencies creates no second pool.
- A missing shared store fails closed.

## Cross-package impacts

- rtx-store-port
- rtx-eventbus
- app-host

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
