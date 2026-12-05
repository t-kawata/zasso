---
type: "Page"
title: "Prerequisites"
description: "The host must satisfy these requirements before the first run."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-6"
    title: "Prerequisites"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "50022e62626ef5f3bca1709e34939035ea163aa6a2c992651f2d7c4b7ce62b27"
x-requires: [pages/fiveos-readme/targets]
x-source-span: "100-120"
x-topic: "fiveos-readme"
---
## Prerequisites

The host must satisfy these requirements before the first run.

- Mac Studio, Apple Silicon, macOS 15+; tested baseline macOS 26.5.2.
- 12+ cores, 32 GiB RAM, 300+ GiB free disk. The default budget is ≈212 GiB
  (Windows 100, Ubuntu 80, container ≈20, images ≈12).
- Default VM allocation is 4 vCPU and 8 GiB for Windows (measured) and 4 vCPU
  and 10 GiB for Ubuntu. `--plan` budgets up to 12 GiB for Windows, keeping at
  least 10 GiB for the host.
- First provisioning usually takes 1–3 hours; Windows and Visual Studio
  downloads dominate. Later runs reuse the installed state.
- VMware Fusion Pro 26H1u1 / 26.0.1 or newer. Free personal/educational/
  commercial license; no key.
- Windows 11 ARM64 ISO + valid Windows license. Fusion can download it.
  Windows 11 Home is acceptable; Professional is preferable with a key.
- Ubuntu 26.04.1 ARM64 ISO. Downloaded + SHA-256 verified by the script.
- Host commands: `bash` 3.2, `curl`, `jq`, `shasum`, `ssh`, `ssh-keygen`,
  `scp`, `shlock`, `hdiutil`, `uuidgen`, `security`, `python3`, `openssl`,
  `cargo` (audio probe), `swift` (optional TCC helper).
- Optional: `gnupg` (Ubuntu signature), `blackhole-2ch` (virtual audio input).
