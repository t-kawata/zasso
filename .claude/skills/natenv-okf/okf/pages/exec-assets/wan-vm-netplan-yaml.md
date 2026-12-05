---
type: "Reference"
title: "EXEC_ASSETS/wan-vm/netplan.yaml"
description: "OOB NIC and static address; no default route to lab prefixes."
sources: 
  - resource: "EXEC_ASSETS/wan-vm/netplan.yaml"
    id: "exec-asset-wan-vm-netplan-yaml"
    title: "EXEC_ASSETS/wan-vm/netplan.yaml"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/wan-vm/netplan.yaml"
x-asset-sha256: "cbecf1b380b8976bb9b92a380d38292af75eae3def231837129dbc629b4164fd"
x-content-sha256: "d285beb816b51b5c17aced3d29f97fbefb7ded96648f643145b16abb91563d0e"
x-requires: [pages/fiveos/wan-vm-topology]
x-source-span: "1-12"
x-topic: "exec-assets"
---
## EXEC_ASSETS/wan-vm/netplan.yaml

OOB NIC and static address; no default route to lab prefixes.

- role: Reference
- governing concept: pages/fiveos/wan-vm-topology
- asset hash: `cbecf1b380b8976bb9b92a380d38292af75eae3def231837129dbc629b4164fd`
- source span: lines 1-12

```yaml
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
```

[^exec-asset-wan-vm-netplan-yaml]

[^exec-asset-wan-vm-netplan-yaml]: EXEC_ASSETS/wan-vm/netplan.yaml — lines 1-12.
