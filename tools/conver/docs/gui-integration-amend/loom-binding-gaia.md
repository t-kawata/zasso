# GUI Integration Amendment — loom-binding-gaia

## Package

- Repository: `/Users/kawata/shyme/loom`
- Package path: `crates/loom-binding-gaia`
- Role: gaia binding after the amendment
- RFC: `crates/loom-binding-gaia/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 3.2
- Part 11.3
- Part 17.6

## Required RFC changes

- MUST: Adapt to the amended gaia operation descriptors, OperationEvent tap and local projection store.
- MUST: Use the shared store and event source; do not create a second database.
- MUST: Keep gaia as the only personality authority and preserve the upstream error mapping.

## Acceptance tests

- The binding compiles against the amended gaia crates.
- Identity and event conformance tests pass.

## Cross-package impacts

- gaia-core
- gaia-operation
- loom-core

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
