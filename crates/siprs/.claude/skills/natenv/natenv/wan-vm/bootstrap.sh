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
