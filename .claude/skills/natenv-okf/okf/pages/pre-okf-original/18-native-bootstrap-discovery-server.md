---
type: "Page"
title: "18. Native bootstrap/discovery server"
description: "The distributed P2P bootstrap and discovery server runs in the WAN namespace on the shared WAN VM."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-20"
    title: "18. Native bootstrap/discovery server"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-18-native-bootstrap-discovery-server"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "b4ce45595e11e4adcbc7702456717748321987b6f28a751fda31790a568d1fb5"
x-requires: [pages/pre-okf-original/17-product-build-native-dependencies-adapter-contract]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "527-536"
x-topic: "pre-okf-original"
---
## 18. Native bootstrap/discovery server

### Distributed FiveOS mode (primary)

The distributed P2P bootstrap and discovery server runs in the WAN namespace on the shared WAN VM.

- The server runs in the wan namespace on the WAN VM.
- Addresses: 10.77.0.50, 10.79.0.10, and 10.88.0.10.
- Each FiveOS client uses its native P2P stack.
- Address and ticket distribution uses the lab manifest; host files are transport-fixture only.
- Discovery acceptance uses the real product protocol.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

Default S10.79.0.10, real product port/protocol. A/B register and lookup via S. Ticket/address distribution by host files allowed only for transport isolation fixtures; never discovery acceptance.

Observe: authenticated peer ID, registrations, observed source, advertised candidates/relay, TTL/refresh, lookup hit/miss, expiry, authorization/error, request/byte counts, process resources. Distinguish bootstrap availability from established connection viability.

Cases: normal A/B discovery; unknown peer; bad auth; refresh; expiry; stale candidates; server stop/restart; reconnect after state reset. Product design defines whether existing peer sessions survive bootstrap loss. Record expected behavior before run.

NAT-side bootstrap: use Section16, explicit published façade/DNAT/advertisement. Closed inbound with no traversal mechanism is expected reachability failure, not an infrastructure bug. Distinct discovery backend/local DNS may be added when product requires it; public defaults invalidate closed-lab assumptions.

[^pre-okf-original-20]

[^pre-okf-original-20]: 18. Native bootstrap/discovery server — sources/pre-okf-original.md, lines 527-536.
