#!/bin/bash
# Ubuntu ARM64 guest and Ubuntu AMD64 container operations.

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi
if ! command -v ssh_run >/dev/null 2>&1; then
  . "$(dirname "${BASH_SOURCE[0]}")/sshcfg.sh"
fi
if ! command -v retry_with_backoff >/dev/null 2>&1; then
  . "$(dirname "${BASH_SOURCE[0]}")/timeout.sh"
fi
if ! command -v fusion_vmcli >/dev/null 2>&1; then
  . "$(dirname "${BASH_SOURCE[0]}")/fusion.sh"
fi

ubuntu_wait_ssh() {
  alias_name=$1
  attempts=${2:-30}
  retry_with_backoff "$attempts" ssh_test "$alias_name"
}

ubuntu_dpkg_arch() {
  alias_name=$1
  ssh_run "$alias_name" "dpkg --print-architecture" 2>/dev/null | tr -d '\r'
}

ubuntu_kernel_arch() {
  alias_name=$1
  ssh_run "$alias_name" "uname -m" 2>/dev/null | tr -d '\r'
}

ubuntu_sudo_ok() {
  alias_name=$1
  ssh_run "$alias_name" "sudo -n true" >/dev/null 2>&1
}

ubuntu_locale_ok() {
  alias_name=$1
  ssh_run "$alias_name" "locale | grep -q 'ja_JP.UTF-8'" >/dev/null 2>&1
}

ubuntu_bootstrap_run() {
  alias_name=$1
  script=$2
  remote="/home/fiveos/.fiveos-ubuntu-bootstrap.sh"
  scp -q -o BatchMode=yes "$script" "$alias_name:$remote" >/dev/null 2>&1 || return 1
  ssh_run "$alias_name" "bash $remote" >/dev/null
}

ubuntu_static_ip_apply() {
  alias_name=$1
  address=$2
  prefix=$3
  host_ip=$4
  {
    printf 'set -eu\n'
    printf 'address=%s\n' "$(quote_sh "$address")"
    printf 'prefix=%s\n' "$(quote_sh "$prefix")"
    printf 'host_ip=%s\n' "$(quote_sh "$host_ip")"
    cat <<'SCRIPT'
host_prefix=$(printf '%s' "$host_ip" | awk -F. '{print $1"."$2"."$3}')
iface=$(ip -4 -o addr show | awk -v p="$host_prefix." '$4 ~ "^"p {print $2; exit}')
[ -n "$iface" ] || { echo "no host-only interface found" >&2; exit 1; }
sudo tee /etc/netplan/90-fiveos.yaml >/dev/null <<EOF
network:
  version: 2
  ethernets:
    $iface:
      dhcp4: false
      addresses: [$address/$prefix]
EOF
sudo chmod 600 /etc/netplan/90-fiveos.yaml
sudo netplan apply
SCRIPT
  } | ssh_run_script "$alias_name" bash
}

# Creates a Fusion ARM64 Ubuntu VM with EFI, 4 vCPU, 10 GiB RAM, an 80 GiB
# disk, two CD-ROM drives (installer + CIDATA seed), and NAT networking.
# Returns the .vmx path on stdout. The VM is not started here.
ubuntu_vm_create() {
  home=$1
  vm_dir=$2
  name=$3
  iso=$4
  seed=$5
  mkdir -p "$vm_dir" || return 5
  vmcli=$(fusion_vmcli)
  [ -x "$vmcli" ] || return 5
  output=$("$vmcli" VM Create -n "$name" -d "$vm_dir" -c arm-ubuntu-64 2>&1) || return 5
  vmx=$(printf '%s\n' "$output" | sed -n 's/.*filepath:[[:space:]]*//p' | head -1)
  [ -n "$vmx" ] || vmx="$vm_dir/$name.vmx"
  [ -f "$vmx" ] || return 5
  vmdk="$vm_dir/$name.vmdk"
  if [ -f "$vmdk" ]; then
    "$(fusion_vdisk_manager)" -x 80GB "$vmdk" >/dev/null 2>&1 || true
  fi
  python3 - "$vmx" "$vmdk" "$iso" "$seed" "$name" <<'PY' || return 5
import os, sys
vmx, vmdk, iso, seed, name = sys.argv[1:6]
desired = {
    "displayName": name,
    "memsize": "10240",
    "numvcpus": "4",
    "firmware": "efi",
    "disk.EnableUUID": "TRUE",
    "nvme0.present": "TRUE",
    "nvme0:0.present": "TRUE",
    "nvme0:0.fileName": os.path.basename(vmdk),
    "sata0.present": "TRUE",
    "sata0:0.present": "TRUE",
    "sata0:0.fileName": iso,
    "sata0:0.deviceType": "cdrom-image",
    "sata0:0.startConnected": "TRUE",
    "sata0:1.present": "TRUE",
    "sata0:1.fileName": seed,
    "sata0:1.deviceType": "cdrom-image",
    "sata0:1.startConnected": "TRUE",
    "ethernet0.present": "TRUE",
    "ethernet0.connectionType": "nat",
    "ethernet0.virtualDev": "vmxnet3",
    "ethernet0.addressType": "generated",
    "tools.syncTime": "TRUE",
}
drop = {"memory.maxsize", "numvcpus", "memsize", "firmware"}
seen = set()
out = []
for line in open(vmx, encoding="utf-8"):
    stripped = line.strip()
    if "=" in stripped:
        key = stripped.split("=", 1)[0].strip()
        if key in desired or key in drop:
            continue
    out.append(line.rstrip("\n"))
for key, value in desired.items():
    out.append('%s = "%s"' % (key, value))
open(vmx, "w", encoding="utf-8").write("\n".join(out) + "\n")
PY
  printf '%s' "$vmx"
  return 0
}

ubuntu_container_setup() {
  alias_name=$1
  public_key=$2
  ssh_run "$alias_name" "printf '%s\\n' $(quote_sh "$public_key") > /opt/fiveos/container-key.pub" >/dev/null 2>&1
}
