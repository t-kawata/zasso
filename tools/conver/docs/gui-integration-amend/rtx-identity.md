# GUI Integration Amendment — rtx-identity

## Package

- Repository: `/Users/kawata/shyme/rtx`
- Package path: `crates/rtx-identity`
- Role: business principal binding to a gaia subject
- RFC: `crates/rtx-identity/RFC.md`
- Canon: `RFC-GRAPH.json`, `RFC-Dirs-Tree.json`, `Tickets.json`

## Why

The application specification `/Users/kawata/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` requires rtx principals to
carry a gaia-bound subject reference and to fail closed on a stale lease or trust
epoch. Relevant sections:
- Part 3.2
- Part 17.6
- Part 18.2 UP-PIN-6

## Required RFC changes

- MUST: Add a `GaiaSubjectRef` and controller reference to the business principal model; a human principal is bound to a gaia Soul, while service and agent principals carry their controller reference.
- MUST: Add a `bind_reference` operation or function that accepts a verified gaia proof and records the binding; automatic binding from a name, phone number or account is prohibited.
- MUST: Revalidate lease, trust epoch and revocation before an operation that depends on the principal; a stale reference fails closed.
- MUST: Keep rtx Principal, LegalEntity and OrgUnit distinct from personality; they are business actors, not new persons.
- MUST: Use the gaia reference types; do not define a second identity type or a local account.

## Acceptance tests

- A principal without a valid gaia proof is ExternalUnbound and cannot approve an irreversible operation.
- A stale lease or trust epoch rejects the operation.
- No local account or password is created.

## Cross-package impacts

- rtx-operation
- rtx-tenant
- rtx-contract
- rtx-authz
- rtx-approval
- loom-binding-rtx
- app-identity

## Out of scope

- Do not implement the GUI, the Unified Operation Gateway or the App Event Fabric in this package.
- Do not create a second database or a second migration runner.
- Do not change the upstream semantic ownership or finality rules.
