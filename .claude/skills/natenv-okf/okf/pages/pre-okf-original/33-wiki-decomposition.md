---
type: "Page"
title: "33. Wiki decomposition"
description: "The distributed wiki adds eleven FiveOS concepts and links the baseline pages through x-requires."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-35"
    title: "33. Wiki decomposition"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-33-wiki-decomposition"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "0c7156bc52c39a62874e6492ee25fffb1413456b620be0d885bbe4d02301cd4b"
x-requires: [pages/pre-okf-original/32-source-grounded-platform-facts-and-verification-scope]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "836-838"
x-topic: "pre-okf-original"
---
## 33. Wiki decomposition

### Distributed FiveOS mode (primary)

The distributed wiki adds eleven FiveOS concepts and links the baseline pages through x-requires.

- pages/fiveos/target-matrix: five targets and native or emulated labels.
- pages/fiveos/wan-vm-topology: WAN VM, namespaces, and services.
- pages/fiveos/client-routes-and-aliases: static routes and Windows aliases.
- pages/fiveos/pjsip-five-triple-build and pages/fiveos/bindgen-libclang: build lanes.
- pages/fiveos/media-oracle, nat-qualification, and cross-os-acceptance: media, NAT, and acceptance.
- pages/fiveos/natenv-control, evidence-schema, and defect-ledger: control, evidence, and defects.
- Baseline pages link to the FiveOS model through x-requires; assets live under pages/exec-assets.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

Split by numbered section: contract; architecture/address plan; OS provisioning; underlay; native tunnels; path acceptance; product adapters; bootstrap; relay; SIP/media; TURN/TLS; P2P; NAT; fault injection; observation; diagnosis; result/provenance; cleanup. Preserve central address plan and asset map as single authoritative pages. Do not duplicate mutable IP/port tables across independently edited pages. Each operation page specifies context, prerequisites, command, ready criterion, expected evidence, failure branch, rollback.

[^pre-okf-original-35]

[^pre-okf-original-35]: 33. Wiki decomposition — sources/pre-okf-original.md, lines 836-838.
