---
type: "Page"
title: "27. Diagnostic decision tree"
description: "Distributed diagnostics branch on target identity, emulation label, routes, NAT profile, and protocol."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-29"
    title: "27. Diagnostic decision tree"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-27-diagnostic-decision-tree"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "598132eb1e7e4178fb5e8419dcc7aef0c1d109e08cd3ea2964267aece743fcde"
x-requires: [pages/pre-okf-original/26-packet-capture-state-observation]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "739-759"
x-topic: "pre-okf-original"
---
## 27. Diagnostic decision tree

### Distributed FiveOS mode (primary)

Distributed diagnostics branch on target identity, emulation label, routes, NAT profile, and protocol.

- Identify the FiveOS target and its native or emulated label.
- Check OOB and target reachability.
- Check the client route to 192.168.83.20.
- Check the namespace router and NAT profile.
- Check the product protocol, then media quality.
- Use natenv status and natenv-okf pages for each branch.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

|Observed boundary|Next investigation|
|---|---|
|VM stopped|hypervisor state/start; resources/image|
|guest exec fails|credential/agent/user-session/keychain, not NAT|
|WG no handshake|Endpoint reachability/publish/firewall/key pairing/clock|
|handshake but no inner send|SUT bind/routes/AllowedIPs/native firewall|
|ingress wg inner present, LAN absent|ingress routes/forward/counters|
|RA LAN present, WAN absent|router policy/route/rp_filter/current fault|
|WAN present, server absent|server route/listener/firewall/advertisement|
|server reply, RA WAN reply, LAN absent|conntrack/NAT reverse/filter|
|ingress WG TX, native no data|peer selector/native route/firewall|
|SIP success, no RTP|SDP/RTP range/slot/codec|
|RTP present, PCM wrong|decode/crypto/stimulus/loopback/recording|
|P2P success, path unknown|product telemetry + relay/router byte evidence|

Capture facts before mutation. One configuration change per hypothesis. Collect stdout/stderr/exit at every boundary. Repair narrowest failing layer, not automatic full reinstall. If state uncertain after fault, bounded recreation is valid; preserve failed-run evidence first.

Mac startup errors: inspect keychain and Virtualization log. `tart ip` failure: DHCP identifier/lease resolver before assigning random addresses. Carrier relay error: front allowlist, host reachability, infra IP changed, UDP publish; inner NAT not yet implicated. Windows Direct failure: host privilege/guest credential/guest OS compatibility/running state; guest IP firewall irrelevant to Direct.

[^pre-okf-original-29]

[^pre-okf-original-29]: 27. Diagnostic decision tree — sources/pre-okf-original.md, lines 739-759.
