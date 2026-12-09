# GUI Integration Amendment — rtx-contract

## Package

- Repository: `/Users/kawata/shyme/rtx`
- Package path: `crates/rtx-contract`
- Role: descriptor contract fields
- RFC: `crates/rtx-contract/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 5.2
- Part 12.1

## Required RFC changes

- MUST: Add typed descriptor fields for surface, streaming, auth, effect, idempotency, approval, evidence and capability to the operation contract metadata.
- MUST: Keep the existing OperationDefinition and compatibility judgment unchanged in meaning.
- MUST: Provide a lossless projection from the contract metadata to the Unified Operation Gateway descriptor.

## Acceptance tests

- Descriptor generation from a contract is lossless for every required field.
- Unknown or missing fields fail registration.

## Cross-package impacts

- rtx-operation
- rtx-codegen
- app-uog

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
