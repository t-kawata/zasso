# GUI Integration Amendment — rtx-eventbus

## Package

- Repository: `/Users/kawata/shyme/rtx`
- Package path: `crates/rtx-eventbus`
- Role: shared connection, source cursor and event sink
- RFC: `crates/rtx-eventbus/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.7
- Part 17.2
- Part 17.3

## Required RFC changes

- MUST: Accept the shared DatabaseConnection; append the event in the same transaction that commits the source state.
- MUST: Add a durable source cursor for the application event collector.
- MUST: Add dot-suffixed event type metadata and retention class to the envelope projection.
- MUST: Keep the UUIDv7 composite cursor and typed replay errors.

## Acceptance tests

- A crash before append fails the source commit; a crash after append replays without loss.
- The source cursor is durable and idempotent.

## Cross-package impacts

- rtx-core
- app-events

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
