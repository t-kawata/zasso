---
type: "Procedure"
title: "EXEC_ASSETS/wan-vm/bootstrap.sh"
description: "Install `nftables`, `conntrack`, `iproute2`, `tcpdump`, `tshark`, `python3`; optional Docker for services."
sources: 
  - resource: "EXEC_ASSETS/wan-vm/bootstrap.sh"
    id: "exec-asset-wan-vm-bootstrap-sh"
    title: "EXEC_ASSETS/wan-vm/bootstrap.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/wan-vm/bootstrap.sh"
x-asset-sha256: "7ba53c1998e147585b675244b3e6842a8cc7c9cd3c92aa838ee1aec8dd48bbb9"
x-content-sha256: "5604338df00ea9dcae0c054e7602a69fa8c7b8051afda4f952005ea48e5f3438"
x-requires: [pages/fiveos/wan-vm-topology]
x-source-span: "1-42"
x-topic: "exec-assets"
---
## EXEC_ASSETS/wan-vm/bootstrap.sh

Install `nftables`, `conntrack`, `iproute2`, `tcpdump`, `tshark`, `python3`; optional Docker for services.

- role: Procedure
- governing concept: pages/fiveos/wan-vm-topology
- asset hash: `7ba53c1998e147585b675244b3e6842a8cc7c9cd3c92aa838ee1aec8dd48bbb9`
- source span: lines 1-42

```bash
#!/usr/bin/env bash
# Prepare the Ubuntu Server WAN VM. It installs the lab facilities and enables
# forwarding; it does not create client namespaces or service processes.
set -euo pipefail
[[ ${EUID} -eq 0 ]] || { echo 'root required' >&2; exit 2; }
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends \
  nftables conntrack iproute2 tcpdump tshark python3 python3-pip \
  curl ca-certificates jq rsync
if [[ ${NATENV_WITH_SERVICES:-0} == 1 ]]; then
  apt-get install -y --no-install-recommends asterisk coturn
fi
install -d -m 0755 /var/lib/natenv /etc/natenv
cat >/etc/sysctl.d/90-natenv.conf <<'SYSCTL'
net.ipv4.ip_forward=1
net.ipv4.conf.all.rp_filter=0
net.ipv4.conf.default.rp_filter=0
SYSCTL
sysctl --system >/dev/null
if ! ip netns list | awk '{print $1}' | grep -Fxq wan; then
  ip netns add wan
fi
ip netns exec wan ip link set lo up
python3 - <<'PYBOOT'
import json, platform, subprocess
def value(cmd):
    try:
        return subprocess.check_output(cmd, text=True).strip()
    except Exception:
        return 'missing'
record = {
    'kernel': platform.release(),
    'machine': platform.machine(),
    'nft': value(['nft', '--version']),
    'conntrack': value(['conntrack', '--version']),
    'tcpdump': value(['tcpdump', '--version']),
    'tshark': value(['tshark', '--version']),
}
open('/var/lib/natenv/bootstrap.json', 'w').write(json.dumps(record, indent=2) + '\n')
PYBOOT
echo 'natenv WAN VM bootstrap complete'
```

[^exec-asset-wan-vm-bootstrap-sh]

[^exec-asset-wan-vm-bootstrap-sh]: EXEC_ASSETS/wan-vm/bootstrap.sh — lines 1-42.
