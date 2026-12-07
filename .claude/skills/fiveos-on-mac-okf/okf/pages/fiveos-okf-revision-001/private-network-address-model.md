---
type: "Page"
title: "Private Network Address Model"
description: "The environment records one canonical network model: interface name, private subnet, host address, gateway, Windows guest address, and Ubuntu guest address. The model is validated before any listener,"
sources: 
  - resource: "sources/fiveos-okf-revision-001.md"
    id: "fiveos-okf-revision-001-private-network-address-model"
    title: "Private Network Address Model"
generated: 
  by: "build-okf-skill"
  at: "2026-12-07"
verified: 
  - by: "machine"
    at: "2026-12-07"
status: "stable"
stale_after: "2027-12-07"
x-content-sha256: "83d74d19d6e9cb271eb52eba153da9580994ca7135433b10e62bb7ac0c74fe4b"
x-requires: [pages/fiveos-okf-revision-001/ssh-host-key-trust]
x-source-alias: "sources/fiveos-okf-revision-001.md"
x-source-span: "768-771"
x-topic: "fiveos-okf-revision-001"
---
## Private Network Address Model

The environment records one canonical network model: interface name, private subnet, host address, gateway, Windows guest address, and Ubuntu guest address. The model is validated before any listener, route, or static address is used. Interface names are discovered, not assumed; the platform may present a bridge interface rather than a named virtual network interface. Hardcoded subnets are forbidden. A missing or invalid model is a repair condition with a Japanese gate.

