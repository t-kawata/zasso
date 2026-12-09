# GUI Integration Amendment — gaia-operation

## Package

- Repository: `/Users/kawata/shyme/gaia`
- Package path: `crates/protocol/gaia-operation`
- Role: operation catalog and descriptor metadata
- RFC: `crates/protocol/gaia-operation/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 5.2
- Part 12.1
- Part 17.3
- Part 18.2 UP-PIN-6

## Required RFC changes

- MUST: Add a machine-readable OperationDescriptor for every CoreOperation: operationId, nativeOperationId, kind, surface, inputSchemaRef, outputSchemaRef, errorSchemaRef, streaming, auth, effect, idempotencyScope, approvalRequired, evidenceRequired and capability.
- MUST: Add a machine-readable OperationEvent registry: eventType with the .vN suffix, payloadSchemaRef, retentionClass, visibilityDefault and redactionProfile.
- MUST: Add an in-process discovery function that returns the descriptor and event registry for the Unified Operation Gateway; do not require a transport listener.
- MUST: Classify every operation as External, Ops, Admin, Internal or HostOnly; Internal and HostOnly are never externally exposed.

## Acceptance tests

- A conformance test proves the descriptor count equals the CoreOperation catalog count.
- Every event type has a payload schema and a retention class.
- The discovery function returns the same IDs as the RFC and schema tables.

## Cross-package impacts

- gaia-core
- gaia-ports
- gaia-soul
- gaia-certificates
- gaia-rest
- gaia-websocket
- gaia-cli
- gaia-grpc
- gaia-mcp
- gaia-a2a
- loom-binding-gaia

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
