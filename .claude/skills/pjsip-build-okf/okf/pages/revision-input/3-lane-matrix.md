---
type: "Page"
title: "3. Lane matrix"
description: "| Lane | Host | Driver | TLS | CRT | CMake role |"
sources: 
  - resource: "sources/revision-input.md"
    id: "revision-input-3-lane-matrix"
    title: "3. Lane matrix"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "37d356adbb917dac714ee6c85aa1918eae4863a5ecf743215532f6902c705e4e"
x-requires: [pages/pjsip-build-guide/preamble]
x-source-alias: "sources/revision-input.md"
x-source-span: "525-538"
x-topic: "revision-input"
---
## 3. Lane matrix

| Lane | Host | Driver | TLS | CRT | CMake role |
|---|---|---|---|---|---|
| Linux x86_64 GNU | Ubuntu x86_64 | GNU `configure` + `make`, gcc | OpenSSL | n/a | none |
| macOS ARM64 | macOS ARM64 | GNU `configure` + `make`, Apple Clang | OpenSSL 3 | n/a | none |
| Windows x86_64 MSVC | Windows x86_64 or Windows ARM64 x64 emulation | Visual Studio 18 2026 MSBuild, v145, Release x64 | Schannel | `/MD` | static Opus only |
| Linux ARM64 GNU | Ubuntu ARM64 | GNU `configure` + `make`, gcc | OpenSSL | n/a | none |
| Windows ARM64 MSVC | Windows ARM64 | Visual Studio 18 2026 MSBuild, v145, Release ARM64 | Schannel | `/MD` | static Opus only |

- The fiveos Windows Build Tools tree on this host is Visual Studio 18 2026 with toolset v145.
- A lane uses v143 only if that toolset is actually installed on the host; it never installs a second Build Tools tree (NAT5-PB-08).
- The Windows lane records the actual toolset in the build record; a v143 claim without an installed v143 toolset is invalid.

