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
