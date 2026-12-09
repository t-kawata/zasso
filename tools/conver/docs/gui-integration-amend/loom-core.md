# GUI Integration Amendment — loom-core

## Package

- Repository: `/Users/kawata/shyme/loom`
- Package path: `crates/loom-core`
- Role: event tap, subscription and shared composition
- RFC: `crates/loom-core/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.7
- Part 17.2
- Part 17.3
- Part 17.4

## Required RFC changes

- MUST: Add a durable event tap for the application event collector with a source cursor; keep subscription.open, ack and resume with ReplayGap.
- MUST: Accept the shared store and injected event sink; do not create a private database.
- MUST: Expose the event bus and operation dispatcher to the application host in process.
- MUST: Keep the 154-operation semantics and evidence chain.

## Acceptance tests

- Every committed event is captured in the source transaction; replay from a cursor has no loss within retention.
- A slow subscriber receives a gap and resynchronizes.

## Cross-package impacts

- loom-store
- loom-operation
- loom-upstream-contract
- loom-ports
- app-events
- app-uog

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
