# GUI Integration Amendment — doors-core

## Package

- Repository: `/Users/kawata/shyme/doors`
- Package path: `crates/doors-core`
- Role: commit-time durable event sink and shared RDB
- RFC: `crates/doors-core/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.4
- Part 17.2
- Part 17.6
- Part 18.2 UP-DOORS-SINK

## Required RFC changes

- MUST: Add a durable event append at the commit or reducer boundary, before the lossy broadcast; the broadcast is not the capture source.
- MUST: Accept the application host shared DatabaseConnection; remove the assumption of a private ~/.doors/data.db when the host injects a store.
- MUST: Add an Account binding reference to a gaia subject; the account remains a channel account, not a person.
- MUST: Expose a source cursor for replay and deduplication.

## Acceptance tests

- Every committed call/media event is appended in the source transaction.
- A crash before broadcast still replays the event from the durable log.
- No second pool or second database is created when the shared store is injected.

## Cross-package impacts

- doors-operation
- doors-store-port
- loom-binding-doors
- app-stores
- app-events

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
