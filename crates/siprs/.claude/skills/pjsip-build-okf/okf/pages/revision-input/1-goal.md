---
type: "Page"
title: "1. Goal"
description: "- Extend the PJSIP 2.17 native build guide from three lanes to five lanes."
sources: 
  - resource: "sources/revision-input.md"
    id: "revision-input-1-goal"
    title: "1. Goal"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "04413dc8801041421e9470274351f2597193a469fd95443de7a6a4bf037c38a4"
x-requires: [pages/pjsip-build-guide/preamble]
x-source-alias: "sources/revision-input.md"
x-source-span: "501-509"
x-topic: "revision-input"
---
## 1. Goal

- Extend the PJSIP 2.17 native build guide from three lanes to five lanes.
- Existing lanes: Linux x86_64 GNU, macOS ARM64, Windows x86_64 MSVC.
- New lanes: Linux ARM64 GNU, Windows ARM64 MSVC.
- Keep the same source version, feature pins, artifact schema, manifest schema, and probe obligations.
- No CMake configuration of PJSIP itself. No MinGW. No Wine. No Mac-to-Windows cross-link. No remote runner.
- All computation is local to the target operating system.

