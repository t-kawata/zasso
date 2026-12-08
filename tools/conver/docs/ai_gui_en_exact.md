# Conver Service-Layer and GUI Surface Integration Specification (loom family)

**Status:** normative implementation specification
**Revision:** PX-492
**Scope:** service-layer composition and GUI surface for gaia, crystal, doors, rtx and loom
**Supersedes:** the Tauri v2 reference specification retained as Appendix E

> This specification is the normative layer. Appendix E is a byte-preserved,
> non-normative information asset. Where Appendix E and Parts 0-10 differ,
> Parts 0-10 prevail and Appendix E MUST NOT be implemented as normative.

## Part 0 — Scope, Business Strategy, and Normative Language

### 0.1 Normative keywords and identifiers

MUST and MUST NOT are absolute. SHOULD is mandatory unless a recorded exception
exists. MAY is optional. Rule identifiers use the families SRV, DB, ID, CRY, OPS,
EVT, BRD, SUR, SEC, EXC and VER. Decision identifiers use D1-D12 with
sub-decisions D1.1 and so on. Every rule carries a requirement, an applicability
scope, a verification method, an enforcement mechanism and a source.

### 0.2 Product and business strategy

The five systems form one common backend. Gaia is the P2P social and economic
substrate: Soul, Body, incarnation, lease, trust epoch, Forum, participation,
rights, assets, transactions and social finality. Crystal interprets original
requests and executes non-routine work through capability assets. Rtx executes
strict routine business under authority, approval, Commit, Reconcile and
evidence. Doors is the SIP and VoIP engine. Loom is the communication and
integration front that owns Activity, Interaction, Session, Delivery, Handoff,
Consent and Obligation.

The business strategy is unbounded rebranding over this common backend. A new
service is a signed brand pack plus a capability manifest, not a backend fork and
not a GUI code fork. The specification therefore separates invariant service and
surface behavior from variant brand data. It is strongly optimized to the loom
family and this business; it does not define a universal backend abstraction.

### 0.3 Non-goals

- Implementing the backend service layer, UOG, AEF, crypto, brand-pack runtime or
  SDK is out of scope for PX-492; the ticket defines the normative contract.
- Slack, Teams and Email translation are future loom channel bindings. They are
  not part of this release.
- A GUI-only capability is prohibited. Every capability has a headless operation
  path.
- A second database, a separate backend per brand and a separate cryptographic stack per brand are prohibited.

### 0.4 Decision register

| Decision | Statement | Sub-decisions |
|---|---|---|
| D1 | In-process crate coupling and one unified build | D1.1 in-process coupling; D1.2 one Cargo build; D1.3 no internal upstream interfaces; D1.4 four-reason exception ADR; D1.5 no convenience servers |
| D2 | Single RDB plus LadyBugDB database set | D2.1 one RDB per deployment; D2.2 LadyBugDB; D2.3 shared connection; D2.4 ownership prefixes; D2.5 one migration runner; D2.6 outbox or saga; D2.7 tenant isolation; D2.8 backup and disaster recovery; D2.9 per-deployment boundary |
| D3 | Gaia is the only personality authority | D3.1 gaia identity roots; D3.2 identity binding map; D3.3 no account in the GUI; D3.4 revocation propagation; D3.5 brand has no identity |
| D4 | Common crypto and zero avoidable leakage | D4.1 gaia crypto root; D4.2 app-security facade; D4.3 DeviceAppKeyEnvelope and LocalStoreKeyGrant; D4.4 one symmetric suite; D4.5 encrypted cache and fields; D4.6 remote wipe; D4.7 residual risk |
| D5 | Unified Operation Gateway for complete external operation exposure | D5.1 one gateway; D5.2 Operation Descriptor Registry; D5.3 dispatcher; D5.4 six transports; D5.5 namespaced IDs; D5.6 surface classification; D5.7 app identity and consent; D5.8 coverage and drift; D5.9 SDK generation |
| D6 | App Event Fabric with exhaustive durable capture | D6.1 one fabric; D6.2 source taps and sinks; D6.3 in-transaction append; D6.4 event envelope; D6.5 subscription; D6.6 WebSocket and gRPC; D6.7 Tauri bridge; D6.8 ReplayGap; D6.9 backpressure; D6.10 media excluded; D6.11 capture, delivery and visibility |
| D7 | Brand packs and capability manifests | D7.1 brand pack; D7.2 invariant and variant; D7.3 data-only pack; D7.4 no code fork; D7.5 capability manifest; D7.6 locales, contrast and accessibility; D7.7 signed runtime pack and rollback; D7.8 brand is not tenant, Forum or identity |
| D8 | Strong optimization to the loom family | D8.1 strong optimization; D8.2 no universal backend abstraction; D8.3 five systems are the reference profile |
| D9 | Current channel scope | D9.1 no Slack, Teams or Email translation; D9.2 future loom channel binding; D9.3 capability-gated availability |
| D10 | Exception ADR for process or transport separation | D10.1 four hard reasons; D10.2 local IPC preferred; D10.3 no second database; D10.4 periodic review |
| D11 | Surface kernel | D11.1 communication canvas; D11.2 interpretation canvas; D11.3 strict routine canvas; D11.4 identity, consent and disclosure canvas; D11.5 obligation, handoff and evidence canvas; D11.6 state lattice |
| D12 | Zero-gap verification | D12.1 validators; D12.2 Red evidence; D12.3 negative fixtures; D12.4 named findings; D12.5 CI; D12.6 preservation |
| D13 | Implementation blueprint | D13.1 workspace tree; D13.2 Cargo and BUNDLE-MANIFEST; D13.3 in-process API contracts; D13.4 AppStores and migrations; D13.5 identity and crypto API; D13.6 UOG and AEF wire schemas; D13.7 surface screens and vertical slices; D13.8 conver execution map and traceability |
| D14 | Implementation closure and corrections | D14.1 tenant keys and DDL; D14.2 event registry and retention; D14.3 subscription, certainty and errors; D14.4 crypto and identity types; D14.5 server, CLI, tests and Makefile; D14.6 native pins and slice IDs; D14.7 ticket dependencies; D14.8 brand and capability schemas; D14.9 admin, token, scopes and consent; D14.10 Tauri, router, i18n and CSP; D14.11 performance, backup and mobile; D14.12 appendices, traceability and open items; D14.13 upstream pin register and start conditions |

## Part 1 — Deployment Topology and In-Process Composition

### 1.1 One application host, two shells

The Tauri v2 application is one Rust application host with two shells: the GUI
webview and the external operation surface. The host links loom and, through
loom, gaia, crystal, doors and rtx as Rust crates. The host owns the database set,
the crypto facade, the Unified Operation Gateway and the App Event Fabric. The
Tauri application starts the Unified Operation Gateway with all six transports,
including the loom namespace, so local external applications can exercise the
complete external operation surface. The webview is a shell; it holds no business
authority, no database and no secret.

A headless deployment runs the same host without the webview. A server deployment
runs the same host with a server database and external clients. A browser client
is an external client of the host. The in-process composition is the same in every
deployment; only the shell and the database backend differ.

### 1.2 In-process crate coupling

SRV-001: the GUI and loom MUST use gaia, crystal, doors and rtx as Rust crates.
SRV-002: the application host, loom and the four systems MUST build in one Cargo
build graph with pinned path dependencies. The build is pinned by
`BUNDLE-MANIFEST.json`, which records package, path, version and upstream design
hashes. A hash mismatch fails the build.

The dependency graph MUST contain one runtime, one tracing stack, one crypto
provider and one database driver family. `cargo deny` or an equivalent gate
rejects duplicate versions that would create two contracts or two connection
pools. Feature selection MUST NOT enable two mutually exclusive database backends
in one deployment.

SRV-003: the REST, CLI, WebSocket, gRPC, MCP and A2A interfaces of gaia, crystal,
doors and rtx are external boundaries. They MUST NOT be used as internal RPC
between the host and those systems. Internal calls are direct crate calls. The six
interfaces exist so that external consumers can use a system when needed; they are
not a checklist that the GUI must expose as the GUI's own surface.

SRV-005: removing the GUI MUST leave every capability reachable through the host
and the Unified Operation Gateway. No capability may exist only in the webview.

### 1.3 Process and transport exceptions

SRV-004 and EXC-001: a process boundary or an internal transport call is
permitted only for one of four hard reasons:

1. embedding is technically impossible (browser-only runtime, incompatible ABI,
   OS sandbox, or an unavoidable external service);
2. hard real-time or fault isolation cannot be met with panic boundaries, tasks
   and resource limits;
3. a contract mandates process security isolation for secrets or privileges;
4. the component runs on another machine by product requirement.

EXC-002: a local IPC channel or sidecar is preferred over a network server.
EXC-003: an exception MUST NOT create a second database or bypass the single
database set. EXC-004: every exception carries an ADR with threat model, latency
and consistency analysis, failure and recovery, authentication, version pinning,
audit and conformance tests, and is reviewed periodically. Operational
convenience is not a reason for separation.

### 1.4 Startup order and trust boundaries

The host starts in this order: crypto and identity initialization; database
connection and migration; system initialization; Unified Operation Gateway and
App Event Fabric; GUI shell. No operation endpoint is exposed before identity,
database and authorization are ready.

The Tauri IPC boundary and the external application boundary are separate. The
webview uses typed Tauri IPC. External applications use the Unified Operation
Gateway. Tauri capabilities limit the webview; they are not business
authorization. Business authorization is performed by the native operation
pipeline of each system.

## Part 2 — Single RDB and LadyBugDB Database Set

### 2.1 The database set

DB-001: one RDB instance serves all five systems in a deployment. DB-002:
LadyBugDB is a first-class member of the database set and remains crystal graph
storage, one per individual with one writer. The database set is the RDB plus the
LadyBugDB instances. DB-010: single means one per deployment boundary; it is not
one global Gaia ledger. Gaia P2P state remains external and is verified through
gaia objects and proofs.

### 2.2 Shared connection and ownership

DB-003: the application host constructs one SeaORM v2.x connection and pool and
injects it into every store adapter through an `AppStores` composition root. A
system store adapter MUST NOT create a second pool or a second database. DB-004:
each system owns a fixed table prefix or schema: `loom_`, `rtx_`, `doors_`,
`crystal_` and `gaia_`. A system MUST NOT write another owner's tables. Cross-owner
reads and writes go through native operations or ports, not raw SQL joins.

DB-005: one migration runner applies all system migrations in dependency order.
Each migration has an owner, a version, a checksum, a dry-run and a rollback or
forward-fix policy. Startup fails closed if a checksum, version or schema probe
does not match. The runner takes a backup or a verified snapshot before an
irreversible migration.

DB-006: cross-owner atomicity uses an outbox or a saga with idempotent
compensation. The specification does not assume a distributed transaction across
systems even though the RDB is shared.

DB-007: every tenant-owned table carries a tenant or scope key. The store adapter
enforces the key on every read and write. Cross-tenant or cross-Forum access
requires an explicit grant and the intersection of both scopes.

### 2.3 Engine compatibility

SQLite, MySQL and PostgreSQL are supported through SeaORM v2.x. Raw SQL is
prohibited in the integration layer. Column types carry explicit lengths. Upserts
use the builder API. SQLite uses WAL, foreign keys and a bounded busy timeout; one
process owns the file and concurrent processes are prohibited. Server deployments
use PostgreSQL or MySQL with connection limits, backups and point-in-time
recovery.

### 2.4 LadyBugDB lifecycle and consistency

The host manages LadyBugDB creation, schema version, archive, delete, export and
import. The RDB holds the individual registry, file location, schema version,
backup manifest and cross-store outbox. LadyBugDB writes and RDB projections are
linked by an outbox or a rebuildable projection; a mismatch fails closed and
triggers reconciliation. Backup and restore cover the RDB and every LadyBugDB
instance as one set. LadyBugDB files, WAL, temporary files and backups are
encrypted. Only the crystal DB worker holds a LadyBugDB connection; no raw
connection escapes to another system.

### 2.5 Backup, disaster recovery and encryption

DB-008: backup, restore and verification cover the whole database set. Restore
is tested, not assumed. DB-009: the database set uses at-rest encryption and
field-level envelope encryption for sensitive fields through app-security. Keys
are never stored beside the backup. A key rotation is transactional and
rollback-capable. The database is not a secret store.

## Part 3 — Gaia-Only Identity and Authority

### 3.1 The only personality root

ID-001: Soul, Body, DeviceIncarnation, SoulEpochLease, TemporalHealthLease,
trust epoch, identity and authority keys, eKYC credentials and social finality
are gaia. No other system creates a personality.

### 3.2 Identity binding map

ID-002: every other identifier is a reference or a business actor bound to gaia.

| Layer | Identifier | Nature | Binding to gaia |
|---|---|---|---|
| gaia | SoulId, IncarnationId, Body keys, lease, trust epoch | personality root | root |
| loom | PartyId and PartyQualification | coordination reference | GaiaBound or ExternalUnbound; never auto-bound |
| crystal | IndividualId | accounting and asset scope | carries a gaia subject reference and controller |
| rtx | PrincipalId, LegalEntityId, OrgUnitId | business actor | human principals bind to gaia; legal entities and organizational units carry a gaia-bound controller |
| doors | AccountId, tenant, client_key | channel account | optional gaia subject reference; the account is not a person |
| brand | none | packaging | no identity; membership is an authorization grant |

ID-003: the GUI creates no account and no password store. Brand onboarding is a
presentation over the gaia binding flow. A telephone number, SIP account, email
address, display name or voice sample MUST NOT bind a Soul automatically.

ID-004: lease expiry, trust epoch change, unlink, controller change and revocation
propagate to every reference, cached disclosure and local key grant. A stale
reference fails closed. Historical retention is separate from present use.

ID-005: brand membership is an authorization grant referencing gaia subjects. It
is not a new personality, tenant or Forum.

## Part 4 — Common Crypto and Zero Avoidable Leakage

### 4.1 Crypto root and facade

CRY-001: gaia is the root of identity and signing. Gaia uses ML-DSA-65 identity and
authority keys, DeviceIncarnation, KeyEnvelope and KeyEnvelopeV2, content
encryption and OperationEvent signatures. CRY-002: app-security is the single
application crypto facade. It owns device and application key pairs, local store
keys, key derivation, rotation, revocation and wipe.

CRY-003: gaia is extended minimally with a DeviceAppKeyEnvelope and a
LocalStoreKeyGrant. The envelope binds an application instance key to a Soul,
Body, incarnation, tenant and expiry. The grant authorizes a local store key for a
named scope. No parallel identity or key system is created.

CRY-004: one audited symmetric suite is used for envelope encryption across every
brand. The reference suite is XChaCha20-Poly1305 with a versioned key identifier,
a 24-byte nonce, associated data binding the tenant, scope and key version, and a
32-byte key. A brand cannot select its own suite.

CRY-008: a distributed application embeds no global backend credential. Each
installation authenticates with a per-device application key bound to gaia and a
short-lived token. A leaked binary therefore does not yield a shared backend
secret.

### 4.2 Local persistence and interface boundary

CRY-005: local caches, outboxes, cursors and sensitive database fields are
encrypted at rest. No plaintext is persisted. Keys live in the OS keystore,
Secure Enclave, TPM or an equivalent protected store, not beside the data. Secrets
are zeroized after use where the platform permits.

SEC-001: tokens, keys, raw eKYC, customer ledgers and original media never enter
the webview, logs, notifications, clipboard, crash reports or telemetry. The
webview receives only the minimum display data for the current recipient-specific
view. The Rust host performs decryption and redaction before IPC.

### 4.3 Threat model and residual risk

The threat model includes a lost or stolen device, a malicious local application,
a compromised webview, cross-site scripting, developer tools, clipboard capture,
screen capture, notifications, logs, crash reports, telemetry and a shared OS
account.

CRY-006: device loss triggers gaia-rooted revocation, key rotation and a local
wipe. CRY-007: the target is zero avoidable leakage. A compromised OS, screen
capture or memory inspection can observe displayed plaintext; these residual
platform risks are documented and accepted. The specification does not claim
absolute zero under a compromised platform.

SEC-002: the Tauri shell uses a strict Content Security Policy and
least-privilege capabilities. Remote code, `eval`, unsanitized HTML and
untrusted remote configuration are prohibited. SEC-003: telemetry is off by
default or sanitized, free of personal data and namespaced per brand.


## Part 5 — Unified Operation Gateway

### 5.1 Why the gateway exists

Loom exposes 154 operations. Doors exposes 105 operations. Rtx publishes a
L0-L9 operation catalogue. Crystal carries 29 operations and 31 sequences. Gaia
uses a canonical CoreOperation with signed OperationEvents. Loom's surface is a
curated coordination layer and is not the union of those catalogues. A complete
external operation surface therefore requires a gateway in the application host.

### 5.2 Gateway architecture

OPS-001: one Unified Operation Gateway runs in the application host. OPS-002: an
Operation Descriptor Registry is generated from each system's native catalogue.
A descriptor carries the namespaced ID, native ID, contract version, kind,
surface, input, output and error schemas, streaming mode, authentication and
consent requirements, effect class, idempotency scope, approval and evidence
requirements, capability and availability, resource limits and deprecation.

OPS-003: the dispatcher validates the request, checks app identity and user
consent, checks tenant and scope, applies idempotency and deadlines, constructs
the native operation context and invokes the native crate-level operation
directly. It maps the result into a common envelope without reimplementing
business semantics, authorization or evidence.

OPS-004: six transport frontends share one dispatcher: REST, CLI, WebSocket,
gRPC, MCP and A2A. REST uses unary requests and server-sent events for streams.
WebSocket multiplexes subscriptions. gRPC uses unary and streaming RPCs. MCP
exposes tools and resources. A2A exposes tasks and artifacts. The CLI exposes a
command tree. No transport may fake a stream that the native operation does not
provide.

OPS-005: operation IDs are namespaced as `system.native_operation_id`, for
example `loom.activity.open`, `rtx.run.case.commit`, `doors.call.make`,
`crystal.request.submit` and `gaia.core.<operation>`. A collision is a build
failure.

### 5.3 Surface classification and security

OPS-006: every operation is classified as External, Ops, Admin, Internal or
HostOnly. External operations are exposed by default. Ops and Admin operations
require an explicit admin policy, an application scope, step-up consent and an
audit record. Internal and HostOnly operations are outside the external surface.

OPS-007 and SEC-005: an external application registers a gaia-rooted application
identity, presents a code signature where the OS provides one, requests scopes and
receives a short-lived audience-bound token after user consent. SEC-004: wildcard
operation or event access requires explicit consent and an admin scope. SEC-006:
admin operations require a separate step-up. Local sockets and loopback listeners
authenticate the application; loopback is not an authorization boundary.

### 5.4 Coverage, drift and SDK

OPS-008: a coverage matrix proves that every externally exposable native
operation has exactly one descriptor, that no descriptor is orphaned, and that a
catalogue change fails the build until the registry is regenerated. OPS-009: a
future SDK is generated from the descriptor registry and connects only to the
gateway; it does not bind an upstream native transport.

| Transport | Request shape | Stream shape | Discovery |
|---|---|---|---|
| REST | operation request | server-sent events | operation list and schema |
| CLI | command tree | stream output | list and describe |
| WebSocket | multiplexed request frames | subscription frames | hello and capabilities |
| gRPC | unary RPC | server, client or bidirectional stream | reflection and proto |
| MCP | tool call | progress notification | tools and resources |
| A2A | task | streaming and artifacts | agent card and skills |

## Part 6 — App Event Fabric

### 6.1 Capture at the commit boundary

EVT-001: one App Event Fabric runs in the application host. EVT-002: every system
provides a durable ordered event tap or an in-transaction sink. EVT-003: the
primary capture is an append to `app_event_log` in the same transaction that
commits the source state. If the append fails, the source commit fails.

EVT-012: each system MUST emit an event for every committed state change that an
external subscriber can observe. A state change with no event is a source defect;
the fabric cannot reconstruct what the source never emitted.

| System | Durable source | Capture rule |
|---|---|---|
| rtx | `rtx_event_bus_log` | tail the in-transaction log with its UUIDv7 cursor |
| loom | `event_bus_log` and subscription cursors | tail the durable log; keep disclosure checks |
| gaia | `OperationEvent` with sequence, previous hash and signature | tap the ordered operation event stream |
| crystal | `OutputFrame` plus a durable sink | append the committed frame in the source transaction |
| doors | commit-time durable sink | the native lossy broadcast is insufficient; append at the commit boundary |

Doors broadcast is lossy and is not an audit source. It MUST NOT be the capture
source for the exhaustive guarantee.

### 6.2 Event envelope and order

EVT-004: `app_event_log` carries `app_event_id` (UUIDv7), an
`(occurred_at_ms, app_event_id)` cursor, source system, source event ID, source
sequence, source cursor, tenant, Forum, scope identifiers, event type, schema
version, occurrence and record time, causation and correlation, canonical
payload, visibility, redaction profile, evidence reference and a dedup key.

The composite cursor gives a total order without a tenant-wide counter. Source
sequence preserves order within a source. Cross-source order is append order; it
does not claim causal order. Deduplication uses `(source_system,
source_event_id)`. An unknown event type is forwarded with its schema version and
raw payload; it is never dropped.

### 6.3 Subscription semantics

EVT-005: `subscribe(filters, cursor?, snapshot?)` returns a subscription ID, a
snapshot and a snapshot barrier. Events after the barrier are delivered. `ack`
advances a durable cursor. `resume` replays from a cursor. EVT-008: an expired
cursor returns an explicit ReplayGap and a snapshot resynchronization path; it
never silently jumps. Multiple subscribers have independent cursors. Delivery is
at least once; duplicates are deduplicated by `app_event_id`. Exactly once is not
claimed.

EVT-009: a slow subscriber receives a bounded queue and a gap; it never blocks the
source or other subscribers. A filtered-out event is a policy skip, not a gap.
Capture completeness, delivery completeness and subscriber visibility are
distinct guarantees (EVT-011).

### 6.4 External and webview transports

EVT-006: external applications receive events over WebSocket and gRPC. WebSocket
uses subscribe, subscribed, event, batch, gap, ack, resume, unsubscribe and error
frames. gRPC uses a bidirectional subscription with the same control messages.
Both share the same subscription manager and redaction rules.

EVT-007: the Tauri webview subscribes through Tauri IPC and a typed channel to the
same event log. The built-in fire-and-forget event call is not sufficient for
durable replay. The webview resumes from its last acknowledged cursor after a
reload; an expired cursor triggers a snapshot resynchronization. The webview has
the same capture and replay capability as an external subscriber within its
authorization; a narrow default filter is a UI choice, not a capability limit.

The GUI default is a narrow subscription for the active screen, Activity,
Interaction, Session or Execution. A wildcard diagnostic subscription requires
explicit consent. EVT-010: audio and video frames use stream channels; the event
bus carries state, lifecycle, control, delivery, approval and evidence events.

## Part 7 — Surface Kernel

### 7.1 Communication canvas

SUR-001: the primary surface is organized around Activity, Interaction, Session,
Content, Stream, Delivery and Context. It shows participants, participation
rights, channel and modality, delivery observation level, context disclosure and
open obligations. Delivery distinguishes local acceptance, provider acceptance,
destination delivery, presentation, playback, read and explicit acknowledgement.
Disconnect is not cancellation, reconnect is not re-execution and replay is not
business resumption. Session control covers hold, unhold, transfer and DTMF; a
SIP transfer is not a business Handoff.

### 7.2 Request interpretation canvas

SUR-002: crystal requests show the original request, clauses, assumptions,
ambiguity, contradiction, incompleteness, clarification requests, progress
frames, partial results, final results, assessment and terminal state. Model
output is a proposal or assessment; it has no authority over authorization,
approval, obligation discharge or finality.

### 7.3 Strict routine canvas

SUR-003: rtx operations show Prepare, Validate, Approve, Commit and Reconcile.
Approval is bound to the target, operation, canonical input digest, definition
version, state version and expiry. A change invalidates the approval. The surface
shows the effect summary, irreversibility, presentation text, approval digest,
segregation of duties and expiry. Commit re-evaluates authority, approval and
preconditions. Commit is never optimistic. A missing audit record is an operation
failure. OutcomeUnknown is a state and is reconciled, not converted to a binary
result.

### 7.4 Identity, consent and disclosure canvas

SUR-004: the surface shows gaia qualification, ExternalUnbound and GaiaBound,
participation, lease and trust epoch, granular consent purposes, region, expiry and
evidence, recipient-specific disclosure and disclosure receipts. Consent covers
recording, recognition, AI processing, translation, summarization, analytics,
training and third-party disclosure separately. Withdrawal stops future
processing and disclosure but does not erase past delivery, lawful retention or
occurred effects. A new participant does not receive full history by default.

### 7.5 Obligation, handoff and evidence canvas

SUR-005: open obligations, deadlines, discharge evidence, handoff stages,
accepted and residual obligations, and evidence verification are visible.
Closure requires discharge or lawful transfer evidence. A call transfer and a
business handoff are separate. Evidence references are shown with their
verification state; the surface does not claim finality beyond the evidence.

### 7.6 State lattice

SUR-006: the surface uses a state lattice, not a three-state loader. The states
include Loading, Empty, Error, Pending, Partial, Confirmed, Disputed, Unknown,
Stale, Queued, AwaitingConsent, AwaitingApproval, AwaitingDelivery,
AwaitingHandoff, ManualDecisionRequired and Unsupported. The state of Unknown is
displayed as Unknown. Completion is never inferred from an unmeasured outcome.
An unavailable capability is displayed as Unsupported or Unknown according to the
capability probe.

## Part 8 — Brand Packs and Capability Manifests

### 8.1 Brand pack contract

BRD-001: a brand is a signed data pack plus a capability manifest. BRD-002: the
surface kernel is invariant; brand tokens, copy, locales, navigation, legal text,
support links and telemetry namespace are variant. BRD-003: a brand pack contains
no executable code and no secret. BRD-007: a runtime brand pack is signed,
versioned and rollback-capable.

A brand pack carries an identifier, version, signature, tokens for color,
typography, spacing, radius and motion, copy keys, locale set, navigation
composition, legal texts, support links, icons, application identifiers and a
telemetry namespace. It does not carry identity, database, crypto, authorization
or backend endpoints beyond a declared deployment profile.

### 8.2 Capability manifest and feature truthfulness

BRD-005: a capability manifest declares the exposed operations, screens, channels,
required backend capabilities, required locales, target operating systems and
degraded modes. At startup the host probes the backend capability state. A
required capability that is Unsupported or Unknown prevents the affected feature
from being presented as available. The interface shows the truthful state.

### 8.3 No forks and no brand-specific backend

BRD-004: domain code contains no brand-specific branch, no brand-specific backend
call and no brand-specific state model. BRD-008: brand is not tenant, Forum or
identity. A brand may share a deployment with other brands; isolation is enforced
by tenant and scope, not by the brand name.

BRD-006: every brand pack passes locale parity, WCAG AA contrast, keyboard
navigation, focus visibility and reduced-motion and reduced-transparency checks.
A brand cannot weaken the invariant accessibility rules.

Liquid Glass is one reference brand pack. It is not a universal requirement.

## Part 9 — Platform, Security, and Release

### 9.1 Five-OS matrix

The mandatory platform matrix is macOS ARM64, Windows 11 ARM64, Windows AMD64,
Ubuntu 26.04 ARM64 and an Ubuntu AMD64 container. Each target receives a minimal
functional verification. Desktop and server deployments carry the complete
external operation and event guarantee. A mobile local listener is subject to the
OS sandbox and requires an exception ADR; it does not weaken the desktop or
server guarantee.

Network-touching development and testing use the native network laboratory and
packet inspection before completion.

### 9.2 Security baseline

The host uses least-privilege Tauri capabilities, a strict Content Security
Policy, an origin allowlist for local clients, bounded request sizes, rate limits
and per-application quotas. External content is untrusted; prompt injection,
attachment macros, HTML, URLs and DTMF cannot become authority. Inputs are schema
validated before dispatch. Secrets are never logged or serialized into events,
receipts or errors. A production build masks internal paths and database details.

### 9.3 Telemetry and accessibility

Telemetry is off by default or sanitized, aggregated, free of personal data and
namespaced per brand. Crash reports exclude payloads, secrets and personal data.
Accessibility is a release gate: semantic structure, keyboard operation, visible
focus, screen-reader labels, contrast and reduced-motion behavior. Sensitive
screens declare their capture and accessibility exposure.

### 9.4 Release coordination

The five systems and the application host share a compatibility window. Database
schema versions, operation catalogues, event schemas, brand-pack schemas and the
application contract have independent version numbers and a declared
compatibility matrix. A release verifies the matrix and fails closed on an
incompatible combination. Migration, rollback and restore are rehearsed. A brand
pack rollback does not roll back backend data.

## Part 10 — Verification Gates and Zero-Gap Evidence

### 10.1 Gates

VER-001: coverage verifies required Parts, decisions, rules, matrices, identity
rows and positive declarations. VER-002: consistency rejects banned assertions
and requires positive declarations. VER-003: preservation verifies every original
asset has a disposition and a target. VER-004: decisions verifies unique IDs and
resolves owner rules and gates. VER-005: links resolves anchors, rule IDs,
decision IDs and manifest targets. VER-006: run-all executes the gates in fixed
order, aggregates findings and exits zero only when every gate passes.

### 10.2 Named findings and Red evidence

VER-009: every failure carries a code, asset, expected value, actual value, line
and remediation. A validator never downgrades a failure to a warning and never
silently skips a missing input.

VER-007: the baseline copy is run before revision. It fails for named semantic
reasons such as missing Parts and decisions, not because of a crash. The Red
evidence is recorded. VER-008: negative fixtures remove a required section,
insert a banned assertion, remove a preserved asset, break a decision link,
duplicate a rule ID, set an unknown disposition, add a dangling anchor, remove a
matrix row and remove the doors durable capture; every fixture must produce its
named finding.

### 10.3 Preservation and disposition

VER-010: every original heading, fenced code block, directive, stack pin and key
term carries exactly one disposition: preserve, merge or replace. A replace
carries a rationale and a retaining target. The original document is retained
verbatim in Appendix E as a non-normative information asset. Nothing is removed
without a disposition.

The baseline hash is recorded in the inventory. The baseline copy is never
edited. The composition is reproducible from the baseline, the registries and the
normative Parts.

### 10.4 CI and completion

The CI command is:

