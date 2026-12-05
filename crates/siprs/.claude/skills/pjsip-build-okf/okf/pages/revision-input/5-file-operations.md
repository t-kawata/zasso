---
type: "Page"
title: "5. File operations"
description: "| Path | Operation |"
sources: 
  - resource: "sources/revision-input.md"
    id: "revision-input-5-file-operations"
    title: "5. File operations"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "5de2979555537f31c7be944abfdceb94f4004c35296fd8b31b06c530271720d0"
x-requires: [pages/pjsip-build-guide/preamble]
x-source-alias: "sources/revision-input.md"
x-source-span: "560-571"
x-topic: "revision-input"
---
## 5. File operations

| Path | Operation |
|---|---|
| `pages/pjsip-build-guide/*` | add Linux ARM64 and Windows ARM64 lane concepts; update the lane matrix and prerequisites. |
| `pages/pjsip-build-guide/5-exact-posix-build-linux-x64-mac-arm64` | extend to Linux ARM64; update target-name detection and dependency list. |
| `pages/pjsip-build-guide/6-exact-windows-x64-msvc-build` | add Windows ARM64; update platform, toolset, Opus, library matching, probe defines. |
| `pages/pjsip-build-guide/3-source-acquisition-freeze-once-identical-per-lane` | include the two new lanes in the freeze/verification statement. |
| `source/` | update the guide source and manifest; preserve the PJSIP source SHA and Opus SHA. |
| `EXEC_ASSETS/` | update lane scripts or add lane action concepts only if the skill ships executable assets. |
| `SKILL.md` | regenerate; the traversal manual remains generated. |

