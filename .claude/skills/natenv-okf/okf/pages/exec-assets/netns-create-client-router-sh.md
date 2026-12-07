---
type: "Procedure"
title: "EXEC_ASSETS/netns/create-client-router.sh"
description: "Create `ns-<id>`, veth pair, addresses, nftables, policy route; idempotent."
sources: 
  - resource: "EXEC_ASSETS/netns/create-client-router.sh"
    id: "exec-asset-netns-create-client-router-sh"
    title: "EXEC_ASSETS/netns/create-client-router.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/netns/create-client-router.sh"
x-asset-sha256: "da3ada4cb75e2b012e8bdc7ff812c7b98f0d4bc72e93a1b79c40d4361135dc2f"
x-content-sha256: "5b6393f566342f532abc541b32f127627a475afe7d8b3fd1e18bb3e7f20c75fd"
x-requires: [pages/fiveos/wan-vm-topology]
x-source-span: "1-153"
x-topic: "exec-assets"
---
## EXEC_ASSETS/netns/create-client-router.sh

Create `ns-<id>`, veth pair, addresses, nftables, policy route; idempotent.

- role: Procedure
- governing concept: pages/fiveos/wan-vm-topology
- asset hash: `da3ada4cb75e2b012e8bdc7ff812c7b98f0d4bc72e93a1b79c40d4361135dc2f`
- source span: lines 1-153