```bash
node scripts/gui-spec/run-all.mjs --doc docs/ai_gui_en_exact.md
node --test tests/gui-spec/spec-verification.test.mjs
```

The zero-gap report records the command, each gate, its exit code, its finding
count, the required decision and rule counts, the preserved asset count and the
preservation percentage. Completion requires exit zero, all tests green, the
negative fixtures passing, and no unresolved gap in the gap register.

### 10.5 Gap register

The implementation gap register records gaia and crystal SeaORM gaps, doors'
lossy broadcast and database path, the missing shared connection contract, table
namespace collisions, LadyBugDB consistency, migration orchestration, native
transport maturity, mobile limits, residual leakage risk and the future SDK. A
gap is not presented as solved.


## Part 11 — Implementation Blueprint

This Part removes design choice from implementation. Every file, crate, schema and
command below is part of the contract. An implementer MUST NOT invent an
alternative package layout, operation adapter, event envelope or brand schema.

### 11.1 Workspace and file tree

**Superseded by Part 17.7 for the server, CLI, tests, Makefile and workspace members.**

```text
<app-workspace>/
├── Cargo.toml                         # generated workspace manifest
├── Cargo.lock
├── rust-toolchain.toml
├── deny.toml
├── BUNDLE-MANIFEST.json               # pinned upstream paths and hashes
├── package.json                       # webview build only
├── src-tauri/
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   ├── capabilities/default.json
│   └── src/main.rs
├── crates/
│   ├── app-host/
│   │   └── src/{lib.rs,composition.rs,lifecycle.rs,config.rs}
│   ├── app-stores/
│   │   └── src/{lib.rs,connection.rs,migrations.rs,outbox.rs,ladybug.rs}
│   ├── app-identity/
│   │   └── src/{lib.rs,binding.rs,revocation.rs}
│   ├── app-security/
│   │   └── src/{lib.rs,keys.rs,envelope.rs,keystore.rs,wipe.rs}
│   ├── app-uog/
│   │   └── src/{lib.rs,descriptor.rs,dispatcher.rs,rest.rs,ws.rs,grpc.rs,mcp.rs,a2a.rs,cli.rs,auth.rs,coverage.rs,sdk.rs}
│   ├── app-events/
│   │   └── src/{lib.rs,envelope.rs,log.rs,source.rs,subscription.rs,ws.rs,grpc.rs,tauri_bridge.rs,retention.rs}
│   ├── app-surface/
│   │   └── src/{lib.rs,screens.rs,state.rs,contracts.rs}
│   └── app-testkit/
│       └── src/{lib.rs,fixtures.rs,harness.rs}
├── fe/
│   ├── src/{main.tsx,App.tsx,router.tsx}
│   ├── src/screens/{IdentityScreen.tsx,ActivityListScreen.tsx,ActivityScreen.tsx,RequestScreen.tsx,ApprovalScreen.tsx,ConsentScreen.tsx,ObligationScreen.tsx,ExternalAppsScreen.tsx,DiagnosticsScreen.tsx}
│   ├── src/stores/{session-store.ts,surface-store.ts}
│   └── src/i18n/{index.ts,invariant.json}
├── docs/schemas/
│   ├── operation-descriptor.schema.json
│   ├── operation-envelope.schema.json
│   ├── event-envelope.schema.json
│   ├── subscription.schema.json
│   ├── brand-pack.schema.json
│   └── capability-manifest.schema.json
└── scripts/
    ├── generate-workspace.mjs
    ├── generate-bindings.mjs
    ├── verify-coverage.mjs
    └── verify-bundle.mjs
```

Ownership rules:

| Crate | Owns | May depend on | Must not depend on |
|---|---|---|---|
| `app-host` | composition, lifecycle, config | all app crates, loom facade, upstream bindings | webview code |
| `app-stores` | RDB connection, migrations, outbox, LadyBugDB | SeaORM, app-security | app-uog, app-surface |
| `app-identity` | binding map, revocation checks | gaia binding crate, loom types | app-uog |
| `app-security` | keys, envelopes, keystore, wipe | gaia crypto types, OS keystore | app-uog, app-surface |
| `app-uog` | descriptors, dispatcher, transports | app-identity, app-security, native dispatchers | app-surface |
| `app-events` | event log, subscription, transports | app-stores, app-identity | app-uog |
| `app-surface` | screen map, state contracts | app-uog client types, app-events client types | native dispatchers directly |
| `src-tauri` | Tauri shell and IPC | app-host, app-surface | native dispatchers directly |

### 11.2 Cargo, features, BUNDLE-MANIFEST, deny

**Superseded by Part 17.7 for the corrected workspace members and targets.**

The workspace manifest is generated from `BUNDLE-MANIFEST.json`; do not hand-edit
path dependencies. `scripts/generate-workspace.mjs` reads the manifest and writes
the members and path dependencies.

```toml
[workspace]
resolver = "3"
members = [
  "crates/app-host", "crates/app-stores", "crates/app-identity",
  "crates/app-security", "crates/app-uog", "crates/app-events",
  "crates/app-surface", "crates/app-testkit", "src-tauri"
]

[workspace.dependencies]
tokio = { version = "1", features = ["rt-multi-thread", "macros", "sync", "time"] }
sea-orm = { version = "=2.0.4", default-features = false, features = ["macros", "runtime-tokio-rustls", "sqlx-sqlite", "sqlx-postgres", "sqlx-mysql", "with-chrono", "with-uuid"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
thiserror = "2"
axum = { version = "0.8", features = ["ws"] }
tonic = "0.12"
prost = "0.13"
clap = { version = "4", features = ["derive"] }
uuid = { version = "1", features = ["v7", "serde"] }
blake3 = "1"
```

Feature matrix:

| Feature | Enables | Prohibits |
|---|---|---|
| `desktop` | Tauri shell, SQLite, UDS/loopback | server-only database |
| `server` | headless host, PostgreSQL or MySQL | Tauri shell |
| `sqlite` | SQLite driver and WAL settings | PostgreSQL/MySQL drivers |
| `postgres` | PostgreSQL driver | SQLite/MySQL drivers |
| `mysql` | MySQL driver | SQLite/PostgreSQL drivers |
| `mobile` | Tauri mobile host, foreground-only listener | persistent server listener |
| `testkit` | fixtures and in-process fakes | production-only secrets |

`BUNDLE-MANIFEST.json`:

```json
{
  "schemaVersion": 1,
  "upstreams": [
    { "name": "loom", "path": "../loom", "packages": ["crates/loom", "crates/loom-binding-gaia", "crates/loom-binding-crystal", "crates/loom-binding-rtx", "crates/loom-binding-doors"], "designSha256": "<sha256>" },
    { "name": "gaia", "path": "../gaia", "packages": ["crates/gaia-core", "crates/gaia-operation", "crates/gaia-rest", "crates/gaia-websocket", "crates/gaia-cli", "crates/gaia-grpc", "crates/gaia-mcp", "crates/gaia-a2a"], "designSha256": "<sha256>" },
    { "name": "crystal", "path": "../crystal", "packages": ["crates/crystal-core", "crates/crystal-operation", "crates/crystal-rest", "crates/crystal-websocket", "crates/transports/crystal-cli", "crates/transports/crystal-grpc", "crates/crystal-mcp", "crates/crystal-a2a"], "designSha256": "<sha256>" },
    { "name": "rtx", "path": "../rtx", "packages": ["crates/rtx-operation", "crates/rtx-sdk-rust", "crates/rtx-adapter-rest", "crates/rtx-adapter-ws", "crates/rtx-adapter-cli", "crates/rtx-adapter-grpc", "crates/rtx-adapter-mcp", "crates/rtx-adapter-a2a"], "designSha256": "<sha256>" },
    { "name": "doors", "path": "../doors", "packages": ["crates/doors-core", "crates/doors-operation", "crates/doors-rest", "crates/doors-websocket", "crates/doors-cli", "crates/doors-grpc", "crates/doors-mcp", "crates/doors-a2a"], "designSha256": "<sha256>" }
  ]
}
```

Build commands:

```bash
node scripts/generate-workspace.mjs
cargo build --workspace --features desktop,sqlite,testkit
cargo deny check
node scripts/generate-bindings.mjs
cargo test --workspace
node scripts/verify-coverage.mjs
node scripts/verify-bundle.mjs
pnpm --dir fe build
```

### 11.3 In-process API contracts for the five systems

**Superseded by Part 17.5 for Certainty and error mapping and by Part 17.6 for the identity and crypto APIs.**

The app host defines one `SystemOperationAdapter` adapter trait. Each system
adapter invokes the native crate-level operation dispatcher; it does not open a
local network interface.

```rust
pub trait SystemOperationAdapter: Send + Sync {
    fn system(&self) -> SystemId;
    fn dispatch(
        &self,
        context: NativeOperationContext,
        request: NativeOperationRequest,
    ) -> Result<NativeOperationResponse, NativeOperationError>;
    fn subscribe_events(&self, sink: Arc<dyn EventSink>) -> Result<SubscriptionHandle, AdapterError>;
    fn health(&self) -> HealthState;
}
```

| System | Native entry | Required symbol shape | Pin source |
|---|---|---|---|
| gaia | `gaia-core` CoreOperation dispatcher | `ExecuteCoreOperation(CoreOperationRequest, CoreExecutionContext) -> CoreOperationReceipt \| ProtocolReject` | `gaia/SYSTEM-DESIGN.md` §29, `gaia/crates/core/RFC.md` |
| crystal | `crystal-operation` / `crystal-core` facade | `open/submit/attach/inspect_task/request_cancel/export_seed/import_seed` and typed operation dispatch | `crystal/SYSTEM-DESIGN.md` S28.C03, `crystal/crates/crystal-operation/RFC.md` |
| rtx | `rtx-operation` trait | `async fn(ctx: &OpCtx, input: Validated<I>) -> Result<O, OpError>` registered in the operation registry | `rtx/REQUIREMENTS-EN.md` C-08, `rtx/crates/rtx-operation/RFC.md` |
| doors | `doors-operation` / `doors-core` | 105 operation RPCs with `DoorsError`; call/media/job operations | `doors/SYSTEM-DESIGN.md` §07, `doors/crates/doors-operation/RFC.md` |
| loom | `loom-operation` / `loom-core` facade | operation envelope dispatch, `subscription.*`, `execution.*` | `loom/crates/loom-core/RFC.md` §16, `loom/crates/loom/RFC.md` |

The app-layer context is constructed once and translated by each adapter:

```rust
pub struct NativeOperationContext {
    pub tenant: TenantId,
    pub principal: PrincipalRef,
    pub delegation: Option<DelegationRef>,
    pub consent: ConsentSnapshot,
    pub idempotency_key: IdempotencyKey,
    pub expected_revision: Option<Revision>,
    pub deadline: Deadline,
    pub trace: TraceContext,
}

pub struct NativeOperationRequest {
    pub operation_id: String,
    pub input: serde_json::Value,
    pub command_id: CommandId,
}

pub struct NativeOperationResponse {
    pub output: serde_json::Value,
    pub cursor: Option<EventCursor>,
    pub certainty: Certainty,
    pub evidence_refs: Vec<EvidenceRef>,
}
```

The adapter MUST translate native errors without dropping the native code:

```rust
pub struct OperationError {
    pub code: String,
    pub native_code: Option<String>,
    pub retryable: bool,
    pub certainty: Certainty,
    pub detail: String,
    pub safe_next: Vec<String>,
}
```

### 11.4 AppStores, single database set and migrations

**Superseded by Part 17.2 for the corrected tenant keys, envelope columns and table set.**

```rust
pub struct AppStores {
    connection: DatabaseConnection,
    ladybug: LadyBugManager,
}

impl AppStores {
    pub async fn connect(config: &StoreConfig) -> Result<Self, StoreError>;
    pub fn connection(&self) -> &DatabaseConnection;
    pub fn ladybug(&self) -> &LadyBugManager;
    pub async fn begin(&self) -> Result<AppTransaction, StoreError>;
    pub async fn migrate(&self, policy: MigrationPolicy) -> Result<MigrationReport, StoreError>;
}
```

The corrected app-owned DDL is in Part 17.2. The earlier draft is withdrawn.

Table ownership is fixed:

| Prefix | Owner | Example |
|---|---|---|
| `loom_` | loom | `loom_activity`, `loom_party` |
| `rtx_` | rtx | `rtx_case`, `rtx_approval` |
| `doors_` | doors | `doors_call`, `doors_account` |
| `crystal_` | crystal | `crystal_individual`, `crystal_invocation` |
| `gaia_` | gaia local projection | `gaia_operation_event` |
| `app_` | app host | `app_event_log` |

The migration runner reads `MigrationRegistry` in this order: app, gaia, crystal,
rtx, doors, loom. Each entry carries owner, version, checksum, dry-run and
rollback policy. A mismatch fails startup.

Cross-owner atomicity uses `app_outbox`. The owner writes its state and outbox row
in one transaction; the relay dispatches and marks the row. No cross-owner SQL
join is permitted.

### 11.5 app-identity and app-security

**Superseded by Part 17.6 for LocalStoreKeyGrant, SealedKey and generic reference binding.**

```rust
pub enum GaiaSubjectRef {
    Bound { soul_id: String, incarnation_id: String, trust_epoch: u64 },
    Unbound { temporary_party_id: String },
}

pub struct IdentityBinding {
    pub system: SystemId,
    pub local_id: String,
    pub subject: GaiaSubjectRef,
    pub state: BindingState,
}

pub trait IdentityBinder {
    fn bind_party(&self, party_id: &str, proof: GaiaProof) -> Result<IdentityBinding, IdentityError>;
    fn bind_business_actor(&self, principal: &str, proof: GaiaProof) -> Result<IdentityBinding, IdentityError>;
    fn revalidate(&self, binding: &IdentityBinding) -> Result<BindingFreshness, IdentityError>;
    fn revoke(&self, binding_id: &str, reason: RevocationReason) -> Result<(), IdentityError>;
}
```

`app-security`:

```rust
pub trait AppSecurity {
    fn create_device_key(&self, subject: &GaiaSubjectRef) -> Result<DeviceKeyId, SecurityError>;
    fn seal_local_store_key(&self, scope: &StoreScope, key: &LocalStoreKey) -> Result<SealedKey, SecurityError>;
    fn open_local_store_key(&self, sealed: &SealedKey) -> Result<LocalStoreKey, SecurityError>;
    fn rotate(&self, key_id: &DeviceKeyId) -> Result<DeviceKeyId, SecurityError>;
    fn wipe(&self, device_key_id: &DeviceKeyId) -> Result<WipeReceipt, SecurityError>;
}
```

`DeviceAppKeyEnvelope` schema:

```json
{
  "schemaVersion": 1,
  "deviceKeyId": "uuid",
  "soulId": "string",
  "incarnationId": "string",
  "tenantKey": "string",
  "publicKey": "base64url",
  "algorithm": "ML-DSA-65",
  "issuedAtMs": 0,
  "expiresAtMs": 0,
  "signature": "base64url"
}
```

The one symmetric suite is XChaCha20-Poly1305. Associated data is
`conver/<tenant>/<scope>/<keyId>/<version>`. A brand cannot change the suite.

### 11.6 Unified Operation Gateway implementation

**Superseded by Part 17.11 for admin policy, registration, token and scopes and by Part 17.12 for Tauri commands.**

`OperationDescriptor`:

```json
{
  "operationId": "rtx.run.case.commit",
  "nativeOperationId": "run.case.commit",
  "system": "rtx",
  "contractVersion": "1",
  "kind": "Command",
  "surface": "External",
  "inputSchemaRef": "rtx://schemas/run.case.commit.in.v1",
  "outputSchemaRef": "rtx://schemas/run.case.commit.out.v1",
  "errorSchemaRef": "conver://schemas/operation-error.v1",
  "streaming": "Unary",
  "auth": { "principal": "business-actor", "consent": "approval", "scopes": ["rtx:commit"] },
  "effect": "ExternalNonIdempotent",
  "idempotencyScope": "tenant+principal+operation+command",
  "approvalRequired": true,
  "evidenceRequired": true,
  "capability": "Conditional",
  "deprecated": false
}
```

Dispatcher order is fixed: schema validation, app identity, user consent, tenant
and scope, idempotency, deadline, native dispatch, error mapping, audit. The
dispatcher does not implement authorization, approval, evidence or business
semantics.

Transport bindings:

| Transport | Binding |
|---|---|
| REST | `POST /v1/ops/{operationId}`, SSE for streams, OpenAPI generated from descriptors |
| CLI | `conver-app ops <operationId> --json`, exit 0/1/2/3 for success/input/auth/internal |
| WebSocket | `/v1/ws`, frames `subscribe`, `subscribed`, `event`, `batch`, `gap`, `ack`, `resume`, `unsubscribe`, `error` |
| gRPC | package `conver.ops.v1`, `OperationService.Execute`, `EventService.Subscribe` bidi |
| MCP | tool names `<system>__<operation>` with truncation and stable hash |
| A2A | agent card skill per operation family; task payload carries operation ID |

Auth token claims:

```json
{
  "iss": "conver-app-host",
  "sub": "app-instance-id",
  "aud": "conver-local-api",
  "tenant": "tenant-key",
  "scopes": ["loom:activity:read", "rtx:commit"],
  "consentRef": "consent-id",
  "iat": 0,
  "exp": 0,
  "jti": "uuid"
}
```

Consent scopes are explicit: `loom:activity:read`, `loom:activity:write`,
`loom:session:control`, `crystal:request:submit`, `crystal:result:read`,
`rtx:prepare`, `rtx:approve`, `rtx:commit`, `rtx:reconcile`, `gaia:identity:read`,
`gaia:asset:read`, `events:read`, `events:wildcard`, `admin:ops`. Wildcard and
admin scopes require step-up consent.

### 11.7 App Event Fabric implementation

**Superseded by Parts 17.3 and 17.4 for the event envelope, registry, retention and subscription protocol and by Part 17.12 for Tauri commands.**

Event envelope:

```json
{
  "appEventId": "uuidv7",
  "cursor": { "occurredAtMs": 0, "appEventId": "uuidv7" },
  "sourceSystem": "loom",
  "sourceEventId": "string",
  "sourceSequence": 0,
  "tenantKey": "string",
  "forumRef": "string?",
  "scope": { "activityId": "string?", "sessionId": "string?", "executionId": "string?" },
  "eventType": "loom.activity.state.changed.v1",
  "schemaVersion": 1,
  "occurredAtMs": 0,
  "recordedAtMs": 0,
  "causationId": "string?",
  "correlationId": "string?",
  "payload": {},
  "visibility": "internal",
  "redactionProfile": "default",
  "evidenceRef": "string?"
}
```

Source tap trait:

```rust
pub trait EventSource {
    fn system(&self) -> SystemId;
    fn cursor(&self) -> SourceCursor;
    fn read_after(&self, cursor: &SourceCursor, limit: usize) -> Result<Vec<SourceEvent>, EventError>;
    fn append_in_transaction(&self, tx: &AppTransaction, event: &SourceEvent) -> Result<(), EventError>;
}
```

Subscription protocol:

```text
subscribe { filters, cursor?, snapshot? } -> { subscriptionId, snapshot, barrierCursor }
subscribed { subscriptionId, barrierCursor }
event { subscriptionId, appEventId, cursor, eventType, payload }
batch { subscriptionId, events[], nextCursor }
gap { subscriptionId, fromCursor, barrierCursor, reason }
ack { subscriptionId, cursor }
resume { subscriptionId, cursor }
unsubscribe { subscriptionId }
error { code, message, remediation }
```

Tauri bridge:

```text
event_subscribe(filters, cursor?) -> { subscriptionId, snapshot, barrierCursor }
event_ack(subscriptionId, cursor)
event_resume(subscriptionId, cursor)
event_unsubscribe(subscriptionId)
Channel<EventBatch> event_batches
```

The webview receives redacted events only. The default subscription is the active
screen; a wildcard diagnostic subscription requires explicit consent.

### 11.8 Surface screen map

**Superseded by Part 17.12 for router guards, i18n merge and CSP.**

| Screen | Route | Operations | Events | Primary state |
|---|---|---|---|---|
| Identity | `/identity` | `gaia.party.identity.*`, `loom.party.*` | `identity.*`, `consent.*` | ExternalUnbound, GaiaBound, lease, trust epoch |
| Activity list | `/activities` | `loom.activity.query` | `loom.activity.*` | loading, empty, error, partial |
| Activity | `/activities/:id` | `loom.activity.get`, `loom.interaction.*`, `loom.delivery.*` | `loom.delivery.*`, `loom.session.*` | delivery level, unknown, disputed |
| Request | `/requests/:id` | `crystal.request.*`, `crystal.execution.*` | `crystal.output.*` | interpretation, clarification, partial, result |
| Approval | `/approvals/:id` | `rtx.run.case.prepare`, `rtx.run.approval.decide`, `rtx.run.case.commit` | `rtx.approval.*`, `rtx.commit.*` | prepared, approved, committed, unknown |
| Consent | `/consent` | `loom.consent.*` | `consent.*` | proposed, granted, denied, withdrawn |
| Obligation | `/obligations` | `loom.obligation.*`, `loom.handoff.*` | `obligation.*`, `handoff.*` | open, discharged, disputed |
| External apps | `/external-apps` | admin-only app registry | auth/audit events | pending, approved, revoked |
| Diagnostics | `/diagnostics` | coverage, health | wildcard diagnostic | available only with consent |

State machine:

```text
Idle -> Loading -> Empty | Ready | Error
Ready -> Partial -> Ready
Ready -> AwaitingConsent -> Ready
Ready -> AwaitingApproval -> Ready
Ready -> AwaitingDelivery -> Ready
Ready -> Unknown -> Reconciling -> Ready | ManualDecisionRequired
Ready -> Disputed -> ManualDecisionRequired
Any -> Unsupported (capability probe says unavailable)
```

Component tree:

```text
App
├── AppShell
│   ├── IdentityBadge
│   ├── Navigation
│   └── EventStatus
├── ScreenRouter
│   ├── IdentityScreen
│   ├── ActivityListScreen
│   ├── ActivityScreen
│   ├── RequestScreen
│   ├── ApprovalScreen
│   ├── ConsentScreen
│   ├── ObligationScreen
│   ├── ExternalAppsScreen
│   └── DiagnosticsScreen
└── ToastHost
```

The surface MUST NOT present an unavailable capability as available. It MUST show
the native certainty, evidence reference and redaction scope.

### 11.9 Brand packs and deployment

Brand pack example:

```json
{
  "schemaVersion": 1,
  "brandId": "example-brand",
  "version": "1.0.0",
  "signature": "base64url",
  "tokens": { "color.primary": "oklch(0.65 0.22 255)", "font.sans": "Inter" },
  "copy": { "app.title": "Example" },
  "locales": ["en", "ja", "zh-CN"],
  "navigation": ["identity", "activities", "approvals", "consent"],
  "legal": { "privacy": "privacy.md", "terms": "terms.md" },
  "telemetryNamespace": "example-brand",
  "appIdentifier": "com.example.conver"
}
```

Capability manifest:

```json
{
  "schemaVersion": 1,
  "brandId": "example-brand",
  "operations": ["loom.activity.*", "crystal.request.*", "rtx.run.*"],
  "screens": ["Identity", "ActivityList", "Activity", "Request", "Approval", "Consent"],
  "channels": ["text", "voice"],
  "requiredCapabilities": ["loom.activity", "rtx.commit"],
  "locales": ["en", "ja", "zh-CN"],
  "targets": ["macos-arm64", "windows-arm64", "windows-amd64", "ubuntu-arm64", "ubuntu-amd64"],
  "degradedModes": ["read-only"]
}
```

Deployment profiles:

| Profile | Host | Database | External surface |
|---|---|---|---|
| Desktop | Tauri app host | SQLite | local socket and loopback with app authentication |
| Server | headless app host | PostgreSQL or MySQL | local or authenticated network listener |
| Web | browser client | none | connects to a server deployment; exception ADR |
| Mobile | Tauri mobile host | SQLite | foreground local listener only; OS-permitting |

## Part 12 — Wire Schemas

This Part is the canonical wire contract. Implementations generate TypeScript,
Rust, JSON Schema and protobuf from these shapes; they do not hand-write a second
shape.

### 12.1 Operation descriptor schema

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "conver://schemas/operation-descriptor.v1",
  "type": "object",
  "required": ["operationId", "nativeOperationId", "system", "contractVersion", "kind", "surface", "inputSchemaRef", "outputSchemaRef", "streaming", "auth", "effect"],
  "properties": {
    "operationId": { "type": "string", "pattern": "^(gaia|crystal|rtx|doors|loom)\\.[a-z0-9_.]+$" },
    "nativeOperationId": { "type": "string" },
    "system": { "enum": ["gaia", "crystal", "rtx", "doors", "loom"] },
    "contractVersion": { "type": "string" },
    "kind": { "enum": ["Query", "Command", "Stream", "Definition", "Ops", "Admin"] },
    "surface": { "enum": ["External", "Ops", "Admin", "Internal", "HostOnly"] },
    "inputSchemaRef": { "type": "string" },
    "outputSchemaRef": { "type": "string" },
    "errorSchemaRef": { "type": "string" },
    "streaming": { "enum": ["Unary", "ServerStream", "ClientStream", "BidiStream"] },
    "auth": {
      "type": "object",
      "required": ["principal", "scopes"],
      "properties": {
        "principal": { "enum": ["party", "business-actor", "service", "agent", "admin"] },
        "consent": { "type": "string" },
        "scopes": { "type": "array", "items": { "type": "string" } }
      }
    },
    "effect": { "enum": ["ReadOnly", "LocalDurable", "ExternalIdempotent", "ExternalNonIdempotent", "Irreversible"] },
    "idempotencyScope": { "type": "string" },
    "approvalRequired": { "type": "boolean" },
    "evidenceRequired": { "type": "boolean" },
    "capability": { "enum": ["Supported", "Unsupported", "Unknown", "Conditional"] },
    "deprecated": { "type": "boolean" }
  }
}
```

### 12.2 Operation request, response and error

```json
{
  "operationId": "loom.activity.open",
  "commandId": "uuidv7",
  "tenantKey": "string",
  "principal": { "kind": "party", "id": "string" },
  "delegation": { "chain": ["string"] },
  "consent": { "consentId": "string", "purpose": "coordination" },
  "expectedRevision": 0,
  "deadlineMs": 0,
  "trace": { "traceId": "string", "spanId": "string" },
  "input": {}
}
```

```json
{
  "status": "ok",
  "output": {},
  "certainty": "Certain",
  "cursor": { "occurredAtMs": 0, "appEventId": "uuidv7" },
  "evidenceRefs": [],
  "safeNext": ["loom.activity.get"]
}
```

```json
{
  "status": "error",
  "code": "Conflict",
  "nativeCode": "StalePartitionConflict",
  "retryable": false,
  "certainty": "Unknown",
  "detail": "revision mismatch",
  "safeNext": ["loom.activity.get"]
}
```

### 12.3 Event envelope schema

**Superseded by Part 17.3 for the dot-suffixed event type, visibility classes and registry.**

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "conver://schemas/event-envelope.v1",
  "type": "object",
  "required": ["appEventId", "cursor", "sourceSystem", "sourceEventId", "sourceSequence", "tenantKey", "eventType", "schemaVersion", "occurredAtMs", "recordedAtMs", "payload", "visibility"],
  "properties": {
    "appEventId": { "type": "string" },
    "cursor": {
      "type": "object",
      "required": ["occurredAtMs", "appEventId"],
      "properties": { "occurredAtMs": { "type": "integer" }, "appEventId": { "type": "string" } }
    },
    "sourceSystem": { "enum": ["gaia", "crystal", "rtx", "doors", "loom"] },
    "sourceEventId": { "type": "string" },
    "sourceSequence": { "type": "integer" },
    "tenantKey": { "type": "string" },
    "forumRef": { "type": ["string", "null"] },
    "scope": { "type": "object" },
    "eventType": { "type": "string", "pattern": "^[a-z0-9_.]+\\.v[0-9]+$" },
    "schemaVersion": { "type": "integer" },
    "occurredAtMs": { "type": "integer" },
    "recordedAtMs": { "type": "integer" },
    "causationId": { "type": ["string", "null"] },
    "correlationId": { "type": ["string", "null"] },
    "payload": { "type": "object" },
    "visibility": { "enum": ["public", "internal", "sensitive"] },
    "redactionProfile": { "type": "string" },
    "evidenceRef": { "type": ["string", "null"] }
  }
}
```

Event type families are fixed by source: `gaia.<object>.<transition>.v1`,
`crystal.<frame>.<kind>.v1`, `rtx.<domain>.<transition>.v1`,
`doors.<resource>.<transition>.v1`, `loom.<aggregate>.<transition>.v1`. An unknown
type is forwarded with its schema version and raw payload; it is not dropped.

### 12.4 Subscription proto and frames

**Superseded by Part 17.4 for the server-generated subscription ID and complete messages.**

The corrected proto is in Part 17.4. The earlier draft is withdrawn.


WebSocket frames use the same field names in JSON. A batch is capped at 256 events
or 1 MiB; a slow subscriber receives `gap` and resynchronizes from a snapshot.

### 12.5 Brand pack and capability manifest schemas

**Superseded by Part 17.10 for the complete JSON Schemas.**

Brand pack required fields: `schemaVersion`, `brandId`, `version`, `signature`,
`tokens`, `copy`, `locales`, `navigation`, `legal`, `telemetryNamespace`,
`appIdentifier`. It contains no code, no secret, no tenant key and no backend
endpoint. The signature covers the canonical JSON without the `signature` field.

Capability manifest required fields: `schemaVersion`, `brandId`, `operations`,
`screens`, `channels`, `requiredCapabilities`, `locales`, `targets`,
`degradedModes`. It may narrow the backend surface; it may not widen it.

### 12.6 Token and consent schema

```json
{
  "tokenVersion": 1,
  "issuer": "conver-app-host",
  "subject": "app-instance",
  "audience": "conver-local-api",
  "tenant": "tenant-key",
  "scopes": ["loom:activity:read"],
  "consentRef": "consent-id",
  "issuedAt": 0,
  "expiresAt": 0,
  "tokenId": "uuidv7",
  "signature": "base64url"
}
```

```json
{
  "consentId": "uuidv7",
  "partyRef": "string",
  "purposes": ["recording", "ai-processing", "third-party-disclosure"],
  "scope": { "activityId": "string", "recipient": "string" },
  "region": "string",
  "expiresAtMs": 0,
  "evidenceRef": "string",
  "state": "Granted"
}
```

