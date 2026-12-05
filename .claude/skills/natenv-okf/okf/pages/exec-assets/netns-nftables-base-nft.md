---
type: "Reference"
title: "EXEC_ASSETS/netns/nftables-base.nft"
description: "Forward, conntrack, SNAT, source allow, invalid drop."
sources: 
  - resource: "EXEC_ASSETS/netns/nftables-base.nft"
    id: "exec-asset-netns-nftables-base-nft"
    title: "EXEC_ASSETS/netns/nftables-base.nft"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/netns/nftables-base.nft"
x-asset-sha256: "fbb58f58613930ce0eb9835329c9847fbc33f72fd7ab1328a550aa5e5c7f7ec7"
x-content-sha256: "12b616544a994095a6f9db8d6f8a38a362679f14e1fd1f02c995ac100da4ceb3"
x-requires: [pages/fiveos/wan-vm-topology]
x-source-span: "1-18"
x-topic: "exec-assets"
---
## EXEC_ASSETS/netns/nftables-base.nft

Forward, conntrack, SNAT, source allow, invalid drop.

- role: Reference
- governing concept: pages/fiveos/wan-vm-topology
- asset hash: `fbb58f58613930ce0eb9835329c9847fbc33f72fd7ab1328a550aa5e5c7f7ec7`
- source span: lines 1-18

```nft
# Template for one client router namespace. The create script substitutes the
# variables below and loads the result inside the router namespace.
define SRC = 192.168.83.10
define LAN_IF = vn-b
define WAN_IF = vwl-b
define WAN_IP = 10.77.0.3
table inet lab {
  chain forward {
    type filter hook forward priority 0; policy drop;
    ct state invalid counter drop
    ct state established,related counter accept
    iifname $LAN_IF oifname $WAN_IF ip saddr $SRC counter accept
  }
  chain post {
    type nat hook postrouting priority srcnat; policy accept;
    oifname $WAN_IF ip saddr $SRC counter snat to $WAN_IP
  }
}
```

[^exec-asset-netns-nftables-base-nft]

[^exec-asset-netns-nftables-base-nft]: EXEC_ASSETS/netns/nftables-base.nft — lines 1-18.
