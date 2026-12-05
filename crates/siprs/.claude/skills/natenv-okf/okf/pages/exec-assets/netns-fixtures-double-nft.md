---
type: "Reference"
title: "EXEC_ASSETS/netns/fixtures/double.nft"
description: "Double-NAT chain."
sources: 
  - resource: "EXEC_ASSETS/netns/fixtures/double.nft"
    id: "exec-asset-netns-fixtures-double-nft"
    title: "EXEC_ASSETS/netns/fixtures/double.nft"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/netns/fixtures/double.nft"
x-asset-sha256: "6bea1a90d61e9177983d798349515492eb2b02497da369755cdcc1b76bcda8d7"
x-content-sha256: "0494a1b4d8b3109738dba108b14695d21c6de86031a04d193ca44808b584d637"
x-requires: [pages/fiveos/nat-qualification]
x-source-span: "1-18"
x-topic: "exec-assets"
---
## EXEC_ASSETS/netns/fixtures/double.nft

Double-NAT chain.

- role: Reference
- governing concept: pages/fiveos/nat-qualification
- asset hash: `6bea1a90d61e9177983d798349515492eb2b02497da369755cdcc1b76bcda8d7`
- source span: lines 1-18

```nft
# Double-NAT reference template. The inner router translates to 10.77.11.2;
# the outer cgd namespace translates 10.77.11.0/24 to the WAN address.
define SRC = 192.168.83.10
define INNER_IF = vt-d
define OUTER_IF = vwl-d
define OUTER_WAN_IP = 10.77.0.4
table inet lab {
  chain forward {
    type filter hook forward priority 0; policy drop;
    ct state invalid counter drop
    ct state established,related counter accept
    iifname "vn-d" oifname $INNER_IF ip saddr $SRC counter accept
  }
  chain post {
    type nat hook postrouting priority srcnat; policy accept;
    oifname $INNER_IF ip saddr $SRC counter snat to 10.77.11.2
  }
}
```

[^exec-asset-netns-fixtures-double-nft]

[^exec-asset-netns-fixtures-double-nft]: EXEC_ASSETS/netns/fixtures/double.nft — lines 1-18.