## Part 13 — Vertical Slices

**Superseded by Part 17.8 for the pinned native operation IDs.**

Each slice is implemented and accepted before the next begins. Every slice creates
files under the paths fixed in Part 11 and has a Red test first.

### 13.1 Identity and Activity slice

Files: `app-identity/src/binding.rs`, `app-uog/src/rest.rs`,
`app-surface/src/screens.rs`, `fe/src/screens/IdentityScreen.tsx`,
`fe/src/screens/ActivityScreen.tsx`, `app-testkit/src/fixtures.rs`.

Steps:

1. `IdentityBinder::bind_party` verifies a gaia proof and writes
   `app_identity_binding`.
2. `loom.party.identity.verify` is dispatched through the UOG.
3. `loom.activity.open` creates an activity and emits an event.
4. `loom.participation.invite` and `participation.accept` update participation.
5. `loom.delivery.prepare` and `delivery.submit` create a delivery attempt.
6. `loom.delivery.observe` records the observation level.
7. The WebView subscribes to `loom.delivery.*` and renders the level.

Acceptance: the Red test `tests/slices/identity_activity.rs` proves the binding
state, the activity state, the delivery observation and the event cursor; the
external WS subscriber receives the same `app_event_id`.

### 13.2 Crystal request slice

Files: `app-uog/src/grpc.rs`, `app-events/src/source.rs`,
`fe/src/screens/RequestScreen.tsx`, `tests/slices/crystal_request.rs`.

Steps:

1. `crystal.request.submit` records the original request.
2. `crystal` emits Started and Progress frames.
3. An ambiguous clause produces a clarification request.
4. The clarification is supplied through `crystal.request.input`.
5. PartialResult and Result frames are captured in `app_event_log`.
6. The surface renders interpretation, assumptions, ambiguity and assessment.
7. The event subscriber receives the same ordered frame sequence.

Acceptance: a partial result is never rendered as complete; an ambiguous request
shows AwaitingInput; every frame has a cursor and source sequence.

### 13.3 Rtx strict routine slice

Files: `app-uog/src/dispatcher.rs`, `app-stores/src/outbox.rs`,
`fe/src/screens/ApprovalScreen.tsx`, `tests/slices/rtx_approval.rs`.

Steps:

1. `rtx.run.case.prepare` returns a prepared case and digest.
2. The approval request carries the digest, effect summary and irreversibility.
3. `rtx.run.approval.decide` binds the approval to the digest.
4. `rtx.run.case.commit` re-evaluates authority, approval and state version.
5. Commit writes the outbox row and the approval evidence in one transaction.
6. `rtx` emits commit and effect events; an unknown external effect is reconciled.
7. The surface shows committed only after the evidence reference exists.

Acceptance: changing the input after approval invalidates it; a second commit is
rejected by idempotency; an unknown outcome shows Unknown and Reconcile.

### 13.4 External and WebView event subscription slice

Files: `app-events/src/ws.rs`, `app-events/src/grpc.rs`,
`app-events/src/tauri_bridge.rs`, `fe/src/stores/surface-store.ts`,
`tests/slices/event_subscription.rs`.

Steps:

1. An external app registers an app identity and obtains a consented token.
2. It opens a WebSocket subscription with a filter and receives a snapshot barrier.
3. It acknowledges a cursor and reconnects; replay resumes after the cursor.
4. The Tauri WebView subscribes to the same filter through Tauri IPC.
5. Both subscribers receive the same `app_event_id` sequence.
6. A slow subscriber receives a gap and resynchronizes from a snapshot.
7. A retention-expired cursor returns ReplayGap, not a silent jump.

Acceptance: two independent subscribers have independent cursors; no event is
lost within retention; a filtered event is reported as a skip, not a gap.

## Part 14 — Conver Execution Map

**Superseded by Part 17.9 for the corrected ticket dependencies and target files.**

### 14.1 Packages and RFC graph nodes

| Package | Path | Responsibility | Depends on |
|---|---|---|---|
| `app-workspace` | `.` | generated workspace, manifest, build | upstream packages |
| `app-stores` | `crates/app-stores` | single RDB, migrations, outbox, LadyBugDB | app-security |
| `app-identity` | `crates/app-identity` | binding map and revocation | gaia, loom types |
| `app-security` | `crates/app-security` | keys, envelopes, keystore, wipe | gaia crypto |
| `app-uog` | `crates/app-uog` | descriptors, dispatcher, six transports | native dispatchers |
| `app-events` | `crates/app-events` | event log, subscription, transports | app-stores |
| `app-surface` | `crates/app-surface` | screens, state, client contracts | app-uog, app-events |
| `app-tauri` | `src-tauri` | Tauri shell and IPC | app-host, app-surface |
| `app-testkit` | `crates/app-testkit` | fixtures and harness | all app crates |

### 14.2 Ticket order

| Ticket | Title | Depends on | Target files | Red test |
|---|---|---|---|---|
| PX-493 | workspace and bundle manifest | PX-492 | Cargo.toml, BUNDLE-MANIFEST.json, scripts/generate-workspace.mjs | `tests/workspace_manifest.rs` |
| PX-494 | app-stores and migrations | PX-493 | app-stores | `tests/stores_migration.rs` |
| PX-495 | app-identity and app-security | PX-494 | app-identity, app-security | `tests/identity_crypto.rs` |
| PX-496 | UOG descriptor and dispatcher | PX-495 | app-uog descriptor/dispatcher | `tests/uog_dispatch.rs` |
| PX-497 | UOG REST and CLI | PX-496 | app-uog rest/cli | `tests/uog_rest_cli.rs` |
| PX-498 | UOG WebSocket, gRPC, MCP, A2A | PX-497 | app-uog ws/grpc/mcp/a2a | `tests/uog_transports.rs` |
| PX-499 | AEF log and source taps | PX-496 | app-events log/source | `tests/events_capture.rs` |
| PX-500 | AEF WebSocket and gRPC subscription | PX-499 | app-events ws/grpc | `tests/events_subscribe.rs` |
| PX-501 | AEF Tauri bridge | PX-500 | app-events tauri_bridge | `tests/events_tauri.rs` |
| PX-502 | surface screen map and state | PX-497, PX-501 | app-surface, fe | `tests/surface_state.rs` |
| PX-503 | identity and Activity slice | PX-502 | slice 13.1 files | `tests/slices/identity_activity.rs` |
| PX-504 | crystal request slice | PX-502 | slice 13.2 files | `tests/slices/crystal_request.rs` |
| PX-505 | rtx strict routine slice | PX-502 | slice 13.3 files | `tests/slices/rtx_approval.rs` |
| PX-506 | external and WebView event slice | PX-500, PX-501 | slice 13.4 files | `tests/slices/event_subscription.rs` |
| PX-507 | brand pack and capability manifest | PX-503 | app-surface, schemas | `tests/brand_pack.rs` |
| PX-508 | five-OS and release | PX-506 | scripts, tauri config | `tests/platform_matrix.rs` |

### 14.3 TDD and gates

Every ticket follows Red → Green → Refactor. The Red test names its contract IDs
with `@verifies`. The ticket target files are the only files the ticket may edit.
The gates are the repository gates plus the five spec gates; a failing gate blocks
completion. The implementation MUST NOT introduce a new package layout, a second
database, a second crypto suite, a second event log or a brand-specific branch.

### 14.4 Annotation and stub rules

Every changed source file carries the ticket provenance annotation. Every
incomplete implementation carries `[::STUB::]` with a resolving ticket. A stub
without a marker is a crime. An `[::AMBIGUOUS::]` marker blocks review. The
`Initial Design Artifact` header is never removed.

## Part 15 — Acceptance and Operations

**Superseded by Parts 17.13 and 17.14 for performance numbers and executable backup and restore commands.**

### 15.1 Test harness and fixtures

| Fixture | Purpose |
|---|---|
| `fixtures/identity/gaia_bound.json` | bound Soul, Body, lease, trust epoch |
| `fixtures/identity/external_unbound.json` | unbound party and challenge |
| `fixtures/events/loom_activity.jsonl` | ordered event source |
| `fixtures/events/doors_gap.jsonl` | lossy broadcast and gap |
| `fixtures/rtx/approval_digest.json` | prepared case, digest, approval |
| `fixtures/brand/minimal.json` | data-only brand pack |
| `fixtures/brand/forbidden_code.json` | negative brand pack |
| `fixtures/db/sqlite_schema.sql` | single RDB schema |
| `fixtures/db/ladybug_seed.json` | graph seed |

The in-process fakes implement the native operation semantics, not a simple
success response: they validate input, return typed errors, emit events and
enforce idempotency.

### 15.2 Five-OS matrix

| Target | Command | Expected |
|---|---|---|
| macOS ARM64 | `make verify-desktop` | build, tests, 4 slices, event replay |
| Windows 11 ARM64 | `make verify-desktop` | same semantics |
| Windows AMD64 | `make verify-desktop` | same semantics |
| Ubuntu 26.04 ARM64 | `make verify-desktop` | WebKitGTK path and server mode |
| Ubuntu AMD64 container | `make verify-server` | headless host, PostgreSQL |

Network-touching tests use the native network laboratory and packet inspection.

### 15.3 Backup, restore, migration and DR

- Backup: consistent snapshot of the RDB and every LadyBugDB file; keys are not
  in the backup.
- Restore: restore both stores, verify schema version, checksums and cursor.
- Migration: dry-run, backup, apply, verify; a failure stops and restores.
- DR: a restore drill is required before release; an untested backup is not a
  backup.

### 15.4 Observability and runbooks

Logs carry trace ID, tenant key, operation ID and result code; they never carry
secrets or payload bodies. Metrics cover operation latency, error rate, event
lag, subscriber gaps, DB pool saturation and migration duration. Health checks
cover the host, the RDB, LadyBugDB, UOG and AEF. Runbooks cover database failure,
event gap, key rotation, device wipe, brand rollback and migration rollback.

## Part 16 — Decisions Closed

### 16.1 Pinned decisions

| Area | Decision |
|---|---|
| Composition | in-process crates, one Cargo build, BUNDLE-MANIFEST, cargo deny |
| Database | one RDB per deployment plus LadyBugDB set; shared SeaORM v2.x connection; one migration runner |
| Identity | gaia is the only personality; all other identifiers are references |
| Crypto | gaia root, app-security facade, DeviceAppKeyEnvelope, XChaCha20-Poly1305 |
| Operations | Unified Operation Gateway with descriptor registry, dispatcher and six transports |
| Events | App Event Fabric with in-transaction capture, app_event_log, subscribe, ReplayGap |
| Surface | screen map in Part 11.8, state lattice, four vertical slices |
| Brand | data-only signed pack plus capability manifest; no code fork |
| Channels | Slack, Teams and Email are future loom bindings |
| Platform | five-OS matrix; mobile listener is an exception |
| Verification | five spec gates, negative fixtures, named findings, preservation manifest |

### 16.2 Mechanical pin tasks

The following are not design choices; they are mechanical confirmations against
the upstream sources before the first implementation ticket:

1. Confirm the exact gaia `CoreOperation` dispatcher symbol and context type.
2. Confirm the exact crystal facade functions and operation registry.
3. Confirm the exact rtx `Operation` trait and registry initialization.
4. Confirm the exact doors operation dispatcher and job completion types.
5. Confirm the exact loom runtime and operation envelope symbols.
6. Confirm the SeaORM store adapter constructors for all five systems.
7. Confirm the doors durable event sink insertion point.
8. Confirm the crystal RDB store insertion point.
9. Confirm the brand signing key custody and rotation authority.
10. Confirm the mobile foreground-listener entitlement on each target OS.

Each confirmation records the source path, symbol, signature and hash in the
traceability matrix. No implementation begins before the ten entries exist.

### 16.3 Open items

**Superseded by Part 17.15.**

No open design decision remains. The ten mechanical pins in 16.2 are
prerequisites, not open design choices; see Part 17.15. A new open item reopens
this Part and blocks implementation until it is closed with a decision, a source
pin or a measured value.

## Part 17 — Implementation Closure and Corrections

Part 17 closes every conflict and gap found by the implementation-readiness audit.
Where this Part differs from Parts 11-16, **Part 17 prevails**. An implementer MUST
read Part 17 before coding and MUST NOT follow a superseded clause.

### 17.1 Supersession map

| Superseded clause | Replaced by |
|---|---|
| Part 11.4 app-owned DDL | 17.2 |
| Part 11.7 event envelope | 17.3 |
| Part 12.3 event schema | 17.3 |
| Part 12.4 subscription proto | 17.4 |
| Part 11.3 Certainty and error shape | 17.5 |
| Part 11.5 crypto and identity API | 17.6 |
| Part 11.1 workspace tree and Part 11.2 Cargo members | 17.7 |
| Part 13 slices | 17.8 |
| Part 14 ticket table | 17.9 |
| Part 12.5 brand and capability schemas | 17.10 |
| Part 11.6 auth and scopes | 17.11 |
| Part 11.7 Tauri commands and Part 11.8 surface map | 17.12 |
| Part 15 performance and backup | 17.13 and 17.14 |
| Part 16.3 open items | 17.15 |
| Appendices F, G, H, I | 17.16 |

### 17.2 Corrected app-owned database schema

The SeaORM v2.x entity definitions are canonical. The SQL below is the SQLite
rendering; PostgreSQL and MySQL use the equivalent `Text`, `BigInt`, `Timestamp`
and `Json` types. Every uniqueness and cursor key includes the `tenant_key`
column. `payload_json` is capped at 64 KiB; larger content is an
`object_ref`, not an inline payload.

```sql
CREATE TABLE app_event_log (
  app_event_id TEXT PRIMARY KEY,
  occurred_at_ms INTEGER NOT NULL,
  recorded_at_ms INTEGER NOT NULL,
  source_system TEXT NOT NULL CHECK (source_system IN ('gaia','crystal','rtx','doors','loom')),
  source_event_id TEXT NOT NULL,
  source_sequence INTEGER NOT NULL,
  source_cursor_json TEXT NOT NULL,
  tenant_key TEXT NOT NULL,
  forum_ref TEXT,
  scope_json TEXT NOT NULL,
  event_type TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  causation_id TEXT,
  correlation_id TEXT,
  payload_json TEXT NOT NULL,
  visibility TEXT NOT NULL CHECK (visibility IN ('public','internal','sensitive')),
  redaction_profile TEXT NOT NULL,
  evidence_ref TEXT,
  UNIQUE (tenant_key, source_system, source_event_id)
);
CREATE INDEX idx_app_event_cursor ON app_event_log(tenant_key, occurred_at_ms, app_event_id);
CREATE INDEX idx_app_event_type ON app_event_log(tenant_key, event_type, occurred_at_ms);

CREATE TABLE app_outbox (
  outbox_id TEXT PRIMARY KEY,
  tenant_key TEXT NOT NULL,
  owner_system TEXT NOT NULL,
  aggregate_key TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','dispatching','dispatched','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at_ms INTEGER NOT NULL,
  dispatched_at_ms INTEGER,
  UNIQUE (tenant_key, owner_system, aggregate_key, event_type)
);
CREATE INDEX idx_app_outbox_pending ON app_outbox(tenant_key, state, created_at_ms);

CREATE TABLE app_subscription_cursor (
  tenant_key TEXT NOT NULL,
  subscription_id TEXT NOT NULL,
  subscriber_key TEXT NOT NULL,
  filter_json TEXT NOT NULL,
  cursor_ms INTEGER NOT NULL,
  cursor_event_id TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  PRIMARY KEY (tenant_key, subscription_id)
);

CREATE TABLE app_identity_binding (
  binding_id TEXT PRIMARY KEY,
  tenant_key TEXT NOT NULL,
  system TEXT NOT NULL CHECK (system IN ('loom','crystal','rtx','doors','gaia')),
  local_id TEXT NOT NULL,
  soul_id TEXT,
  incarnation_id TEXT,
  trust_epoch INTEGER,
  state TEXT NOT NULL CHECK (state IN ('external_unbound','bound','stale','revoked')),
  updated_at_ms INTEGER NOT NULL,
  UNIQUE (tenant_key, system, local_id)
);

CREATE TABLE app_device_key (
  device_key_id TEXT PRIMARY KEY,
  soul_id TEXT NOT NULL,
  incarnation_id TEXT NOT NULL,
  envelope_json TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('active','rotating','revoked','wiped')),
  expires_at_ms INTEGER,
  updated_at_ms INTEGER NOT NULL
);

CREATE TABLE app_local_store_grant (
  grant_id TEXT PRIMARY KEY,
  device_key_id TEXT NOT NULL,
  tenant_key TEXT NOT NULL,
  scope_key TEXT NOT NULL,
  sealed_key_json TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('active','revoked','expired')),
  expires_at_ms INTEGER,
  updated_at_ms INTEGER NOT NULL,
  UNIQUE (device_key_id, tenant_key, scope_key)
);

CREATE TABLE app_app_registration (
  app_instance_id TEXT PRIMARY KEY,
  tenant_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  public_key TEXT NOT NULL,
  code_signature TEXT,
  scopes_json TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','approved','revoked','expired')),
  approved_by TEXT,
  expires_at_ms INTEGER,
  updated_at_ms INTEGER NOT NULL
);
```

The event log MUST reject a payload larger than 64 KiB and a payload containing a
credential, key, token or raw eKYC value. Secret content is represented by an
`evidence_ref` or `object_ref` with an empty payload.

### 17.3 Event type registry, naming and retention

Event type names use a dot suffix: `<system>.<family>.<transition>.v<N>`, for
example `loom.activity.state.changed.v1`. The schema pattern is
`^[a-z0-9_.]+\.v[0-9]+$`.

Corrected EventEnvelope schema:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "conver://schemas/event-envelope.v2",
  "type": "object",
  "required": ["appEventId", "cursor", "sourceSystem", "sourceEventId", "sourceSequence", "sourceCursor", "tenantKey", "scope", "eventType", "schemaVersion", "occurredAtMs", "recordedAtMs", "payload", "visibility", "redactionProfile"],
  "properties": {
    "appEventId": { "type": "string" },
    "cursor": {
      "type": "object",
      "required": ["occurredAtMs", "appEventId"],
      "properties": { "occurredAtMs": { "type": "integer" }, "appEventId": { "type": "string" } }
    },
    "sourceSystem": { "enum": ["gaia", "crystal", "rtx", "doors", "loom"] },
    "sourceEventId": { "type": "string" },
    "sourceSequence": { "type": "integer" },
    "sourceCursor": {
      "type": "object",
      "required": ["system", "valueJson"],
      "properties": { "system": { "type": "string" }, "valueJson": { "type": "string" } }
    },
    "tenantKey": { "type": "string" },
    "forumRef": { "type": ["string", "null"] },
    "scope": {
      "type": "object",
      "properties": {
        "activityId": { "type": ["string", "null"] },
        "sessionId": { "type": ["string", "null"] },
        "executionId": { "type": ["string", "null"] },
        "caseId": { "type": ["string", "null"] },
        "callId": { "type": ["string", "null"] },
        "invocationId": { "type": ["string", "null"] },
        "partyId": { "type": ["string", "null"] }
      },
      "additionalProperties": false
    },
    "eventType": { "type": "string", "pattern": "^[a-z0-9_.]+\\.v[0-9]+$" },
    "schemaVersion": { "type": "integer" },
    "occurredAtMs": { "type": "integer" },
    "recordedAtMs": { "type": "integer" },
    "causationId": { "type": ["string", "null"] },
    "correlationId": { "type": ["string", "null"] },
    "payload": { "type": "object" },
    "visibility": { "enum": ["public", "internal", "sensitive"] },
    "redactionProfile": { "type": "string" },
    "evidenceRef": { "type": ["string", "null"] }
  },
  "additionalProperties": false
}
```

The event type registry is generated from the native catalogues and is the only
authority for known event types:

| Field | Meaning |
|---|---|
| `eventType` | dot-suffixed versioned name |
| `sourceSystem` | gaia, crystal, rtx, doors or loom |
| `payloadSchemaRef` | canonical payload schema reference |
| `retentionClass` | default, high-volume, audit or archive |
| `visibilityDefault` | public, internal or sensitive |
| `redactionProfile` | default redaction profile |

| System | Example event families |
|---|---|
| loom | `loom.activity.*`, `loom.interaction.*`, `loom.session.*`, `loom.delivery.*`, `loom.consent.*`, `loom.obligation.*`, `loom.handoff.*`, `loom.execution.*` |
| gaia | `gaia.operation.*`, `gaia.identity.*`, `gaia.asset.*`, `gaia.transaction.*` |
| crystal | `crystal.output.started`, `crystal.output.progress`, `crystal.output.partial`, `crystal.output.result`, `crystal.output.assessment`, `crystal.output.error`, `crystal.output.terminal` |
| rtx | `rtx.case.*`, `rtx.approval.*`, `rtx.commit.*`, `rtx.effect.*`, `rtx.evidence.*` |
| doors | `doors.call.*`, `doors.media.*`, `doors.job.*`, `doors.runtime.*` |

Retention classes:

| Class | Retention | Archive |
|---|---:|---|
| `default` | 30 days | none |
| `high-volume` | 7 days | none |
| `audit` | 365 days | 3 years cold, encrypted |
| `archive` | 365 days | 3 years cold, encrypted |

A cursor older than retention returns `ReplayGap` and a snapshot resynchronization.
An event type absent from the registry is forwarded as `unregistered` with its raw
payload and schema version so no event is lost, and a build gate fails until the
registry is updated.

### 17.4 Corrected subscription protocol

The server generates `subscriptionId`. The client sends `clientRequestId` for
idempotent subscription creation. The proto is:

```proto
syntax = "proto3";
package conver.events.v1;

service EventService {
  rpc Subscribe(stream SubscribeRequest) returns (stream SubscribeResponse);
}

message SubscribeRequest {
  oneof kind {
    Subscribe subscribe = 1;
    Ack ack = 2;
    Resume resume = 3;
    Unsubscribe unsubscribe = 4;
  }
}

message Subscribe {
  string client_request_id = 1;
  string filter_json = 2;
  Cursor cursor = 3;
  bool snapshot = 4;
}

message Ack { string subscription_id = 1; Cursor cursor = 2; }
message Resume { string subscription_id = 1; Cursor cursor = 2; }
message Unsubscribe { string subscription_id = 1; }

message SubscribeResponse {
  oneof kind {
    Subscribed subscribed = 1;
    EventBatch batch = 2;
    Gap gap = 3;
    OperationError error = 4;
  }
}

message Cursor { int64 occurred_at_ms = 1; string app_event_id = 2; }
message Subscribed { string subscription_id = 1; Cursor barrier_cursor = 2; string snapshot_json = 3; }
message Event {
  string app_event_id = 1;
  Cursor cursor = 2;
  string event_type = 3;
  int32 schema_version = 4;
  bytes payload_json = 5;
  string visibility = 6;
}
message EventBatch { string subscription_id = 1; repeated Event events = 2; Cursor next_cursor = 3; }
message Gap { string subscription_id = 1; Cursor from_cursor = 2; Cursor barrier_cursor = 3; string reason = 4; }
message OperationError {
  string code = 1;
  string native_code = 2;
  bool retryable = 3;
  string certainty = 4;
  string detail = 5;
  repeated string safe_next = 6;
}
```

The snapshot JSON is `{ "cursor": ..., "stateVersion": ..., "payload": ... }`.
A snapshot is produced by the source system or by the app projection; it is not a
replay of the event log alone.

### 17.5 Certainty and error mapping

```rust
pub enum Certainty { Certain, Partial, Unknown, Disputed }
```

| Common code | Native examples |
|---|---|
| `InvalidInput` | schema, canonical encoding, range |
| `Unauthenticated` | missing or invalid credential |
| `Forbidden` | authority, delegation, tenant |
| `NotFound` | unknown object or operation |
| `Conflict` | revision, idempotency, state |
| `Precondition` | precondition or consent missing |
| `ConsentRequired` | purpose not granted |
| `ApprovalRequired` | approval missing or expired |
| `Unsupported` | capability or profile unsupported |
| `NotConfigured` | required supply or host setting missing |
| `Expired` | deadline, lease or approval expiry |
| `RateLimited` | rate or quota |
| `Quota` | tenant or execution quota |
| `Unavailable` | dependency or upstream unavailable |
| `Dependency` | upstream failure |
| `Integrity` | hash, signature or evidence failure |
| `ContractViolation` | operation contract mismatch |
| `OutcomeUnknown` | external effect unknown |
| `Internal` | unexpected internal failure |

The native code is preserved in `native_code`; the common code MUST NOT be used to
erase the native cause. `retryable` and `certainty` are separate.

### 17.6 Corrected crypto and identity API

```rust
pub struct LocalStoreKeyGrant {
    pub grant_id: String,
    pub device_key_id: String,
    pub soul_id: String,
    pub incarnation_id: String,
    pub tenant_key: String,
    pub scope_key: String,
    pub key_id: String,
    pub issued_at_ms: i64,
    pub expires_at_ms: i64,
    pub signature: String,
}

pub struct SealedKey {
    pub version: u8,
    pub key_id: String,
    pub nonce: [u8; 24],
    pub ciphertext: Vec<u8>,
    pub tag: [u8; 16],
    pub aad: String,
}
```

`IdentityBinder` adds one generic reference binding:

```rust
pub trait IdentityBinder {
    fn bind_party(&self, party_id: &str, proof: GaiaProof) -> Result<IdentityBinding, IdentityError>;
    fn bind_business_actor(&self, principal: &str, proof: GaiaProof) -> Result<IdentityBinding, IdentityError>;
    fn bind_reference(&self, system: SystemId, local_id: &str, proof: GaiaProof) -> Result<IdentityBinding, IdentityError>;
    fn revalidate(&self, binding: &IdentityBinding) -> Result<BindingFreshness, IdentityError>;
    fn revoke(&self, binding_id: &str, reason: RevocationReason) -> Result<(), IdentityError>;
}
```

`bind_reference` covers crystal Individual, rtx Principal/LegalEntity/OrgUnit and
doors Account. Device keys are global per Soul; local store grants are per tenant
and scope. A grant is revoked when the device key, lease, trust epoch or binding
is revoked.

### 17.7 Corrected workspace, server, CLI, tests and Makefile

Add these members and files:

```text
crates/app-server/
  Cargo.toml
  src/{main.rs,config.rs,http.rs,shutdown.rs}
crates/app-cli/
  Cargo.toml
  src/{main.rs,commands.rs,client.rs}
tests/
  workspace_manifest.rs
  stores_migration.rs
  identity_crypto.rs
  uog_dispatch.rs
  uog_rest_cli.rs
  uog_transports.rs
  events_capture.rs
  events_subscribe.rs
  events_tauri.rs
  surface_state.rs
  brand_pack.rs
  platform_matrix.rs
  slices/{identity_activity.rs,crystal_request.rs,rtx_approval.rs,event_subscription.rs}
Makefile
```

Workspace members add `crates/app-server` and `crates/app-cli`. The server is the
headless host; the CLI is a local client. The Tauri app remains the desktop host.

Corrected dependency table:

| Crate | May depend on | Must not depend on |
|---|---|---|
| `app-host` | all app crates, loom facade, upstream bindings | webview code |
| `app-stores` | SeaORM v2.x, app-security | app-uog, app-surface |
| `app-identity` | gaia, loom, crystal, rtx and doors type crates | app-uog, app-surface |
| `app-security` | gaia crypto types, OS keystore | app-uog, app-surface |
| `app-uog` | app-identity, app-security, native operation dispatchers | app-surface |
| `app-events` | app-stores, app-identity, `rtx-eventbus`, loom event bus, gaia OperationEvent, crystal OutputFrame, doors durable sink | app-uog |
| `app-surface` | app-uog client types, app-events client types | native dispatchers directly |
| `app-server` | app-host | webview code, Tauri |
| `app-cli` | app-uog client types | native dispatchers directly |
| `src-tauri` | app-host, app-surface | native dispatchers directly |

`scripts/generate-workspace.mjs` computes the SHA-256 of every upstream package
manifest and design file. `--write-hashes` writes the values into
`BUNDLE-MANIFEST.json`; `--verify` fails on a mismatch. The `<sha256>` entries in
Part 11.2 are placeholders until the first hash generation.

Mobile entitlements:

| Target | Requirement |
|---|---|
| macOS | app-sandbox network server and client entitlements if sandboxed; UDS inside the app group container |
| Windows | named-pipe ACL for the local client; firewall prompt only for a loopback listener |
| Linux | UDS file ownership and mode; no special capability |
| iOS | `NSLocalNetworkUsageDescription`; foreground-only local listener; no background-listener guarantee |
| Android | `INTERNET`; foreground service with the data-sync type for a local listener; no persistent background guarantee |

Makefile targets:

```make
verify-spec:
	node scripts/gui-spec/run-all.mjs --doc docs/ai_gui_en_exact.md
	node --test tests/gui-spec/spec-verification.test.mjs

verify-desktop:
	cargo test --workspace --features desktop,sqlite,testkit
	$(MAKE) verify-spec

verify-server:
	cargo test --workspace --features server,postgres,testkit
	$(MAKE) verify-spec

