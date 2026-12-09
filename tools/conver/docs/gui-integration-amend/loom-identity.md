# GUI Integration Amendment — loom-identity

## Package

- Repository: `/Users/kawata/shyme/loom`
- Package path: `crates/loom-identity`
- Role: Party binding and qualification
- RFC: `crates/loom-identity/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires this package to expose a
stable in-process contract for the service-layer application. Relevant sections:
- Part 3.2
- Part 17.6

## Required RFC changes

- MUST: Add the gaia subject reference to PartyQualification and expose the current lease and trust-epoch check.
- MUST: Add bind_reference support for external parties and business actors; keep ExternalUnbound distinct from GaiaBound.
- MUST: Forbid automatic binding from a telephone number, SIP account, email, display name or voice.

## Acceptance tests

- An ExternalUnbound party cannot exercise a Gaia-bound operation.
- A stale lease or trust epoch fails closed.

## Cross-package impacts

- loom-binding-gaia
- loom-operation
- loom-core
- app-identity

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
