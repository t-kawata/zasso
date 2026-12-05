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
