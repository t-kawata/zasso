---
type: "Page"
title: "2. Source-verified facts"
description: "| Id | Fact | Source |"
sources: 
  - resource: "sources/revision-input.md"
    id: "revision-input-2-source-verified-facts"
    title: "2. Source-verified facts"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "9b2fd17324c3129aa4ef5e9b6d78b9909a8fb0eb793289f0995f0c0a2645b21b"
x-requires: [pages/pjsip-build-guide/preamble]
x-source-alias: "sources/revision-input.md"
x-source-span: "510-524"
x-topic: "revision-input"
---
## 2. Source-verified facts

| Id | Fact | Source |
|---|---|---|
| F-01 | PJSIP 2.17 is the pinned source. | `pjproject-2.17.tar.gz`; SHA-256 `065fe06c06788d97c35f563796d59f00ce52fe9558a52d7b490a042a966facce`. |
| F-02 | Opus 1.4 is the pinned static codec source. | `opus-1.4.tar.gz`; SHA-256 `c9b32b4253be5ae63d1ff16eea06b94b5f0f2951b7a02aceef58e3a3ce49c51f`. |
| F-03 | The PJSIP VS solution contains ARM64 configurations. | `pjproject-vs14.sln`; `pjlib/build/pjlib.vcxproj`. |
| F-04 | PJSIP ARM64 props set `TargetCPU=ARM64` and `PJ_M_ARM64=1`. | `build/vs/pjproject-vs14-arm64-common-defaults.props`; `build/vs/pjproject-vs14-common-config.props`. |
| F-05 | PJSIP VS library names use `$(ProjectName)-$(TargetCPU)-$(Platform)-vc14-$(Configuration)`. x64: `*-x86_64-x64-*`; ARM64: `*-ARM64-ARM64-*`. | `build/vs/pjproject-vs14-common-defaults.props`. |
| F-06 | PJSIP 2.17 `aconfigure.ac` handles `aarch64*` and `arm64*`. | PJSIP 2.17 `aconfigure.ac`. |
| F-07 | FiveOS Windows toolchain already installs MSVC Build Tools ARM64/x64, Windows 11 SDK 26100, CMake, Ninja, and the two Rust targets. | `fiveos/payload/windows/toolchain.ps1`. |
| F-08 | FiveOS Ubuntu has `build-essential`, `cmake`, `ninja-build`, `pkg-config`, `libasound2-dev`; it needs `libssl-dev` and `uuid-dev` for PJSIP. | `fiveos/payload/ubuntu/bootstrap.sh`; Dockerfile. |
| F-09 | The current Linux lane hard-codes `x86_64-unknown-linux-gnu` and `linux/amd64`. | `scripts/linux/build-linux.sh`. |
| F-10 | The current Windows lane hard-codes `Platform=x64`, `TargetCPU=x86_64`, and `*-x86_64-x64-*` library matching. | `scripts/windows/provision.ps1`. |

