# GUI Integration Amendment — loom-binding-doors

## Package

- Repository: `/Users/kawata/shyme/loom`
- Package path: `crates/loom-binding-doors`
- Role: doors binding after the amendment
- RFC: `crates/loom-binding-doors/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.3
- Part 17.6

## Required RFC changes

- MUST: Adapt to the amended doors operation descriptors, commit-time event sink and shared store contract.
- MUST: Use the shared store and event source; do not create a second database.
- MUST: Keep doors as the VoIP engine and preserve session and media semantics.

## Acceptance tests

- The binding compiles against the amended doors crates.
- Call, media and event conformance tests pass.

## Cross-package impacts

- doors-core
- doors-operation
- loom-core

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
