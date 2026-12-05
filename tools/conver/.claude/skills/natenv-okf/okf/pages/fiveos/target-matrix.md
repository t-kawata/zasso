---
type: "Page"
title: "Target matrix"
description: "The distributed laboratory runs five target identities: macOS ARM64, Windows 11 ARM64, Windows AMD64 userland, Ubuntu 26.04 ARM64, and Ubuntu 26.04 AMD64 container."
sources: 
  - resource: "sources/fiveos.md"
    id: "fiveos-target-matrix"
    title: "Target matrix"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "62fb6b6aaa1661010525def44ec3da672f2d1de02e0dfc1c7a0b39c81fa5dc97"
x-requires: [pages/pre-okf-original/preamble]
x-source-alias: "sources/fiveos.md"
x-source-span: "840-853"
x-topic: "fiveos"
---
## Target matrix

The distributed laboratory runs five target identities: macOS ARM64, Windows 11 ARM64, Windows AMD64 userland, Ubuntu 26.04 ARM64, and Ubuntu 26.04 AMD64 container.

### 5.1 Target matrix

| Target id | OS / arch | Runtime | Rust triple | PJSIP triple | Build lane | Emulation |
|---|---|---|---|---|---|---|
| `macos-arm64` | macOS ARM64 | host | `aarch64-apple-darwin` | `aarch64-apple-darwin` | native POSIX | none |
| `windows-arm64` | Windows 11 ARM64 | Fusion VM | `aarch64-pc-windows-msvc` | `aarch64-pc-windows-msvc` | native MSVC ARM64 | none |
| `windows-amd64` | Windows AMD64 userland | same Windows VM | `x86_64-pc-windows-msvc` | `x86_64-pc-windows-msvc` | x64 MSVC under Windows x64 emulation | Windows x64 emulation |
| `ubuntu-arm64` | Ubuntu 26.04 ARM64 | Fusion VM | `aarch64-unknown-linux-gnu` | `aarch64-unknown-linux-gnu` | native POSIX | none |
| `ubuntu-amd64` | Ubuntu 26.04 AMD64 | persistent container | `x86_64-unknown-linux-gnu` | `x86_64-unknown-linux-gnu` | x86_64 POSIX under QEMU user-mode | QEMU user-mode |

