# GUI Integration Amendment — gaia-soul

## Package

- Repository: `/Users/kawata/shyme/gaia`
- Package path: `crates/protocol/gaia-soul`
- Role: Soul, Body, incarnation, lease and trust-epoch reference types
- RFC: `crates/protocol/gaia-soul/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md`
requires a stable in-process identity reference for the application binder. Relevant sections:
- Part 3.2
- Part 17.6
- Part 18.2 UP-PIN-6

## Required RFC changes

- MUST: Add a `GaiaSubjectRef` value that carries SoulId, incarnationId, lease identity and trust epoch for a bound subject, and an explicit unbound variant for ExternalUnbound.
- MUST: Expose current lease and trust-epoch freshness checks that the application binder can call before disclosure, send, resume or an irreversible operation.
- MUST: Keep Soul as the only personality root; the value is a reference, not a new identity.
- MUST: Do not add local account, password or brand identity fields.

## Acceptance tests

- A bound subject returns its SoulId, incarnationId, lease and trust epoch.
- A stale or expired lease fails closed.
- An unbound subject cannot be presented as GaiaBound.

## Cross-package impacts

- gaia-certificates
- gaia-core
- gaia-operation
- loom-binding-gaia
- app-identity

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
