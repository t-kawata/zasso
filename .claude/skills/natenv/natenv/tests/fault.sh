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
