# PX-492 Implementation Gap Register

This register records facts the revised specification must not present as solved.
Each gap names its evidence, the rule that constrains the document, and the owner
that must close it. A gap is not an excuse: it is a measured difference between the
current five systems and the integration target.

| ID | Gap | Evidence | Document rule | Owner |
|---|---|---|---|---|
| GAP-001 | Gaia has no SeaORM store design. | `gaia/SYSTEM-DESIGN.md` describes P2P certificates and encrypted objects; no `sea-orm` store crate or RDB schema is present. | DB-001, DB-003, CRY-001 | gaia |
| GAP-002 | Crystal has no RDB store crate. | `crystal/crates` contains LadyBugDB-oriented core and protocol crates; no `crystal-store-*` or SeaORM store crate is present. | DB-001, DB-003, DB-002 | crystal |
| GAP-003 | Doors native event broadcast is lossy. | `doors/SYSTEM-DESIGN.md` states the broadcast is lossy, produces GapInfo and is not a source of truth for auditing or billing. | EVT-002, EVT-003, EVT-008 | doors |
| GAP-004 | Doors owns a separate database path. | `doors/SYSTEM-DESIGN.md` fixes `~/.doors/data.db` with tenant/client/db mapping. | DB-001, DB-003, DB-007 | doors |
| GAP-005 | No shared connection injection contract exists. | Loom and rtx have store adapters, but no shared `DatabaseConnection` or `AppStores` contract is declared across the five systems. | DB-003 | app host |
| GAP-006 | Table namespaces can collide. | Loom tables such as `activity` and `party` are not prefixed; rtx, doors and crystal tables are declared in their own designs. | DB-004 | app host |
| GAP-007 | LadyBugDB and RDB consistency is undefined. | Crystal uses one LadyBugDB per individual with one writer; no cross-store outbox or reconciliation contract exists in the integration layer. | DB-002, DB-006 | crystal and app host |
| GAP-008 | No single migration runner across five systems. | Each system declares its own migration or schema policy; no ordered global runner or checksum registry exists. | DB-005 | app host |
| GAP-009 | Native transport maturity is uneven. | The five systems define REST, CLI, WebSocket, gRPC, MCP and A2A crates or designs, but implementation status differs. The UOG must call native operation dispatchers, not depend on transport availability. | OPS-001, OPS-004, OPS-008 | each system |
| GAP-010 | Mobile local-server support is constrained. | iOS and Android restrict persistent local listeners and background services. Complete external exposure is guaranteed on desktop and server; mobile is an ADR-governed exception. | SRV-004, EXC-001 | app host |
| GAP-011 | Absolute zero leakage is not provable. | A compromised OS, screen capture or memory inspection can observe displayed plaintext. The specification requires zero avoidable leakage and records residual risk. | CRY-007, SEC-001 | app host |
| GAP-012 | Slack, Teams and Email translation is absent. | Loom has no translation surface for those external services in this scope. | OPS-006, D9 | loom |
| GAP-013 | The full SDK is future work. | The Unified Operation Gateway descriptor registry is the prerequisite; no generated SDK is in this ticket. | OPS-009 | future SDK ticket |

## Required behavior

- The specification MUST name each gap and MUST NOT describe the corresponding
  capability as implemented.
- A gap closes only with a measured implementation and a conformance test; a
  design document alone does not close it.
- The gap register is part of the normative reading of the specification.
