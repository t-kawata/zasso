# GUI Integration Amendment — rtx-sdk-rust

## Package

- Repository: `/Users/kawata/shyme/rtx`
- Package path: `crates/rtx-sdk-rust`
- Role: Rust SDK surface used by the loom binding
- RFC: `crates/rtx-sdk-rust/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md`
requires the loom binding to reach the amended rtx operation, identity and event
contracts in process. Relevant sections:
- Part 11.3
- Part 17.6
- Part 18.2 UP-PIN-6

## Required RFC changes

- MUST: Adapt the SDK to the amended rtx operation descriptors, identity and tenant references and event bus.
- MUST: Expose a typed in-process call path for the loom binding; do not define a second wire, error or event shape.
- MUST: Preserve approval, commit, reconcile and evidence semantics and the native error mapping.
- MUST: Do not create a second database or a second store.

## Acceptance tests

- The SDK compiles against the amended rtx crates.
- Approval, commit and event conformance tests pass.
- No second envelope, error or event type is introduced.

## Cross-package impacts

- rtx-operation
- rtx-contract
- rtx-core
- rtx-eventbus
- loom-binding-rtx
- loom-upstream-contract

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
