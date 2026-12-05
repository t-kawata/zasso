---
type: "Procedure"
title: "EXEC_ASSETS/tests/fault.sh"
description: "Cut/UDP-block/restore/impair."
sources: 
  - resource: "EXEC_ASSETS/tests/fault.sh"
    id: "exec-asset-tests-fault-sh"
    title: "EXEC_ASSETS/tests/fault.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/tests/fault.sh"
x-asset-sha256: "b44129ce39f1fa9e95a1418210a0bf4b9880391a8acfb0ce089dd31fb57e2293"
x-content-sha256: "59d6f242145db9ce555df3774f83470f7885da89e96b840879c5a3a380684b8d"
x-requires: [pages/fiveos/cross-os-acceptance]
x-source-span: "1-31"
x-topic: "exec-assets"
---
## EXEC_ASSETS/tests/fault.sh

Cut/UDP-block/restore/impair.

- role: Procedure
- governing concept: pages/fiveos/cross-os-acceptance
- asset hash: `b44129ce39f1fa9e95a1418210a0bf4b9880391a8acfb0ce089dd31fb57e2293`
- source span: lines 1-31

```bash
#!/usr/bin/env bash
# Apply or clear a selective forward fault inside one router namespace.
set -euo pipefail
usage() { echo 'usage: fault.sh --namespace NS cut|udp-block|normal|reset' >&2; exit 2; }
ns='' action=''
while [[ $# -gt 0 ]]; do
  case "$1" in
    --namespace) ns=${2:?}; shift 2 ;;
    cut|udp-block|normal|reset) action=$1; shift ;;
    *) usage ;;
  esac
done
[[ -n $ns && -n $action ]] || usage
[[ ${EUID} -eq 0 ]] || { echo 'root required' >&2; exit 2; }
case "$action" in
  normal) ip netns exec "$ns" nft delete table inet fault 2>/dev/null || true ;;
  reset) ip netns exec "$ns" conntrack -F 2>/dev/null || true ;;
  cut|udp-block)
    ip netns exec "$ns" nft delete table inet fault 2>/dev/null || true
    if [[ $action == cut ]]; then rule='counter drop'; else rule='meta l4proto udp counter drop'; fi
    ip netns exec "$ns" nft -f - <<FAULT
table inet fault {
  chain forward {
    type filter hook forward priority -50; policy accept;
    $rule
  }
}
FAULT
    ;;
esac
printf '{"namespace":"%s","action":"%s"}\n' "$ns" "$action"
```

[^exec-asset-tests-fault-sh]

[^exec-asset-tests-fault-sh]: EXEC_ASSETS/tests/fault.sh — lines 1-31.
