# GUI Integration Amendment — loom-operation

## Package

- Repository: `/Users/kawata/shyme/loom`
- Package path: `crates/loom-operation`
- Role: 154-operation descriptor metadata
- RFC: `crates/loom-operation/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 5.2
- Part 12.1
- Part 18.2 UP-PIN-6

## Required RFC changes

- MUST: Add OperationDescriptor metadata for all 154 operations: ID, kind, surface, schemas, streaming, auth, effect, idempotency, approval, evidence and capability.
- MUST: Expose an in-process discovery function for the Unified Operation Gateway.
- MUST: Keep the operation envelope and error vocabulary unchanged.

## Acceptance tests

- Descriptor count equals 154.
- Every External, Ops and Admin operation is discoverable; Internal and HostOnly are excluded from external exposure.

## Cross-package impacts

- loom-core
- loom-codegen
- loom-contract
- loom-types
- app-uog

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
