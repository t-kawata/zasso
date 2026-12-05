---
type: "Page"
title: "Network and ports"
description: "The addresses are static inside Fusion’s private NAT."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-16"
    title: "Network and ports"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "7117659de6555d622086d4a1efdaa207421fd172c4e950c613b53927495b6ae3"
x-requires: [pages/fiveos-readme/accounts-and-administrator-access]
x-source-span: "391-419"
x-topic: "fiveos-readme"
---
## Network and ports

The addresses are static inside Fusion’s private NAT.

| Item | Value |
|---|---|
| Private network | Fusion NAT, 192.168.83.0/24, gateway 192.168.83.1 (`bridge101` on this Mac) |
| Windows VM | 192.168.83.10:22 |
| Windows lab alias | 192.168.83.12 (second address; idempotent and reversible) |
| Ubuntu VM | 192.168.83.11:22 |
| AMD64 container | 127.0.0.1:2222 inside the Ubuntu VM, reached through `ProxyJump` |

- The NAT network is private to the Mac and is not bridged to the LAN. FiveOS
  opens no public SSH listener.
- Guests reach the internet through NAT.
- The Docker daemon is local to the Ubuntu VM; there is no Docker TCP API and
  no privileged container.
- macOS Local Network permission is required before the host can reach the VM
  addresses (M17). Denial is blocked, not success.
- Windows Firewall blocks ICMP by default, so `ping 192.168.83.10` can fail
  while `ssh fiveos-win-arm64` works. Test TCP port 22, not ping.
- The Windows lab alias `192.168.83.12` is a second address on the same VM.
  Alias and route changes are idempotent and reversible, and the primary
  management address stays `192.168.83.10`.
- Lab firewall rules for SIP/RTP/TURN/P2P are limited to the lab prefixes and
  the two Windows client aliases (`.10` and `.12`). The Ubuntu VM enables IPv4
  forwarding for AMD64 container lab traffic and does not masquerade
  `10.0.0.0/8`. These are lab prerequisites; normal readiness does not require
  the lab services to run.