verify-all: verify-desktop verify-server
```

The server starts with:

```bash
cargo run -p app-server --features server,postgres -- --config config/server.toml
```

The CLI starts with:

```bash
cargo run -p app-cli -- ops list --json
cargo run -p app-cli -- events subscribe --filter 'loom.delivery.*' --jsonl
```

### 17.8 Native operation pins and corrected slices

The following IDs are the pinned native IDs used by the vertical slices. The
descriptor registry is generated from the native catalogues; a test MUST resolve
each ID through the registry, and a literal that fails to resolve is a test
failure.

| System | Pinned IDs | Source |
|---|---|---|
| loom | `party.identity.bind.prepare`, `party.identity.bind.commit`, `party.identity.verify`, `activity.open`, `activity.get`, `participation.invite`, `participation.accept`, `delivery.prepare`, `delivery.submit`, `delivery.observe`, `consent.request`, `consent.grant`, `obligation.accept`, `obligation.fulfill`, `session.control`, `execution.request.approval`, `execution.submit.approval`, `subscription.open`, `subscription.ack`, `subscription.resume` | `loom/crates/loom-core/RFC.md` §16 and `loom/SYSTEM-DESIGN.md` §09 |
| crystal | `open`, `submit`, `attach`, `inspect_task`, `request_cancel`, `export_seed`, `import_seed` | `crystal/SYSTEM-DESIGN.md` S28.C03 and `crystal/crates/crystal-operation/RFC.md` |
| rtx | `run.case.prepare`, `run.approval.request`, `run.approval.decide`, `run.case.commit`, `run.case.reconcile`, `run.case.cancel_request` | `rtx/SYSTEM-DESIGN.md` §10.4 |
| doors | `call.make`, `call.answer`, `call.hangup`, `call.get`, `call.state.get`, `call.transfer`, `call.hold`, `media.session.open`, `media.tap.start`, `media.tap.stop`, `media.source.start`, `media.source.stop` | `doors/SYSTEM-DESIGN.md` §07 and §11 |
| gaia | CoreOperation dispatcher; identity operations are invoked through loom `party.identity.*` | `gaia/SYSTEM-DESIGN.md` §29 and `gaia/crates/core/RFC.md` |

Verify with:

```bash
rg -n "party\.identity\.bind\.prepare|activity\.open|delivery\.observe" loom/crates/loom-core/RFC.md
rg -n "run\.case\.prepare|run\.approval\.decide|run\.case\.commit" rtx/SYSTEM-DESIGN.md
rg -n "fn (open|submit|attach|inspect_task|request_cancel|export_seed|import_seed)" crystal/crates/crystal-operation/RFC.md crystal/crates/crystal-core/RFC.md
rg -n "call\.make|call\.transfer|media\.session\.open" doors/SYSTEM-DESIGN.md
rg -n "ExecuteCoreOperation" gaia/SYSTEM-DESIGN.md
```

Corrected slices:

- 13.1 uses `loom.party.identity.bind.prepare`, `loom.party.identity.bind.commit`,
  `loom.party.identity.verify`, `loom.activity.open`, `loom.participation.invite`,
  `loom.participation.accept`, `loom.delivery.prepare`, `loom.delivery.submit`,
  `loom.delivery.observe`.
- 13.2 uses `crystal.open`, `crystal.submit`, `crystal.inspect_task`,
  `crystal.request_cancel`; output frames are `crystal.output.*`.
- 13.3 uses `rtx.run.case.prepare`, `rtx.run.approval.request`,
  `rtx.run.approval.decide`, `rtx.run.case.commit`, `rtx.run.case.reconcile`.
- 13.4 uses `loom.subscription.open`, `loom.subscription.ack`,
  `loom.subscription.resume`, plus the UOG event transport.

### 17.9 Corrected ticket dependencies and files

| Ticket | Depends on | Target files |
|---|---|---|
| PX-493 | PX-492 | `Cargo.toml`, `BUNDLE-MANIFEST.json`, `scripts/generate-workspace.mjs`, `Makefile` |
| PX-494 | PX-493 | `crates/app-stores`, `tests/stores_migration.rs` |
| PX-495 | PX-494 | `crates/app-identity`, `crates/app-security`, `tests/identity_crypto.rs` |
| PX-496 | PX-495 | `crates/app-uog/descriptor.rs`, `dispatcher.rs`, `tests/uog_dispatch.rs` |
| PX-497 | PX-496 | `crates/app-uog/rest.rs`, `cli.rs`, `crates/app-cli`, `tests/uog_rest_cli.rs` |
| PX-498 | PX-497 | `crates/app-uog/ws.rs`, `grpc.rs`, `mcp.rs`, `a2a.rs`, `tests/uog_transports.rs` |
| PX-499 | PX-496 | `crates/app-events/log.rs`, `source.rs`, `docs/schemas/event-type-registry.schema.json`, `tests/events_capture.rs` |
| PX-500 | PX-499 | `crates/app-events/ws.rs`, `grpc.rs`, `tests/events_subscribe.rs` |
| PX-501 | PX-500 | `crates/app-events/tauri_bridge.rs`, `tests/events_tauri.rs` |
| PX-502 | PX-497, PX-501 | `crates/app-surface`, `fe`, `tests/surface_state.rs` |
| PX-503 | PX-502, PX-500, PX-501 | slice 13.1 files, `tests/slices/identity_activity.rs` |
| PX-504 | PX-502, PX-500, PX-501 | slice 13.2 files, `tests/slices/crystal_request.rs` |
| PX-505 | PX-502, PX-500, PX-501 | slice 13.3 files, `tests/slices/rtx_approval.rs` |
| PX-506 | PX-500, PX-501 | slice 13.4 files, `tests/slices/event_subscription.rs` |
| PX-507 | PX-502, PX-503 | `docs/schemas/brand-pack.schema.json`, `capability-manifest.schema.json`, `crates/app-surface`, `tests/brand_pack.rs` |
| PX-508 | PX-506 | `Makefile`, `src-tauri`, `scripts`, `tests/platform_matrix.rs` |

### 17.10 Brand pack and capability manifest schemas

Brand pack:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "conver://schemas/brand-pack.v1",
  "type": "object",
  "required": ["schemaVersion", "brandId", "version", "signature", "tokens", "copy", "locales", "navigation", "legal", "telemetryNamespace", "appIdentifier"],
  "properties": {
    "schemaVersion": { "const": 1 },
    "brandId": { "type": "string", "pattern": "^[a-z0-9-]+$" },
    "version": { "type": "string" },
    "signature": { "type": "string" },
    "tokens": { "type": "object", "additionalProperties": { "type": "string" } },
    "copy": { "type": "object", "additionalProperties": { "type": "string" } },
    "locales": { "type": "array", "items": { "type": "string" }, "minItems": 1 },
    "navigation": { "type": "array", "items": { "type": "string" } },
    "legal": { "type": "object", "additionalProperties": { "type": "string" } },
    "telemetryNamespace": { "type": "string" },
    "appIdentifier": { "type": "string" }
  },
  "additionalProperties": false
}
```

Capability manifest:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "conver://schemas/capability-manifest.v1",
  "type": "object",
  "required": ["schemaVersion", "brandId", "operations", "screens", "channels", "requiredCapabilities", "locales", "targets", "degradedModes"],
  "properties": {
    "schemaVersion": { "const": 1 },
    "brandId": { "type": "string" },
    "operations": { "type": "array", "items": { "type": "string" } },
    "screens": { "type": "array", "items": { "type": "string" } },
    "channels": { "type": "array", "items": { "type": "string" } },
    "requiredCapabilities": { "type": "array", "items": { "type": "string" } },
    "locales": { "type": "array", "items": { "type": "string" } },
    "targets": { "type": "array", "items": { "enum": ["macos-arm64", "windows-arm64", "windows-amd64", "ubuntu-arm64", "ubuntu-amd64"] } },
    "degradedModes": { "type": "array", "items": { "type": "string" } }
  },
  "additionalProperties": false
}
```

The signature covers canonical JSON without the `signature` field. Brand packs
carry no code, no secret, no tenant key and no backend endpoint. A manifest may
narrow the backend surface; it may not widen it.

### 17.11 Admin policy, app registration, token, scopes and consent

Admin policy:

- `config/admin-policy.json` lists allowed app instance IDs, admin scopes and
  step-up requirements.
- Admin operations are disabled by default, exposed only on a local socket or
  loopback with app authentication, and require a fresh step-up consent.
- Audit events: `ops.admin.action.v1`, `ops.admin.denied.v1`,
  `ops.app.registered.v1`, `ops.app.revoked.v1`.
- A wildcard event subscription requires `events:wildcard` and a step-up.

App registration endpoints:

```text
POST /v1/apps/register   { displayName, publicKey, codeSignature, requestedScopes }
POST /v1/apps/authorize  { appInstanceId, scopes, consentRef }
POST /v1/token           { appInstanceId, clientProof, consentRef }
POST /v1/token/revoke    { tokenId }
```

For the Tauri WebView, the equivalent commands are `app_register`,
`app_authorize`, `token_issue` and `token_revoke`.

Token:

- Algorithm: ML-DSA-65, `keyId` in the header, app host signing key rotated and
  stored in the OS keystore.
- Claims: `iss`, `sub`, `aud`, `tenant`, `scopes`, `consentRef`, `iat`, `exp`,
  `jti`.
- Lifetime: 15 minutes for external apps; 5 minutes for admin.
- Revocation: `jti` deny-list for the remaining lifetime.

Scope table:

| Scope | Operations |
|---|---|
| `loom:activity:read` | `loom.activity.get`, `loom.activity.query` |
| `loom:activity:write` | `loom.activity.open`, `loom.activity.correct`, `loom.activity.close.request` |
| `loom:session:control` | `loom.session.control`, `loom.session.close` |
| `loom:delivery:read` | `loom.delivery.get`, `loom.delivery.query` |
| `loom:consent:write` | `loom.consent.*` |
| `crystal:request:submit` | `crystal.submit`, `crystal.request_cancel` |
| `crystal:result:read` | `crystal.inspect_task` |
| `rtx:prepare` | `rtx.run.case.prepare` |
| `rtx:approve` | `rtx.run.approval.request`, `rtx.run.approval.decide` |
| `rtx:commit` | `rtx.run.case.commit` |
| `rtx:reconcile` | `rtx.run.case.reconcile` |
| `doors:call` | `doors.call.*` |
| `doors:media` | `doors.media.*` |
| `gaia:identity:read` | `loom.party.identity.verify` |
| `gaia:asset:read` | `gaia` asset queries |
| `events:read` | event subscriptions |
| `events:wildcard` | unfiltered event subscription |
| `admin:ops` | Ops and Admin operations |

Consent purposes:

| Purpose | Applies to |
|---|---|
| `recording` | doors media, content ingest |
| `recognition` | crystal processing |
| `ai-processing` | crystal and model-backed roles |
| `translation` | content transform |
| `summarization` | content transform |
| `analytics` | usage and evidence |
| `training` | capability building |
| `third-party-disclosure` | content disclose, handoff |
| `recontact` | delivery and route |
| `advertising` | publication and marketing |
| `channel-change` | route fallback |

### 17.12 Tauri operation commands, router guards, i18n and CSP

Tauri commands:

```text
operation_execute(request) -> response
operation_cancel(commandId) -> receipt
event_subscribe(filters, cursor?) -> { subscriptionId, snapshot, barrierCursor }
event_ack(subscriptionId, cursor)
event_resume(subscriptionId, cursor)
event_unsubscribe(subscriptionId)
app_get_health() -> health
app_get_capabilities() -> capabilities
app_register(request)
app_authorize(request)
token_issue(request)
token_revoke(request)
```

Router guards:

- Identity route is public; all other routes require a `GaiaBound` or
  `ExternalUnbound` session with a valid consent.
- Activity and delivery routes require `loom:activity:read`.
- Request routes require `crystal:result:read`.
- Approval routes require `rtx:approve` and a fresh step-up for irreversible
  operations.
- External apps and diagnostics require an admin session and step-up.

i18n keys are invariant keys plus brand overrides. Merge order: invariant bundle,
then brand bundle, then locale fallback to `en`. Required keys cover navigation,
actions, error codes, state names, consent purposes, approval labels and
accessibility labels. A missing invariant key fails the brand conformance test.

CSP:

```text
default-src 'self' ipc: http://ipc.localhost https://ipc.localhost tauri:;
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' asset: http://asset.localhost https://asset.localhost data: blob:;
font-src 'self' data:;
connect-src 'self' ipc: http://ipc.localhost https://ipc.localhost tauri:;
frame-src 'none';
object-src 'none';
base-uri 'self';
```

Capabilities are least privilege: `core:default`, `os:default`, `dialog:default`,
`notification:default`, and only the window permissions actually used. No
`*:allow-all`.

### 17.13 Performance, retention and backpressure

| Item | Value |
|---|---|
| UOG local unary p95 | 150 ms |
| Event lag p95 | 500 ms |
| Event batch | 256 events or 1 MiB |
| Subscriber queue | 1,024 events or 8 MiB |
| DB pool | 16 connections |
| Migration timeout | 60 s per migration |
| Default event retention | 30 days |
| High-volume retention | 7 days |
| Audit retention | 365 days |
| Archive retention | 3 years cold |
| Snapshot resync timeout | 30 s |

A slow subscriber receives `gap` after the queue limit and resynchronizes from a
snapshot. The source is never blocked.

### 17.14 Backup, restore, migration and DR commands

```bash
# SQLite
sqlite3 app.db "PRAGMA wal_checkpoint(TRUNCATE);"
sqlite3 app.db ".backup 'backup/app.db'"

# PostgreSQL
pg_dump --format=custom --file=backup/app.dump "$DATABASE_URL"
pg_restore --clean --if-exists --dbname="$DATABASE_URL" backup/app.dump

# MySQL
mysqldump --single-transaction --routines --triggers app > backup/app.sql
mysql app < backup/app.sql

# LadyBugDB
cargo run -p app-cli -- ladybug export --individual <id> --out backup/ladybug/<id>

# Verify and restore a set
cargo run -p app-cli -- db verify --manifest backup/manifest.json
cargo run -p app-cli -- db restore --manifest backup/manifest.json
```

The backup manifest contains the RDB dump hash, every LadyBugDB file hash, schema
versions, cursor positions and the retention policy. Keys are not stored in the
backup. A restore drill is required before release.

### 17.15 Corrected open-items statement

No open design decision remains. The ten mechanical pins in Part 16.2 are
prerequisites, not open design choices. Implementation may not begin until each
pin records its source path, symbol, signature and hash in the traceability
matrix. If a pin cannot be recorded, the affected part reopens and blocks
implementation.

### 17.16 Appendix corrections

Appendix F adds `crates/app-server`, `crates/app-cli`, `tests/`, `Makefile`,
`fe/src/router.tsx`, `docs/schemas/event-type-registry.schema.json`,
`docs/schemas/brand-pack.schema.json`, `docs/schemas/capability-manifest.schema.json`
and the scripts that generate and verify them.

Appendix G adds `Certainty`, `LocalStoreKeyGrant`, `SealedKey`, `AppHost`,
`SubscriptionHandle`, `HealthState`, `MigrationPolicy`, `StoreConfig` and
`EventTypeDescriptor`.

Appendix H adds `make verify-spec`, `make verify-desktop`, `make verify-server`,
`make verify-all`, `cargo run -p app-server`, `cargo run -p app-cli`, the backup
and restore commands, and the five native pin verification commands.

Appendix I is a family-level index. The authoritative complete indices are
Appendix D for rules, Appendix F for files and Appendix H for commands. Every rule
appears in D; every file appears in F; every command appears in H.

### 17.17 Implementation-ready checklist

Before the first implementation ticket:

- [ ] B1: tenant keys are present in event, outbox, cursor and binding uniqueness.
- [ ] B2: event envelope and `app_event_log` columns match exactly.
- [ ] B3: event visibility has no secret payload class; secret content is a reference.
- [ ] B4: `app-server` and `app-cli` exist in the workspace and build.
- [ ] B5: `tests/` and `Makefile` exist with the documented targets.
- [ ] B6: every slice operation ID resolves through the generated registry.
- [ ] B7: open design items are none; the ten pins are prerequisites.
- [ ] B8: event type names use the `.vN` suffix everywhere.
- [ ] B9: the event type registry exists and is generated.
- [ ] B10: retention classes have numeric values.
- [ ] M1-M20: the corrected schemas, types, tickets, appendices and commands in
  this Part are present.

### 17.18 Residual implementation contracts

This subsection closes the remaining operational contracts.

#### Source cursor and collector recovery

```sql
CREATE TABLE app_source_cursor (
  source_system TEXT PRIMARY KEY CHECK (source_system IN ('gaia','crystal','rtx','doors','loom')),
  cursor_json TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL
);

CREATE TABLE app_token_revocation (
  jti TEXT PRIMARY KEY,
  expires_at_ms INTEGER NOT NULL,
  revoked_at_ms INTEGER NOT NULL,
  reason TEXT NOT NULL
);
```

The collector reads a source cursor in the same transaction that appends the
events, then advances the cursor. A crash between source read and append replays
the same source events; deduplication by `(tenant_key, source_system,
source_event_id)` makes the replay idempotent. A crash after append but before
cursor advance replays and deduplicates; no event is lost.

#### Store configuration

| Field | SQLite | PostgreSQL/MySQL |
|---|---|---|
| `url` | `sqlite://<path>?mode=rwc` | server URL |
| `poolMax` | 1 writer plus 4 readers | 16 |
| `busyTimeoutMs` | 5000 | n/a |
| `journalMode` | WAL | n/a |
| `foreignKeys` | on | on |
| `statementTimeoutMs` | 30000 | 30000 |
| `migrationTimeoutMs` | 60000 per migration | 60000 per migration |

#### Migration order and names

| Order | Owner | File |
|---|---|---|
| 1 | app | `m0001_app_event_log` |
| 2 | app | `m0002_app_outbox` |
| 3 | app | `m0003_app_idempotency` |
| 4 | app | `m0004_app_subscription_cursor` |
| 5 | app | `m0005_app_identity_binding` |
| 6 | app | `m0006_app_device_key` |
| 7 | app | `m0007_app_source_cursor` |
| 8 | app | `m0008_app_token_revocation` |
| 9 | gaia | upstream migrations |
| 10 | crystal | upstream migrations plus `crystal_rdb_store` |
| 11 | rtx | upstream migrations |
| 12 | doors | upstream migrations |
| 13 | loom | upstream migrations |

Each file records owner, version, checksum, dry-run and rollback policy. A
checksum mismatch fails startup.

#### Outbox relay

- Poll interval: 250 ms when pending, 2 s when idle.
- Batch: 100 rows.
- Retry: exponential backoff 1 s, 2 s, 4 s, 8 s, capped at 30 s.
- Attempt limit: 10; after the limit the row becomes `failed` and emits
  `app.outbox.failed.v1` for operator attention.
- The relay is single-writer per tenant; a lease row prevents concurrent relays.

#### Event filter grammar

A filter is a JSON object:

```json
{
  "systems": ["loom", "rtx"],
  "eventTypes": ["loom.delivery.*", "rtx.commit.*"],
  "tenantKey": "string",
  "scope": { "activityId": "string" },
  "visibility": ["public", "internal"]
}
```

`systems` and `eventTypes` support a trailing `.*` prefix. `eventTypes` without a
wildcard must match the registry. A filter that requests a wildcard requires the
`events:wildcard` scope. A filtered-out event is a policy skip, not a gap.

#### Snapshot schema

```json
{
  "schemaVersion": 1,
  "cursor": { "occurredAtMs": 0, "appEventId": "uuidv7" },
  "stateVersion": "string",
  "sourceSystem": "string",
  "payload": {}
}
```

A snapshot is produced by the source system or the app projection; it is not a
replay of the event log alone. After applying a snapshot, the subscriber applies
only events with a cursor greater than the barrier.

#### Event registry generation and retention mapping

```bash
cargo run -p app-events --bin generate-event-registry -- \
  --loom loom/crates/loom-core/RFC.md \
  --crystal crystal/crates/crystal-operation/RFC.md \
  --rtx rtx/SYSTEM-DESIGN.md \
  --doors doors/SYSTEM-DESIGN.md \
  --gaia gaia/SYSTEM-DESIGN.md \
  --out docs/schemas/event-type-registry.json
```

Default retention mapping:

| Event family | Retention class |
|---|---|
| `loom.delivery.*`, `loom.session.*`, presence, typing, read receipt | high-volume |
| `rtx.approval.*`, `rtx.commit.*`, `rtx.evidence.*` | audit |
| `loom.consent.*`, `loom.obligation.*`, `loom.handoff.*` | audit |
| `gaia.identity.*`, `gaia.transaction.*` | audit |
| `crystal.output.*` | default |
| `doors.call.*`, `doors.media.*` | high-volume |
| all other families | default |

An event type absent from the registry is forwarded as `unregistered` and the
build fails until the registry is updated.

#### Server configuration

```toml
[server]
bind = "127.0.0.1:7420"
socket = "/run/conver/app.sock"
tls = false

[store]
url = "postgres://conver@localhost/conver"
pool_max = 16

[surface]
external_apps = true
admin_ops = false
```

The server refuses to start if `admin_ops = true` without an admin policy file.

#### CLI command tree

```text
conver-app
├── ops list
├── ops describe <operationId>
├── ops execute <operationId> --json <payload>
├── events subscribe --filter <json> --jsonl
├── events ack <subscriptionId> --cursor <json>
├── events resume <subscriptionId> --cursor <json>
├── apps register --request <json>
├── apps authorize --request <json>
├── token issue --request <json>
├── token revoke --jti <id>
├── db verify --manifest <path>
├── db restore --manifest <path>
├── ladybug export --individual <id> --out <path>
└── health
```

