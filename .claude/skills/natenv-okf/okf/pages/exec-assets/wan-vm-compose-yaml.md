---
type: "Reference"
title: "EXEC_ASSETS/wan-vm/compose.yaml"
description: "Optional auxiliary containers; lab WAN services run natively in the `wan` namespace."
sources: 
  - resource: "EXEC_ASSETS/wan-vm/compose.yaml"
    id: "exec-asset-wan-vm-compose-yaml"
    title: "EXEC_ASSETS/wan-vm/compose.yaml"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/wan-vm/compose.yaml"
x-asset-sha256: "554ae0a4a9bc44f5714dc26f9d06d9a2fc88a7fb768b8fd0d105ffade54c0d06"
x-content-sha256: "259c618ce45aa03eec02c9ea731c0dedc71d99c5b0f9e42194366fcd0931b8db"
x-requires: [pages/fiveos/wan-vm-topology]
x-source-span: "1-9"
x-topic: "exec-assets"
---
## EXEC_ASSETS/wan-vm/compose.yaml

Optional auxiliary containers; lab WAN services run natively in the `wan` namespace.

- role: Reference
- governing concept: pages/fiveos/wan-vm-topology
- asset hash: `554ae0a4a9bc44f5714dc26f9d06d9a2fc88a7fb768b8fd0d105ffade54c0d06`
- source span: lines 1-9

```yaml
# Optional auxiliary containers only.
# Lab WAN services (Asterisk, coturn, P2P server, observers) run natively in
# the `wan` namespace; Docker bridge NAT is not used for experimental packets.
services:
  tools:
    image: ubuntu:24.04
    profiles: ["aux"]
    network_mode: host
    command: ["sleep", "infinity"]
```

[^exec-asset-wan-vm-compose-yaml]

[^exec-asset-wan-vm-compose-yaml]: EXEC_ASSETS/wan-vm/compose.yaml — lines 1-9.
