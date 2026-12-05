---
type: "Page"
title: "WAN VM topology"
description: "One Ubuntu Server WAN VM owns routed NAT, network namespaces, and the shared laboratory services."
sources: 
  - resource: "sources/fiveos.md"
    id: "fiveos-wan-vm-topology"
    title: "WAN VM topology"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "55f315cf46bf5c16dc7f178e7a66721c1ba9222cdde8ddd956c4860211f11547"
x-requires: [pages/fiveos/target-matrix]
x-source-alias: "sources/fiveos.md"
x-source-span: "854-918"
x-topic: "fiveos"
---
## WAN VM topology

One Ubuntu Server WAN VM owns routed NAT, network namespaces, and the shared laboratory services.

### 4.1 FiveOS out-of-band network

| Element | Address | Role |
|---|---|---|
| macOS host | `192.168.83.1` | FiveOS host, macOS ARM64 client, OOB orchestrator. |
| Windows VM | `192.168.83.10` | Windows ARM64 native client; Windows AMD64 client under x64 emulation; second alias `192.168.83.12` for independent Windows pair. |
| Ubuntu VM | `192.168.83.11` | Ubuntu ARM64 native client; Docker host for Ubuntu AMD64 container. |
| Ubuntu AMD64 container | Docker subnet, default `172.17.0.0/16` | Ubuntu AMD64 client; routed to WAN VM without source masquerade. |
| WAN VM | `192.168.83.20` | Ubuntu Server global side; netns routers; services. |

- OOB SSH and FiveOS management use `192.168.83.0/24` only.
- Experimental traffic uses `10.77.0.0/16`, `10.78.0.0/16`, `10.79.0.0/24`; it MUST NOT use `192.168.83.0/24`.
- A lab-router cut MUST NOT remove OOB SSH to any FiveOS target or the WAN VM.

### 4.2 Lab address plan

| Domain | Prefix | Assignments |
|---|---|---|
| WAN | `10.77.0.0/24` | `ra .2`; `rb .3`; `cga .4`; `re .5`; `rc .6`; Asterisk `.10`; observer `.20`; observer-b `.21`; coturn `.30`; P2P server `.50`; ingress-s `.50` in the retained single-PC mode. |
| LAN-A / client tunnel | `10.78.1.0/24` | router `ra .1`; client A `.10`. |
| LAN-B / client tunnel | `10.78.2.0/24` | router `rb .1`; client B `.10`. |
| LAN-C / client tunnel | `10.78.3.0/24` | router `rc .1`; client C `.10`. |
| LAN-D / client tunnel | `10.78.4.0/24` | router `rd .1`; client D `.10`. |
| LAN-E / client tunnel | `10.78.5.0/24` | router `re .1`; client E `.10`. |
| Transit-D | `10.77.11.0/24` | `cgd .1`; `rd .2`; double NAT. |
| Routed S | `10.79.0.0/24` | P2P server `.10`; optional routed service segment. |
| Lab management | `10.88.0.0/24` | WAN VM hosts, router management, observer management. |
| FiveOS OOB | `192.168.83.0/24` | FiveOS targets and WAN VM. |

- `rd` is the inner router of the D double NAT; its upstream is transit-D, not WAN. `cga` is the outer router with WAN `.4`.

### 4.3 WAN VM network namespaces

- Namespace `wan`: WAN services and P2P server; addresses `10.77.0.50`, `10.79.0.10`, `10.88.0.10`.
- Namespace per client: `ns-a`, `ns-b`, `ns-c`, `ns-d`, `ns-e`; each has a tunnel-side veth and an upstream veth (WAN for single NAT, transit for double NAT).
- Router `ra` = `ns-a` (WAN `.2`); `rb` = `ns-b` (`.3`); `rc` = `ns-c` (`.6`); `rd` = `ns-d` (inner D, transit `.2`); `re` = `ns-e` (`.5`); `cga` = outer D (WAN `.4`, transit `.1`).
- Double NAT for client D: `ns-d` (inner) -> `cga` namespace -> `wan`.
- WAN VM host namespace policy-routes by source:
  - `192.168.83.1` -> `ns-a` (macOS ARM64).
  - `192.168.83.10` -> `ns-b` (Windows ARM64).
  - `192.168.83.12` -> `ns-c` (Windows AMD64).
  - `192.168.83.11` -> `ns-d` (Ubuntu ARM64).
  - `172.17.0.0/16` -> `ns-e` (Ubuntu AMD64 container; actual Docker subnet detected, not assumed).
- Scenario overrides are allowed only by an explicit `source -> namespace` entry in the lab manifest; defaults above are fixed.
- Exact client-to-NAT mapping is scenario data in the lab manifest, not hard-coded in scripts.

### 4.5 WAN services

| Service | Namespace | Address | Ports |
|---|---|---|---|
| Asterisk | `wan` | `10.77.0.10` | SIP UDP/TCP 5060; RTP range declared by config. |
| Coturn | `wan` | `10.77.0.30` | STUN/TURN UDP/TCP; relay range declared by config. |
| P2P bootstrap + relay | `wan` | `10.77.0.50`; routed `.10` | P2P control/relay ports declared by server config. |
| Observer | `wan` | `10.77.0.20` | probe UDP/TCP 9000/9001; capture. |
| Observer-b | `wan` | `10.77.0.21` | injection and second observation. |
| WAN VM host | host netns | `192.168.83.20` | SSH OOB only; lab prefixes routed. |

- Reference service execution is native packages/binaries inside the `wan` namespace. Docker is opt-in for auxiliary services that do not require lab WAN addresses; lab WAN services are native. Docker bridge NAT is not used for experimental packets.
- Asterisk and coturn configs MUST be produced from the lab manifest; no hand-edited per-run addresses.
- P2P server config MUST expose bootstrap and relay roles; direct-path blocking MUST be an explicit router rule, not a client assumption.

