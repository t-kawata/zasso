---
type: "Procedure"
title: "EXEC_ASSETS/routes/macos-lab-route.sh"
description: "Add/remove lab prefixes via `.20`."
sources: 
  - resource: "EXEC_ASSETS/routes/macos-lab-route.sh"
    id: "exec-asset-routes-macos-lab-route-sh"
    title: "EXEC_ASSETS/routes/macos-lab-route.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/routes/macos-lab-route.sh"
x-asset-sha256: "477723b96b9746e36ce67397c9df11291d96fec83456505c0b1bcfd9b9f4d13d"
x-content-sha256: "c9df858a05cbdd1a33c4931c48c140940ab3025495f68660d5f8993f09aaafcd"
x-requires: [pages/fiveos/client-routes-and-aliases]
x-source-span: "1-22"
x-topic: "exec-assets"
---
## EXEC_ASSETS/routes/macos-lab-route.sh

Add/remove lab prefixes via `.20`.

- role: Procedure
- governing concept: pages/fiveos/client-routes-and-aliases
- asset hash: `477723b96b9746e36ce67397c9df11291d96fec83456505c0b1bcfd9b9f4d13d`
- source span: lines 1-22

```bash
#!/usr/bin/env bash
# Add or remove the laboratory prefixes on the macOS host. Routes are
# non-persistent; OOB remains on 192.168.83.0/24.
set -euo pipefail
action=${1:-add}
gateway=${NATENV_GATEWAY:-192.168.83.20}
case "$action" in
  add)
    for prefix in 10.77.0.0/16 10.78.0.0/16 10.79.0.0/24; do
      if ! netstat -rn -f inet | awk '{print $1}' | grep -Fxq "$prefix"; then
        sudo route -n add -net "$prefix" "$gateway"
      fi
    done
    ;;
  remove)
    for prefix in 10.77.0.0/16 10.78.0.0/16 10.79.0.0/24; do
      sudo route -n delete -net "$prefix" "$gateway" 2>/dev/null || true
    done
    ;;
  *) echo 'usage: macos-lab-route.sh add|remove' >&2; exit 2 ;;
esac
netstat -rn -f inet | grep -E '^(10\.77|10\.78|10\.79)' || true
```

[^exec-asset-routes-macos-lab-route-sh]

[^exec-asset-routes-macos-lab-route-sh]: EXEC_ASSETS/routes/macos-lab-route.sh — lines 1-22.
