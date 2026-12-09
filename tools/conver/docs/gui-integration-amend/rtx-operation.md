# GUI Integration Amendment — rtx-operation

## Package

- Repository: `/Users/kawata/shyme/rtx`
- Package path: `crates/rtx-operation`
- Role: operation descriptor metadata
- RFC: `crates/rtx-operation/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 5.2
- Part 12.1
- Part 18.2 UP-PIN-6

## Required RFC changes

- MUST: Add OperationDescriptor metadata for the L0-L9 catalogue: ID, kind, surface, schemas, streaming, auth, effect, idempotency, approval, evidence and capability.
- MUST: Expose an in-process discovery function for the Unified Operation Gateway.
- MUST: Keep the five-step Prepare, Validate, Approve, Commit and Reconcile semantics unchanged.

## Acceptance tests

- Descriptor count equals the published catalogue count.
- Every Commit operation carries approval and evidence requirements.

## Cross-package impacts

- rtx-contract
- rtx-core
- rtx-codegen
- rtx-sdk-rust
- rtx-identity
- rtx-tenant
- loom-binding-rtx

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
