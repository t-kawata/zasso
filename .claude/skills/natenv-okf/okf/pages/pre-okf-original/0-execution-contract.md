---
type: "Page"
title: "0. Execution contract"
description: "The distributed execution contract binds five native FiveOS targets to one shared WAN VM."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-2"
    title: "0. Execution contract"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-0-execution-contract"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "71992d42a0e7f9b7508407e5b73cb265fb9556754a8852e241cb80c13ca4a92d"
x-requires: [pages/pre-okf-original/preamble, pages/fiveos/target-matrix, pages/fiveos/natenv-control]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "5-22"
x-topic: "pre-okf-original"
---
## 0. Execution contract

### Distributed FiveOS mode (primary)

The distributed execution contract binds five native FiveOS targets to one shared WAN VM.

- Five target identities: macOS ARM64, Windows 11 ARM64, Windows AMD64 userland, Ubuntu 26.04 ARM64, and Ubuntu 26.04 AMD64 container.
- One Ubuntu Server WAN VM at 192.168.83.20 owns the NAT plane, Asterisk, Coturn, P2P bootstrap and relay, observers, capture, and evidence.
- Clients use static lab routes to the WAN VM. No client NET_ADMIN is required.
- Control uses fiveos operation, administrator SSH on each target, and the Tart guest agent on macOS guests.
- Evidence is application events, decoded payload, WAN VM namespace packets and counters, target state, and build provenance.
- Initial success: five clients reach the lab services; single and double NAT both pass; a selective router cut stops one client only; OOB remains usable; restoration recovers.
- Status vocabulary: IMPLEMENTED, STATIC_CHECKED, RUN_PASS, RUN_FAIL, NOT_RUN, UNSUPPORTED, INPUT_REQUIRED, HUMAN_ACTION_REQUIRED, REBOOT_REQUIRED.
- Safety: dedicated targets, unprivileged product binaries, no privileged containers, no host-wide firewall flush, no public fallback.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

Mission: run actual Windows/macOS/Linux application binaries against real IP packets traversing a closed, configurable WAN/NAT dataplane inside one development PC. Include native clients, native application servers, native bootstrap/discovery servers, native relay servers. Keep Asterisk, coturn, routers, observers, tunnel ingress on Ubuntu containers. No substitution of Linux builds for Windows/macOS product validation; no GUI/audio-device/manual-listening oracle.

Separation:
- Product implementation: real target OS, target ABI, native socket/TLS/media implementation.
- Node isolation: Linux network namespace; Windows/macOS same-OS VM when independent network endpoints are required.
- Network semantics: Ubuntu kernel routing, nftables, conntrack, tc/netem.
- Connection carrier: WireGuard between native endpoints and Ubuntu ingress; encrypted underlay distinct from inner experimental traffic.
- Control: host agent, hypervisor CLI, guest command RPC, infrastructure SSH/Docker CLI; independent of experimental WAN availability.
- Evidence: application events, decoded payload, namespace packets/counters, node state, build/configuration provenance.

Initial success criterion: A and B behind independent NATs; S in routed WAN server segment; real UDP/TCP exchange; selective A-router cut stops A only; OOB remains usable; restoration recovers. Advanced NAT profiles/media quality/soak follow, not prerequisites for starting construction.

Status vocabulary: IMPLEMENTED, STATIC_CHECKED, RUN_PASS, RUN_FAIL, NOT_RUN, UNSUPPORTED, INPUT_REQUIRED, HUMAN_ACTION_REQUIRED, REBOOT_REQUIRED. Scope every verdict. A supplied script is not an executed result. Missing optional coverage does not erase valid infrastructure evidence; missing required product coverage cannot become release PASS.

Safety: dedicated lab directories/VMs; rootful Docker access treated as host-administrator authority; privileged setup limited to network construction. Run product binaries unprivileged. No privileged containers, host-network containers, Docker-socket mounts into SUTs, host-wide firewall flush, indiscriminate route deletion, global prune, public fallback, production credentials, secret-key collection. Trust assumptions explicit: cooperative SUT with configurable bind/bootstrap/relay/candidate policy; hostile arbitrary-binary containment is a separate hardening scope.

[^pre-okf-original-2]

[^pre-okf-original-2]: 0. Execution contract — sources/pre-okf-original.md, lines 5-22.
