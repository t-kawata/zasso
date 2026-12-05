---
type: "Page"
title: "4. Requirements"
description: "| Id | Requirement |"
sources: 
  - resource: "sources/revision-input.md"
    id: "revision-input-4-requirements"
    title: "4. Requirements"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "745ab95c6cb223aa24e6016f0bed30b0f32b9e2c4d4816aa87d67a56241e58b1"
x-requires: [pages/pjsip-build-guide/preamble]
x-source-alias: "sources/revision-input.md"
x-source-span: "539-559"
x-topic: "revision-input"
---
## 4. Requirements

| Id | Requirement |
|---|---|
| NAT5-PB-01 | The guide documents all five lanes and the exact host/toolchain for each. |
| NAT5-PB-02 | Linux ARM64 uses native `./configure`, `make dep`, `make`; target name is read from `build.mak`, not assumed. |
| NAT5-PB-03 | Linux ARM64 stages `libssl.a`, `libcrypto.a`, `libuuid.a`, and `libopus.a`; ALSA remains dynamic. |
| NAT5-PB-04 | Windows ARM64 uses `MSBuild pjproject-vs14.sln` with `/p:Platform=ARM64`, `/p:Configuration=Release`, `/p:BuildToolset=v145`, `/p:PlatformToolset=v145`. The v145 toolset is the one installed by the fiveos Visual Studio 18 2026 Build Tools tree; v143 is used only if it is actually installed on the host. |
| NAT5-PB-05 | Windows ARM64 Opus is built with CMake `-G "Visual Studio 18 2026" -A ARM64`. |
| NAT5-PB-06 | Windows ARM64 library matching uses `*-ARM64-ARM64-*-Release.lib`; x64 remains `*-x86_64-x64-*-Release.lib`. |
| NAT5-PB-07 | Windows ARM64 probe uses `PJ_M_ARM64=1`; `_WIN32`/`_M_ARM64` come from MSVC; `PJ_WIN32`/`PJ_WIN64` are auto-detected; `PJ_M_X86_64` is forbidden. |
| NAT5-PB-08 | Both Windows lanes use the fiveos Build Tools tree; no second `C:\BuildTools` install. |
| NAT5-PB-09 | The Linux lane accepts `PJSIP_TRIPLE` and `PJSIP_LINUX_PLATFORM` (or an equivalent documented platform argument); no hard-coded x86_64. |
| NAT5-PB-10 | The Windows lane accepts documented platform/arch/stage parameters; no hard-coded x64. |
| NAT5-PB-11 | Each lane writes `BUILD-RECORD.json`, `native-manifest.json`, `link-closure.json`, `PROBE.txt`, and SHA-256 sidecars. |
| NAT5-PB-12 | Each lane's native probe executes and reports `PJSIP_PROBE_OK`; Windows ARM64 `dumpbin /headers` reports machine `ARM64`. |
| NAT5-PB-13 | The artifact set is staged under the exact Rust triple: `aarch64-unknown-linux-gnu`, `aarch64-pc-windows-msvc`, plus the three existing triples. |
| NAT5-PB-14 | No partial lane or partial matrix is presented as a successful build. |
| NAT5-PB-15 | The guide records source freeze, patch policy, compiler/ABI/defines/features/system dependencies, and clean-clone rebuild expectations. |
| NAT5-PB-16 | The guide never configures PJSIP with CMake, never uses MinGW/Wine, and never cross-links from macOS. |

