# GUI Integration Amendment — loom-binding-rtx

## Package

- Repository: `/Users/kawata/shyme/loom`
- Package path: `crates/loom-binding-rtx`
- Role: rtx binding after the amendment
- RFC: `crates/loom-binding-rtx/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.3
- Part 17.6

## Required RFC changes

- MUST: Adapt to the amended rtx operation descriptors, shared store and event bus.
- MUST: Use the shared store and event source; do not create a second database.
- MUST: Keep rtx as the strict routine owner and preserve approval, commit and evidence semantics.

## Acceptance tests

- The binding compiles against the amended rtx crates.
- Approval, commit and event conformance tests pass.

## Cross-package impacts

- rtx-core
- rtx-operation
- rtx-eventbus
- loom-core

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
