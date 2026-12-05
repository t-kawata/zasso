---
type: "Page"
title: "16. Topology switching, extra nodes, DNAT"
description: "Distributed topologies include five clients, the Windows pair, double NAT for client D, and profile switching."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-18"
    title: "16. Topology switching, extra nodes, DNAT"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-16-topology-switching-extra-nodes-dnat"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "8aba37d5aa66fd6d6398e04c82afaa92ede5f129fa3cf577e09c887b47118870"
x-requires: [pages/pre-okf-original/15-minimum-path-acceptance]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "492-508"
x-topic: "pre-okf-original"
---
## 16. Topology switching, extra nodes, DNAT

### Distributed FiveOS mode (primary)

Distributed topologies include five clients, the Windows pair, double NAT for client D, and profile switching.

- Five clients with single NAT.
- Windows pair .10 and .12 with independent source tuples.
- Double NAT for client D through 10.77.11.0/24.
- Profile switching between single-NAT and double-NAT variants.
- OOB remains on 192.168.83.0/24 during every switch.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

Switch single->double: stop SUTs; stop captures; collect/archive; endpoint tunnels down; `./lab down`; move compose.json/private/generated into protected run archive; rerun generator `--variant double`; distribute fresh node configs; up/tunnels/P01-P05. Do not reuse stale handshake/keys/results.

Third+ stage: new transit prefix and router; explicit upstream next-hop; source allow/SNAT based on packets actually received after preceding SNAT; expected outermost IP; per-stage capture and qualification. Adding a second endpoint NIC is not another NAT stage.

Additional WAN node S2: endpoint10.79.1.10/24; ingress WG10.79.1.1; ingress WAN10.77.0.51; published UDP51824; unique key pair. Add WAN routes10.79.1/24 via.51, extend native AllowedIPs/ingress guard to required10.79 range, inventory and assertions. Outer relay requires matching extra front port. Do not merely copy secret files.

NAT-side server: add dedicated LAN-S/router rs, move ingress-s from WAN to LAN-S, remove old WAN route directly to ingress-s. Public façade=rs WAN IP; DNAT listening/relay ports; product advertisement=public façade. Retaining direct10.79 route defeats NAT placement.

V2 router chain names: `ip labnat pre`, `ip labnat post`, `inet lab forward`. Dedicated-router DNAT pattern:
```sh
nft add rule ip labnat pre iifname "$WANIF" ip daddr "$PUBLIC" udp dport "$PORT" dnat to "$PRIVATE:$PORT"
nft insert rule inet lab forward iifname "$WANIF" ip daddr "$PRIVATE" udp dport "$PORT" counter accept
```
Variables resolved in dedicated router before execution; add TCP separately; use range-preserving DNAT for allocated relay/RTP ports. Addresses/ports in SIP/relay advertisement do not install router rules. Hairpin not automatically implemented; separate case/fixture.

[^pre-okf-original-18]

[^pre-okf-original-18]: 16. Topology switching, extra nodes, DNAT — sources/pre-okf-original.md, lines 492-508.
