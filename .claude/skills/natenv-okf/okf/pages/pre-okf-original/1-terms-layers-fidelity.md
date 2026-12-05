---
type: "Page"
title: "1. Terms, layers, fidelity"
description: "Distributed terminology distinguishes native targets, userland emulation, container targets, and the OOB path."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-3"
    title: "1. Terms, layers, fidelity"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-1-terms-layers-fidelity"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "7401d9e1f576efba5301ac5653b3ec2e45ee3821dea4e65a27e7bdfda21fc3ea"
x-requires: [pages/pre-okf-original/0-execution-contract]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "23-30"
x-topic: "pre-okf-original"
---
## 1. Terms, layers, fidelity

### Distributed FiveOS mode (primary)

Distributed terminology distinguishes native targets, userland emulation, container targets, and the OOB path.

- Node: independent IP stack, routing, and socket context. A client is a native product process on one FiveOS target; a driver is the test harness that starts, controls, and observes it.
- WAN/public: the WAN VM segment 10.77.0.0/24 and the services bound there.
- Inner: application packets after the WAN VM namespace router.
- OOB: management on 192.168.83.0/24, outside experimental routing.
- SUT: the actual product implementation; oracle: a programmatic expected-result evaluator.

Layer order in distributed mode: client route, WAN VM policy routing, netns router, experimental routers, services and peers, application protocol, decoded payload.

Native and emulated labels are separate: Windows ARM64 and both Ubuntu ARM64 targets are native; Windows AMD64 is userland emulation on the Windows ARM64 VM; the Ubuntu AMD64 container is a container target.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

Node: independent IP stack/routing/socket context. Role: process function; client/bootstrap/relay may share a node only when intended. Process count is not node count. WAN/public: locally simulated public reachability, not ownership of Internet-routable space. Inner: application packets after WireGuard decapsulation. Outer/underlay: WireGuard UDP carrier over VM/host networking. OOB: management path outside experimental inner routing. SUT: actual product implementation. Oracle: programmatic expected-result evaluator.

Layer order: hypervisor -> underlay -> WireGuard ingress -> experimental routers -> services/peers -> application protocol -> decoded payload/quality. Diagnose in that order. Underlay NAT does not count as an experimental NAT stage: routers classify decapsulated inner tuples. Outer PersistentKeepalive does not refresh inner SIP/RTP/P2P conntrack entries.

Fidelity supplied: native target OS sockets, actual TCP/UDP/QUIC/RTP, Linux packet forwarding/NAT state, actual server implementations, real encode/decode where product supports file media. Fidelity not implied: every consumer-router/ALG behavior, cellular radio, BGP/geography, independent physical oscillators, Ethernet wire preambles/offload checksum behavior, Internet-scale capacity. Add only required fixtures; do not turn limitations into unrelated construction blockers.

[^pre-okf-original-3]

[^pre-okf-original-3]: 1. Terms, layers, fidelity — sources/pre-okf-original.md, lines 23-30.
