---
type: "Page"
title: "9. Final disposition"
description: "- The build guide gains two native lanes; it does not gain a runtime certificate."
sources: 
  - resource: "sources/revision-input.md"
    id: "revision-input-9-final-disposition"
    title: "9. Final disposition"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "5a588539008a5f31d36e8b86f851277ff91dd3f0ad7037390049bc56fd017073"
x-requires: [pages/pjsip-build-guide/preamble]
x-source-alias: "sources/revision-input.md"
x-source-span: "627-632"
x-topic: "revision-input"
---
## 9. Final disposition

- The build guide gains two native lanes; it does not gain a runtime certificate.
- Linux ARM64 and Windows ARM64 are native builds, not emulation.
- Windows AMD64 remains x64 under Windows emulation; Linux x86_64 remains the container userland.
- The PJSIP and Opus source hashes are unchanged.

