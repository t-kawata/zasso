---
type: "Procedure"
title: "EXEC_ASSETS/scripts/policy.sh"
description: "Router fault policy: normal, cut, udp-block, or reset."
sources: 
  - resource: "EXEC_ASSETS/scripts/policy.sh"
    id: "exec-asset-scripts-policy-sh"
    title: "EXEC_ASSETS/scripts/policy.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-11-17"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/scripts/policy.sh"
x-asset-sha256: "4ae4b57c2aa3a6286ba317ee5058d2e5ba40db98a5e67d9086c13c55ef460b9d"
x-content-sha256: "21fe0f86741cd29628128644a4c94ca8082024dacc7c0ad7186d69057fd8df4b"
x-requires: [pages/pre-okf-original/15-minimum-path-acceptance]
x-source-span: "1-25"
x-topic: "exec-assets"
---
## EXEC_ASSETS/scripts/policy.sh

Router fault policy: normal, cut, udp-block, or reset.

- role: Procedure
- governing concept: pages/pre-okf-original/15-minimum-path-acceptance
- asset hash: `4ae4b57c2aa3a6286ba317ee5058d2e5ba40db98a5e67d9086c13c55ef460b9d`
- source span: lines 1-25

```bash
#!/bin/sh
# Apply or clear the selective fault table. Multi-line nft syntax is required
# for nftables 1.0.9 on Ubuntu 24.04/26.04.
set -eu
case "${1:-}" in
  normal) nft delete table inet fault 2>/dev/null || : ;;
  cut|udp-block)
    nft delete table inet fault 2>/dev/null || :
    if [ "$1" = cut ]; then
      rule='counter drop'
    else
      rule='meta l4proto udp counter drop'
    fi
    nft -f - <<EOF
table inet fault {
  chain forward {
    type filter hook forward priority -50; policy accept;
    $rule
  }
}
EOF
    ;;
  reset) conntrack -F ;;
  *) echo 'normal|cut|udp-block|reset' >&2; exit 2 ;;
esac
```

[^exec-asset-scripts-policy-sh]

[^exec-asset-scripts-policy-sh]: EXEC_ASSETS/scripts/policy.sh — lines 1-25.
