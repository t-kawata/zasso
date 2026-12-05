---
type: "Procedure"
title: "EXEC_ASSETS/netns/destroy-client-router.sh"
description: "Remove namespace, veth, rules, routes; idempotent."
sources: 
  - resource: "EXEC_ASSETS/netns/destroy-client-router.sh"
    id: "exec-asset-netns-destroy-client-router-sh"
    title: "EXEC_ASSETS/netns/destroy-client-router.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/netns/destroy-client-router.sh"
x-asset-sha256: "e04e0146561429159a885b4cfb26afcecbb8089dc4b64612ea7b560bc2ca8428"
x-content-sha256: "41d583b1ce37f1ebfe3d3a4501c4b0689971c7d9a22e957b6698e3cfc77ecb6f"
x-requires: [pages/fiveos/wan-vm-topology]
x-source-span: "1-26"
x-topic: "exec-assets"
---
## EXEC_ASSETS/netns/destroy-client-router.sh

Remove namespace, veth, rules, routes; idempotent.

- role: Procedure
- governing concept: pages/fiveos/wan-vm-topology
- asset hash: `e04e0146561429159a885b4cfb26afcecbb8089dc4b64612ea7b560bc2ca8428`
- source span: lines 1-26

```bash
#!/usr/bin/env bash
# Remove one client router namespace, veths, nftables table, and host policy route.
set -euo pipefail
client='' source='' table=''
while [[ $# -gt 0 ]]; do
  case "$1" in
    --client) client=${2:?}; shift 2 ;;
    --source) source=${2:?}; shift 2 ;;
    --table) table=${2:?}; shift 2 ;;
    *) echo 'usage: destroy-client-router.sh --client ID --source CIDR --table N' >&2; exit 2 ;;
  esac
done
[[ ${EUID} -eq 0 ]] || { echo 'root required' >&2; exit 2; }
if [[ -z $table ]]; then
  case "$client" in
    a) table=101 ;; b) table=102 ;; c) table=103 ;; d) table=104 ;; e) table=105 ;;
    *) echo 'unknown client id' >&2; exit 2 ;;
  esac
fi
script_dir=$(cd "$(dirname "$0")" && pwd)
"$script_dir/policy-routing.sh" remove --source "$source" --table "$table" >/dev/null 2>&1 || true
ip link del "vh-$client" 2>/dev/null || true
ip netns del "ns-$client" 2>/dev/null || true
ip netns del "cgd-$client" 2>/dev/null || true
ip netns exec wan ip link del "vwg-$client" 2>/dev/null || true
printf '{"client":"%s","removed":true}\n' "$client"
```

[^exec-asset-netns-destroy-client-router-sh]

[^exec-asset-netns-destroy-client-router-sh]: EXEC_ASSETS/netns/destroy-client-router.sh — lines 1-26.
