# GUI Integration Amendment — crystal-operation

## Package

- Repository: `/Users/kawata/shyme/crystal`
- Package path: `crates/crystal-operation`
- Role: operation catalog and OutputFrame event metadata
- RFC: `crates/crystal-operation/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 5.2
- Part 12.1
- Part 17.3
- Part 18.2 UP-PIN-6

## Required RFC changes

- MUST: Add OperationDescriptor metadata for every operation and for the seven facade functions open, submit, attach, inspect_task, request_cancel, export_seed and import_seed.
- MUST: Add an OutputFrame event registry with dot-suffixed event types, payload schema references, retention classes and visibility.
- MUST: Expose an in-process discovery function for the Unified Operation Gateway.
- MUST: Keep the operation catalogue independent from the RDB store implementation.

## Acceptance tests

- Descriptor count equals the operation catalogue count; every facade function has a descriptor.
- Every OutputFrame kind has an event type and payload schema.
- Discovery returns the same IDs as the RFC.

## Cross-package impacts

- crystal-core
- crystal-bootstrap
- crystal-protocol-types
- crystal-conformance
- loom-binding-crystal

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
