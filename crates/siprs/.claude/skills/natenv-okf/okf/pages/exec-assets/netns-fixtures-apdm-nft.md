---
type: "Reference"
title: "EXEC_ASSETS/netns/fixtures/apdm.nft"
description: "APDM finite fixture."
sources: 
  - resource: "EXEC_ASSETS/netns/fixtures/apdm.nft"
    id: "exec-asset-netns-fixtures-apdm-nft"
    title: "EXEC_ASSETS/netns/fixtures/apdm.nft"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/netns/fixtures/apdm.nft"
x-asset-sha256: "6cf974e97458d9fa4a4c8cdc6e91ae126b06153c306abd73867b390c26ac4ad8"
x-content-sha256: "365fddde8132b6929f8ec929f99e8bf871a4e8d47673d7e2c34a093c6797872f"
x-requires: [pages/fiveos/nat-qualification]
x-source-span: "1-20"
x-topic: "exec-assets"
---
## EXEC_ASSETS/netns/fixtures/apdm.nft

APDM finite fixture.

- role: Reference
- governing concept: pages/fiveos/nat-qualification
- asset hash: `6cf974e97458d9fa4a4c8cdc6e91ae126b06153c306abd73867b390c26ac4ad8`
- source span: lines 1-20

```nft
# Address-and-port-dependent mapping fixture template. Substitute SRC and
# WAN_IP before loading inside the router namespace. Mapping is per full source
# and destination tuple; return filtering remains conntrack/APDF-like.
define SRC = 192.168.83.10
define WAN_IP = 10.77.0.2
table ip fixture_nat {
  chain post {
    type nat hook postrouting priority 90; policy accept;
    oifname "vwl-b" ip saddr $SRC ip daddr 10.77.0.20 tcp dport 9000 counter snat to $WAN_IP
    oifname "vwl-b" ip saddr $SRC ip daddr 10.77.0.20 tcp dport 9001 counter snat to $WAN_IP
    oifname "vwl-b" ip saddr $SRC ip daddr 10.77.0.21 tcp dport 9000 counter snat to $WAN_IP
  }
}
table inet fixture_allow {
  chain forward {
    type filter hook forward priority -10; policy accept;
    ip saddr $SRC ip daddr { 10.77.0.20, 10.77.0.21 } counter accept
    ip saddr $SRC meta l4proto udp counter drop
  }
}
```

[^exec-asset-netns-fixtures-apdm-nft]

[^exec-asset-netns-fixtures-apdm-nft]: EXEC_ASSETS/netns/fixtures/apdm.nft — lines 1-20.
