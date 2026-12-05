---
type: "Reference"
title: "EXEC_ASSETS/wan-vm/autoinstall.yaml"
description: "Ubuntu Server autoinstall: hostname, user, SSH, OOB `192.168.83.20`, package set."
sources: 
  - resource: "EXEC_ASSETS/wan-vm/autoinstall.yaml"
    id: "exec-asset-wan-vm-autoinstall-yaml"
    title: "EXEC_ASSETS/wan-vm/autoinstall.yaml"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/wan-vm/autoinstall.yaml"
x-asset-sha256: "7bace4edfa55791443f2c47750cb1d701fb7fe1af3d7304b58efabf6667488cf"
x-content-sha256: "bc5411a642f308794b4e48c8403fa3b8b4bc672a18b55081c75718c9b5567dc1"
x-requires: [pages/fiveos/wan-vm-topology]
x-source-span: "1-43"
x-topic: "exec-assets"
---
## EXEC_ASSETS/wan-vm/autoinstall.yaml

Ubuntu Server autoinstall: hostname, user, SSH, OOB `192.168.83.20`, package set.

- role: Reference
- governing concept: pages/fiveos/wan-vm-topology
- asset hash: `7bace4edfa55791443f2c47750cb1d701fb7fe1af3d7304b58efabf6667488cf`
- source span: lines 1-43

```yaml
#cloud-config
# Ubuntu Server 26.04 autoinstall template for the NAT laboratory WAN VM.
# The provisioning tool replaces __NATENV_*__ placeholders. No secret is stored.
autoinstall:
  version: 1
  identity:
    hostname: natenv-wan
    username: natenv
    lock_passwd: true
  user-data:
    ssh_authorized_keys:
      - __NATENV_SSH_PUBLIC_KEY__
  locale: en_US.UTF-8
  keyboard:
    layout: us
  network:
    version: 2
    ethernets:
      __NATENV_OOB_IFACE__:
        dhcp4: false
        dhcp6: false
        addresses: [192.168.83.20/24]
        routes:
          - to: default
            via: 192.168.83.1
        nameservers:
          addresses: [1.1.1.1]
  packages:
    - openssh-server
    - nftables
    - conntrack
    - iproute2
    - tcpdump
    - tshark
    - python3
    - python3-pip
    - curl
    - ca-certificates
    - jq
    - rsync
  late-commands:
    - curtin in-target --target=/target -- systemctl enable ssh
    - curtin in-target --target=/target -- systemctl enable nftables
```

[^exec-asset-wan-vm-autoinstall-yaml]

[^exec-asset-wan-vm-autoinstall-yaml]: EXEC_ASSETS/wan-vm/autoinstall.yaml — lines 1-43.