#### Tauri capabilities

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "os:default",
    "dialog:default",
    "notification:default",
    "core:window:allow-start-dragging",
    "core:window:allow-minimize",
    "core:window:allow-toggle-maximize",
    "core:window:allow-close"
  ]
}
```

No `*:allow-all` permission is permitted.

#### Router guards and i18n keys

| Route | Guard |
|---|---|
| `/identity` | public |
| `/activities` | valid session and `loom:activity:read` |
| `/activities/:id` | valid session and `loom:activity:read` |
| `/requests/:id` | valid session and `crystal:result:read` |
| `/approvals/:id` | valid session, `rtx:approve`, fresh step-up for irreversible |
| `/consent` | valid session and `loom:consent:write` |
| `/obligations` | valid session and `loom:activity:read` |
| `/external-apps` | admin session and step-up |
| `/diagnostics` | admin session, step-up and `events:wildcard` |

Invariant i18n keys include `app.title`, `nav.identity`, `nav.activities`,
`nav.requests`, `nav.approvals`, `nav.consent`, `nav.obligations`,
`nav.externalApps`, `nav.diagnostics`, `actions.confirm`, `actions.cancel`,
`actions.retry`, `actions.create`, `state.unknown`, `state.partial`,
`state.disputed`, `state.stale`, `state.queued`, `state.awaitingConsent`,
`state.awaitingApproval`, `state.unsupported`, `error.INVALID_INPUT`,
`error.FORBIDDEN`, `error.CONFLICT`, `error.OUTCOME_UNKNOWN`,
`consent.recording`, `consent.aiProcessing`, `consent.thirdPartyDisclosure`,
`approval.digest`, `approval.irreversible`, `a11y.status`, `a11y.retry`.
A missing invariant key fails the brand conformance test.

#### Sensitive screen handling

- No token, key, raw eKYC or full ledger is rendered.
- A sensitive value is rendered from a short-lived display handle; the handle is
  revoked when the screen closes.
- Screen capture protection and notification content suppression are applied where
  the OS provides them.
- Clipboard copy requires an explicit action and expires.
- Accessibility labels describe the state, not the secret value.

#### App registration and token revocation flow

1. The external app generates a key pair and presents its public key and code
   signature to `POST /v1/apps/register`.
2. The user approves the requested scopes; `POST /v1/apps/authorize` records the
   consent reference.
3. `POST /v1/token` verifies the client proof, consent reference and app state,
   then signs a short-lived ML-DSA-65 token.
4. `POST /v1/token/revoke` writes the `jti` to `app_token_revocation` until the
   token expiry.
5. A revoked app instance cannot register again without a new user approval.

## Part 18 — Upstream Pin Register and Start Conditions

This Part records what is fixed, what is still a mechanical pin, and what upstream
code must exist before the full integration slices can pass. It is a start
condition, not a deferral: every item has an owner and an acceptance test.

### 18.1 Pin register

| # | Pin | Recorded value | Source | Status |
|---|---|---|---|---|
| 1 | gaia CoreOperation dispatcher | `ExecuteCoreOperation(CoreOperationRequest, CoreExecutionContext) -> CoreOperationReceipt \| ProtocolReject` | `gaia/SYSTEM-DESIGN.md` §29 | design symbol recorded; Rust path to be recorded |
| 2 | crystal facade | `open`, `submit`, `attach`, `inspect_task`, `request_cancel`, `export_seed`, `import_seed` | `crystal/SYSTEM-DESIGN.md` S28.C03 | recorded |
| 3 | rtx operation trait | `async fn(ctx: &OpCtx, input: Validated<I>) -> Result<O, OpError>` | `rtx/REQUIREMENTS-EN.md` C-08 | recorded |
| 4 | doors operation dispatcher | operation RPC family and `DoorsError` | `doors/SYSTEM-DESIGN.md` §07 | partial; exact dispatcher path to be recorded |
| 5 | loom runtime and envelope | `LoomRuntime::start(manifest, ports)` and operation envelope dispatch | `loom/crates/loom/RFC.md`, `loom/crates/loom-core/RFC.md` §16 | recorded |
| 6 | SeaORM store constructors | crate names: `loom-store-seaorm-shared`, `rtx-store-seaorm`, `doors-store-*`, crystal RDB store, gaia local projection | upstream store crates | partial; constructors to be recorded |
| 7 | doors durable event sink | commit/reducer point before the lossy broadcast | `doors/SYSTEM-DESIGN.md` §09 | absent; upstream code prerequisite |
| 8 | crystal RDB store | no `crystal-store-*` crate exists | `crystal/crates` | absent; upstream code prerequisite |
| 9 | brand signing custody | app-host ML-DSA-65 key in OS keystore; rotation and revocation | Part 17.11 | recorded |
| 10 | mobile entitlements | macOS, Windows, Linux, iOS and Android table | Part 17.7 | recorded |

### 18.2 Upstream implementation prerequisites

| ID | Owner | Required code | Acceptance |
|---|---|---|---|
| `UP-GAIA-STORE` | gaia | local RDB projection store accepting the shared `DatabaseConnection` | operation events and identity projections persist and replay |
| `UP-CRYSTAL-STORE` | crystal | `crystal-store-seaorm` accepting the shared connection and respecting `crystal_` prefixes | crystal RDB state and graph registry persist |
| `UP-DOORS-SINK` | doors | commit-time durable event append before the lossy broadcast | every committed call/media event appears in `app_event_log` |
| `UP-SHARED-STORE` | loom and rtx | store adapters accept the injected shared connection and do not open their own pool | one pool, one migration runner, no second database |
| `UP-PIN-6` | integration | record the exact constructor signatures for all five store adapters | pin table rows 6 complete |

These are internal implementation tickets, not external blockers. The project
completes them with the same AI harness and the same TDD rules.

### 18.3 Start matrix

| Work | Can start when |
|---|---|
| PX-493 workspace, PX-494 app-stores, PX-495 identity and security | pins 1-6 recorded; app-owned tables and crypto contracts are already fixed |
| PX-496 UOG descriptor and dispatcher, PX-497/498 transports | pins 1-5 recorded; descriptor registry generated |
| PX-499 AEF log and source taps, PX-500/501 subscription and Tauri | pins 1-5 recorded; `UP-DOORS-SINK` and `UP-CRYSTAL-STORE` accepted for the doors and crystal taps |
| PX-502 surface | PX-497 and PX-501 accepted |
| PX-503 Activity slice | PX-502, PX-500, PX-501, `UP-SHARED-STORE` |
| PX-504 Crystal slice | PX-502, PX-500, PX-501, `UP-CRYSTAL-STORE` |
| PX-505 Rtx slice | PX-502, PX-500, PX-501, `UP-SHARED-STORE` |
| PX-506 event subscription slice | PX-500, PX-501 |
| PX-507 brand pack | PX-502, PX-503 |
| PX-508 five-OS release | PX-506 and every upstream prerequisite |

### 18.4 Readiness verdict

The document is implementation-ready for the application layer: workspace,
stores, identity, crypto, UOG, AEF, surface, four slices, schemas, tests, commands
and traceability are fixed. Full end-to-end integration additionally requires the
five upstream code prerequisites in 18.2; they are recorded with owners and
acceptance tests, not left as design choices. No document-level omission,
contradiction or unresolved design decision remains.

## Appendix A — Preservation and Migration Map

The original Tauri v2 specification is retained byte-for-byte in Appendix E. It
is a non-normative information asset. The table below records where each original
body of information is used by the normative Parts.

| Original information | Revised home | Disposition |
|---|---|---|
| Pinned technology stack and version matrix | Appendix E reference profile; platform pins remain reference choices | merge |
| Sixteen ironclad directives | Parts 1, 2, 4, 5, 7, 8, 9 and 10; the original wording remains in Appendix E | merge |
| Primary-source discovery protocol | Part 0 and Appendix E | preserve |
| CLI bootstrap, directory tree, package installation | Part 1 and Appendix E | merge |
| Liquid Glass tokens, utilities and nesting rules | Part 8 as one reference brand pack and Appendix E | merge |
| Platform, safe-area and virtual-keyboard hooks | Part 9 and Appendix E | merge |
| Zustand and shell patterns | Part 7 and Appendix E | merge |
| i18n initialization, translation resources and IME guard | Part 8 and Appendix E | merge |
| Structured errors, SeaORM entities and migrations | Part 2 and Appendix E | merge |
| Tauri commands, events, streaming and binary transfer | Part 5 and Appendix E | merge |
| tauri-specta and TanStack Query wrapper | Part 5 and Appendix E | merge |
| Capabilities least-privilege design | Part 9 and Appendix E | merge |
| Unit, Playwright, axe and verify-all testing | Part 10 and Appendix E | merge |
| Device and emulator troubleshooting matrix | Part 9 and Appendix E | preserve |
| Version sync, icon generation and release signing | Part 9 and Appendix E | merge |
| Project-specific screen, table and command templates | Appendix E; superseded by the backend profile and brand manifest | replace |
| Official URL index and CLAUDE template | Part 0 and Appendix E | merge |
| Every fenced code block | Appendix E; selected blocks are reused by Parts 1, 2, 5, 8, 9 and 10 | preserve or merge |
| Every directive, stack pin and key term | Appendix E and the named Parts | preserve or merge |

Appendix E is retained as a reference profile. A reader MUST NOT treat its
superseded statements as normative. The preservation manifest records the exact
disposition of every heading, fence, directive, stack pin and key term.

## Appendix B — Operation Coverage Matrix

Loom exposes 154 operations. Its surface is curated and is not the union of the
five catalogues. The Unified Operation Gateway covers the complete external
surface: every External operation, with Ops and Admin gated by policy, and with
Internal and HostOnly excluded. This matrix is the required coverage target; the
gap register records implementation maturity, and a row does not claim that every
native adapter is already implemented.

| System | Public operation surface | GUI exposure |
|---|---|---|
| loom | 154 External, Ops and Admin operations on six transports and the Rust facade; Internal and HostOnly excluded | curated product surface through the UOG; not every operation is a screen |
| gaia | canonical CoreOperation plus signed OperationEvent; six interface adapters | gaia operations exposed under `gaia.*`; identity, consent and rights surfaces use the curated subset |
| crystal | 29 operations and 31 sequences in the operation catalogue | execution, request, capability and clarification surfaces through `crystal.*` |
| rtx | L0-L9 operation catalogue with Prepare, Validate, Approve, Commit and Reconcile | strict routine approval, commit, reconcile and evidence surfaces through `rtx.*` |
| doors | 105 operations and RPCs across six transports | call, media, DTMF, hold and transfer surfaces through `doors.*`; the telephone surface is presented by loom |

The gateway MUST prove that every externally exposable native operation has one
descriptor. A native operation absent from the registry is a build failure. A
descriptor without a native operation is an orphan and a build failure.

## Appendix C — Event Coverage Matrix

Every committed domain event is captured at the source commit boundary. The
durable event log is the replay source; the transport broadcast is not. This
matrix is the required capture target; the gap register records current capture
gaps, and a row does not claim that the durable sink is already implemented.

| System | Durable source | Capture | Retention | Gap policy |
|---|---|---|---|---|
| loom | `event_bus_log` and subscription cursors | tail the in-transaction log with disclosure checks | declared retention with subscription cursor | explicit ReplayGap and snapshot |
| gaia | `OperationEvent` with sequence, previous hash and signature | tap the ordered operation stream | operation and forum retention | explicit gap and operation resync |
| crystal | `OutputFrame` plus a durable sink | append the committed frame in the source transaction | declared retention with sequence cursor | explicit ReplayGap and snapshot |
| rtx | `rtx_event_bus_log` | in-transaction append with UUIDv7 cursor | declared retention window | typed refusal and replay checkpoint |
| doors | commit-time durable sink | in-transaction append at the commit boundary; the native lossy broadcast is insufficient | declared retention with revision cursor | GapInfo plus snapshot resync |

Capture completeness means the committed event is in `app_event_log`. Delivery
completeness means a subscriber with sufficient scope can replay it from a
cursor. Visibility means redaction and authorization decide what the subscriber
sees. A filtered event is a policy skip, not a gap.

## Appendix D — Identity Map and Rule Index

| Layer | Identifier | Nature | Binding rule | Revocation |
|---|---|---|---|---|
| gaia | SoulId, IncarnationId, Body keys, lease, trust epoch | personality root | root of identity | lease and trust epoch |
| loom | PartyId and PartyQualification | coordination reference | GaiaBound or ExternalUnbound; never auto-bound | qualification recheck |
| crystal | IndividualId | accounting and asset scope | carries a gaia subject reference and controller | controller and lease recheck |
| rtx | PrincipalId, LegalEntityId, OrgUnitId | business actor | human principal binds to gaia; legal entity and organizational unit carry a gaia-bound controller | authority and trust epoch recheck |
| doors | AccountId, tenant, client_key | channel account | optional gaia subject reference; the account is not a person | account revocation and session close |
| brand | none | packaging | no identity; membership is an authorization grant | grant revocation |

### Rule index

| Rule | Family | Requirement |
|---|---|---|
| SRV-001 | SRV | In-process crate coupling |
| SRV-002 | SRV | One Cargo build graph |
| SRV-003 | SRV | No internal upstream interfaces |
| SRV-004 | SRV | Exception ADR |
| SRV-005 | SRV | Headless parity |
| DB-001 | DB | Single RDB instance |
| DB-002 | DB | LadyBugDB is first-class |
| DB-003 | DB | Shared connection and pool |
| DB-004 | DB | Table ownership prefixes |
| DB-005 | DB | One migration runner |
| DB-006 | DB | Cross-owner outbox or saga |
| DB-007 | DB | Tenant isolation |
| DB-008 | DB | Backup and disaster recovery |
| DB-009 | DB | Encryption at rest and in fields |
| DB-010 | DB | Per-deployment single database |
| ID-001 | ID | Gaia is the only personality |
| ID-002 | ID | Identity binding map |
| ID-003 | ID | No account in the GUI |
| ID-004 | ID | Revocation propagation |
| ID-005 | ID | Brand has no identity |
| CRY-001 | CRY | Gaia is the crypto root |
| CRY-002 | CRY | app-security facade |
| CRY-003 | CRY | DeviceAppKeyEnvelope and LocalStoreKeyGrant |
| CRY-004 | CRY | One symmetric suite |
| CRY-005 | CRY | Encrypted local cache and fields |
| CRY-006 | CRY | Remote wipe and rotation |
| CRY-007 | CRY | Residual risk statement |
| CRY-008 | CRY | No embedded global credential |
| OPS-001 | OPS | Unified Operation Gateway |
| OPS-002 | OPS | Operation Descriptor Registry |
| OPS-003 | OPS | Dispatcher without business logic |
| OPS-004 | OPS | Six transport frontends |
| OPS-005 | OPS | Namespaced operation IDs |
| OPS-006 | OPS | Operation classification |
| OPS-007 | OPS | App identity and user consent |
| OPS-008 | OPS | Coverage and drift gates |
| OPS-009 | OPS | SDK generation |
| EVT-001 | EVT | App Event Fabric |
| EVT-002 | EVT | Source taps and sinks |
| EVT-003 | EVT | In-transaction append |
| EVT-004 | EVT | Event envelope |
| EVT-005 | EVT | Subscription protocol |
| EVT-006 | EVT | WebSocket and gRPC event transports |
| EVT-007 | EVT | Tauri event bridge |
| EVT-008 | EVT | ReplayGap |
| EVT-009 | EVT | Backpressure |
| EVT-010 | EVT | Media frames excluded |
| EVT-011 | EVT | Capture, delivery and visibility |
| EVT-012 | EVT | Event emission obligation |
| BRD-001 | BRD | Brand pack unit |
| BRD-002 | BRD | Invariant and variant separation |
| BRD-003 | BRD | Data-only brand packs |
| BRD-004 | BRD | No brand code forks |
| BRD-005 | BRD | Capability manifest |
| BRD-006 | BRD | Locales, contrast and accessibility |
| BRD-007 | BRD | Signed runtime packs and rollback |
| BRD-008 | BRD | Brand is not tenant or identity |
| SUR-001 | SUR | Communication canvas |
| SUR-002 | SUR | Request interpretation canvas |
| SUR-003 | SUR | Strict routine canvas |
| SUR-004 | SUR | Identity, consent and disclosure canvas |
| SUR-005 | SUR | Obligation, handoff and evidence canvas |
| SUR-006 | SUR | State lattice |
| SEC-001 | SEC | No secrets in the GUI |
| SEC-002 | SEC | CSP and least-privilege capabilities |
| SEC-003 | SEC | Telemetry redaction |
| SEC-004 | SEC | Wildcard consent |
| SEC-005 | SEC | Local transport authentication |
| SEC-006 | SEC | Admin gating |
| EXC-001 | EXC | Four hard exception reasons |
| EXC-002 | EXC | Local IPC preferred |
| EXC-003 | EXC | No second database |
| EXC-004 | EXC | Exception review |
| VER-001 | VER | Coverage gate |
| VER-002 | VER | Consistency gate |
| VER-003 | VER | Preservation gate |
| VER-004 | VER | Decision gate |
| VER-005 | VER | Link gate |
| VER-006 | VER | Run-all gate |
| VER-007 | VER | Red evidence |
| VER-008 | VER | Negative fixtures |
| VER-009 | VER | Named findings |
| VER-010 | VER | Preservation disposition |
| IMP-001 | IMP | Workspace tree |
| IMP-002 | IMP | Generated Cargo workspace |
| IMP-003 | IMP | BUNDLE-MANIFEST pinning |
| IMP-004 | IMP | Feature matrix |
| IMP-005 | IMP | In-process adapter contracts |
| IMP-006 | IMP | AppStores shared connection |
| IMP-007 | IMP | App DDL and table prefixes |
| IMP-008 | IMP | Single migration runner |
| IMP-009 | IMP | Outbox and saga |
| IMP-010 | IMP | Identity binding API |
| IMP-011 | IMP | Crypto API |
| IMP-012 | IMP | UOG descriptor schema |
| IMP-013 | IMP | UOG dispatcher and transports |
| IMP-014 | IMP | UOG auth and consent |
| IMP-015 | IMP | AEF envelope and log |
| IMP-016 | IMP | AEF subscription and Tauri bridge |
| IMP-017 | IMP | Surface screen map |
| IMP-018 | IMP | Vertical slices |
| IMP-019 | IMP | Conver execution map |
| IMP-020 | IMP | Traceability matrix |
| IMP-021 | IMP | Tenant-key correction |
| IMP-022 | IMP | Event registry and retention |
| IMP-023 | IMP | Subscription and error correction |
| IMP-024 | IMP | Crypto and identity correction |
| IMP-025 | IMP | Server, CLI, tests and Makefile |
| IMP-026 | IMP | Native operation pins |
| IMP-027 | IMP | Ticket dependency correction |
| IMP-028 | IMP | Brand and capability schemas |
| IMP-029 | IMP | Admin, token and scopes |
| IMP-030 | IMP | Tauri, router, i18n and CSP |
| IMP-031 | IMP | Performance, backup and mobile |
| IMP-032 | IMP | Appendix and open-item correction |
| IMP-033 | IMP | Upstream pin register and start conditions |

## Appendix F — File Manifest

**Additional entries are in Part 17.16.**

| File | Responsibility |
|---|---|
| `crates/app-host/src/composition.rs` | construct stores, identity, security, UOG and AEF |
| `crates/app-host/src/lifecycle.rs` | startup order and shutdown |
| `crates/app-stores/src/connection.rs` | shared SeaORM connection and pool |
| `crates/app-stores/src/migrations.rs` | one ordered migration runner |
| `crates/app-stores/src/outbox.rs` | cross-owner outbox and relay |
| `crates/app-stores/src/ladybug.rs` | LadyBugDB lifecycle and consistency |
| `crates/app-identity/src/binding.rs` | gaia binding map and conversions |
| `crates/app-identity/src/revocation.rs` | lease, trust epoch and unlink propagation |
| `crates/app-security/src/keys.rs` | device and local store keys |
| `crates/app-security/src/envelope.rs` | XChaCha20-Poly1305 envelope |
| `crates/app-security/src/keystore.rs` | OS keystore adapter |
| `crates/app-security/src/wipe.rs` | remote wipe |
| `crates/app-uog/src/descriptor.rs` | descriptor registry and drift check |
| `crates/app-uog/src/dispatcher.rs` | operation pipeline |
| `crates/app-uog/src/auth.rs` | app identity, consent and token |
| `crates/app-uog/src/rest.rs` | REST and OpenAPI |
| `crates/app-uog/src/ws.rs` | WebSocket operations and events |
| `crates/app-uog/src/grpc.rs` | gRPC services |
| `crates/app-uog/src/mcp.rs` | MCP tools and resources |
| `crates/app-uog/src/a2a.rs` | A2A agent card, skills and tasks |
| `crates/app-uog/src/cli.rs` | CLI command tree |
| `crates/app-uog/src/coverage.rs` | coverage matrix and drift |
| `crates/app-events/src/envelope.rs` | event envelope |
| `crates/app-events/src/log.rs` | app_event_log append and retention |
| `crates/app-events/src/source.rs` | five source taps and sinks |
| `crates/app-events/src/subscription.rs` | subscription manager and cursors |
| `crates/app-events/src/ws.rs` | WebSocket event protocol |
| `crates/app-events/src/grpc.rs` | gRPC event protocol |
| `crates/app-events/src/tauri_bridge.rs` | Tauri IPC bridge |
| `crates/app-surface/src/screens.rs` | screen map |
| `crates/app-surface/src/state.rs` | state lattice |
| `crates/app-surface/src/contracts.rs` | operation and event client contracts |
| `src-tauri/src/main.rs` | Tauri host startup |
| `fe/src/App.tsx` | shell and router |
| `fe/src/screens/*.tsx` | nine screens |
| `docs/schemas/*.json` | six canonical schemas |
| `scripts/generate-workspace.mjs` | workspace generation |
| `scripts/generate-bindings.mjs` | bindings and schemas |
| `scripts/verify-coverage.mjs` | operation and event coverage |
| `scripts/verify-bundle.mjs` | BUNDLE-MANIFEST hash check |
| `crates/app-server/src/{main.rs,config.rs,http.rs,shutdown.rs}` | headless server host |
| `crates/app-cli/src/{main.rs,commands.rs,client.rs}` | local CLI client |
| `crates/app-events/src/bin/generate-event-registry.rs` | event registry generator |
| `tests/*.rs` | workspace integration tests |
| `tests/slices/*.rs` | four vertical slices |
| `Makefile` | verify-spec, verify-desktop, verify-server, verify-all |
| `fe/src/router.tsx` | route table and guards |
| `docs/schemas/event-type-registry.schema.json` | event registry schema |
| `docs/schemas/brand-pack.schema.json` | brand pack schema |
| `docs/schemas/capability-manifest.schema.json` | capability manifest schema |

## Appendix G — Type Index

| Type | Definition | Used by |
|---|---|---|
| `NativeOperationContext` | Part 11.3 | adapters, dispatcher |
| `NativeOperationRequest` | Part 11.3 | adapters |
| `NativeOperationResponse` | Part 11.3 | adapters |
| `OperationError` | Part 11.3 | dispatcher, transports |
| `OperationDescriptor` | Part 12.1 | registry, coverage, SDK |
| `OperationRequest` | Part 12.2 | UOG |
| `OperationResponse` | Part 12.2 | UOG |
| `EventEnvelope` | Part 12.3 | AEF, transports, surface |
| `Cursor` | Part 12.4 | subscription, replay |
| `GaiaSubjectRef` | Part 11.5 | identity binding |
| `IdentityBinding` | Part 11.5 | identity binding |
| `DeviceAppKeyEnvelope` | Part 11.5 | security |
| `BrandPack` | Part 12.5 | brand loader |
| `CapabilityManifest` | Part 12.5 | capability probe |
| `AppStores` | Part 11.4 | host composition |
| `AppTransaction` | Part 11.4 | outbox, events |
| `Subscription` | Part 12.4 | AEF |
| `SurfaceState` | Part 11.8 | screens |
| `Certainty` | Part 17.5 | responses, errors |
| `LocalStoreKeyGrant` | Part 17.6 | security |
| `SealedKey` | Part 17.6 | security |
| `AppHost` | Part 17.7 | server, Tauri |
| `SubscriptionHandle` | Part 17.4 | source taps |
| `HealthState` | Part 11.3 | health |
| `MigrationPolicy` | Part 11.4 | migrations |
| `StoreConfig` | Part 17.18 | store |
| `EventTypeDescriptor` | Part 17.3 | event registry |
| `SourceCursor` | Part 17.18 | collector |
| `EventFilter` | Part 17.18 | subscription |

## Appendix H — Command Index

| Command | Expected |
|---|---|
| `node scripts/generate-workspace.mjs` | writes generated workspace manifest |
| `node scripts/generate-bindings.mjs` | writes descriptors, schemas, TS and proto |
| `cargo build --workspace --features desktop,sqlite,testkit` | exit 0 |
| `cargo test --workspace` | all tests pass |
| `node scripts/verify-coverage.mjs` | every external operation and event is covered |
| `node scripts/verify-bundle.mjs` | every upstream hash matches |
| `node scripts/gui-spec/run-all.mjs --doc docs/ai_gui_en_exact.md` | five gates exit 0 |
| `node --test tests/gui-spec/spec-verification.test.mjs` | 13 of 13 pass |
| `pnpm --dir fe build` | production webview build |
| `make verify-desktop` | build, tests and four slices on the host |
| `make verify-server` | headless host and PostgreSQL |
| `make verify-spec` | five spec gates and 13 spec tests |
| `make verify-all` | desktop plus server verification |
| `cargo run -p app-server --features server,postgres -- --config config/server.toml` | headless host starts |
| `cargo run -p app-cli -- ops list --json` | operation list |
| `cargo run -p app-cli -- events subscribe --filter <json> --jsonl` | event stream |
| `cargo run -p app-events --bin generate-event-registry -- ...` | writes the event registry |
| `sqlite3 app.db ".backup 'backup/app.db'"` | SQLite backup |
| `pg_dump --format=custom --file=backup/app.dump "$DATABASE_URL"` | PostgreSQL backup |
| `pg_restore --clean --if-exists --dbname="$DATABASE_URL" backup/app.dump` | PostgreSQL restore |
| `mysqldump --single-transaction --routines --triggers app > backup/app.sql` | MySQL backup |
| `mysql app < backup/app.sql` | MySQL restore |
| `cargo run -p app-cli -- db verify --manifest backup/manifest.json` | backup verification |
| `cargo run -p app-cli -- db restore --manifest backup/manifest.json` | set restore |
| `rg -n "party\\.identity\\.bind\\.prepare|activity\\.open|delivery\\.observe" loom/crates/loom-core/RFC.md` | loom pin check |
| `rg -n "run\\.case\\.prepare|run\\.approval\\.decide|run\\.case\\.commit" rtx/SYSTEM-DESIGN.md` | rtx pin check |

## Appendix I — Traceability Matrix

**Part 17.16 states the authoritative complete indices are Appendices D, F and H.**

| Rule family | Primary files | Primary tests | Primary tickets |
|---|---|---|---|
| SRV | app-host composition, Cargo, BUNDLE-MANIFEST | workspace_manifest, bundle | PX-493 |
| DB | app-stores connection, migrations, outbox, ladybug | stores_migration, backup_restore | PX-494 |
| ID | app-identity binding, revocation | identity_crypto | PX-495 |
| CRY | app-security keys, envelope, keystore, wipe | identity_crypto, security | PX-495 |
| OPS | app-uog descriptor, dispatcher, transports, auth | uog_dispatch, uog_transports | PX-496-498 |
| EVT | app-events envelope, log, source, subscription, transports | events_capture, events_subscribe | PX-499-501 |
| BRD | app-surface brand loader, schemas, capability probe | brand_pack | PX-507 |
| SUR | app-surface screens, state, fe screens | surface_state, slices | PX-502-506 |
| SEC | app-security, app-uog auth, tauri capabilities | security, events_tauri | PX-495-501, PX-508 |
| EXC | ADR register, deployment scripts | platform_matrix | PX-508 |
| VER | gui-spec scripts, tests/gui-spec | spec-verification | PX-492 |

Every rule in RULE-REGISTRY.json MUST appear in this matrix or in Appendix D.
Every implementation file MUST appear in Appendix F. Every command MUST appear in
Appendix H. A rule, file or command without a row is a traceability defect.

Appendices F-I are implementation indices. Appendix E is intentionally retained
last as the non-normative original information asset.

## Appendix E — Original Tauri v2 Reference Specification (Non-Normative)

<!-- BEGIN NON-NORMATIVE APPENDIX E -->

> **NON-NORMATIVE INFORMATION ASSET.** The following text is a byte-preserved
> copy of the pre-PX-492 specification. It is retained to preserve every
> information asset, including its code examples, stack pins, design system,
> i18n mechanics, IPC mechanics, SeaORM examples, testing pipeline and release
> commands. It is superseded by Parts 0-10 wherever they differ. Do not implement
> this appendix as normative.

# Complete AI-Driven GUI Design & Implementation Specification (Tauri v2.13 × Liquid Glass × Multi-Platform × i18n)

---

## Chapter 0: AI Agent Behavioral Directives & Hard Constraints (System Directives & Guardrails)

### 0.1 Pinned Tech Stack Matrix (As of Dec 2026 Latest Stable)

Pin all packages/crates to verified latest stable versions below. Downgrading to legacy generations (Vite 6 / TypeScript 5 / i18next 26 / rusqlite 0.32, etc.) prohibited.

| Layer | Technology / Package | Pinned Version / Constraint | Selection Rationale / Technical Basis |
| --- | --- | --- | --- |
| **Core Runtime** | `tauri` / `tauri-build` | `^2.13.0` (`2`) | Unified Desktop (Ubuntu/Win/Mac) + Mobile (Android/iOS) IPC & Capabilities v2 |
| **Rust Toolchain** | `rustc` / `cargo` | `1.100.1+` (`edition = "2024"`) | Native async traits, `DropGuard`, Cargo `unused_dependencies` lint |
| **Type-Safe IPC** | `tauri-specta` / `specta` / `specta-typescript` | `^2.0.0-rc.29` / `^2.0.0-rc.25` / `^0.0.12` | Rust-to-TS auto-codegen, namespace splitting, branded types, `BigIntExportBehavior::Number` |
| **Package Manager** | `pnpm` | `^12.26.0` | Strict `node_modules`, fast hardlinks, workspace reproducibility |
| **Build Tool** | `vite` / `@vitejs/plugin-react` | `^8.4.0` / `latest` | Rolldown-based ultra-fast bundler, Dev Server `allow-list` compliant |
| **UI Framework** | `react` / `react-dom` | `^19.3.1` | React Compiler compatible, built-in `useActionState` / `useOptimistic` |
| **Language** | `typescript` | `^7.0.0` (Go native `tsc`) | 8–12x faster type checking via native compiler (`strict: true`, `baseUrl` deprecated/removed) |
| **Styling Engine** | `tailwindcss` / `@tailwindcss/vite` | `^4.3.5` | CSS-first `@theme` & `@utility` engine (`tailwind.config.ts` completely eliminated) |
| **UI Components** | `shadcn` CLI / `tw-animate-css` / `lucide-react` | `^4.22.1` / `latest` / `^1.88.0` | Code-owned primitives (legacy `shadcn-ui` package prohibited) |
| **Liquid Glass** | **glasscn** + **LiquiKit** | Registry Direct (`@glasscn`, `@liquikit` + standard fallback) | Physical optical refraction, specular highlights, OKLCH-ready source-expanded registries |
| **Native Glass** | `tauri-plugin-liquid-glass` | `^0.1.6` | macOS 26+ `NSGlassEffectView` native integration (auto-fallback on other OSes) |
| **State & Data** | `@tanstack/react-query` / `zustand` / `vaul` | `^5.108.5` / `^5.1.0` / `^1.1.2` | IPC caching & optimistic updates, lightweight UI store, mobile swipe drawers |
| **i18n (JA/EN/ZH)** | `i18next` / `react-i18next` / `i18next-cli` | `^27.2.11` / `^18.0.3` / `latest` | Interpolation type-checking, `Trans` auto-rerender, mandatory 3 languages (`ja`, `en`, `zh-CN`), static key extraction |
| **Persistence** | `sea-orm` / `sea-orm-migration` / `libsqlite3-sys` | `^2.0.3` / `^2.0.3` / `bundled` | Full ORM abstraction (SQLite / MySQL / PostgreSQL cross-compatible, zero dynamic C linking) |
| **Testing & E2E** | `vitest` / `@testing-library/react` / `@playwright/test` / `@axe-core/playwright` | `^5.1.2` / `latest` / `latest` / `latest` | Vite 8 integrated fast unit tests, IPC-mocked E2E, automated WCAG AA contrast audit |

### 0.2 16 Ironclad Directives of AI-Driven Development (Mandatory Hard Constraints)

1. **CLI-Only Execution Principle:** Manual browser actions, IDE GUI clicks, and manual file-edit instructions prohibited. Execute all workflows via non-interactive CLI commands (`pnpm`, `cargo`, `npx shadcn@latest`, `adb`, `xcrun`, `gh`).
2. **Direct Code Ownership & Registry Fallback Principle:** UI components must not be black-box npm libraries; expand source directly into `src/components/ui/` and `src/components/glass/` via `shadcn` v4 CLI registry. External registry priority: use **`@glasscn` as primary foundation**, restricting `@liquikit` to specialized widgets absent from `glasscn`. If external registry URLs return 404 or fail due to network restrictions, do not halt—expand via standard `npx shadcn@latest add <component> --yes` and auto-inject `.glass-panel` from `src/index.css` into the root element of expanded components (`card.tsx`, `dialog.tsx`, etc.).
3. **Single-Source Design Token & CSS Layer Principle:** Outside `src/components/glass/*` and `src/components/ui/*` (registry-expanded primitives), hardcoding raw colors (`#ffffff`, `bg-white/20`) or arbitrary `backdrop-blur-[12px]` in app code (`src/screens/*`, `src/components/shell/*`) outside `src/index.css` `@theme` is prohibited. Route all styling through `@theme` tokens (including Light/Dark shadcn semantic variables) or `@utility` / `@layer components` definitions (`.glass-panel` / `.glass-readable-scrim`).
4. **Type-Safe IPC & Full-Duplex Communication Principle:** Raw `invoke("cmd_name")` calls in frontend prohibited. Always invoke type-safely via `tauri-specta`-generated `src/bindings.ts` (`commands.*` / `events.*`). Place `#[specta::specta]` immediately below `#[tauri::command]` in Rust, and specify `Typescript::default().bigint(BigIntExportBehavior::Number)`. Use `commands.*` for request-response, `tauri_specta::Event` (`events.*`) for backend state notifications, `tauri::ipc::Channel<T>` for high-frequency progress streams, and `asset://` protocol (`convertFileSrc`) or raw `tauri::ipc::Response` handlers (without `#[specta::specta]`) for large binary transfers; JSON serialization of `Vec<u8>` prohibited.
5. **Single Backend Boundary & Full ORM Abstraction (Zero Raw SQL) Principle:** Do not execute DB operations, filesystem I/O, or external HTTP requests (use Rust `reqwest` + `rustls-tls`) directly from frontend; consolidate all through Rust commands (`commands::*`) (omit `@tauri-apps/plugin-fs` / `tauri-plugin-fs` to minimize attack surface). Abstract persistence completely via **SeaORM v2.x (`sea-orm` / `sea-orm-migration`)**; **raw SQL strings (`execute_unprepared`, `Statement::from_string`, `Expr::cust`, etc.) strictly prohibited**. Write all table schemas, queries, and UPSERTs (`OnConflict`) using SeaORM type-safe builders (SQLite / MySQL / PostgreSQL universal types with explicit column lengths), and inject in-memory (`sqlite::memory:`) or `tempfile::tempdir()` during tests to avoid polluting dev/prod DBs.
6. **Frontend Node.js Isolation Principle:** Importing Node.js built-in modules (`fs`, `path`, `crypto`, `child_process`, `os`) or Node-only npm packages under `src/` strictly prohibited. Route all OS operations through Rust commands or least-privilege `@tauri-apps/plugin-*`.
7. **i18n Hardcoding Prohibition & IME Guard Principle:** Hardcoding UI display strings (English, Japanese, Chinese literals, etc.) in TSX/TS strictly prohibited. Define all strings in `src/locales/{ja,en,zh-CN}/*.json`, render via `useTranslation()` `t('namespace:key')`, and pass static extraction & missing-key verification via `i18next-cli`. To protect Japanese/Chinese IME input, always check `!e.nativeEvent.isComposing` in all search/submit form keyboard event handlers.
8. **Sandbox & Path Normalization Principle:** Relative paths (`./data.db`, etc.) in file I/O prohibited. Always resolve paths via Rust `app.path().app_data_dir()` or `app_cache_dir()`. When constructing SQLite URIs on Windows, always normalize backslashes to forward slashes (`.replace('\\', "/")`).
9. **Least Privilege, Secrets & Storage Safety Principle:** `*:allow-all` and unrestricted recursive file permissions in `src-tauri/capabilities/*.json` prohibited. Hardcoding keystores/API keys in source or writing plaintext secrets to disk prohibited (reference directly in memory via `System.getenv(...)` in Gradle, etc.). In production builds (`import.meta.env.PROD`), mask internal paths/DB details from console output, and version all `localStorage` keys to auto-reset on invalid/corrupt values.
10. **Pure Rust / Cross-Compilation & Async Send Safety Principle:** Adding system OpenSSL or dynamic C library dependencies to `Cargo.toml` prohibited. Always specify `default-features = false` + `rustls` / `bundled` features, passing both host `cargo check` and `cargo check --target aarch64-linux-android`. Never hold `std::sync::MutexGuard` across `.await` points inside `async` commands (enforce `tokio::sync::Mutex` or explicit scope drops).
11. **i18next v27 / react-i18next v18 Breaking Changes Compliance Principle:** Because `i18next` v27 changed default `fallbackLng` and `returnEmptyString` to `false`, explicitly specify `fallbackLng: "en"` and `returnEmptyString: false` during initialization.
12. **TypeScript 7.0 Compatibility Principle:** Because TypeScript 7.0 (Go native `tsc`) ships without a programmatic API, do not install legacy toolchains that directly `import` TS APIs (`typescript-eslint`, etc.). Omit deprecated `baseUrl` in `tsconfig.json`, and standardize static analysis on `tsc --noEmit` + `biome` (Biome v2 schema compliant).
13. **Glass Nesting Prohibition & Portal Isolation Principle:** Nesting `.glass-panel` or translucent glass surfaces (`--color-glass-surface`) inside a parent with `backdrop-filter` (`.glass-panel`) prohibited (prevents stacking-context blur loss and contrast degradation). Render all modals, dialogs, drawers, and toasts directly under document root via React Portal, and use opaque/solid semantic tokens (`--color-input`, etc.) for inner elements (inputs, etc.).
14. **State Management Responsibility Separation Principle:** Never mix persistence targets: (1) Server/DB persistent data (user data, persistent app settings) -> **Rust SeaORM DB ⇄ TanStack Query**; (2) Global transient UI state (active screen, modal state, search query, toasts) -> **Zustand (`uiStore`)**; (3) Instant startup language detection cache prior to DB connection only -> **`localStorage` (versioned)**.
15. **Accessibility & Light/Dark Dual-Mode Principle:** Define `@theme` tokens (including full shadcn semantic variables) supporting both OS `prefers-color-scheme` (Light/Dark), preserving readability in both modes under `prefers-reduced-transparency: reduce`. Implement keyboard focus rings, ARIA attributes (`aria-current`, `aria-label`), and `Escape`-key dismissal on all interactive elements.
16. **Autonomous E2E, Visual & WCAG AA Contrast Verification Principle:** Upon completing UI implementation, run Playwright (`__TAURI_INTERNALS__` IPC/event mock injection + `@axe-core/playwright`) to capture screenshots for both Desktop (`1440x900`) and Mobile (`393x852`), execute trilingual switching E2E flows, and run automated WCAG 2.1 AA contrast ratio (`>= 4.5:1`) audits proving zero violations.

### 0.3 Primary-Source Discovery & Self-Resolution Protocol

Speculative implementation on errors or spec ambiguities prohibited; retrieve primary sources in strict order below (complete offline/sandboxed environments using Steps 1–2 local sources only):

1. **Direct Inspection of Local Type Definitions & Installed Sources (Highest Priority / Offline-Complete):**

* `.d.ts` type definition files under `node_modules/` and `src-tauri/target/doc`
* `cargo doc --manifest-path src-tauri/Cargo.toml --no-deps`

2. **Local CLI Help Verification:**

* `pnpm tauri --help` / `pnpm tauri android --help` / `pnpm tauri ios --help`
* `npx shadcn@latest info` / `npx shadcn@latest --help`
* `pnpm exec i18next-cli --help` / `pnpm exec playwright --help`

3. **Direct Official Documentation URL Reference (Network-Enabled Environments Only):**

* Tauri v2.13 Docs: `[https://v2.tauri.app/reference/cli/](https://v2.tauri.app/reference/cli/)` | `[https://v2.tauri.app/security/capabilities/](https://v2.tauri.app/security/capabilities/)` | `[https://v2.tauri.app/develop/debug/linux-graphics/](https://v2.tauri.app/develop/debug/linux-graphics/)` | `[https://v2.tauri.app/develop/tests/mocking/](https://v2.tauri.app/develop/tests/mocking/)`
* SeaORM v2.x Docs: `[https://www.sea-ql.org/SeaORM/docs/index/](https://www.sea-ql.org/SeaORM/docs/index/)`
* Tailwind CSS v4.3: `[https://tailwindcss.com/docs/theme](https://tailwindcss.com/docs/theme)`
* shadcn/ui CLI v4: `[https://ui.shadcn.com/docs/tailwind-v4](https://ui.shadcn.com/docs/tailwind-v4)` | `[https://ui.shadcn.com/docs/cli](https://ui.shadcn.com/docs/cli)`
* glasscn Registry: `[https://glasscn.app/docs/installation](https://glasscn.app/docs/installation)` (`[https://glasscn.app/r/registry.json](https://glasscn.app/r/registry.json)`)
* LiquiKit Registry: `[https://github.com/aggarwal-h/liquikit](https://github.com/aggarwal-h/liquikit)` (`[https://liquikit.dev/r/](https://liquikit.dev/r/){name}.json`)
* tauri-specta v2: `[https://github.com/specta-rs/tauri-specta/releases](https://github.com/specta-rs/tauri-specta/releases)` | `[https://specta.dev/docs/tauri-specta](https://specta.dev/docs/tauri-specta)`
* i18next v27 / react-i18next v18: `[https://www.i18next.com/blog/i18next-27-react-i18next-18](https://www.i18next.com/blog/i18next-27-react-i18next-18)`

---

## Chapter 1: Cross-Platform CLI-Only Workspace Bootstrap

### 1.1 Non-Interactive Host-OS System Dependency Installation

#### A. Ubuntu Desktop (24.04 / 26.04 LTS) Full Setup

```bash
sudo apt-get update && sudo apt-get install -y \
  libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev \
  libssl-dev libayatana-appindicator3-dev librsvg2-dev \
  openjdk-17-jdk unzip clang cmake pkg-config libudev-dev

# Install Rust 1.100+ & all targets (Google Play 64-bit compliant; exclude 32-bit i686)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"
rustup update stable
rustup target add \
  aarch64-linux-android armv7-linux-androideabi x86_64-linux-android \
  x86_64-unknown-linux-gnu aarch64-unknown-linux-gnu

# Install Node.js 22 LTS & pnpm 12.26+
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
npm install -g pnpm@latest

# Android Command Line Tools (dynamic latest revision resolution, fully non-interactive CLI setup)
export ANDROID_HOME="$HOME/Android/Sdk"
mkdir -p "$ANDROID_HOME/cmdline-tools"
CMDTOOLS_URL=$(curl -fsSL https://developer.android.com/studio | grep -oE 'https://dl\.google\.com/android/repository/commandlinetools-linux-[0-9]+_latest\.zip' | head -n 1)
CMDTOOLS_URL="${CMDTOOLS_URL:-https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip}"
wget -q "$CMDTOOLS_URL" -O /tmp/cmdline-tools.zip
unzip -q /tmp/cmdline-tools.zip -d "$ANDROID_HOME/cmdline-tools"
mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
rm -f /tmp/cmdline-tools.zip
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
yes | sdkmanager --licenses
sdkmanager --update
sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0" "ndk;27.2.12479018"
# Dynamically resolve latest installed NDK path (prevents version mismatch)
export NDK_HOME=$(ls -d "$ANDROID_HOME/ndk/"* 2>/dev/null | sort -V | tail -n 1)

# Prevent WebKitGTK blank screen / DMABUF crash on Ubuntu Wayland (persist to ~/.bashrc)
grep -q "WEBKIT_DISABLE_DMABUF_RENDERER" ~/.bashrc || cat << 'EOF' >> ~/.bashrc
export WEBKIT_DISABLE_DMABUF_RENDERER=1
export ANDROID_HOME="$HOME/Android/Sdk"
export NDK_HOME=$(ls -d "$ANDROID_HOME/ndk/"* 2>/dev/null | sort -V | tail -n 1)
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
EOF


```

#### B. macOS (Apple Silicon / Intel) Full Setup

```bash
brew install node pnpm rustup-init openjdk@17
rustup-init -y && source "$HOME/.cargo/env"
rustup update stable
rustup target add \
  aarch64-apple-darwin x86_64-apple-darwin \
  aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios \
  aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
xcode-select --install || true
sudo xcodebuild -license accept || true


```

#### C. Windows 11 (Admin PowerShell) Full Setup

```powershell
winget install --id Rustlang.Rustup -e --silent
winget install --id OpenJS.NodeJS.LTS -e --silent
winget install --id pnpm.pnpm -e --silent
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --silent --override "--wait --quiet --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
rustup target add x86_64-pc-windows-msvc aarch64-pc-windows-msvc aarch64-linux-android


```

### 1.2 Workspace Initialization & Strict Directory Tree

Generate project non-interactively in target `<WORKSPACE_DIR>` and strip unneeded template boilerplate:

```bash
mkdir -p <WORKSPACE_DIR> && cd <WORKSPACE_DIR>
pnpm create tauri-app . --template react-ts --manager pnpm --identifier com.app.liquidglass --app-name LiquidGlassApp --yes
# Remove unused create-tauri-app initial boilerplate files
rm -rf src/assets src/App.css
pnpm install


```

Mandatory `.gitignore` configuration (prevents accidental commit of build artifacts, secrets, and audit screenshots):

```bash
cat << 'EOF' > .gitignore
node_modules/
dist/
.env
.env.*
!.env.example
.audit-screenshots/
playwright-report/
test-results/
src-tauri/target/
src-tauri/gen/
*.keystore
*.jks
keystore.properties
EOF


```

Canonical directory structure (AI must not scatter files outside this hierarchy):

```text
<WORKSPACE_DIR>/
├── .gitignore                       # Exclude secrets, build artifacts, and audit screenshots
├── CLAUDE.md                        # AI agent behavioral directives & project-specific rules
├── biome.json                       # Biome v2 (Rust-based ultra-fast linter/formatter - TS 7.0 ready)
├── components.json                  # shadcn CLI v4 + glasscn + LiquiKit registry definitions
├── index.html                       # HTML entry with mandatory viewport-fit=cover
├── package.json
├── playwright.config.ts             # Playwright E2E & WCAG AA contrast audit config
├── vite.config.ts                   # Vite 8.4 + Tailwind v4.3 + @ alias + TAURI_DEV_HOST
├── vitest.config.ts                 # Vitest 5.1 unit test runner config
├── tsconfig.json                    # TypeScript 7.0 native compiler config (no baseUrl)
├── e2e/
│   └── app.spec.ts                  # Tauri IPC-mocked E2E & axe-core WCAG AA audit tests
├── scripts/
│   └── verify-all.mjs               # OS-independent (Windows/macOS/Linux) single-command quality gate
├── src/
│   ├── main.tsx                     # Storage migration, i18n init, QueryClientProvider
│   ├── App.tsx                      # Root shell integration, screen routing, initial state fetch
│   ├── App.test.tsx                 # Initial smoke & i18n parity unit tests
│   ├── index.css                    # @import "tailwindcss"; @theme (Light/Dark), @utility .glass-panel
│   ├── bindings.ts                  # tauri-specta auto-generated file (manual edits prohibited)
│   ├── i18n/
│   │   └── index.ts                 # i18next v27 init, SeaORM/OS locale auto-detect, JA/EN/ZH fallback
│   ├── locales/
│   │   ├── ja/common.json           # Japanese translation resources
│   │   ├── en/common.json           # English translation resources
│   │   └── zh-CN/common.json        # Simplified Chinese translation resources
│   ├── components/
│   │   ├── ui/                      # shadcn/ui + glasscn base primitive expansion target
│   │   ├── glass/                   # Custom composite glass widgets directory
│   │   └── shell/
│   │       ├── AppShell.tsx         # 2-layer glass spatial Desktop/Mobile responsive shell
│   │       └── LanguageSwitcher.tsx # Real-time JA/EN/ZH language switcher UI
│   ├── hooks/
│   │   ├── usePlatform.ts           # OS, viewport width, keyboard, native glass detection hook
│   │   └── useTauriQuery.ts         # tauri-specta × TanStack Query v5 wrapper (prod log masking)
│   ├── stores/
│   │   └── uiStore.ts               # Zustand v5 global transient UI state store
│   └── screens/                     # Feature screens (must mount inside AppShell)
│       ├── HomeScreen.tsx           # Dashboard, system summary, ORM status display
│       ├── WorkspaceScreen.tsx      # Master-detail, search, create modal & drawer implementation
│       └── SettingsScreen.tsx       # Language, appearance, app setting persistence screen
└── src-tauri/
    ├── Cargo.toml                   # Tauri 2.13 / SeaORM 2.x / Pure Rust / rustls / target isolation
    ├── build.rs
    ├── tauri.conf.json              # CSP, macOSPrivateApi, bundle configuration
    ├── capabilities/
    │   ├── default.json             # Cross-platform common minimal permissions
    │   ├── desktop.json             # Desktop-only permissions (Linux/macOS/Windows)
    │   └── mobile.json              # Mobile-only permissions (Android/iOS)
    └── src/
        ├── main.rs                  # Desktop entry point (including Wayland env var init)
        ├── lib.rs                   # SeaORM init, tauri-specta Builder, events, export_bindings test
        ├── error.rs                 # Structured AppError enum (SeaORM error conversion, i18n error codes)
        ├── commands/
        │   └── mod.rs               # #[tauri::command] #[specta::specta] implementations (Channel/Asset)
        └── db/
            ├── mod.rs               # SeaORM DatabaseConnection factory (SQLite/MySQL/PostgreSQL switch)
            ├── entities/
            │   ├── mod.rs           # Entity module exports
            │   └── app_setting.rs   # SeaORM DeriveEntityModel definition
            └── migrator/
                ├── mod.rs           # MigratorTrait implementation
                └── m20261201_000001_create_app_settings.rs # Type-safe schema migration


```

### 1.3 Batch CLI Installation of Frontend Core & Latest Packages

```bash
# Batch install latest stable packages (omit plugin-sql/plugin-fs; consolidate DB/FS ops into Rust commands)
pnpm add \
  react@^19.3.1 react-dom@^19.3.1 \
  tailwindcss@^4.3.5 @tailwindcss/vite@^4.3.5 tw-animate-css \
  lucide-react@^1.88.0 clsx tailwind-merge \
  @tanstack/react-query@^5.108.5 zustand@^5.1.0 vaul@^1.1.2 \
  i18next@^27.2.11 react-i18next@^18.0.3 \
  @tauri-apps/api@^2.13.0 @tauri-apps/plugin-os@^2.3.0 \
  @tauri-apps/plugin-dialog@^2.4.0 \
  @tauri-apps/plugin-notification@^2.3.0

pnpm add -D \
  typescript@^7.0.0 vite@^8.4.0 @vitejs/plugin-react \
  @biomejs/biome vitest@^5.1.2 @testing-library/react @testing-library/jest-dom jsdom \
  @types/node @playwright/test @axe-core/playwright i18next-cli

# Install Playwright headless Chromium binary (mandatory for E2E & WCAG audits)
pnpm exec playwright install chromium


```

`index.html` (mandatory `viewport-fit=cover` for Mobile notch / Dynamic Island support):

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover"
    />
    <title>Liquid Glass App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>


```

`tsconfig.json` (TypeScript 7.0 native `tsc` strict config — deprecated `baseUrl` removed):

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "useDefineForClassFields": true,
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["src", "e2e"]
}


```

`vite.config.ts` (Vite 8.4 `server.fs.allow` compliant + `TAURI_DEV_HOST` mobile device support):

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    fs: {
      allow: [path.resolve(__dirname, "./src"), path.resolve(__dirname, "./index.html")],
    },
    watch: { ignored: ["**/src-tauri/**"] },
  },
});


```

`vitest.config.ts` (Vitest 5.1 unit test config — explicit `e2e/` directory exclusion):

```typescript
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    passWithNoTests: true,
    include: ["src/**/*.test.{ts,tsx}"],
  },
});


