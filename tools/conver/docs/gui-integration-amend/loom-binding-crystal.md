# GUI Integration Amendment — loom-binding-crystal

## Package

- Repository: `/Users/kawata/shyme/loom`
- Package path: `crates/loom-binding-crystal`
- Role: crystal binding after the amendment
- RFC: `crates/loom-binding-crystal/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 11.3
- Part 17.6

## Required RFC changes

- MUST: Adapt to the amended crystal operation descriptors, OutputFrame sink and RDB store contract.
- MUST: Use the shared store and event source; do not create a second database.
- MUST: Keep crystal as the non-routine execution owner and preserve the upstream error mapping.

## Acceptance tests

- The binding compiles against the amended crystal crates.
- OutputFrame and request conformance tests pass.

## Cross-package impacts

- crystal-core
- crystal-operation
- loom-core

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
