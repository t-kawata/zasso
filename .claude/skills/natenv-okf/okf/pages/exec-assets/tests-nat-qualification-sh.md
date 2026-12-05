---
type: "Procedure"
title: "EXEC_ASSETS/tests/nat-qualification.sh"
description: "Mapping/filtering/lifetime/port/hairpin."
sources: 
  - resource: "EXEC_ASSETS/tests/nat-qualification.sh"
    id: "exec-asset-tests-nat-qualification-sh"
    title: "EXEC_ASSETS/tests/nat-qualification.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/tests/nat-qualification.sh"
x-asset-sha256: "2159a4dfa804320f3c1ec67bf309b15f714334a8e69322746dd73e9cf558ac78"
x-content-sha256: "e077c66194ef0fdedf521bfc7cffe43c40f1ce1daee67a56cbce9c93fe51c904"
x-requires: [pages/fiveos/nat-qualification]
x-source-span: "1-33"
x-topic: "exec-assets"
---
## EXEC_ASSETS/tests/nat-qualification.sh

Mapping/filtering/lifetime/port/hairpin.

- role: Procedure
- governing concept: pages/fiveos/nat-qualification
- asset hash: `2159a4dfa804320f3c1ec67bf309b15f714334a8e69322746dd73e9cf558ac78`
- source span: lines 1-33

```bash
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
```

[^exec-asset-tests-nat-qualification-sh]

[^exec-asset-tests-nat-qualification-sh]: EXEC_ASSETS/tests/nat-qualification.sh — lines 1-33.
