---
type: "Page"
title: "Client routes and aliases"
description: "Each FiveOS client reaches the WAN VM through static lab routes, and the Windows pair uses distinct source aliases."
sources: 
  - resource: "sources/fiveos.md"
    id: "fiveos-client-routes-and-aliases"
    title: "Client routes and aliases"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "07c16d43bea72cdbaf3a046950ac7747297ef0409c5039c2aa2fb5deed9c24dc"
x-requires: [pages/fiveos/wan-vm-topology]
x-source-alias: "sources/fiveos.md"
x-source-span: "919-938"
x-topic: "fiveos"
---
## Client routes and aliases

Each FiveOS client reaches the WAN VM through static lab routes, and the Windows pair uses distinct source aliases.

### 4.4 Client routes

| Client | Route | Source address |
|---|---|---|
| macOS | `10.77.0.0/16`, `10.78.0.0/16`, `10.79.0.0/24` via `192.168.83.20` | `192.168.83.1` |
| Windows ARM64 | same prefixes via `192.168.83.20` | `192.168.83.10` |
| Windows AMD64 | same prefixes via `192.168.83.20` | `192.168.83.12` |
| Ubuntu ARM64 | same prefixes via `192.168.83.20` | `192.168.83.11` |
| Ubuntu AMD64 container | same prefixes via Ubuntu VM or `192.168.83.20` | actual Docker subnet detected at runtime; no Docker masquerade for `10.0.0.0/8` |

- Client route installation MUST be idempotent and reversible.
- Client route removal MUST restore the pre-run routing table exactly.
- Windows alias installation uses `netsh interface ip add address`; removal uses `netsh interface ip delete address`.
- Windows firewall rules for SIP/RTP/TURN/P2P MUST be limited to the lab prefixes and the two client aliases.
- Ubuntu VM MUST forward the container lab traffic (`net.ipv4.ip_forward=1`) and MUST NOT masquerade `10.0.0.0/8`; use a dedicated Docker network with masquerade disabled or an explicit pre-MASQUERADE RETURN. The container is never privileged; its source remains its Docker IP.

