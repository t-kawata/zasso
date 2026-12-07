#!/usr/bin/env bash
# Add or remove the host policy route that sends one client source into its
# router namespace. Tables are deterministic per client id.
set -euo pipefail
usage() { echo 'usage: policy-routing.sh add|remove --source CIDR --table N --dev IFACE [--via IPV4]' >&2; exit 2; }
action=${1:-}; shift || true
[[ $action == add || $action == remove ]] || usage
source='' table='' dev='' via=''
while [[ $# -gt 0 ]]; do
  case "$1" in
    --source) source=${2:?}; shift 2 ;;
    --table) table=${2:?}; shift 2 ;;
    --dev) dev=${2:?}; shift 2 ;;
    --via) via=${2:?}; shift 2 ;;
    *) usage ;;
  esac
done
[[ -n $source && -n $table ]] || usage
[[ ${EUID} -eq 0 ]] || { echo 'root required' >&2; exit 2; }
if [[ $action == add ]]; then
  [[ -n $dev ]] || usage
  ip rule add from "$source" lookup "$table" 2>/dev/null || true
  ip route replace 10.77.0.0/16 ${via:+via "$via"} dev "$dev" table "$table"
  ip route replace 10.78.0.0/16 ${via:+via "$via"} dev "$dev" table "$table"
  ip route replace 10.79.0.0/24 ${via:+via "$via"} dev "$dev" table "$table"
else
  ip rule del from "$source" lookup "$table" 2>/dev/null || true
  ip route flush table "$table" 2>/dev/null || true
fi
printf '{"action":"%s","source":"%s","table":%s}\n' "$action" "$source" "$table"