```bash
#!/usr/bin/env bash
# Create one client NAT router namespace pair.
#
# Single profile:  host -- vh/vn -- ns(client router) -- vwl/vwg -- wan
# Double profile:  host -- vh/vn -- ns(inner) -- vt/vtg -- cgd(outer) -- vwl/vwg -- wan
#
# The host namespace policy-routes the client source address into the router
# namespace. The router namespace performs conntrack and fixed-egress SNAT.
set -euo pipefail
usage() {
  cat >&2 <<'USAGE'
usage: create-client-router.sh --client a|b|c|d|e --source CIDR \
  --tunnel CIDR --wan-ip IPV4 --wan-peer IPV4 [--profile single|double] [--table N]
USAGE
  exit 2
}
client='' source='' tunnel='' wan_ip='' wan_peer='' profile=single table=''
while [[ $# -gt 0 ]]; do
  case "$1" in
    --client) client=${2:?}; shift 2 ;;
    --source) source=${2:?}; shift 2 ;;
    --tunnel) tunnel=${2:?}; shift 2 ;;
    --wan-ip) wan_ip=${2:?}; shift 2 ;;
    --wan-peer) wan_peer=${2:?}; shift 2 ;;
    --profile) profile=${2:?}; shift 2 ;;
    --table) table=${2:?}; shift 2 ;;
    *) usage ;;
  esac
done
[[ ${EUID} -eq 0 ]] || { echo 'root required' >&2; exit 2; }
[[ -n $client && -n $source && -n $tunnel && -n $wan_ip && -n $wan_peer ]] || usage
[[ $profile == single || $profile == double ]] || { echo 'profile must be single or double' >&2; exit 2; }
if [[ -z $table ]]; then
  case "$client" in
    a) table=101 ;; b) table=102 ;; c) table=103 ;; d) table=104 ;; e) table=105 ;;
    *) echo 'unknown client id' >&2; exit 2 ;;
  esac
fi
base=${tunnel%.*}
host_ip=${base}.254
router_ip=${base}.1
ns="ns-$client"
outer="cgd-$client"
host_if="vh-$client"
ns_if="vn-$client"
wan_if="vwl-$client"
wan_peer_if="vwg-$client"
transit_if="vt-$client"
transit_peer_if="vtg-$client"
script_dir=$(cd "$(dirname "$0")" && pwd)
destroy="$script_dir/destroy-client-router.sh"
policy="$script_dir/policy-routing.sh"
if ip netns list | awk '{print $1}' | grep -Fxq "$ns"; then
  echo "namespace already exists: $ns" >&2
  exit 3
fi
if ! ip netns list | awk '{print $1}' | grep -Fxq wan; then
  ip netns add wan
fi
ip netns exec wan ip link set lo up
cleanup() {
  "$destroy" --client "$client" --source "$source" --table "$table" >/dev/null 2>&1 || true
}
trap cleanup ERR
ip netns add "$ns"
ip link add "$host_if" type veth peer name "$ns_if"
ip link set "$ns_if" netns "$ns"
ip addr add "$host_ip/24" dev "$host_if"
ip link set "$host_if" up
ip netns exec "$ns" ip link set lo up
ip netns exec "$ns" ip addr add "$router_ip/24" dev "$ns_if"
ip netns exec "$ns" ip link set "$ns_if" up
ip netns exec "$ns" sysctl -w net.ipv4.ip_forward=1 >/dev/null
ip netns exec "$ns" sysctl -w net.ipv4.conf.all.rp_filter=0 >/dev/null
ip netns exec "$ns" sysctl -w net.ipv4.conf.default.rp_filter=0 >/dev/null
ip netns exec "$ns" ip route replace 192.168.83.0/24 via "$host_ip" dev "$ns_if"
if [[ $profile == single ]]; then
  ip netns exec "$ns" ip link add "$wan_if" type veth peer name "$wan_peer_if"
  ip netns exec "$ns" ip link set "$wan_peer_if" netns wan
  ip netns exec "$ns" ip addr add "$wan_ip/24" dev "$wan_if"
  ip netns exec "$ns" ip link set "$wan_if" up
  ip netns exec wan ip addr add "$wan_peer/24" dev "$wan_peer_if"
  ip netns exec wan ip link set "$wan_peer_if" up
  ip netns exec "$ns" ip route replace default via "$wan_peer"
  ip netns exec wan ip route replace "$wan_ip/32" dev "$wan_peer_if"
  ip netns exec "$ns" nft -f - <<EOF
table inet lab {
  chain forward {
    type filter hook forward priority 0; policy drop;
    ct state invalid counter drop
    ct state established,related counter accept
    iifname "$ns_if" oifname "$wan_if" ip saddr $source counter accept
  }
  chain post {
    type nat hook postrouting priority srcnat; policy accept;
    oifname "$wan_if" ip saddr $source counter snat to $wan_ip
  }
}
EOF
else
  ip netns add "$outer"
  ip netns exec "$outer" ip link set lo up
  ip netns exec "$outer" sysctl -w net.ipv4.ip_forward=1 >/dev/null
  ip netns exec "$outer" sysctl -w net.ipv4.conf.all.rp_filter=0 >/dev/null
  ip netns exec "$ns" ip link add "$transit_if" type veth peer name "$transit_peer_if"
  ip netns exec "$ns" ip link set "$transit_peer_if" netns "$outer"
  ip netns exec "$ns" ip addr add 10.77.11.2/24 dev "$transit_if"
  ip netns exec "$ns" ip link set "$transit_if" up
  ip netns exec "$outer" ip addr add 10.77.11.1/24 dev "$transit_peer_if"
  ip netns exec "$outer" ip link set "$transit_peer_if" up
  ip netns exec "$ns" ip route replace default via 10.77.11.1
  ip netns exec "$outer" ip link add "$wan_if" type veth peer name "$wan_peer_if"
  ip netns exec "$outer" ip link set "$wan_peer_if" netns wan
  ip netns exec "$outer" ip addr add "$wan_ip/24" dev "$wan_if"
  ip netns exec "$outer" ip link set "$wan_if" up
  ip netns exec wan ip addr add "$wan_peer/24" dev "$wan_peer_if"
  ip netns exec wan ip link set "$wan_peer_if" up
  ip netns exec wan ip route replace "$wan_ip/32" dev "$wan_peer_if"
  ip netns exec "$outer" ip route replace default via "$wan_peer"
  ip netns exec "$outer" ip route replace 10.77.11.0/24 dev "$transit_peer_if"
  ip netns exec "$ns" nft -f - <<EOF
table inet lab {
  chain forward {
    type filter hook forward priority 0; policy drop;
    ct state invalid counter drop
    ct state established,related counter accept
    iifname "$ns_if" oifname "$transit_if" ip saddr $source counter accept
  }
  chain post {
    type nat hook postrouting priority srcnat; policy accept;
    oifname "$transit_if" ip saddr $source counter snat to 10.77.11.2
  }
}
EOF
  ip netns exec "$outer" nft -f - <<EOF
table inet lab {
  chain forward {
    type filter hook forward priority 0; policy drop;
    ct state invalid counter drop
    ct state established,related counter accept
    iifname "$transit_peer_if" oifname "$wan_if" ip saddr 10.77.11.0/24 counter accept
  }
  chain post {
    type nat hook postrouting priority srcnat; policy accept;
    oifname "$wan_if" ip saddr 10.77.11.0/24 counter snat to $wan_ip
  }
}
EOF
fi
"$policy" add --source "$source" --table "$table" --dev "$host_if" --via "$router_ip"
trap - ERR
printf '{"client":"%s","profile":"%s","namespace":"%s","source":"%s","tunnel":"%s","wan_ip":"%s","table":%s}\n' \
  "$client" "$profile" "$ns" "$source" "$tunnel" "$wan_ip" "$table"
```

[^exec-asset-netns-create-client-router-sh]

[^exec-asset-netns-create-client-router-sh]: EXEC_ASSETS/netns/create-client-router.sh — lines 1-153.
