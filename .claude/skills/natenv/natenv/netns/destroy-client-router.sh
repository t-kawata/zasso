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
