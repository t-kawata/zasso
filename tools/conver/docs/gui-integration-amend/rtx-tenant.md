# GUI Integration Amendment — rtx-tenant

## Package

- Repository: `/Users/kawata/shyme/rtx`
- Package path: `crates/rtx-tenant`
- Role: legal entity and organizational unit controller references
- RFC: `crates/rtx-tenant/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires legal entities and
organizational units to carry a gaia-bound controller reference and to preserve
tenant isolation. Relevant sections:
- Part 3.2
- Part 17.6
- Part 18.2 UP-PIN-6

## Required RFC changes

- MUST: Add a `GaiaControllerRef` to LegalEntity and OrgUnit; the reference identifies the controlling gaia subject or legal entity and is not a new personality.
- MUST: Revalidate the controller reference and trust epoch when a tenant-scoped operation is authorized; a stale reference fails closed.
- MUST: Keep cross-tenant access impossible without an active bilateral grant and evidence.
- MUST: Do not store a second identity or a local account in the tenant model.
- MUST: Use the gaia reference types; do not define a second controller identity type.

## Acceptance tests

- A legal entity without a valid controller reference cannot authorize an irreversible operation.
- A stale trust epoch rejects the operation.
- Cross-tenant access without a grant is rejected.

## Cross-package impacts

- rtx-identity
- rtx-operation
- rtx-authz
- loom-binding-rtx
- app-identity

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
