#!/usr/bin/env bash
# Apply or reset a finite NAT qualification fixture inside one router namespace.
set -euo pipefail
usage() { echo 'usage: nat-qualification.sh --namespace NS --fixture FILE --source CIDR --wan-ip IPV4 apply|reset' >&2; exit 2; }
ns='' fixture='' source='' wan_ip='' action=''
while [[ $# -gt 0 ]]; do
  case "$1" in
    --namespace) ns=${2:?}; shift 2 ;;
    --fixture) fixture=${2:?}; shift 2 ;;
    --source) source=${2:?}; shift 2 ;;
    --wan-ip) wan_ip=${2:?}; shift 2 ;;
    apply|reset) action=$1; shift ;;
    *) usage ;;
  esac
done
[[ -n $ns && -n $action ]] || usage
[[ ${EUID} -eq 0 ]] || { echo 'root required' >&2; exit 2; }
if [[ $action == reset ]]; then
  ip netns exec "$ns" nft delete table ip fixture_nat 2>/dev/null || true
  ip netns exec "$ns" nft delete table inet fixture_allow 2>/dev/null || true
  ip netns exec "$ns" conntrack -F 2>/dev/null || true
  printf '{"namespace":"%s","action":"reset"}\n' "$ns"
  exit 0
fi
[[ -n $fixture && -n $source && -n $wan_ip ]] || usage
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
sed -e "s/define SRC = .*/define SRC = $source/" \
    -e "s/define WAN_IP = .*/define WAN_IP = $wan_ip/" \
    "$fixture" >"$tmp"
ip netns exec "$ns" nft -f "$tmp"
printf '{"namespace":"%s","action":"apply","fixture":"%s","source":"%s","wan_ip":"%s"}\n' \
  "$ns" "$fixture" "$source" "$wan_ip"
