---
type: "Page"
title: "Native-OS WAN/NAT/VoIP/P2P Laboratory — Agent Execution Specification"
description: "The distributed laboratory is the primary mode with five native targets and one shared WAN VM."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-1"
    title: "Native-OS WAN/NAT/VoIP/P2P Laboratory — Agent Execution Specification"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-preamble"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "9622d16767b29c7138d1a94644f4bba6310ad66367e018fbda0f190ca83ee7ee"
x-requires: []
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "1-4"
x-topic: "pre-okf-original"
---
# Native-OS WAN/NAT/VoIP/P2P Laboratory — Agent Execution Specification

### Distributed FiveOS mode (primary)

The distributed laboratory is the primary mode with five native targets and one shared WAN VM.

Five targets: macOS ARM64 host, Windows 11 ARM64 VM, Windows AMD64 userland on the same VM, Ubuntu 26.04 ARM64 VM, and Ubuntu 26.04 AMD64 container. One Ubuntu Server WAN VM at 192.168.83.20 owns WAN, NAT routers in network namespaces, Asterisk, Coturn, P2P bootstrap and relay, observers, capture, and evidence. Every target runs a native client or native P2P node; no Linux container substitutes for Windows or macOS product validation.

Edition: 2026-11-17; revised 2026-12-04. Language: English. Delivery: this single specification; separate current-assets ZIP. Scope: architecture, rationale, prerequisites, provisioning, native endpoints, virtual topology, CLI control, observation, protocol testing, acceptance, diagnosis, recovery. No historical-document dependency. Shell snippets denote execution context explicitly; angle-bracket values require environment-specific resolution, never literal execution.

natenv is the control skill; natenv-okf is the knowledge skill. The single-PC laboratory is the retained secondary mode.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.
