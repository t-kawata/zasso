---
type: "Page"
title: "13. Native firewall and cooperative routing contract"
description: "The distributed routing contract gives every client static routes, distinct aliases, and firewall limits."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-15"
    title: "13. Native firewall and cooperative routing contract"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-13-native-firewall-and-cooperative-routing-contract"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "acbd820118eef0411df11a3181015f838484489ea9d2e484c047d47a7359efce"
x-requires: [pages/pre-okf-original/12-native-tunnels]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "418-432"
x-topic: "pre-okf-original"
---
## 13. Native firewall and cooperative routing contract

### Distributed FiveOS mode (primary)

The distributed routing contract gives every client static routes, distinct aliases, and firewall limits.

- Each client has static routes to the lab prefixes through 192.168.83.20.
- Windows uses distinct source aliases .10 and .12.
- Firewall limits apply per client and never remove OOB SSH.
- Router cuts and fault injection preserve 192.168.83.0/24 management reachability.
- No client NET_ADMIN is required for the distributed path.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

Every SUT binds assigned inner IP. All product bootstrap/relay/candidate configuration references lab services. Disable public discovery/PKARR/mDNS/public relays unless specifically under test. Test mode must expose this configuration; if absent, implement small adapter rather than invent a CLI flag.

Windows listener rules example on S:
```powershell
New-NetFirewallRule -Name WanProbeUDP -DisplayName WanProbeUDP -Direction Inbound -Action Allow -Protocol UDP -LocalAddress 10.79.0.10 -LocalPort 9000 -RemoteAddress 10.77.0.0/16,10.78.0.0/16,10.79.0.0/24
New-NetFirewallRule -Name WanProbeTCP -DisplayName WanProbeTCP -Direction Inbound -Action Allow -Protocol TCP -LocalAddress 10.79.0.10 -LocalPort 9000 -RemoteAddress 10.77.0.0/16,10.78.0.0/16,10.79.0.0/24
```
Add actual product/RTP ports and executable constraints as needed. Remove rules by exact Name afterward. Do not disable Windows firewall globally. Windows explicit-block precedence means a blanket program deny plus narrower allow may not implement intended policy; test targeted policy on dedicated guest.

Mac Application Firewall/TCC may affect server/device access. Prepare signed binary permissions/test-media mode; do not flush all pf rules or change personal-host security globally. Stronger confinement: dedicated guest, remove IP management NIC after preparation, retain OOB guest agent, single test tunnel interface. Cooperative host-node routing is not hostile-process sandboxing; state scope honestly.

Loopback IPC between agent and local product may be valid control, but peer payload must not use localhost/host management IP. Candidate enumeration must not publish another node's management subnet as a permitted shortcut. Record rejected candidates and unexpected egress attempts.

[^pre-okf-original-15]

[^pre-okf-original-15]: 13. Native firewall and cooperative routing contract — sources/pre-okf-original.md, lines 418-432.
