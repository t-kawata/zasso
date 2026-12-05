---
type: "Page"
title: "Local-only companion; native guest builds; raw static-library bundles; reproducible import/ABI/runtime gates"
description: "Revision 2026-12-04. Companion to `Apple-Silicon-Local-Rust-FFI-Runbook.md`; preserve original unchanged. This document owns PJSIP/dependency source acquisition, exact lane build commands, artifact st"
sources: 
  - resource: "sources/pjsip-build-guide.md"
    id: "pjsip-build-guide-2"
    title: "Local-only companion; native guest builds; raw static-library bundles; reproducible import/ABI/runtime gates"
  - resource: "sources/revision-input.md"
    id: "revision-local-only-companion-native-guest-builds-raw-static-library-bundles-reproducible"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "11826d53a9c0b704d19b443a5484101940bc97be2940c077d8d3c42d4151a956"
x-requires: [pages/pjsip-build-guide/preamble]
x-source-alias: "sources/pjsip-build-guide.md"
x-source-span: "2-4"
x-topic: "pjsip-build-guide"
---
## Local-only companion; native guest builds; raw static-library bundles; reproducible import/ABI/runtime gates
Revision 2026-12-04. Companion to `Apple-Silicon-Local-Rust-FFI-Runbook.md`; preserve original unchanged. This document owns PJSIP/dependency source acquisition, exact lane build commands, artifact staging/normalization, Rust import/bindgen/linking, native/FFI tests. Original owns VM provisioning/QEMU/TPM/SSH/timeout/reset. All computation is local to the target operating system; no remote runner and no Mac-to-Windows compiler cross-link. "Cross-platform build" here = native compilation inside each target-OS local environment. Never replace a native lane with translation, Wine, or MinGW ABI. The guide documents five native lanes:

| Lane | Host | Driver | TLS | CRT | CMake role |
|---|---|---|---|---|---|
| Linux x86_64 GNU | Ubuntu x86_64 | GNU `configure` + `make`, gcc | OpenSSL | n/a | none |
| Linux ARM64 GNU | Ubuntu ARM64 | GNU `configure` + `make`, gcc | OpenSSL | n/a | none |
| macOS ARM64 | macOS ARM64 | GNU `configure` + `make`, Apple Clang | OpenSSL 3 | n/a | none |
| Windows x86_64 MSVC | Windows x86_64 or Windows ARM64 x64 emulation | Visual Studio 18 2026 MSBuild, v145, Release x64 | Schannel | `/MD` | static Opus only |
| Windows ARM64 MSVC | Windows ARM64 | Visual Studio 18 2026 MSBuild, v145, Release ARM64 | Schannel | `/MD` | static Opus only |

Rust targets: `x86_64-pc-windows-msvc`, `aarch64-pc-windows-msvc`, `x86_64-unknown-linux-gnu`, `aarch64-unknown-linux-gnu`, `aarch64-apple-darwin`. Linux ARM64 and Windows ARM64 are native builds, not emulation; Windows AMD64 remains x64 under Windows ARM64 emulation.

[^pjsip-build-guide-2]

[^pjsip-build-guide-2]: Local-only companion; native guest builds; raw static-library bundles; reproducible import/ABI/runtime gates — sources/pjsip-build-guide.md, lines 2-4.
