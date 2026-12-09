# GUI Integration Amendment — gaia-certificates

## Package

- Repository: `/Users/kawata/shyme/gaia`
- Package path: `crates/protocol/gaia-certificates`
- Role: proof and certificate verification for application identity binding
- RFC: `crates/protocol/gaia-certificates/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md`
requires the application binder to verify a gaia proof, DeviceIncarnation and
revocation state in process. Relevant sections:
- Part 3.2
- Part 17.6
- Part 18.2 UP-PIN-6

## Required RFC changes

- MUST: Expose an in-process proof verification function that returns the SoulId, incarnationId, trust epoch, device identity and revocation state needed by the application binder.
- MUST: Reject a proof with a missing identity public key, an invalid authority-soul binding, a stale lease or a revoked incarnation.
- MUST: Keep the verification result typed and separate from current authorization; a valid historical proof is not current authority.
- MUST: Do not introduce a second identity or key hierarchy.

## Acceptance tests

- A valid proof returns the bound subject reference.
- A revoked incarnation, stale lease or invalid authority binding fails closed.
- The verification result carries the trust epoch and evidence reference.

## Cross-package impacts

- gaia-soul
- gaia-core
- gaia-operation
- loom-binding-gaia
- app-identity

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
