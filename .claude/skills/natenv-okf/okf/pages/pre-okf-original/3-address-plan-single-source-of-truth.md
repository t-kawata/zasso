---
type: "Page"
title: "3. Address plan: single source of truth"
description: "The distributed address plan assigns OOB, WAN, five client LANs, Transit-D, routed S, and management prefixes."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-5"
    title: "3. Address plan: single source of truth"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-3-address-plan-single-source-of-truth"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "d5bec354e26cc629f782d2e917303f169791b4147568d2f0b426cbc3a76b656e"
x-requires: [pages/pre-okf-original/2-architecture-and-placement, pages/fiveos/client-routes-and-aliases]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "51-70"
x-topic: "pre-okf-original"
---
## 3. Address plan: single source of truth

### Distributed FiveOS mode (primary)

The distributed address plan assigns OOB, WAN, five client LANs, Transit-D, routed S, and management prefixes.

| Domain | Prefix | Assignments |
|---|---|---|
| WAN | 10.77.0.0/24 | ra .2; rb .3; cga .4; re .5; rc .6; Asterisk .10; observer .20; observer-b .21; coturn .30; P2P server .50 |
| LAN-A | 10.78.1.0/24 | ra .1; client A .10 |
| LAN-B | 10.78.2.0/24 | rb .1; client B .10 |
| LAN-C | 10.78.3.0/24 | rc .1; client C .10 |
| LAN-D | 10.78.4.0/24 | rd .1; client D .10 |
| LAN-E | 10.78.5.0/24 | re .1; client E .10 |
| Transit-D | 10.77.11.0/24 | cgd .1; rd .2; double NAT |
| Routed S | 10.79.0.0/24 | P2P server .10 |
| Lab management | 10.88.0.0/24 | WAN VM hosts, router management, observer management |
| FiveOS OOB | 192.168.83.0/24 | macOS host 192.168.83.1; Windows VM 192.168.83.10; Ubuntu VM 192.168.83.11; Windows alias 192.168.83.12; WAN VM 192.168.83.20 |

Client aliases: Windows 192.168.83.10 and 192.168.83.12 are separate source tuples; the Ubuntu AMD64 container uses the Docker subnet detected on the Ubuntu VM and is routed through the Ubuntu forwarder. OOB 192.168.83.0/24 is management only; experimental traffic never uses it.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

|Domain|Prefix|Assignments|
|---|---|---|
|WAN|10.77.0.0/24|ra .2 single; rb .3; cga .4 double; PBX .10; obs .20; obs2 .21; TURN .30; ingress-s .50|
|LAN-A|10.77.1.0/24|ra .1; ingress-a .2|
|LAN-B|10.77.2.0/24|rb .1; ingress-b .2|
|Transit-A|10.77.10.0/24|cga .1; ra .2; double only|
|A tunnel|10.78.1.0/24|ingress WG .1; native A .10|
|B tunnel|10.78.2.0/24|ingress WG .1; native B .10|
|S tunnel/routed WAN|10.79.0.0/24|ingress WG .1; native S .10|
|Docker underlay|172.30.250.0/24|gateway .254; ingress a/b/s .11/.12/.13|
|Hyper-V underlay example|192.168.240.0/24|host .1; Ubuntu .2; Windows B .11; S .12|

Experimental Docker bridge IPAM gateways .254 remain unassigned using inhibit_ipv4. Internal bridges; Docker masquerading disabled. Only transport bridge has normal Docker gateway/NAT. WAN services have no default route; explicit S-prefix route via ingress-s. Ingress is dual-homed underlay/LAN or underlay/WAN, never masquerades inner packets.

Preflight: enumerate host/guest/VPN/Docker routes and interfaces. Reject conflicting prefixes before install. If remapping required, update generator, ingress guards, peer AllowedIPs, endpoint scripts, fixture, acceptance and service advertisements together. No partial textual replacement during a live run.

Published outer UDP: A 51821 -> ingress-a:51820; B 51822 -> ingress-b:51820; S 51823 -> ingress-s:51820. Host/guest WireGuard Endpoint must reach the published address, not an inaccessible Docker bridge address. Private keys unique per node/ingress; /32 peer source authorization server-side.

[^pre-okf-original-5]

[^pre-okf-original-5]: 3. Address plan: single source of truth — sources/pre-okf-original.md, lines 51-70.