```

`biome.json` (Biome v2 official schema compliant — `assist` & `files.includes` spec):

```json
{
  "$schema": "https://biomejs.dev/schemas/2.0.0/schema.json",
  "assist": {
    "actions": {
      "source": {
        "organizeImports": "on"
      }
    }
  },
  "linter": {
    "enabled": true,
    "rules": {
      "recommended": true,
      "style": { "noNonNullAssertion": "error" },
      "suspicious": { "noExplicitAny": "error" }
    }
  },
  "formatter": {
    "enabled": true,
    "indentStyle": "space",
    "indentWidth": 2,
    "lineWidth": 100
  },
  "files": {
    "includes": ["src/**", "e2e/**", "!src/bindings.ts"]
  }
}


```

### 1.4 Tailwind CSS v4.3 Fully Aligned `shadcn` v4 & Liquid Glass Registry Expansion

External registry priority and fallback rules:

* **Unified Expansion Path:** Because `components.json` sets `"ui": "@/components/ui"`, all components added from external registries (`@glasscn` / `@liquikit` / standard `@shadcn`) expand into `src/components/ui/`. Reserve `src/components/glass/` strictly for project-custom composite glass components.
* **Primary Foundation (`@glasscn`) & Automatic Fallback Glass Injection:** Attempt base component expansion from `@glasscn` first; on URL unreachable/404, immediately add equivalent base primitives via standard `npx shadcn@latest add`. Because standard `shadcn` components lack built-in glass styling, **AI must automatically append `glass-panel glass-readable-scrim` to the root container classes of fallback-expanded `src/components/ui/card.tsx`, `src/components/ui/dialog.tsx`, etc., unifying them under optical material standards.**

```bash
cat << 'EOF' > components.json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/index.css",
    "baseColor": "neutral",
    "cssVariables": true,
    "prefix": ""
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "registries": {
    "@glasscn": "https://glasscn.app/r/{name}.json",
    "@liquikit": "https://liquikit.dev/r/{name}.json"
  }
}
EOF

mkdir -p src/lib src/components/ui src/components/glass src/components/shell src/hooks src/stores src/screens src/i18n src/locales/ja src/locales/en src/locales/zh-CN scripts e2e

cat << 'EOF' > src/lib/utils.ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
EOF

# Non-interactive batch expansion of Liquid Glass core components (auto-fallback to standard shadcn primitives on failure)
GLASSCN_ONLINE=false
if curl -fsSL --max-time 5 "https://glasscn.app/r/registry.json" >/dev/null 2>&1; then
  GLASSCN_ONLINE=true
fi

for item in glass-style glass-effects aurora glass liquid-glass card button input dialog drawer tabs dock sidebar switch; do
  if [ "$GLASSCN_ONLINE" = "true" ]; then
    npx shadcn@latest add --yes "https://glasscn.app/r/${item}.json" || \
    npx shadcn@latest add --yes "${item}" || true
  else
    npx shadcn@latest add --yes "${item}" || true
  fi
done


```

### 1.5 Tauri v2.13 Backend, SeaORM v2.x Abstraction, Pure Rust Config, `tauri.conf.json` & Mobile Init

Overwrite `src-tauri/Cargo.toml` with full specification below (eliminating dynamic C links, enabling SeaORM v2.x SQLite/MySQL/PostgreSQL universal abstraction, excluding unneeded plugins):

```toml
[package]
name = "liquid-glass-app"
version = "0.1.0"
edition = "2024"

[lib]
name = "liquid_glass_app_lib"
crate-type = ["staticlib", "cdylib", "rlib"]

[features]
default = []
e2e-testing = []

[build-dependencies]
tauri-build = { version = "2.13", features = [] }

[dependencies]
tauri = { version = "2.13", features = ["macos-private-api", "protocol-asset"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
thiserror = "2"
tokio = { version = "1", features = ["full"] }
chrono = { version = "0.4", features = ["serde"] }

# Type-safe IPC (Tauri v2.13 + Specta v2 RC latest aligned set)
tauri-specta = { version = "^2.0.0-rc.29", features = ["derive", "typescript"] }
specta = { version = "^2.0.0-rc.25", features = ["derive", "serde_json", "chrono"] }
specta-typescript = "^0.0.12"

# Full ORM abstraction (SQLite / MySQL / PostgreSQL cross-compatible, zero dynamic C linking)
sea-orm = { version = "^2.0.3", default-features = false, features = [
  "runtime-tokio-rustls",
  "sqlx-sqlite",
  "sqlx-postgres",
  "sqlx-mysql",
  "macros",
  "with-chrono",
] }
sea-orm-migration = { version = "^2.0.3", default-features = false, features = [
  "runtime-tokio-rustls",
  "sqlx-sqlite",
  "sqlx-postgres",
  "sqlx-mysql",
] }
libsqlite3-sys = { version = "*", features = ["bundled"] }

# External HTTP client (consolidated in Rust commands, Pure Rust rustls enforced)
reqwest = { version = "0.12", default-features = false, features = ["rustls-tls", "json"] }

# Cross-platform shared plugins (omit unneeded plugin-fs per least-privilege principle)
tauri-plugin-os = "2.3"
tauri-plugin-dialog = "2.4"
tauri-plugin-notification = "2.3"

# macOS-only native Liquid Glass (macOS 26+ NSGlassEffectView integration)
[target.'cfg(target_os = "macos")'.dependencies]
tauri-plugin-liquid-glass = "0.1.6"

# Desktop-only plugins (completely isolated from Mobile builds)
[target.'cfg(not(any(target_os = "android", target_os = "ios")))'.dependencies]
tauri-plugin-window-state = "2.3"
tauri-plugin-single-instance = "2.3"

[dev-dependencies]
tempfile = "3"


```

`src-tauri/src/main.rs` (`[lib] name = "liquid_glass_app_lib"` alignment + Linux Wayland env var auto-injection):

```rust
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(target_os = "linux")]
    {
        if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
            // SAFETY: Set environment variable in single-threaded startup phase prior to runtime init
            unsafe {
                std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
            }
        }
    }

    liquid_glass_app_lib::run();
}


```

`src-tauri/tauri.conf.json` (cross-OS rendering stability, Windows WebView2 `[https://ipc.localhost](https://ipc.localhost)` / `tauri.localhost` CSP, macOS private API):

```json
{
  "$schema": "https://schema.tauri.app/config/2",
  "productName": "LiquidGlassApp",
  "version": "0.1.0",
  "identifier": "com.app.liquidglass",
  "build": {
    "beforeDevCommand": "pnpm dev",
    "devUrl": "http://localhost:1420",
    "beforeBuildCommand": "pnpm build",
    "frontendDist": "../dist"
  },
  "app": {
    "macOSPrivateApi": true,
    "windows": [
      {
        "label": "main",
        "title": "LiquidGlassApp",
        "width": 1280,
        "height": 840,
        "minWidth": 360,
        "minHeight": 640,
        "resizable": true,
        "fullscreen": false,
        "transparent": false
      }
    ],
    "security": {
      "csp": "default-src 'self' ipc: http://ipc.localhost https://ipc.localhost http://tauri.localhost https://tauri.localhost; img-src 'self' asset: http://asset.localhost https://asset.localhost data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost https://ipc.localhost http://tauri.localhost https://tauri.localhost;",
      "assetProtocol": {
        "enable": true,
        "scope": ["$APPDATA/**", "$APPCACHE/**"]
      }
    }
  },
  "bundle": {
    "active": true,
    "targets": "all",
    "icon": [
      "icons/32x32.png",
      "icons/128x128.png",
      "icons/128x128@2x.png",
      "icons/icon.icns",
      "icons/icon.ico"
    ]
  }
}


```

CLI initialization and environment health check for mobile targets:

```bash
pnpm tauri android init
# Run on macOS hosts only (specify APPLE_DEVELOPMENT_TEAM env var for device signing):
# pnpm tauri ios init
pnpm tauri info


```

### 1.6 Workspace Deployment of AI Agent Context & Skills

```bash
npx skills add full-stack-skills/tauri-skills --yes || true
npx skills add nextlevelbuilder/ui-ux-pro-max-skill --yes || true


```

---

## Chapter 2: Liquid Glass Design System & Cross-Platform Shell Implementation

### 2.1 Tailwind CSS v4.3 `@theme` (Light/Dark Dual-Mode + Full shadcn Variable Integration) & `@utility` Glass Definitions

Deploy complete code below to `src/index.css` (`@utility` allows partial overrides via Tailwind utilities while fully synchronizing semantic variables and contrast for shadcn-expanded components across both Dark and Light modes):

```css
@import "tailwindcss";
@import "tw-animate-css";

@theme {
  /* Liquid Glass Optical Material Tokens (OKLCH space - Dark baseline) */
  --color-glass-surface: oklch(1 0 0 / 0.14);
  --color-glass-surface-elevated: oklch(1 0 0 / 0.24);
  --color-glass-surface-dark: oklch(0.18 0.02 250 / 0.52);
  --color-glass-border: oklch(1 0 0 / 0.36);
  --color-glass-specular: oklch(1 0 0 / 0.68);
  --color-glass-scrim: oklch(0.12 0.02 260 / 0.42);

  /* Full shadcn/ui Semantic Variable Integration (Dark baseline) */
  --color-background: oklch(0.14 0.03 260);
  --color-foreground: oklch(0.98 0.005 260);
  --color-card: oklch(0.18 0.025 260 / 0.88);
  --color-card-foreground: oklch(0.98 0.005 260);
  --color-popover: oklch(0.16 0.03 260 / 0.94);
  --color-popover-foreground: oklch(0.98 0.005 260);
  --color-primary: oklch(0.65 0.22 255);
  --color-primary-foreground: oklch(0.99 0.002 260);
  --color-secondary: oklch(0.24 0.025 260);
  --color-secondary-foreground: oklch(0.96 0.01 260);
  --color-muted: oklch(0.22 0.02 260);
  --color-muted-foreground: oklch(0.76 0.015 260);
  --color-accent: oklch(0.72 0.18 195);
  --color-accent-foreground: oklch(0.14 0.02 260);
  --color-destructive: oklch(0.65 0.22 25);
  --color-destructive-foreground: oklch(0.99 0.002 260);
  --color-border: oklch(1 0 0 / 0.28);
  --color-input: oklch(0.22 0.025 260 / 0.92);
  --color-ring: oklch(0.65 0.22 255);

  --color-accent-primary: oklch(0.65 0.22 255);
  --color-accent-secondary: oklch(0.72 0.18 195);
  --color-status-success: oklch(0.72 0.19 150);
  --color-status-warning: oklch(0.78 0.17 80);
  --color-status-danger: oklch(0.65 0.22 25);

  --color-text-primary: oklch(0.98 0.005 260);
  --color-text-secondary: oklch(0.86 0.015 260);
  --color-text-muted: oklch(0.74 0.015 260);

  --blur-glass-sm: 12px;
  --blur-glass-md: 20px;
  --blur-glass-lg: 32px;

  --radius: 1rem;
  --radius-glass-pill: 9999px;
  --radius-glass-card: 1.5rem;
  --radius-glass-shell: 2rem;

  --shadow-glass-rim: inset 0 1px 0 0 var(--color-glass-specular), 0 8px 32px 0 oklch(0 0 0 / 0.26);

  /* JA / EN / ZH-CN CJK-Complete Typography Stack */
  --font-sans: "Inter", "SF Pro Display", "Hiragino Sans", "Noto Sans JP", "PingFang SC", "Noto Sans SC", system-ui, sans-serif;
}

/* Automatic optical & shadcn semantic token adaptation for OS Light mode */
@media (prefers-color-scheme: light) {
  :root[data-theme="system"],
  :root:not([data-theme="dark"]) {
    --color-glass-surface: oklch(1 0 0 / 0.64);
    --color-glass-surface-elevated: oklch(1 0 0 / 0.84);
    --color-glass-border: oklch(0.2 0.03 260 / 0.18);
    --color-glass-specular: oklch(1 0 0 / 0.94);
    --color-glass-scrim: oklch(0.96 0.01 260 / 0.62);

    --color-background: oklch(0.97 0.01 260);
    --color-foreground: oklch(0.16 0.02 260);
    --color-card: oklch(0.99 0.005 260 / 0.94);
    --color-card-foreground: oklch(0.16 0.02 260);
    --color-popover: oklch(0.99 0.005 260 / 0.98);
    --color-popover-foreground: oklch(0.16 0.02 260);
    --color-secondary: oklch(0.92 0.015 260);
    --color-secondary-foreground: oklch(0.2 0.02 260);
    --color-muted: oklch(0.93 0.01 260);
    --color-muted-foreground: oklch(0.42 0.02 260);
    --color-border: oklch(0.2 0.03 260 / 0.18);
    --color-input: oklch(0.98 0.005 260 / 0.96);

    --color-text-primary: oklch(0.16 0.02 260);
    --color-text-secondary: oklch(0.32 0.02 260);
    --color-text-muted: oklch(0.46 0.02 260);
  }
}

@layer base {
  html, body, #root {
    height: 100%;
    width: 100%;
    margin: 0;
    padding: 0;
    overflow: hidden;
    overscroll-behavior: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
    font-family: var(--font-sans);
    color: var(--color-text-primary);
    font-feature-settings: "cv02", "cv03", "cv04", "cv11";
  }

  input, textarea, [data-selectable="true"] {
    user-select: text;
    -webkit-user-select: text;
  }
}

/* @utility definition prevents conflicts/overrides with other utility classes */
@utility glass-panel {
  background: var(--color-glass-surface);
  backdrop-filter: blur(var(--blur-glass-md)) saturate(165%);
  -webkit-backdrop-filter: blur(var(--blur-glass-md)) saturate(165%);
  border: 1px solid var(--color-glass-border);
  box-shadow: var(--shadow-glass-rim);
  transform: translateZ(0);
  will-change: transform;
}

/* Readability-guaranteed adaptive scrim (maintains WCAG AA 4.5:1 over translucent backgrounds) */
@utility glass-readable-scrim {
  background-image: linear-gradient(
    180deg,
    oklch(0.14 0.02 260 / 0.34) 0%,
    oklch(0.12 0.02 260 / 0.56) 100%
  );
}

@media (prefers-color-scheme: light) {
  :root[data-theme="system"] .glass-readable-scrim,
  :root:not([data-theme="dark"]) .glass-readable-scrim {
    background-image: linear-gradient(
      180deg,
      oklch(0.99 0.005 260 / 0.52) 0%,
      oklch(0.96 0.01 260 / 0.76) 100%
    );
  }
}

/* Lightweight fallback for low-power/low-GPU devices & accessibility settings (Light/Dark dual-mode) */
@media (prefers-reduced-transparency: reduce) {
  .glass-panel {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background: var(--color-card);
  }
}


```

### 2.2 Platform, Safe Area, Virtual Keyboard & Native Glass Detection Hook (`src/hooks/usePlatform.ts`)

```typescript
import { useEffect, useState } from "react";
import { platform } from "@tauri-apps/plugin-os";

export interface PlatformState {
  os: string;
  isMobile: boolean;
  isViewportCompact: boolean;
  isKeyboardOpen: boolean;
  supportsNativeGlass: boolean;
}

export function usePlatform(): PlatformState {
  const [os, setOs] = useState<string>("unknown");
  const [isViewportCompact, setIsViewportCompact] = useState<boolean>(
    typeof window !== "undefined" ? window.innerWidth < 768 : false,
  );
  const [isKeyboardOpen, setIsKeyboardOpen] = useState<boolean>(false);

  useEffect(() => {
    let mounted = true;
    try {
      const currentOs = platform();
      if (mounted) setOs(currentOs);
    } catch {
      if (mounted) setOs("web");
    }

    const handleResize = () => {
      setIsViewportCompact(window.innerWidth < 768);
    };

    const handleVisualViewport = () => {
      if (!window.visualViewport) return;
      const heightDiff = window.innerHeight - window.visualViewport.height;
      setIsKeyboardOpen(heightDiff > 150);
    };

    window.addEventListener("resize", handleResize);
    window.visualViewport?.addEventListener("resize", handleVisualViewport);

    return () => {
      mounted = false;
      window.removeEventListener("resize", handleResize);
      window.visualViewport?.removeEventListener("resize", handleVisualViewport);
    };
  }, []);

  const isMobile = os === "android" || os === "ios" || isViewportCompact;
  const supportsNativeGlass = os === "macos" || os === "ios";
  return { os, isMobile, isViewportCompact, isKeyboardOpen, supportsNativeGlass };
}


```

### 2.3 Zustand Global UI Store (`src/stores/uiStore.ts`) & OS-Independent Floating Glass Shell (`src/components/shell/AppShell.tsx`)

```typescript
import { create } from "zustand";

export type ScreenId = "home" | "workspace" | "settings";

export interface ToastBanner {
  id: string;
  tone: "info" | "success" | "error";
  message: string;
}

interface UiState {
  activeScreen: ScreenId;
  searchQuery: string;
  selectedItemId: string | null;
  isCreateModalOpen: boolean;
  toast: ToastBanner | null;
  setActiveScreen: (screen: ScreenId) => void;
  setSearchQuery: (query: string) => void;
  setSelectedItemId: (id: string | null) => void;
  setCreateModalOpen: (open: boolean) => void;
  showToast: (tone: ToastBanner["tone"], message: string) => void;
  clearToast: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeScreen: "home",
  searchQuery: "",
  selectedItemId: null,
  isCreateModalOpen: false,
  toast: null,
  setActiveScreen: (activeScreen) => set({ activeScreen }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSelectedItemId: (selectedItemId) => set({ selectedItemId }),
  setCreateModalOpen: (isCreateModalOpen) => set({ isCreateModalOpen }),
  showToast: (tone, message) =>
    set({ toast: { id: crypto.randomUUID(), tone, message } }),
  clearToast: () => set({ toast: null }),
}));


```

`src/components/shell/AppShell.tsx` (React Portal toast isolation, ARIA attributes, Keyboard `Escape` handling, macOS native transparency linkage):

```tsx
import { type ReactNode, useEffect } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { usePlatform } from "@/hooks/usePlatform";
import { type ScreenId, useUiStore } from "@/stores/uiStore";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { cn } from "@/lib/utils";

export interface NavItem {
  id: ScreenId;
  labelKey: string;
  icon: ReactNode;
}

interface AppShellProps {
  navItems: NavItem[];
  activeNavId: ScreenId;
  onSelectNav: (id: ScreenId) => void;
  children: ReactNode;
}

export function AppShell({ navItems, activeNavId, onSelectNav, children }: AppShellProps) {
  const { t } = useTranslation();
  const { isMobile, isKeyboardOpen, supportsNativeGlass } = usePlatform();
  const toast = useUiStore((s) => s.toast);
  const clearToast = useUiStore((s) => s.clearToast);
  const setCreateModalOpen = useUiStore((s) => s.setCreateModalOpen);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => clearToast(), 4000);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  // Global Escape key dismissal for modals and toasts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCreateModalOpen(false);
        clearToast();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setCreateModalOpen, clearToast]);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-allow-context-menu]")) {
        e.preventDefault();
      }
    };
    window.addEventListener("contextmenu", handleContextMenu);
    return () => window.removeEventListener("contextmenu", handleContextMenu);
  }, []);

  return (
    <div
      className={cn(
        "relative flex h-full w-full overflow-hidden",
        supportsNativeGlass
          ? "bg-transparent"
          : "bg-[radial-gradient(ellipse_at_top_left,oklch(0.32_0.14_265),oklch(0.16_0.06_250)_50%,oklch(0.12_0.04_285))]",
      )}
    >
      {/* Layer 0: Ambient light orbs for optical refraction */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[var(--color-accent-primary)] opacity-25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 rounded-full bg-[var(--color-accent-secondary)] opacity-20 blur-3xl"
      />

      {/* Global floating toast notification (rendered under root via Portal to prevent glass nesting) */}
      {toast &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="glass-panel glass-readable-scrim fixed top-[calc(1rem+env(safe-area-inset-top))] right-4 z-50 flex items-center gap-3 rounded-[var(--radius-glass-pill)] px-4 py-2 text-xs font-medium shadow-lg"
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                toast.tone === "error"
                  ? "bg-[var(--color-status-danger)]"
                  : toast.tone === "success"
                    ? "bg-[var(--color-status-success)]"
                    : "bg-[var(--color-accent-secondary)]",
              )}
            />
            <span>{toast.message}</span>
          </div>,
          document.body,
        )}

      {/* Layer 1: Desktop floating glass sidebar */}
      {!isMobile && (
        <aside className="glass-panel glass-readable-scrim z-20 m-4 flex w-64 shrink-0 flex-col justify-between rounded-[var(--radius-glass-shell)] p-4">
          <div className="min-w-0 space-y-4">
            <div
              data-tauri-drag-region
              className="flex items-center justify-between truncate px-2 py-1.5 font-semibold tracking-tight"
            >
              <span className="truncate">{t("app.title")}</span>
            </div>
            <nav aria-label={t("app.title")} className="space-y-1.5">
              {navItems.map((item) => {
                const active = item.id === activeNavId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => onSelectNav(item.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-[var(--color-accent-primary)]",
                      active
                        ? "bg-[var(--color-glass-surface-elevated)] text-[var(--color-text-primary)] shadow-sm"
                        : "text-[var(--color-text-secondary)] hover:bg-[var(--color-glass-surface)]",
                    )}
                  >
                    {item.icon}
                    <span className="truncate">{t(item.labelKey)}</span>
                  </button>
                );
              })}
            </nav>
          </div>
          <LanguageSwitcher />
        </aside>
      )}

      {/* Main content area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Mobile top glass header (Safe Area Top guaranteed) */}
        {isMobile && (
          <header className="glass-panel glass-readable-scrim flex items-center justify-between gap-2 px-4 pt-[calc(0.625rem+env(safe-area-inset-top))] pb-2.5">
            <span className="min-w-0 truncate text-base font-semibold tracking-tight">
              {t("app.title")}
            </span>
            <LanguageSwitcher compact />
          </header>
        )}

        <main
          className={cn(
            "min-h-0 min-w-0 flex-1 overflow-y-auto p-4",
            isMobile ? "pb-[calc(5.5rem+env(safe-area-inset-bottom))]" : "p-6",
          )}
        >
          {children}
        </main>

        {/* Mobile floating glass bottom pill (Safe Area Bottom guaranteed, auto-hides on keyboard open) */}
        {isMobile && !isKeyboardOpen && (
          <nav
            aria-label={t("app.title")}
            className="fixed inset-x-4 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 flex justify-center"
          >
            <div className="glass-panel glass-readable-scrim flex items-center gap-1 rounded-[var(--radius-glass-pill)] p-1.5">
              {navItems.map((item) => {
                const active = item.id === activeNavId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => onSelectNav(item.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-[var(--radius-glass-pill)] px-4 py-2 text-xs font-medium whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-[var(--color-accent-primary)]",
                      active
                        ? "bg-[var(--color-glass-surface-elevated)] text-[var(--color-text-primary)] shadow-sm"
                        : "text-[var(--color-text-secondary)]",
                    )}
                  >
                    {item.icon}
                    <span>{t(item.labelKey)}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}


```

### 2.4 WebKitGTK (Ubuntu Desktop) Rendering Performance Optimization Rules

1. **Blur Parent Container Aggregation Rule:** Applying `.glass-panel` (`backdrop-filter`) to individual items (`<li>`) in lists/grids with >= 20 items prohibited. Apply `.glass-panel` solely to the single parent scroll container, styling child items with non-blurred translucent classes (`bg-[var(--color-glass-surface)] hover:bg-[var(--color-glass-surface-elevated)] border border-[var(--color-glass-border)]`).
2. **GPU Layer Promotion:** Always preserve `transform: translateZ(0)` (built into `.glass-panel`) on animated or scrollable glass panels.

### 2.5 GUI Screen Design Standards & UI Component Patterns (Desktop / Mobile Unified Baseline)

AI must strictly enforce the following 5 standard UI patterns when designing and implementing feature screens (`src/screens/*.tsx`):

1. **Master-Detail & Responsive Adaptation Rules:**

* **Desktop (`!isMobile`):** Use `grid-cols-12`, placing the list container (`.glass-panel`) in the left 4–5 columns and the detail/edit pane (`.glass-panel`) in the right 7–8 columns.
* **Mobile (`isMobile`):** Use a 1-column stack; open item details or creation forms on item tap via a `vaul` drawer (bottom-swipe dismissible with Safe Area Bottom padding) instead of full-page navigation.

2. **Navigation Item Cap & Mobile Data Table Conversion Rules:**

* **Mobile Bottom Pill Cap:** To prevent text overflow/wrapping on `360px–393px` viewports, cap navigation items in the Mobile bottom pill to **max 4 items**. When adding >= 5 screens in Chapter 7, place the first 3 items in the bottom pill and assign the 4th item as "More" (`vaul` drawer menu) to navigate to remaining screens.
* **Mobile Data Table Conversion:** Even when Desktop displays `<table>` or multi-column grids, prohibit horizontal scrolling (`overflow-x-auto`) on Mobile (`isMobile`), automatically converting each row into a 1-column card list (vertically stacked primary title, status badge, and secondary metadata).

3. **List & Search Header Pattern:**

* Place title, item count badge, and primary action button (`rounded-[var(--radius-glass-pill)]`) horizontally at the top of the screen, with a search field immediately below.
* To prevent button wrapping across multilingual text lengths (JA/EN/ZH), apply `whitespace-nowrap` to all buttons/tabs and pair with `min-w-0 truncate` on text elements.

4. **Unified Async 3-State Representation (Loading / Empty / Error):**

* **Loading:** Raw `"Loading..."` text prohibited. Render 3–5 skeleton cards using `animate-pulse` and `bg-[var(--color-glass-surface)]`.
* **Empty State:** When list count is 0, display a single centered `.glass-panel` card containing an icon, description, and primary create CTA button.
* **Error State:** On `useTauriQuery` `isError`, display an error banner with `t(\`errors.${error.code}`)` and a retry button (`onClick={() => refetch()}`).

5. **Form Input, IME Guard & Save Feedback:**

* Add `data-selectable="true"` and a clear focus ring (`focus-visible:outline-2 focus-visible:outline-[var(--color-accent-primary)]`) to all input elements (`<input>`, `<textarea>`, `<select>`). Use `bg-[var(--color-input)]` for inputs inside modals/drawers (`.glass-panel`) to prevent glass nesting.
* Always place `if (e.nativeEvent.isComposing) return;` at the top of keyboard submit handlers, and set `disabled={isPending}` on submit buttons during mutations to prevent duplicate submissions.

---

## Chapter 3: Complete Internationalization (i18n) Implementation Standard (Japanese, English, Simplified Chinese)

### 3.1 Supported Language Codes & `i18next` v27 / `react-i18next` v18 Initialization Spec (DB Persistent Sync)

Complete `src/i18n/index.ts` implementation (versioned storage cache + SeaORM DB setting restoration + OS locale fallback):

```typescript
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { locale } from "@tauri-apps/plugin-os";
import { commands } from "@/bindings";
import jaCommon from "@/locales/ja/common.json";
import enCommon from "@/locales/en/common.json";
import zhCNCommon from "@/locales/zh-CN/common.json";

