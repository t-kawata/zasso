---
type: "Page"
title: "NAT qualification"
description: "Single and double NAT are qualified per client across mapping, filtering, lifetime, port, and hairpin axes with finite fixtures."
sources: 
  - resource: "sources/fiveos.md"
    id: "fiveos-nat-qualification"
    title: "NAT qualification"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "4401c7edcedffbf20e54bf48bc3cacf238e9c058405df20b175f929c057794c5"
x-requires: [pages/fiveos/client-routes-and-aliases]
x-source-alias: "sources/fiveos.md"
x-source-span: "1021-1050"
x-topic: "fiveos"
---
## NAT qualification

Single and double NAT are qualified per client across mapping, filtering, lifetime, port, and hairpin axes with finite fixtures.

### 4.6 NAT profiles

| Profile id | Topology | Use |
|---|---|---|
| `single-basic` | one Linux NAT router; conntrack; fixed egress SNAT | all targets baseline. |
| `double-basic` | two Linux NAT routers | at least one target; default D. |
| `single-port-preserve` | one NAT; source-port-preserving SNAT | NAT qualification. |
| `single-eim-apdm` | one NAT; EIM or APDM finite fixture | NAT qualification. |
| `single-symmetric` | one NAT; per-destination mapping | NAT traversal stress. |
| `fault-cut` | single-basic plus explicit forward drop | selective failure. |
| `fault-udp-block` | single-basic plus UDP drop | protocol split. |
| `impair-wan` | netem delay/loss/rate on WAN egress | media/transport impairment. |

- The most complex NAT required by the retained natenv-okf is the double NAT with qualification fixtures; the FiveOS lab MUST include at least one double NAT scenario and one qualification scenario.
- A profile change is a new run; it MUST NOT mutate a completed run in place.
- NAT mapping/filtering are separate axes; a successful path does not qualify symmetric/full-cone behavior.

### 12.3 NAT qualification

- Mapping: same socket to multiple destinations; compare external mappings.
- Filtering: fresh conntrack; permitted vs out-of-band injection; same IP/other port/other IP.
- Port preservation, lifetime, hairpin: separate axes; each declared qualified or not.
- EIM/APDM finite fixtures: apply, verify, reset; no fixed-port fixture applied to arbitrary dynamic ports.
- Double NAT: qualify each stage separately; capture both translations.
- UDP classification does not prove TCP behavior; separate TCP checks.

