---
type: "Page"
title: "8. Traceability"
description: "| Fact/requirement | Source |"
sources: 
  - resource: "sources/revision-input.md"
    id: "revision-input-8-traceability"
    title: "8. Traceability"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "178947f2301902462dbd96875136e2e657bdaa946c1853060f2118bfa77dbfb6"
x-requires: [pages/pjsip-build-guide/preamble]
x-source-alias: "sources/revision-input.md"
x-source-span: "616-626"
x-topic: "revision-input"
---
## 8. Traceability

| Fact/requirement | Source |
|---|---|
| PJSIP version and source hash | PJSIP 2.17 tarball; current build scripts. |
| Opus version and source hash | Opus 1.4 tarball; current build scripts. |
| VS ARM64 configuration | PJSIP 2.17 VS solution/props. |
| POSIX aarch64 support | PJSIP 2.17 `aconfigure.ac`. |
| FiveOS Build Tools and Ubuntu packages | fiveos payload files. |
| Current lane hard-codes | `scripts/linux/build-linux.sh`; `scripts/windows/provision.ps1`. |

