---
type: "Procedure"
title: "EXEC_ASSETS/netns/policy-routing.sh"
description: "`ip rule`/table per source; source-to-NAT mapping."
sources: 
  - resource: "EXEC_ASSETS/netns/policy-routing.sh"
    id: "exec-asset-netns-policy-routing-sh"
    title: "EXEC_ASSETS/netns/policy-routing.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/netns/policy-routing.sh"
x-asset-sha256: "a2bbc7e81305c32be528ffdb8f7cfcfc88ba788b3c860f11f5cbec6b18e8ce1c"
x-content-sha256: "de471fe2c1780ca23c298a6d3606eeb5f2cc06d85d9d2d78d8f215954e02d2a3"
x-requires: [pages/fiveos/wan-vm-topology]
x-source-span: "1-29"
x-topic: "exec-assets"
---
## EXEC_ASSETS/netns/policy-routing.sh

`ip rule`/table per source; source-to-NAT mapping.

- role: Procedure
- governing concept: pages/fiveos/wan-vm-topology
- asset hash: `a2bbc7e81305c32be528ffdb8f7cfcfc88ba788b3c860f11f5cbec6b18e8ce1c`
- source span: lines 1-29

```bash
#!/usr/bin/env bash
# Add or remove the host policy route that sends one client source into its
# router namespace. Tables are deterministic per client id.
set -euo pipefail
usage() { echo 'usage: policy-routing.sh add|remove --source CIDR --table N --dev IFACE' >&2; exit 2; }
action=${1:-}; shift || true
[[ $action == add || $action == remove ]] || usage
source='' table='' dev=''
while [[ $# -gt 0 ]]; do
  case "$1" in
    --source) source=${2:?}; shift 2 ;;
    --table) table=${2:?}; shift 2 ;;
    --dev) dev=${2:?}; shift 2 ;;
    *) usage ;;
  esac
done
[[ -n $source && -n $table ]] || usage
[[ ${EUID} -eq 0 ]] || { echo 'root required' >&2; exit 2; }
if [[ $action == add ]]; then
  [[ -n $dev ]] || usage
  ip rule add from "$source" lookup "$table" 2>/dev/null || true
  ip route replace 10.77.0.0/16 dev "$dev" table "$table"
  ip route replace 10.78.0.0/16 dev "$dev" table "$table"
  ip route replace 10.79.0.0/24 dev "$dev" table "$table"
else
  ip rule del from "$source" lookup "$table" 2>/dev/null || true
  ip route flush table "$table" 2>/dev/null || true
fi
printf '{"action":"%s","source":"%s","table":%s}\n' "$action" "$source" "$table"
```

[^exec-asset-netns-policy-routing-sh]

[^exec-asset-netns-policy-routing-sh]: EXEC_ASSETS/netns/policy-routing.sh — lines 1-29.