export const SUPPORTED_LANGUAGES = ["ja", "en", "zh-CN"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  ja: "日本語",
  en: "English",
  "zh-CN": "简体中文",
};

const STORAGE_KEY = "app.language.v1";

export function normalizeLocale(raw?: string | null): SupportedLanguage {
  if (!raw) return "en";
  const lower = raw.toLowerCase();
  if (lower.startsWith("ja")) return "ja";
  if (lower.startsWith("zh")) return "zh-CN";
  return "en";
}

export function migrateLocalStorage(): void {
  // Safely clean up legacy invalid cache key
  localStorage.removeItem("app.language");
  const cached = localStorage.getItem(STORAGE_KEY);
  if (cached && !SUPPORTED_LANGUAGES.includes(cached as SupportedLanguage)) {
    localStorage.removeItem(STORAGE_KEY);
  }
}

export async function initI18n(): Promise<void> {
  migrateLocalStorage();
  let initialLang: SupportedLanguage | null = null;

  // 1. Prioritize language setting persisted in Rust SeaORM DB
  try {
    const dbRes = await commands.getAppSetting("language");
    if (
      dbRes.status === "ok" &&
      dbRes.data &&
      SUPPORTED_LANGUAGES.includes(dbRes.data as SupportedLanguage)
    ) {
      initialLang = dbRes.data as SupportedLanguage;
      localStorage.setItem(STORAGE_KEY, initialLang);
    }
  } catch {
    // Proceed to fallback in test environments or initial startup
  }

  // 2. Check localStorage cache
  if (!initialLang) {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.includes(saved as SupportedLanguage)) {
      initialLang = saved as SupportedLanguage;
    }
  }

  // 3. Auto-detect OS locale
  if (!initialLang) {
    try {
      const osLocale = await locale();
      initialLang = normalizeLocale(osLocale);
    } catch {
      initialLang = normalizeLocale(navigator.language);
    }
  }

  await i18n.use(initReactI18next).init({
    resources: {
      ja: { common: jaCommon },
      en: { common: enCommon },
      "zh-CN": { common: zhCNCommon },
    },
    lng: initialLang,
    fallbackLng: "en",
    returnEmptyString: false,
    defaultNS: "common",
    interpolation: { escapeValue: false },
  });

  document.documentElement.lang = initialLang;
}

export async function changeAppLanguage(lang: SupportedLanguage): Promise<void> {
  localStorage.setItem(STORAGE_KEY, lang);
  await i18n.changeLanguage(lang);
  document.documentElement.lang = lang;
}

export default i18n;


```

### 3.2 Initial Translation JSON Resources (3-Language Fully Synchronized Baseline)

Generate the following 3 files during workspace initialization:

* `src/locales/ja/common.json`:

```json
{
  "app": {
    "title": "Liquid Glass ワークスペース"
  },
  "nav": {
    "home": "ホーム",
    "workspace": "ワークスペース",
    "settings": "設定"
  },
  "actions": {
    "save": "保存",
    "saved": "設定を保存しました",
    "cancel": "キャンセル",
    "confirm": "確定",
    "retry": "再試行",
    "create": "新規作成"
  },
  "home": {
    "subtitle": "システム状態とクロスプラットフォーム稼働サマリー",
    "osLabel": "実行プラットフォーム",
    "dbStatusLabel": "データベースエンジン (SeaORM)",
    "dbReady": "接続済み ({{backend}})"
  },
  "workspace": {
    "searchPlaceholder": "項目を検索...",
    "emptyTitle": "項目がまだありません",
    "emptyDescription": "新しい項目を作成してワークスペースを開始してください。",
    "createTitle": "新規項目の作成",
    "itemTitlePlaceholder": "タイトルを入力..."
  },
  "settings": {
    "language": "表示言語",
    "persistenceHint": "設定値は SeaORM 抽象化レイヤー経由でデータベースへ安全に永続化されます。"
  },
  "errors": {
    "UNKNOWN": "予期しないエラーが発生しました",
    "DB_ERROR": "データベース操作に失敗しました",
    "IO_ERROR": "ファイルの読み書きに失敗しました",
    "NETWORK_ERROR": "ネットワーク通信に失敗しました"
  }
}


```

* `src/locales/en/common.json`:

```json
{
  "app": {
    "title": "Liquid Glass Workspace"
  },
  "nav": {
    "home": "Home",
    "workspace": "Workspace",
    "settings": "Settings"
  },
  "actions": {
    "save": "Save",
    "saved": "Settings saved",
    "cancel": "Cancel",
    "confirm": "Confirm",
    "retry": "Retry",
    "create": "Create New"
  },
  "home": {
    "subtitle": "System status and cross-platform runtime summary",
    "osLabel": "Active Platform",
    "dbStatusLabel": "Database Engine (SeaORM)",
    "dbReady": "Connected ({{backend}})"
  },
  "workspace": {
    "searchPlaceholder": "Search items...",
    "emptyTitle": "No items yet",
    "emptyDescription": "Create a new item to get started in your workspace.",
    "createTitle": "Create New Item",
    "itemTitlePlaceholder": "Enter title..."
  },
  "settings": {
    "language": "Display Language",
    "persistenceHint": "Preferences are securely persisted via the SeaORM abstraction layer."
  },
  "errors": {
    "UNKNOWN": "An unexpected error occurred",
    "DB_ERROR": "Database operation failed",
    "IO_ERROR": "File read/write operation failed",
    "NETWORK_ERROR": "Network communication failed"
  }
}


```

* `src/locales/zh-CN/common.json`:

```json
{
  "app": {
    "title": "Liquid Glass 工作区"
  },
  "nav": {
    "home": "首页",
    "workspace": "工作区",
    "settings": "设置"
  },
  "actions": {
    "save": "保存",
    "saved": "设置已保存",
    "cancel": "取消",
    "confirm": "确认",
    "retry": "重试",
    "create": "新建"
  },
  "home": {
    "subtitle": "系统状态与跨平台运行摘要",
    "osLabel": "运行平台",
    "dbStatusLabel": "数据库引擎 (SeaORM)",
    "dbReady": "已连接 ({{backend}})"
  },
  "workspace": {
    "searchPlaceholder": "搜索项目...",
    "emptyTitle": "暂无项目",
    "emptyDescription": "创建一个新项目以开始使用工作区。",
    "createTitle": "新建项目",
    "itemTitlePlaceholder": "输入标题..."
  },
  "settings": {
    "language": "显示语言",
    "persistenceHint": "设置项将通过 SeaORM 抽象层安全持久化至数据库。"
  },
  "errors": {
    "UNKNOWN": "发生意外错误",
    "DB_ERROR": "数据库操作失败",
    "IO_ERROR": "文件读写失败",
    "NETWORK_ERROR": "网络通信失败"
  }
}


```

### 3.3 Language Switcher Component, `src/App.tsx`, Screens & `src/main.tsx`

* `src/components/shell/LanguageSwitcher.tsx`:

```tsx
import { Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  changeAppLanguage,
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from "@/i18n";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { i18n, t } = useTranslation();
  const current = (i18n.language as SupportedLanguage) || "en";

  return (
    <div className={cn("flex items-center gap-1.5", compact ? "" : "justify-between px-2 py-1")}>
      {!compact && (
        <span className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
          <Globe className="h-3.5 w-3.5" />
          <span>{t("settings.language")}</span>
        </span>
      )}
      <div
        role="group"
        aria-label={t("settings.language")}
        className="flex items-center gap-1 rounded-full bg-[var(--color-glass-surface)] p-0.5"
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <button
            key={lang}
            type="button"
            aria-pressed={current === lang}
            onClick={() => void changeAppLanguage(lang)}
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-accent-primary)]",
              current === lang
                ? "bg-[var(--color-glass-surface-elevated)] text-[var(--color-text-primary)]"
                : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]",
            )}
          >
            {compact ? lang.split("-")[0]?.toUpperCase() : LANGUAGE_LABELS[lang]}
          </button>
        ))}
      </div>
    </div>
  );
}


```

* `src/App.tsx`:

```tsx
import { FolderKanban, Home, Settings } from "lucide-react";
import { AppShell, type NavItem } from "@/components/shell/AppShell";
import { HomeScreen } from "@/screens/HomeScreen";
import { SettingsScreen } from "@/screens/SettingsScreen";
import { WorkspaceScreen } from "@/screens/WorkspaceScreen";
import { useUiStore } from "@/stores/uiStore";

const NAV_ITEMS: NavItem[] = [
  { id: "home", labelKey: "nav.home", icon: <Home className="h-4 w-4" /> },
  { id: "workspace", labelKey: "nav.workspace", icon: <FolderKanban className="h-4 w-4" /> },
  { id: "settings", labelKey: "nav.settings", icon: <Settings className="h-4 w-4" /> },
];

export default function App() {
  const activeScreen = useUiStore((s) => s.activeScreen);
  const setActiveScreen = useUiStore((s) => s.setActiveScreen);

  return (
    <AppShell navItems={NAV_ITEMS} activeNavId={activeScreen} onSelectNav={setActiveScreen}>
      {activeScreen === "home" && <HomeScreen />}
      {activeScreen === "workspace" && <WorkspaceScreen />}
      {activeScreen === "settings" && <SettingsScreen />}
    </AppShell>
  );
}


```

* `src/screens/HomeScreen.tsx` / `WorkspaceScreen.tsx` (creation modal & Mobile `vaul` drawer + zero glass nesting + IME guard) / `SettingsScreen.tsx`:

```tsx
// src/screens/HomeScreen.tsx
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { useTauriQuery } from "@/hooks/useTauriQuery";

export function HomeScreen() {
  const { t } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useTauriQuery(
    ["system-summary"],
    () => commands.getSystemSummary(),
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("nav.home")}</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">{t("home.subtitle")}</p>
      </div>

      {isLoading && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-28 animate-pulse rounded-[var(--radius-glass-card)] bg-[var(--color-glass-surface)]" />
          <div className="h-28 animate-pulse rounded-[var(--radius-glass-card)] bg-[var(--color-glass-surface)]" />
        </div>
      )}

      {isError && (
        <div className="glass-panel glass-readable-scrim flex items-center justify-between gap-4 rounded-[var(--radius-glass-card)] p-4">
          <span className="min-w-0 truncate text-sm">
            {t(`errors.${error.code}`, { defaultValue: t("errors.UNKNOWN") })}
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-[var(--radius-glass-pill)] bg-[var(--color-glass-surface-elevated)] px-4 py-1.5 text-xs font-medium whitespace-nowrap"
          >
            {t("actions.retry")}
          </button>
        </div>
      )}

      {data && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="glass-panel glass-readable-scrim space-y-1 rounded-[var(--radius-glass-card)] p-5">
            <span className="text-xs text-[var(--color-text-secondary)]">{t("home.osLabel")}</span>
            <p className="text-lg font-semibold">
              {data.os} ({data.arch})
            </p>
          </div>
          <div className="glass-panel glass-readable-scrim space-y-1 rounded-[var(--radius-glass-card)] p-5">
            <span className="text-xs text-[var(--color-text-secondary)]">
              {t("home.dbStatusLabel")}
            </span>
            <p className="text-lg font-semibold">
              {t("home.dbReady", { backend: data.db_backend })}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}


```

```tsx
// src/screens/WorkspaceScreen.tsx
import { useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Drawer } from "vaul";
import { usePlatform } from "@/hooks/usePlatform";
import { useUiStore } from "@/stores/uiStore";

export function WorkspaceScreen() {
  const { t } = useTranslation();
  const { isMobile } = usePlatform();
  const searchQuery = useUiStore((s) => s.searchQuery);
  const setSearchQuery = useUiStore((s) => s.setSearchQuery);
  const isCreateModalOpen = useUiStore((s) => s.isCreateModalOpen);
  const setCreateModalOpen = useUiStore((s) => s.setCreateModalOpen);
  const showToast = useUiStore((s) => s.showToast);
  const [draftTitle, setDraftTitle] = useState("");

  const handleConfirmCreate = () => {
    if (!draftTitle.trim()) return;
    setDraftTitle("");
    setCreateModalOpen(false);
    showToast("success", t("actions.saved"));
  };

  const formContent = (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{t("workspace.createTitle")}</h2>
      <input
        type="text"
        data-selectable="true"
        value={draftTitle}
        onChange={(e) => setDraftTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") handleConfirmCreate();
        }}
        placeholder={t("workspace.itemTitlePlaceholder")}
        className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-input)] px-3.5 py-2.5 text-sm outline-none focus-visible:outline-2 focus-visible:outline-[var(--color-accent-primary)]"
      />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setCreateModalOpen(false)}
          className="rounded-[var(--radius-glass-pill)] bg-[var(--color-secondary)] px-4 py-2 text-xs font-medium whitespace-nowrap text-[var(--color-secondary-foreground)]"
        >
          {t("actions.cancel")}
        </button>
        <button
          type="button"
          disabled={!draftTitle.trim()}
          onClick={handleConfirmCreate}
          className="rounded-[var(--radius-glass-pill)] bg-[var(--color-accent-primary)] px-4 py-2 text-xs font-semibold whitespace-nowrap text-[var(--color-primary-foreground)] disabled:opacity-50"
        >
          {t("actions.confirm")}
        </button>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("nav.workspace")}</h1>
        <button
          type="button"
          onClick={() => setCreateModalOpen(true)}
          className="flex items-center gap-2 rounded-[var(--radius-glass-pill)] bg-[var(--color-accent-primary)] px-4 py-2 text-xs font-semibold whitespace-nowrap text-[var(--color-primary-foreground)] shadow-md"
        >
          <Plus className="h-4 w-4" />
          <span>{t("actions.create")}</span>
        </button>
      </div>

      <div className="glass-panel glass-readable-scrim flex items-center gap-2.5 rounded-[var(--radius-glass-pill)] px-4 py-2.5">
        <Search className="h-4 w-4 shrink-0 text-[var(--color-text-secondary)]" />
        <input
          type="text"
          data-selectable="true"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
          }}
          placeholder={t("workspace.searchPlaceholder")}
          className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-[var(--color-text-muted)]"
        />
      </div>

      <div className="glass-panel glass-readable-scrim flex flex-col items-center justify-center space-y-3 rounded-[var(--radius-glass-card)] p-10 text-center">
        <p className="text-base font-semibold">{t("workspace.emptyTitle")}</p>
        <p className="max-w-md text-xs text-[var(--color-text-secondary)]">
          {t("workspace.emptyDescription")}
        </p>
      </div>

      {/* Desktop: Portal modal / Mobile: vaul swipe drawer */}
      {isMobile ? (
        <Drawer.Root open={isCreateModalOpen} onOpenChange={setCreateModalOpen}>
          <Drawer.Portal>
            <Drawer.Overlay className="fixed inset-0 z-40 bg-black/50" />
            <Drawer.Content className="glass-panel glass-readable-scrim fixed inset-x-0 bottom-0 z-50 rounded-t-[var(--radius-glass-shell)] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
              <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[var(--color-glass-border)]" />
              {formContent}
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      ) : (
        isCreateModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <div className="glass-panel glass-readable-scrim w-full max-w-md rounded-[var(--radius-glass-card)] p-6">
              {formContent}
            </div>
          </div>,
          document.body,
        )
      )}
    </div>
  );
}


```

```tsx
// src/screens/SettingsScreen.tsx
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { useTauriMutation } from "@/hooks/useTauriQuery";
import { useUiStore } from "@/stores/uiStore";

export function SettingsScreen() {
  const { i18n, t } = useTranslation();
  const showToast = useUiStore((s) => s.showToast);

  const saveMutation = useTauriMutation(
    (lang: string) => commands.saveAppSetting("language", lang),
    () => showToast("success", t("actions.saved")),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("nav.settings")}</h1>
      <div className="glass-panel glass-readable-scrim space-y-4 rounded-[var(--radius-glass-card)] p-6">
        <LanguageSwitcher />
        <p className="text-xs text-[var(--color-text-secondary)]">{t("settings.persistenceHint")}</p>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate(i18n.language)}
            className="rounded-[var(--radius-glass-pill)] bg-[var(--color-accent-primary)] px-5 py-2 text-xs font-semibold whitespace-nowrap text-[var(--color-primary-foreground)] disabled:opacity-50"
          >
            {t("actions.save")}
          </button>
        </div>
      </div>
    </div>
  );
}


```

* `src/main.tsx` (mount React after i18n init completes to prevent untranslated key flicker):

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { initI18n } from "@/i18n";
import App from "./App";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

async function bootstrap() {
  await initI18n();
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </React.StrictMode>,
  );
}

void bootstrap();


```

---

## Chapter 4: Rust ⇄ TypeScript Type-Safe IPC, SeaORM v2.x Persistence & Platform Branching Standard

### 4.1 Structured Errors (`src-tauri/src/error.rs`), SeaORM v2.x Abstraction Layer & Migrations

Rust returns structured error types mapped directly to frontend `errors.<CODE>` rather than human-readable prose (`src-tauri/src/error.rs`):

```rust
use serde::Serialize;
use specta::Type;
use thiserror::Error;

#[derive(Debug, Error, Serialize, Type)]
#[serde(tag = "code", content = "detail")]
pub enum AppError {
    #[error("Database error: {0}")]
    DbError(String),
    #[error("IO error: {0}")]
    IoError(String),
    #[error("Network error: {0}")]
    NetworkError(String),
    #[error("Unknown error: {0}")]
    Unknown(String),
}

impl From<std::io::Error> for AppError {
    fn from(err: std::io::Error) -> Self {
        Self::IoError(err.to_string())
    }
}

impl From<sea_orm::DbErr> for AppError {
    fn from(err: sea_orm::DbErr) -> Self {
        Self::DbError(err.to_string())
    }
}

impl From<reqwest::Error> for AppError {
    fn from(err: reqwest::Error) -> Self {
        Self::NetworkError(err.to_string())
    }
}


```

SeaORM entity definitions (`src-tauri/src/db/entities/mod.rs` and `src-tauri/src/db/entities/app_setting.rs`):

```rust
// src-tauri/src/db/entities/mod.rs
pub mod app_setting;


```

```rust
// src-tauri/src/db/entities/app_setting.rs
use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "app_settings")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false, column_type = "String(StringLen::N(255))")]
    pub key: String,
    #[sea_orm(column_type = "Text")]
    pub value: String,
    pub updated_at: DateTimeUtc,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}


```

SeaORM type-safe migrations (`src-tauri/src/db/migrator/mod.rs` & `m20261201_000001_create_app_settings.rs` — zero raw SQL, full MySQL/PostgreSQL/SQLite compatibility):

```rust
// src-tauri/src/db/migrator/mod.rs
use sea_orm_migration::prelude::*;

mod m20261201_000001_create_app_settings;

pub struct Migrator;

#[async_trait::async_trait]
impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![Box::new(
            m20261201_000001_create_app_settings::Migration,
        )]
    }
}


```

```rust
// src-tauri/src/db/migrator/m20261201_000001_create_app_settings.rs
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(AppSettings::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(AppSettings::Key)
                            .string_len(255)
                            .not_null()
                            .primary_key(),
                    )
                    .col(ColumnDef::new(AppSettings::Value).text().not_null())
                    .col(
                        ColumnDef::new(AppSettings::UpdatedAt)
                            .timestamp_with_time_zone()
                            .not_null(),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(AppSettings::Table).to_owned())
            .await
    }
}

#[derive(DeriveIden)]
enum AppSettings {
    Table,
    Key,
    Value,
    UpdatedAt,
}


```

SeaORM database connection factory (`src-tauri/src/db/mod.rs` — PostgreSQL/MySQL switching via `DATABASE_URL` env var + default SQLite auto-migration + Windows path normalization):

```rust
pub mod entities;
pub mod migrator;

use std::path::Path;
use std::time::Duration;
use sea_orm::{ConnectOptions, Database, DatabaseBackend, DatabaseConnection};
use sea_orm_migration::MigratorTrait;
use tauri::{AppHandle, Manager};
use crate::error::AppError;

pub const DB_FILE_NAME: &str = "app_data.db";

pub struct AppState {
    pub db: DatabaseConnection,
    pub db_backend_name: String,
}

pub fn build_sqlite_url(db_path: &Path) -> String {
    let normalized = db_path.to_string_lossy().replace('\\', "/");
    format!("sqlite://{normalized}?mode=rwc")
}

pub async fn init_database(app: &AppHandle) -> Result<AppState, AppError> {
    let database_url = match std::env::var("DATABASE_URL") {
        Ok(url) if !url.trim().is_empty() => url,
        _ => {
            let dir = app
                .path()
                .app_data_dir()
                .map_err(|e| AppError::IoError(e.to_string()))?;
            std::fs::create_dir_all(&dir)?;
            build_sqlite_url(&dir.join(DB_FILE_NAME))
        }
    };

    connect_and_migrate(&database_url).await
}

pub async fn connect_and_migrate(database_url: &str) -> Result<AppState, AppError> {
    let mut opt = ConnectOptions::new(database_url);
    opt.max_connections(5)
        .min_connections(1)
        .connect_timeout(Duration::from_secs(8))
        .acquire_timeout(Duration::from_secs(8))
        .sqlx_logging(cfg!(debug_assertions));

    let db = Database::connect(opt).await?;
    migrator::Migrator::up(&db, None).await?;

    let db_backend_name = match db.get_database_backend() {
        DatabaseBackend::Sqlite => "SQLite (SeaORM)",
        DatabaseBackend::Postgres => "PostgreSQL (SeaORM)",
        DatabaseBackend::MySql => "MySQL (SeaORM)",
    }
    .to_string();

    Ok(AppState {
        db,
        db_backend_name,
    })
}


```

