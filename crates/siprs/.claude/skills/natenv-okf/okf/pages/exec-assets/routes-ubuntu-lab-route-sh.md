---
type: "Procedure"
title: "EXEC_ASSETS/routes/ubuntu-lab-route.sh"
description: "Add/remove lab prefixes; container route."
sources: 
  - resource: "EXEC_ASSETS/routes/ubuntu-lab-route.sh"
    id: "exec-asset-routes-ubuntu-lab-route-sh"
    title: "EXEC_ASSETS/routes/ubuntu-lab-route.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/routes/ubuntu-lab-route.sh"
x-asset-sha256: "87aaa0dddd3b1caf20dded71478bc9ca3ebad49be44f1b4b18554e0f91c3d5c3"
x-content-sha256: "c57b734f9439f06958ff2c992539c072691a2ef038fda49866cbefff8c98c65f"
x-requires: [pages/fiveos/client-routes-and-aliases]
x-source-span: "1-21"
x-topic: "exec-assets"
---
## EXEC_ASSETS/routes/ubuntu-lab-route.sh

Add/remove lab prefixes; container route.

- role: Procedure
- governing concept: pages/fiveos/client-routes-and-aliases
- asset hash: `87aaa0dddd3b1caf20dded71478bc9ca3ebad49be44f1b4b18554e0f91c3d5c3`
- source span: lines 1-21

```bash
#!/usr/bin/env bash
# Add or remove laboratory prefixes on the Ubuntu ARM64 VM. OOB remains on
# 192.168.83.0/24. The container route is handled by container-lab-route.sh.
set -euo pipefail
action=${1:-add}
gateway=${NATENV_GATEWAY:-192.168.83.20}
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
  *) echo 'usage: ubuntu-lab-route.sh add|remove' >&2; exit 2 ;;
esac
ip -4 route | grep -E '^(10\.77|10\.78|10\.79)' || true
```

[^exec-asset-routes-ubuntu-lab-route-sh]

[^exec-asset-routes-ubuntu-lab-route-sh]: EXEC_ASSETS/routes/ubuntu-lab-route.sh — lines 1-21.
