# GUI Integration Amendment — doors-operation

## Package

- Repository: `/Users/kawata/shyme/doors`
- Package path: `crates/doors-operation`
- Role: 105-operation descriptor metadata and event catalog
- RFC: `crates/doors-operation/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 5.2
- Part 12.1
- Part 17.3
- Part 18.2 UP-PIN-6

## Required RFC changes

- MUST: Add OperationDescriptor metadata for all 105 operations: ID, kind, surface, schemas, streaming, auth, effect, idempotency, approval, evidence and capability.
- MUST: Add an event catalog for call, media, job and runtime events with dot-suffixed types, payload schemas and retention classes.
- MUST: Expose an in-process discovery function for the Unified Operation Gateway.
- MUST: Preserve the existing job completion and certainty semantics.

## Acceptance tests

- Descriptor count equals 105; every event family has a payload schema and retention class.
- Discovery returns the same IDs as the operation specifications.

## Cross-package impacts

- doors-core
- doors-conformance
- loom-binding-doors

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