### 4.2 Commands, Events, Streaming & Binary Transfer Implementation (`src-tauri/src/commands/mod.rs` & `lib.rs`)

`src-tauri/src/commands/mod.rs` (canonical SeaORM type-safe queries & UPSERT, `Event` push, `Channel` streaming, and `asset://` path resolution. Because `tauri::ipc::Response` does not implement `specta::Type`, handle large binaries via `#[specta::specta]` by passing the file path resolved by `resolve_binary_asset_path` to frontend `convertFileSrc()` for `asset://` streaming reads):

```rust
use chrono::Utc;
use sea_orm::{sea_query::OnConflict, EntityTrait, Set};
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{ipc::Channel, AppHandle, State};
use tauri_specta::Event;
use crate::db::{
    entities::app_setting::{self, Entity as AppSettingEntity},
    AppState,
};
use crate::error::AppError;

#[derive(Debug, Clone, Serialize, Type)]
pub struct SystemSummary {
    pub os: String,
    pub arch: String,
    pub db_backend: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, Event)]
pub struct SettingChangedEvent {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct SyncProgressPayload {
    pub percent: u8,
    pub completed: bool,
}

#[tauri::command]
#[specta::specta]
pub async fn get_system_summary(state: State<'_, AppState>) -> Result<SystemSummary, AppError> {
    Ok(SystemSummary {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        db_backend: state.db_backend_name.clone(),
    })
}

#[tauri::command]
#[specta::specta]
pub async fn get_app_setting(
    state: State<'_, AppState>,
    key: String,
) -> Result<Option<String>, AppError> {
    let found = AppSettingEntity::find_by_id(key).one(&state.db).await?;
    Ok(found.map(|m| m.value))
}

#[tauri::command]
#[specta::specta]
pub async fn save_app_setting(
    app: AppHandle,
    state: State<'_, AppState>,
    key: String,
    value: String,
) -> Result<(), AppError> {
    let model = app_setting::ActiveModel {
        key: Set(key.clone()),
        value: Set(value.clone()),
        updated_at: Set(Utc::now()),
    };

    // UPSERT via SQLite / MySQL / PostgreSQL cross-compatible OnConflict builder without raw SQL
    AppSettingEntity::insert(model)
        .on_conflict(
            OnConflict::column(app_setting::Column::Key)
                .update_columns([app_setting::Column::Value, app_setting::Column::UpdatedAt])
                .to_owned(),
        )
        .exec(&state.db)
        .await?;

    // Type-safe event push to frontend
    let _ = SettingChangedEvent { key, value }.emit(&app);
    Ok(())
}

/// Standard template for high-frequency progress streaming (Tauri v2 Channel)
#[tauri::command]
#[specta::specta]
pub async fn stream_background_sync(on_progress: Channel<SyncProgressPayload>) -> Result<(), AppError> {
    for step in [25_u8, 50, 75, 100] {
        on_progress
            .send(SyncProgressPayload {
                percent: step,
                completed: step == 100,
            })
            .map_err(|e| AppError::Unknown(e.to_string()))?;
    }
    Ok(())
}

/// Large binary transfer (avoids JSON byte-array serialization; bridges to frontend convertFileSrc() -> asset:// reads)
#[tauri::command]
#[specta::specta]
pub async fn resolve_binary_asset_path(
    app: AppHandle,
    relative_name: String,
) -> Result<String, AppError> {
    use tauri::Manager;
    let safe_name = std::path::Path::new(&relative_name)
        .file_name()
        .ok_or_else(|| AppError::IoError("Invalid file name".into()))?;
    let path = app
        .path()
        .app_data_dir()
        .map_err(|e| AppError::IoError(e.to_string()))?
        .join(safe_name);
    Ok(path.to_string_lossy().to_string())
}


```

`src-tauri/src/lib.rs` (CLI headless typegen via `export_bindings` unit test + synchronous SeaORM init + macOS transparency + single-instance focus restore):

```rust
pub mod commands;
pub mod db;
pub mod error;

use specta_typescript::{BigIntExportBehavior, Typescript};
use tauri::Manager;
use tauri_specta::{collect_commands, collect_events, Builder};

pub fn create_specta_builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new()
        .commands(collect_commands![
            commands::get_system_summary,
            commands::get_app_setting,
            commands::save_app_setting,
            commands::stream_background_sync,
            commands::resolve_binary_asset_path,
        ])
        .events(collect_events![commands::SettingChangedEvent])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = create_specta_builder();

    let mut tauri_builder = tauri::Builder::default()
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app);

            // Ensure SeaORM connection & migrations complete before UI renders
            let state = tauri::async_runtime::block_on(db::init_database(app.handle()))
                .map_err(|e| Box::new(e) as Box<dyn std::error::Error>)?;
            app.manage(state);

            // Enable native glass on macOS 26+ only (isolates Linux Wayland transparency issues)
            #[cfg(target_os = "macos")]
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_transparent(true);
            }

            Ok(())
        });

    #[cfg(target_os = "macos")]
    {
        tauri_builder = tauri_builder.plugin(tauri_plugin_liquid_glass::init());
    }

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        tauri_builder = tauri_builder
            .plugin(tauri_plugin_window_state::Builder::default().build())
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.unminimize();
                    let _ = window.set_focus();
                }
            }));
    }

    tauri_builder
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::EntityTrait;

    #[test]
    fn export_bindings() {
        let ts = Typescript::default().bigint(BigIntExportBehavior::Number);
        create_specta_builder()
            .export(ts, "../src/bindings.ts")
            .expect("Failed to export TypeScript bindings");
    }

    #[tokio::test]
    async fn test_seaorm_memory_migration_and_crud() {
        let state = db::connect_and_migrate("sqlite::memory:")
            .await
            .expect("In-memory SQLite migration failed");
        let rows = db::entities::app_setting::Entity::find()
            .all(&state.db)
            .await
            .expect("Query failed");
        assert!(rows.is_empty());
    }
}


```

### 4.3 `tauri-specta` × TanStack Query v5 Unified Wrapper (`src/hooks/useTauriQuery.ts`)

```typescript
import { useMutation, useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { AppError, Result } from "@/bindings";
import { useUiStore } from "@/stores/uiStore";

export function unwrapTauriResult<T>(res: Result<T, AppError>): T {
  if (res.status === "error") {
    throw res.error;
  }
  return res.data;
}

export function useTauriQuery<T>(
  queryKey: readonly unknown[],
  fetcher: () => Promise<Result<T, AppError>>,
  options?: Omit<UseQueryOptions<T, AppError>, "queryKey" | "queryFn">,
) {
  return useQuery<T, AppError>({
    queryKey,
    queryFn: async () => unwrapTauriResult(await fetcher()),
    ...options,
  });
}

export function useTauriMutation<TData, TVariables>(
  mutator: (variables: TVariables) => Promise<Result<TData, AppError>>,
  onSuccess?: (data: TData) => void,
) {
  const { t } = useTranslation();
  const showToast = useUiStore((s) => s.showToast);
  return useMutation<TData, AppError, TVariables>({
    mutationFn: async (vars) => unwrapTauriResult(await mutator(vars)),
    onSuccess,
    onError: (err) => {
      const msg = t(`errors.${err.code}`, { defaultValue: t("errors.UNKNOWN") });
      showToast("error", msg);
      if (!import.meta.env.PROD) {
        console.error(msg, err.detail);
      }
    },
  });
}


```

### 4.4 Tauri v2.13 `capabilities` Least-Privilege Design (Desktop / Mobile Isolation)

* `src-tauri/capabilities/default.json` (cross-OS minimal permissions):

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "description": "Minimal cross-platform capabilities",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "os:default",
    "dialog:default",
    "notification:default"
  ]
}


```

* `src-tauri/capabilities/desktop.json` (Linux / macOS / Windows only):

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "desktop-only",
  "platforms": ["linux", "macOS", "windows"],
  "windows": ["main"],
  "permissions": [
    "core:window:allow-start-dragging",
    "core:window:allow-minimize",
    "core:window:allow-toggle-maximize",
    "core:window:allow-close",
    "window-state:default"
  ]
}


```

* `src-tauri/capabilities/mobile.json` (Android / iOS only):

```json
{
  "$schema": "../gen/schemas/mobile-schema.json",
  "identifier": "mobile-only",
  "platforms": ["android", "iOS"],
  "windows": ["main"],
  "permissions": [
    "core:default"
  ]
}


```

---

## Chapter 5: Autonomous AI Testing, Playwright E2E & Visual/Contrast Verification Pipeline

### 5.1 Initial Smoke & i18n Parity Unit Test (`src/App.test.tsx`)

```typescript
import { describe, expect, it } from "vitest";
import jaCommon from "@/locales/ja/common.json";
import enCommon from "@/locales/en/common.json";
import zhCNCommon from "@/locales/zh-CN/common.json";
import { normalizeLocale } from "@/i18n";

function flattenKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return typeof v === "object" && v !== null
      ? flattenKeys(v as Record<string, unknown>, key)
      : [key];
  });
}

describe("i18n & Locale Baseline", () => {
  it("normalizes OS locales to supported trilingual codes", () => {
    expect(normalizeLocale("ja-JP")).toBe("ja");
    expect(normalizeLocale("zh-Hans-CN")).toBe("zh-CN");
    expect(normalizeLocale("en-US")).toBe("en");
    expect(normalizeLocale("fr-FR")).toBe("en");
  });

  it("keeps ja, en, and zh-CN translation keys 100% synchronized", () => {
    const enKeys = flattenKeys(enCommon).sort();
    expect(flattenKeys(jaCommon).sort()).toEqual(enKeys);
    expect(flattenKeys(zhCNCommon).sort()).toEqual(enKeys);
  });
});


```

### 5.2 Playwright E2E, IPC Mocking & Automated WCAG 2.1 AA Contrast Verification (`playwright.config.ts` & `e2e/app.spec.ts`)

`playwright.config.ts` (auto Dev Server launch + parallel Desktop `1440x900` & Mobile `393x852` verification):

```typescript
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:1420",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"], viewport: { width: 393, height: 852 } },
    },
  ],
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:1420",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});


```

`e2e/app.spec.ts` (`window.__TAURI_INTERNALS__` full mock injection, event listener support, trilingual switching, setting persistence, modal actions, `@axe-core/playwright` WCAG AA audit):

```typescript
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const settingsStore: Record<string, string> = { language: "ja" };

    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      invoke: async (cmd: string, args?: Record<string, unknown>) => {
        if (cmd.startsWith("plugin:event|")) return 0;
        if (cmd === "plugin:os|platform") return "linux";
        if (cmd === "plugin:os|locale") return "ja-JP";
        if (cmd === "get_system_summary") {
          return { os: "linux", arch: "x86_64", db_backend: "SQLite (SeaORM)" };
        }
        if (cmd === "get_app_setting") {
          const { key } = args as { key: string };
          return settingsStore[key] ?? null;
        }
        if (cmd === "save_app_setting") {
          const { key, value } = args as { key: string; value: string };
          settingsStore[key] = value;
          return null;
        }
        return null;
      },
      transformCallback: () => 0,
    };
  });
});

test("E2E: trilingual switch, setting persistence, creation flow, WCAG AA contrast audit", async ({ page }, testInfo) => {
  await page.goto("/");

  // 1. Verify initial render and SeaORM summary display
  await expect(page.getByText("linux (x86_64)")).toBeVisible();
  await expect(page.getByText(/SQLite \(SeaORM\)/)).toBeVisible();

  // 2. Verify language switching (ja -> en -> zh-CN) and real-time UI reflection
  await page.getByRole("button", { name: /English|EN/i }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();

  await page.getByRole("button", { name: /简体中文|ZH/i }).click();
  await expect(page.getByRole("heading", { name: "首页" })).toBeVisible();

  // 3. Verify workspace creation modal/drawer interaction
  await page.getByRole("button", { name: "工作区" }).click();
  await page.getByRole("button", { name: "新建" }).click();
  await page.getByPlaceholder("输入标题...").fill("Test Liquid Item");
  await page.getByRole("button", { name: "确认" }).click();
  await expect(page.getByRole("status")).toContainText("设置已保存");

  // 4. Verify persistence flow on settings screen
  await page.getByRole("button", { name: "设置" }).click();
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByRole("status")).toContainText("设置已保存");

  // 5. Automated WCAG 2.1 AA contrast ratio & accessibility audit
  const accessibilityScanResults = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(accessibilityScanResults.violations).toEqual([]);

  // 6. Save visual audit screenshot
  await page.screenshot({ path: `.audit-screenshots/${testInfo.project.name}.png`, fullPage: true });
});


```

### 5.3 OS-Independent Single-Command Comprehensive Quality Gate (`scripts/verify-all.mjs`)

Standardized as a Node.js ESM script for identical execution across Windows, macOS, and Linux. AI agents must execute this script and verify Exit Code `0` before task completion:

```javascript
import { execSync } from "node:child_process";
import fs from "node:fs";

function run(step, cmd) {
  console.log(`\n=== ${step} ===`);
  execSync(cmd, { stdio: "inherit" });
}

// 1. Rust -> TypeScript type bindings generation
run("[1/8] Rust -> TypeScript type bindings generation", "cargo test --manifest-path src-tauri/Cargo.toml export_bindings");

// 2. i18n trilingual (ja / en / zh-CN) key parity verification & i18next-cli static check
console.log("\n=== [2/8] i18n trilingual (ja / en / zh-CN) key parity verification ===");
const langs = ["ja", "en", "zh-CN"];
const flatten = (o, p = "") =>
  Object.entries(o).reduce(
    (a, [k, v]) => (typeof v === "object" && v ? { ...a, ...flatten(v, `${p}${k}.`) } : { ...a, [`${p}${k}`]: 1 }),
    {},
  );
const maps = langs.map((l) =>
  Object.keys(flatten(JSON.parse(fs.readFileSync(`src/locales/${l}/common.json`, "utf8")))).sort(),
);
const base = JSON.stringify(maps[0]);
maps.forEach((m, i) => {
  if (JSON.stringify(m) !== base) {
    console.error("i18n key mismatch detected in:", langs[i]);
    process.exit(1);
  }
});
console.log("i18n verified successfully:", maps[0].length, "keys across", langs.join(", "));
execSync("pnpm exec i18next-cli --version", { stdio: "ignore" });

// 3. TypeScript 7.0 type check & Biome static analysis
run("[3/8] TypeScript 7.0 type check & Biome static analysis", "pnpm tsc --noEmit && pnpm biome check src e2e");

// 4. Vitest unit tests
run("[4/8] Vitest unit tests", "pnpm vitest run");

// 5. Rust Clippy & SeaORM unit tests
run(
  "[5/8] Rust Clippy & SeaORM unit tests",
  "cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings && cargo test --manifest-path src-tauri/Cargo.toml",
);

// 6. Android (aarch64-linux-android) cross-compilation verification
run(
  "[6/8] Android (aarch64-linux-android) cross-compilation verification",
  "cargo check --manifest-path src-tauri/Cargo.toml --target aarch64-linux-android",
);

// 7. Frontend production build verification
run("[7/8] Frontend production build verification", "pnpm build");

// 8. Playwright E2E, multilingual & automated WCAG AA contrast verification
run("[8/8] Playwright E2E, multilingual & automated WCAG AA contrast verification", "pnpm exec playwright test");

console.log("\nALL 8 QUALITY GATES PASSED!");


```

### 5.4 Device / Emulator CLI Execution & Troubleshooting Matrix

| Symptom / Error | Environment | Root Cause | Immediate CLI Resolution |
| --- | --- | --- | --- |
| Blank/unrendered window on launch | Ubuntu Desktop (Wayland) | WebKitGTK DMA-BUF renderer bug | Verify `WEBKIT_DISABLE_DMABUF_RENDERER=1` at top of `main.rs`, or run `WEBKIT_DISABLE_DMABUF_RENDERER=1 pnpm tauri dev` |
| Blank screen on Android device/emulator | Android `tauri android dev` | Vite binds to `localhost` only | Set `export TAURI_DEV_HOST=$(hostname -I | awk '{print $1}')` and run `pnpm tauri android dev` |
| `linking with aarch64-linux-android-clang failed` | Android build | Dynamic C library linking (OpenSSL, etc.) | Enforce `default-features = false, features = ["rustls-tls"]` and `libsqlite3-sys = { features = ["bundled"] }` in `Cargo.toml` |
| `src/bindings.ts` not found | Initial `tsc --noEmit` | Ungenerated prior to app launch | Pre-run `cargo test --manifest-path src-tauri/Cargo.toml export_bindings` |
| Tailwind v4 `@theme` variables ignored | Frontend build | Residual legacy `tailwind.config.ts` | Delete `tailwind.config.*` and place `@import "tailwindcss";` at top of `src/index.css` |
| `baseUrl` error in `tsconfig.json` | `pnpm tsc --noEmit` | `baseUrl` deprecated/removed in TypeScript 7.0 | Remove `"baseUrl"` from `tsconfig.json`, retaining `"paths"` only |
| IPC communication blocked in Windows production build | Windows WebView2 | Missing `[https://ipc.localhost](https://ipc.localhost)` / `tauri.localhost` in `tauri.conf.json` CSP | Apply cross-platform CSP config from `Section 1.5` (`[http://ipc.localhost](http://ipc.localhost) [https://ipc.localhost](https://ipc.localhost) [http://tauri.localhost](http://tauri.localhost) [https://tauri.localhost](https://tauri.localhost)`) |
| Browser launch failure during Playwright run | `playwright test` | Chromium binary missing | Run `pnpm exec playwright install chromium` |

---

## Chapter 6: Multi-Platform Release Build & CI/CD Automation

### 6.1 Single-Source Version Sync & App Icon Generation One-Liner

```bash
# 1. Sync package.json version into tauri.conf.json / Cargo.toml
node -e '
const fs = require("fs");
const v = JSON.parse(fs.readFileSync("package.json", "utf8")).version;
const tc = JSON.parse(fs.readFileSync("src-tauri/tauri.conf.json", "utf8"));
tc.version = v;
fs.writeFileSync("src-tauri/tauri.conf.json", JSON.stringify(tc, null, 2) + "\n");
let cargo = fs.readFileSync("src-tauri/Cargo.toml", "utf8");
cargo = cargo.replace(/^version = ".*"$/m, `version = "${v}"`);
fs.writeFileSync("src-tauri/Cargo.toml", cargo);
console.log("Synchronized version across all manifests:", v);
'

# 2. Auto-generate all-OS icon set (Desktop / Android Adaptive / iOS AppIcon) from 1024x1024 master image
# pnpm tauri icon ./app-icon.png


```

### 6.2 Platform-Specific Production Build & Code Signing CLI Commands

```bash
# Ubuntu Desktop (.deb / .AppImage)
pnpm tauri build --bundles deb,appimage

# Windows (.msi / .nsis) — signing certificate configurable via env var
pnpm tauri build

# macOS (.dmg / .app) — Developer ID signing + Notarization
pnpm tauri build
# xcrun notarytool submit src-tauri/target/release/bundle/dmg/*.dmg --keychain-profile "notary-profile" --wait

# Android signed release (.aab & .apk) — writing plaintext passwords to disk prohibited (reference env vars directly)
# Configure signingConfigs in src-tauri/gen/android/app/build.gradle.kts beforehand to reference System.getenv("ANDROID_KEYSTORE_PASSWORD")
pnpm tauri android build --apk --aab

# iOS App Store Connect archive (.ipa / macOS host only — verify PrivacyInfo.xcprivacy inclusion)
# Specify APPLE_DEVELOPMENT_TEAM env var when building for physical devices
pnpm tauri ios build --export-method app-store-connect


```

---

## Chapter 7: Project-Specific Functional Requirements, SeaORM Entities & Screen Specs (Implementation Target Section)

After constructing all foundations, constraints, and quality gates from Chapters 0–6, AI agents must implement the application-specific domain models, screen specs, and external API integrations defined below:

* **App Name / Overview:** (Specify app name and core feature overview here)
* **Additional SeaORM Entities (`src-tauri/src/db/entities/`):** (Specify table names, column definitions, relations, and migration requirements)
* **Additional IPC Commands / Events / Streams (`src-tauri/src/commands/`):** (Specify required command arguments, return types, and real-time notification requirements)
* **Additional Screens / UI Components (`src/screens/`):** (Specify screen layout, master/detail specs, and user interaction flows)

### 7.1 Screen List & Navigation Design Matrix (Template)

| Screen ID (`ScreenId`) | Screen Name (JA / EN / ZH-CN) | Nav Placement (Desktop / Mobile) | Layout Type (Master-Detail / Dashboard / Settings) | Primary Actions / State Transitions |
| --- | --- | --- | --- | --- |
| `home` | ホーム / Home / 首页 | Sidebar / Bottom Pill 1 | Dashboard | System overview & status display |
| `workspace` | ワークスペース / Workspace / 工作区 | Sidebar / Bottom Pill 2 | Master-Detail | Search, list view, create, edit, delete |
| `settings` | 設定 / Settings / 设置 | Sidebar / Bottom Pill 3 | Settings Form | Language, appearance, app setting persistence |

### 7.2 SeaORM Database Table Definition Matrix (Template)

| Table Name (`table_name`) | Entity File Name | Column Name | SeaORM / SQL-Compatible Type (Explicit Length) | Constraints / Indexes | Notes / Relations |
| --- | --- | --- | --- | --- | --- |
| `app_settings` | `app_setting.rs` | `key` | `String(StringLen::N(255))` | `PRIMARY KEY, NOT NULL` | Setting key |
| `app_settings` | `app_setting.rs` | `value` | `Text` | `NOT NULL` | JSON or string value |
| `app_settings` | `app_setting.rs` | `updated_at` | `DateTimeUtc` | `NOT NULL` | Last updated timestamp (UTC) |

### 7.3 IPC Command, Event & Stream Definition Matrix (Template)

| Type (`Command` / `Event` / `Channel`) | Rust Function / Struct Name | Arguments / Payload Type (`specta::Type`) | Return Type | Processing Logic / Validation Requirements |
| --- | --- | --- | --- | --- |
| `Command` | `get_system_summary` | None | `Result<SystemSummary, AppError>` | Retrieve OS, architecture, and SeaORM backend type |
| `Command` | `get_app_setting` | `key: String` | `Result<Option<String>, AppError>` | Retrieve setting value for specified key |
| `Command` | `save_app_setting` | `key: String, value: String` | `Result<(), AppError>` | `OnConflict` UPSERT save + emit `SettingChangedEvent` |

---

## Appendix: Official Primary-Source Index & `CLAUDE.md` Master Template

### Appendix A: Complete Index of Official Primary Documentation & Registry URLs

* **Tauri v2.13 Official:** `[https://v2.tauri.app/](https://v2.tauri.app/)` | CLI: `[https://v2.tauri.app/reference/cli/](https://v2.tauri.app/reference/cli/)` | Capabilities: `[https://v2.tauri.app/security/capabilities/](https://v2.tauri.app/security/capabilities/)` | Linux Graphics: `[https://v2.tauri.app/develop/debug/linux-graphics/](https://v2.tauri.app/develop/debug/linux-graphics/)` | IPC Mocking: `[https://v2.tauri.app/develop/tests/mocking/](https://v2.tauri.app/develop/tests/mocking/)` | Android Sign: `[https://v2.tauri.app/distribute/sign/android/](https://v2.tauri.app/distribute/sign/android/)`
* **SeaORM v2.x Official:** `[https://www.sea-ql.org/SeaORM/docs/index/](https://www.sea-ql.org/SeaORM/docs/index/)` | Migration: `[https://www.sea-ql.org/SeaORM/docs/migration/setting-up-migration/](https://www.sea-ql.org/SeaORM/docs/migration/setting-up-migration/)`
* **Tailwind CSS v4.3 & shadcn CLI v4:** `[https://tailwindcss.com/docs/theme](https://tailwindcss.com/docs/theme)` | `[https://ui.shadcn.com/docs/tailwind-v4](https://ui.shadcn.com/docs/tailwind-v4)` | `[https://ui.shadcn.com/docs/cli](https://ui.shadcn.com/docs/cli)`
* **Liquid Glass Registries & Plugins:**
* glasscn: `[https://glasscn.app/docs](https://glasscn.app/docs)` (`[https://glasscn.app/r/](https://glasscn.app/r/){name}.json`)
* LiquiKit: `[https://github.com/aggarwal-h/liquikit](https://github.com/aggarwal-h/liquikit)` (`[https://liquikit.dev/r/](https://liquikit.dev/r/){name}.json`)
* tauri-plugin-liquid-glass: `[https://github.com/hkandala/tauri-plugin-liquid-glass](https://github.com/hkandala/tauri-plugin-liquid-glass)`
* **Type-Safe IPC & i18n:**
* tauri-specta v2: `[https://github.com/specta-rs/tauri-specta/releases](https://github.com/specta-rs/tauri-specta/releases)` | `[https://specta.dev/docs/tauri-specta](https://specta.dev/docs/tauri-specta)`
* i18next v27 / react-i18next v18: `[https://www.i18next.com/blog/i18next-27-react-i18next-18](https://www.i18next.com/blog/i18next-27-react-i18next-18)`
* **AI Agent Skills:**
* Tauri v2 Skills: `[https://github.com/full-stack-skills/tauri-skills](https://github.com/full-stack-skills/tauri-skills)`
* UI/UX Pro Max Skill: `[https://github.com/nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)`

### Appendix B: Workspace-Root `CLAUDE.md` Master Template

```markdown
# Project Directives (Tauri v2.13 + Liquid Glass + SeaORM v2.x + Multi-Platform + i18n)

## Core Stack (Pinned Latest Stable)
- Core: Tauri v2.13, Rust 1.100+ (edition 2024), React 19.3+, TypeScript 7.0 (native tsc, no baseUrl), Vite 8.4+, pnpm 12.26+
- UI/Style: Tailwind CSS v4.3 (`@tailwindcss/vite`), shadcn CLI v4, glasscn (primary + standard shadcn fallback with `.glass-panel` injection), LiquiKit (secondary), tw-animate-css, lucide-react
- Data/State: TanStack Query v5.108+, Zustand v5.1+, tauri-specta (^2.0.0-rc.29), SeaORM v2.x (`sea-orm` / `sea-orm-migration`, `libsqlite3-sys` bundled)
- i18n: i18next v27.2+ & react-i18next v18.0+ (Mandatory languages: `ja`, `en`, `zh-CN`)
- E2E & Audit: Playwright (`@playwright/test`) + `@axe-core/playwright` (WCAG 2.1 AA)
- Targets: Ubuntu Desktop (WebKitGTK 4.1), Windows, macOS, Android, iOS

## Hard Constraints (NEVER VIOLATE)
1. CLI-Only Execution: Execute all setup, component adds, codegen, and verification via CLI.
2. Registry Fallback & Zero Raw Styles: Use `@glasscn` as primary registry (fallback to standard `shadcn` + inject `.glass-panel` into `card.tsx`/`dialog.tsx` if unreachable). Never write hardcoded colors (`#...`, `bg-white/20`) or arbitrary `backdrop-blur-*` outside `src/components/{ui,glass}/*`. Use `@theme` tokens (Light/Dark + shadcn variables) and `@utility` `.glass-panel` / `.glass-readable-scrim` in `src/index.css`.
3. Zero Node.js APIs & Zero `plugin-fs` in Frontend: Never import `fs`, `path`, `crypto`, `os` in `src/`. Route all DB and FS operations through `tauri-specta` Rust commands (`commands::*`).
4. Single Backend Boundary & Pure SeaORM (NO RAW SQL): Execute all DB operations (via SeaORM v2.x entities/migrator, zero raw SQL strings) and external HTTP requests (via Rust `reqwest` with `rustls-tls`) inside Rust commands (`commands::*`), never directly from WebView JS. Always inject `sqlite::memory:` in Rust unit tests.
5. Mandatory Trilingual i18n (`ja`, `en`, `zh-CN`) & IME Guard: Zero hardcoded UI strings in TSX. Always use `useTranslation()` and keep `src/locales/{ja,en,zh-CN}/common.json` keys 100% synchronized. Always set `fallbackLng: "en"` and `returnEmptyString: false` in i18next v27. Always guard keyboard submit handlers with `if (e.nativeEvent.isComposing) return;`.
6. Type-Safe Full-Duplex IPC Only: Never use raw `invoke()`. Always place `#[tauri::command]` above `#[specta::specta]`, export `BigIntExportBehavior::Number`, run `cargo test --manifest-path src-tauri/Cargo.toml export_bindings`, and import from `@/bindings`. Use `Event` for push notifications, `Channel` for progress streams, and `resolve_binary_asset_path` + `convertFileSrc()` (`asset://`) for binary payloads.
7. Pure Rust & Async Send Safety: Never add OpenSSL or dynamic C libraries to `Cargo.toml`. Enforce `default-features = false` with `rustls` and `bundled` features so `cargo check --target aarch64-linux-android` always passes. Never hold `std::sync::MutexGuard` across `.await`.
8. Glass Nesting, Mobile Nav Cap & WebKitGTK Performance: Never nest `.glass-panel` or `--color-glass-surface` inside another `.glass-panel` (render modals/drawers/toasts via React Portal and use `--color-input` inside them). Cap Mobile bottom pill nav to max 4 items and convert tables to stacked cards on Mobile. Never apply `.glass-panel` (`backdrop-filter`) to individual items inside lists > 20 items.

## Mandatory Verification Gate Before Completion
Run:
`node scripts/verify-all.mjs`

```


