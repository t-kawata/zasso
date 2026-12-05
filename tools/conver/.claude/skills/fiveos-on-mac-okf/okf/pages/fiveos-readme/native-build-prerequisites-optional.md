---
type: "Page"
title: "Native build prerequisites (optional)"
description: "Normal readiness G01-G14 does not require a native build toolchain. These artifacts let bindgen and native build systems work on every target; the separate gate reports a missing item and never..."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-23"
    title: "Native build prerequisites (optional)"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "14e539c84a9c5c0e48a3d8f6221212c46c07c0dc9f84fe14ca124ef904caf9c1"
x-requires: [pages/fiveos-readme/verification]
x-source-span: "559-601"
x-topic: "fiveos-readme"
---
## Native build prerequisites (optional)

Normal readiness G01-G14 does not require a native build toolchain. These
artifacts let bindgen and native build systems work on every target; the
separate gate reports a missing item and never changes readiness.

| Target | Installed by | Required for a native build |
|---|---|---|
| `windows-arm64` | `payload/windows/toolchain.ps1` | MSVC `cl.exe`, ARM64 `libclang.dll`, Rust target `aarch64-pc-windows-msvc` |
| `windows-amd64` | same toolchain | MSVC `cl.exe`, x64 `libclang.dll`, Rust target `x86_64-pc-windows-msvc` |
| `ubuntu-arm64` | `payload/ubuntu/bootstrap.sh` | `build-essential`, `cmake`, `ninja-build`, `pkg-config`, `libssl-dev`, `uuid-dev`, `libclang-dev`, `libasound2-dev` |
| `ubuntu-amd64` | `payload/ubuntu/Dockerfile` | the same package set |
| `macos-arm64` | host | at least 16 GiB RAM and 40 GiB free disk |

Windows LLVM comes from the official LLVM release (`woa64` and `win64` MSIs),
verified by pinned SHA-256 and the Sigstore attestation digest. The release
MSIs are not Authenticode-signed; the script records the status and rejects a
signature that is invalid or untrusted. The VS component
`Microsoft.VisualStudio.Component.VC.Llvm.Clang` is only a fallback, and only
when it carries a `libclang.dll` whose PE machine matches the target
architecture.

Install paths and environment:

```text
C:\fiveos\tools\llvm-arm64\...\bin\libclang.dll
C:\fiveos\tools\llvm-amd64\...\bin\libclang.dll
C:\fiveos\state\env-arm64.env   LIBCLANG_PATH=<ARM64 bin directory>
C:\fiveos\state\env-amd64.env   LIBCLANG_PATH=<x64 bin directory>
C:\fiveos\state\toolchain.json  both libclang paths and LLVM versions
```

Run the optional gate (read-only, idempotent):

```sh
./5os-up.sh --build-check          # text result on stderr
./5os-up.sh --build-check --json   # fiveos-build-gate/v1 payload on stdout
```

A stopped target reports its prerequisites as missing. The command changes no
state and does not block `--check` or a normal `5os-up.sh` run. The registry
entry `buildGate` in `gates.json` marks it `optional` and
`blocksReadiness: false`.
