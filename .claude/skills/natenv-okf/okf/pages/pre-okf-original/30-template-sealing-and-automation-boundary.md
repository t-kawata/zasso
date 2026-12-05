---
type: "Page"
title: "30. Template sealing and automation boundary"
description: "The distributed skill split makes natenv the control plane and natenv-okf the knowledge source."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-32"
    title: "30. Template sealing and automation boundary"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-30-template-sealing-and-automation-boundary"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "f9afb1ac98de87da52558d4ec73789a46f60f21187a476b2da8833cb41e3b2f1"
x-requires: [pages/pre-okf-original/29-security-provenance-cleanup]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "797-804"
x-topic: "pre-okf-original"
---
## 30. Template sealing and automation boundary

### Distributed FiveOS mode (primary)

The distributed skill split makes natenv the control plane and natenv-okf the knowledge source.

- natenv is the control skill: modes, state, gates, build orchestration, and test orchestration.
- natenv-okf is the knowledge skill: topology, NAT, media, acceptance, and evidence.
- Control templates do not duplicate knowledge claims.
- The knowledge bundle remains the citation source for design facts.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

Template seal checklist: OS/arch/version; approved accounts; agent OOB ready after restart; stdout/stderr/exit7 check; file SHA round-trip; WG interface create/delete; tools/runtime version; automatic service readiness; guest shutdown; immutable image hash/export. Clone for experiments.

Cold machine may need firmware setting, admin approval, OS license/media, initial image setup, credential/TCC/keychain enrollment. Automation reports precise boundary once, then resumes; does not bypass security dialogs or claim GUI-free firmware interaction. Standard repeated build/test/observe/recover cycle remains CLI-only.

Current assets include implementation starting points, not proprietary images or unknown product adapters. Fully specified command contracts and diagnostics replace hidden assumptions; supported platform branches documented. Runtime checks on target machine supply confidence progressively, not a binary demand for universal prior certification.

[^pre-okf-original-32]

[^pre-okf-original-32]: 30. Template sealing and automation boundary — sources/pre-okf-original.md, lines 797-804.
