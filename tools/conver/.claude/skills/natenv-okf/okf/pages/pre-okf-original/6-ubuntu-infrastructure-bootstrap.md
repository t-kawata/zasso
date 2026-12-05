---
type: "Page"
title: "6. Ubuntu infrastructure bootstrap"
description: "Distributed bootstrap provisions the Ubuntu Server WAN VM from the EXEC_ASSETS/wan-vm assets."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-8"
    title: "6. Ubuntu infrastructure bootstrap"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-6-ubuntu-infrastructure-bootstrap"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "e2a6046cb51e8d214e844403740f30b2df64605918bab2a20d593c3c9845b843"
x-requires: [pages/pre-okf-original/5-control-plane-and-agent-execution]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "124-160"
x-topic: "pre-okf-original"
---
## 6. Ubuntu infrastructure bootstrap

### Distributed FiveOS mode (primary)

Distributed bootstrap provisions the Ubuntu Server WAN VM from the EXEC_ASSETS/wan-vm assets.

- EXEC_ASSETS/wan-vm/autoinstall.yaml creates the Ubuntu Server guest with hostname, user, SSH, and OOB 192.168.83.20.
- EXEC_ASSETS/wan-vm/netplan.yaml sets the OOB NIC and static address with no default route to lab prefixes.
- EXEC_ASSETS/wan-vm/bootstrap.sh installs nftables, conntrack, iproute2, tcpdump, tshark, python3, and optional service packages.
- Optional Docker on the WAN VM runs auxiliary containers only; lab WAN services run natively in the wan namespace.
- Verify with nft, conntrack, tcpdump, and python3 before starting the lab.
- Ubuntu ARM64 clients install their native build dependencies; the AMD64 container is a container target, not a substitute for native validation.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

Run inside Ubuntu host/VM:
```sh
cd ~/wan-lab
bash bootstrap/ubuntu.sh
```
Installs Docker official repository when Docker absent, Compose plugin, WireGuard tools, Python, SSH; checks kernel modules wireguard/nf_conntrack/sch_netem and interface creation. Existing incompatible Docker installation is not forcibly removed: inspect `docker version`, `docker compose version`, package ownership. Rootless Docker is not reference target. No `--privileged` workaround for missing host/backend kernel features.

Subsequent infrastructure commands require Docker-authorized user. Use an approved root shell or explicit sudo consistently. Docker group grants administrator-equivalent control; not automatically assigned. Root-created private files remain 0600; transfer through privileged OOB, never chmod world-readable.

Kernel checks:
```sh
uname -a
ip -br addr
sudo modprobe wireguard
sudo modprobe nf_conntrack
sudo modprobe sch_netem
sudo ip link add wg-check type wireguard
sudo ip link del wg-check
sudo docker version
sudo docker compose version
```
Missing module may be built-in; interface/runtime check is decisive. Missing module availability in Docker Desktop backend cannot be fixed merely by installing tools in containers.

Ubuntu transport static example; actual NIC name from `ip -br link`:
```yaml
network:
  version: 2
  ethernets:
    eth0:
      dhcp4: false
      dhcp6: false
      addresses: [192.168.240.2/24]
```
Dedicated transport only; no default gateway needed for offline Hyper-V lab. Keep separate Internet preparation NIC until images/dependencies cached, then detach/restrict. Avoid competing cloud-init/netplan owners. Validate `netplan generate`; apply through console/OOB or `netplan try`, not blind SSH self-disconnection. On Tart DHCP use actual NIC with `dhcp4: true`, `dhcp-identifier: mac` if `tart ip` cannot resolve DUID-based leases.

[^pre-okf-original-8]

[^pre-okf-original-8]: 6. Ubuntu infrastructure bootstrap — sources/pre-okf-original.md, lines 124-160.
