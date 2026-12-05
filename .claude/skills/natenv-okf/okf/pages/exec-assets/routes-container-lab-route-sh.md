---
type: "Procedure"
title: "EXEC_ASSETS/routes/container-lab-route.sh"
description: "Container route to `.20`; Ubuntu forwarding enabled; no Docker masquerade for lab prefixes."
sources: 
  - resource: "EXEC_ASSETS/routes/container-lab-route.sh"
    id: "exec-asset-routes-container-lab-route-sh"
    title: "EXEC_ASSETS/routes/container-lab-route.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/routes/container-lab-route.sh"
x-asset-sha256: "a6189afd8f03444d98ab794d6c8c49bd6b898912d9365e0faac1e8f2befbed7f"
x-content-sha256: "5c094dde22dabb2565dde1b531916f7f030b3be3d1e830f4d3943cc96b29936e"
x-requires: [pages/fiveos/client-routes-and-aliases]
x-source-span: "1-22"
x-topic: "exec-assets"
---
## EXEC_ASSETS/routes/container-lab-route.sh

Container route to `.20`; Ubuntu forwarding enabled; no Docker masquerade for lab prefixes.

- role: Procedure
- governing concept: pages/fiveos/client-routes-and-aliases
- asset hash: `a6189afd8f03444d98ab794d6c8c49bd6b898912d9365e0faac1e8f2befbed7f`
- source span: lines 1-22

```bash
#!/usr/bin/env bash
# Add or remove laboratory prefixes inside the Ubuntu AMD64 container.
# The Ubuntu VM must forward and must not masquerade 10.0.0.0/8.
set -euo pipefail
action=${1:-add}
gateway=${NATENV_GATEWAY:-$(ip -4 route | awk '/default/{print $3; exit}')}
[[ -n $gateway ]] || { echo 'no default gateway; set NATENV_GATEWAY' >&2; exit 2; }
run() { if [[ ${EUID} -eq 0 ]]; then "$@"; else sudo -n "$@"; fi; }
case "$action" in
  add)
    run ip route replace 10.77.0.0/16 via "$gateway"
    run ip route replace 10.78.0.0/16 via "$gateway"
    run ip route replace 10.79.0.0/24 via "$gateway"
    ;;
  remove)
    run ip route del 10.77.0.0/16 via "$gateway" 2>/dev/null || true
    run ip route del 10.78.0.0/16 via "$gateway" 2>/dev/null || true
    run ip route del 10.79.0.0/24 via "$gateway" 2>/dev/null || true
    ;;
  *) echo 'usage: container-lab-route.sh add|remove' >&2; exit 2 ;;
esac
ip -4 route | grep -E '^(10\.77|10\.78|10\.79)' || true
```

[^exec-asset-routes-container-lab-route-sh]

[^exec-asset-routes-container-lab-route-sh]: EXEC_ASSETS/routes/container-lab-route.sh — lines 1-22.
