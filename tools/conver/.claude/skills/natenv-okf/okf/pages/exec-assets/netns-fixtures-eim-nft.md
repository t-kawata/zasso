---
type: "Reference"
title: "EXEC_ASSETS/netns/fixtures/eim.nft"
description: "EIM finite fixture."
sources: 
  - resource: "EXEC_ASSETS/netns/fixtures/eim.nft"
    id: "exec-asset-netns-fixtures-eim-nft"
    title: "EXEC_ASSETS/netns/fixtures/eim.nft"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/netns/fixtures/eim.nft"
x-asset-sha256: "392b90e8ff7e1a60105c8ed74b246d6ffbfa3fef86b38558adb47842e6014639"
x-content-sha256: "13c92d60b4fef0643fb0d70fed4a6885256a20780308af95624e879a2e6a1d79"
x-requires: [pages/fiveos/nat-qualification]
x-source-span: "1-18"
x-topic: "exec-assets"
---
## EXEC_ASSETS/netns/fixtures/eim.nft

EIM finite fixture.

- role: Reference
- governing concept: pages/fiveos/nat-qualification
- asset hash: `392b90e8ff7e1a60105c8ed74b246d6ffbfa3fef86b38558adb47842e6014639`
- source span: lines 1-18

```nft
# Endpoint-independent mapping fixture template. Substitute SRC and WAN_IP
# before loading inside the router namespace. The baseline return filtering
# remains conntrack/APDF-like; this fixture proves mapping, not general EIF.
define SRC = 192.168.83.10
define WAN_IP = 10.77.0.2
table ip fixture_nat {
  chain post {
    type nat hook postrouting priority 90; policy accept;
    oifname "vwl-b" ip saddr $SRC counter snat to $WAN_IP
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

[^exec-asset-netns-fixtures-eim-nft]

[^exec-asset-netns-fixtures-eim-nft]: EXEC_ASSETS/netns/fixtures/eim.nft — lines 1-18.
