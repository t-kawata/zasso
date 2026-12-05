---
type: "Page"
title: "Targets"
description: "Each target has one identity, one shell, and one default toolchain."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-5"
    title: "Targets"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "06c0593c2b526454883870b524ac6a0066682d51c209a37846b2b0b628472b14"
x-requires: [pages/fiveos-readme/measured-environment-2026-11-20-this-mac-studio]
x-source-span: "82-98"
x-topic: "fiveos-readme"
---
## Targets

Each target has one identity, one shell, and one default toolchain.

| ID | OS / arch | Where | Shell | Default toolchain |
|---|---|---|---|---|
| `macos-arm64` | macOS ARM64 | host | zsh/bash | host clang/Rust/Node |
| `windows-arm64` | Windows 11 ARM64 (Home or Pro) | Fusion VM | PowerShell 7 ARM64 | `aarch64-pc-windows-msvc` |
| `windows-amd64` | Windows AMD64 userland | same VM, x64 translation | PowerShell 7 AMD64 | `x86_64-pc-windows-msvc` |
| `ubuntu-arm64` | Ubuntu 26.04 ARM64 | Fusion VM | Bash | `aarch64-unknown-linux-gnu` |
| `ubuntu-amd64` | Ubuntu 26.04 AMD64 | persistent container in Ubuntu VM | Bash | `x86_64-unknown-linux-gnu` |

Readiness is independent of the optional native build toolchain. S11 installs
LLVM/`libclang` for both Windows architectures, and the Ubuntu contexts install
`libssl-dev`, `uuid-dev`, and `libclang-dev`; the separate build gate in
[Native build prerequisites](#native-build-prerequisites-optional) checks those
artifacts without changing G01-G14.
