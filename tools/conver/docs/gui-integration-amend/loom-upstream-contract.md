# GUI Integration Amendment — loom-upstream-contract

## Package

- Repository: `/Users/kawata/shyme/loom`
- Package path: `crates/loom-upstream-contract`
- Role: upstream-neutral DTOs for the loom binding crates
- RFC: `crates/loom-upstream-contract/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md`
requires the loom bindings to carry the amended gaia, crystal, rtx and doors
references and event metadata without duplicating upstream contracts. Relevant
sections:
- Part 3.2
- Part 11.3
- Part 17.6
- Part 18.2 UP-PIN-6

## Required RFC changes

- MUST: Add the gaia subject and controller references, shared store and event source references and descriptor metadata needed by the binding crates.
- MUST: Preserve upstream ownership, error mapping and canonical types; do not create a second identity or event vocabulary.
- MUST: Keep the DTOs upstream-neutral and serializable without secrets.
- MUST: Reference the gaia subject and controller types; do not define a second identity type.
- MUST: Do not create a second database or a second store.

## Acceptance tests

- DTO round-trip tests preserve the gaia subject, controller, descriptor and event references.
- No second identity, envelope, error or event type is introduced.
- The binding crates compile against the amended DTOs.

## Cross-package impacts

- loom-binding-gaia
- loom-binding-crystal
- loom-binding-rtx
- loom-binding-doors
- loom-core
- loom-ports

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
