# GUI Integration Amendment — crystal-core

## Package

- Repository: `/Users/kawata/shyme/crystal`
- Package path: `crates/crystal-core`
- Role: durable OutputFrame sink, RDB store and Individual binding
- RFC: `crates/crystal-core/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.4
- Part 17.2
- Part 17.6
- Part 18.2 UP-CRYSTAL-STORE

## Required RFC changes

- MUST: Add a durable OutputFrame sink in the commit or publish path so every frame is appended before it can be lost; expose a source cursor.
- MUST: Add a crystal RDB store contract that accepts the shared DatabaseConnection and uses only its assigned table prefix or schema; the LadyBugDB remains the per-individual graph store.
- MUST: Add an Individual binding reference to a gaia subject and controller; do not create a new personality.
- MUST: Define the RDB and LadyBugDB consistency contract through an outbox or rebuildable projection.
- MUST: If the RDB store is a separate package, add `crystal-store-seaorm` to RFC-Dirs-Tree and Tickets; do not hide it in crystal-core.

## Acceptance tests

- No OutputFrame is lost between commit and subscription; replay deduplicates.
- The RDB store uses the shared connection and one migration runner.
- An Individual with a stale gaia reference fails closed.

## Cross-package impacts

- crystal-operation
- crystal-bootstrap
- crystal-protocol-types
- crystal-protocol-execution
- loom-binding-crystal
- app-stores
- app-events

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
