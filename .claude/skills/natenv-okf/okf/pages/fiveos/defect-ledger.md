---
type: "Page"
title: "Defect ledger"
description: "The defect ledger records fixed trial defects and residual risks with their verification."
sources: 
  - resource: "sources/fiveos.md"
    id: "fiveos-defect-ledger"
    title: "Defect ledger"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "6285ecdb1ac0788e13371f8f030db0a04bd8209965a60d6210d56b4e9c6021ca"
x-requires: [pages/fiveos/cross-os-acceptance]
x-source-alias: "sources/fiveos.md"
x-source-span: "1148-1165"
x-topic: "fiveos"
---
## Defect ledger

The defect ledger records fixed trial defects and residual risks with their verification.

| Id | Risk/Defect | Mitigation | Verification |
|---|---|---|---|
| R-01 | Windows ARM64 libclang unavailable. | Add VS LLVM component or verified LLVM ARM64; fallback generated bindings. | `bindgen` runs on Windows ARM64; layout tests pass. |
| R-02 | PJSIP ARM64 Windows build fails on toolset/SDK. | Use fiveos Build Tools; parameterized lane; inspect `dumpbin` machine. | Native probe `PJSIP_PROBE_OK`; artifact hashes. |
| R-03 | PJSIP ARM64 Linux build fails on static deps. | Install `libssl-dev`, `uuid-dev`, `libasound2-dev`; native build. | Probe and link closure pass. |
| R-04 | doors-core link/bindgen on ARM64. | Target-specific link closure and bindgen args; fallback bindings. | `cargo test -p doors-core` on all five. |
| R-05 | FiveOS build toolchain absent/stopped. | `fiveos up`; S11 verified; optional build gate. | `fiveos status`; toolchain marker; `cl.exe`/`libclang`. |
| R-06 | Resource pressure. | One build at a time; stop Ubuntu VM for Windows build if needed. | Preflight memory/disk; no OOM. |
| R-07 | pjsip-build-okf missing. | Restore/update authoritative guide. | Skill retrieval pages exist; build instructions match. |
| R-08 | natenv-okf copies diverge. | Canonical update; install to both; tree hash. | Byte-identical trees. |
| R-09 | gaia bind_addr RFC impact. | Amendment; tests; default no-op. | Two-node source test; existing tests. |
| R-10 | Windows pair independent NAT. | Two aliases; per-source policy routing. | P2P-04 passes; source tuples distinct. |
| R-11 | Docker Desktop workaround returns. | WAN VM netns only; no Docker bridge NAT. | No DOCKER-USER rule; no published-port relay. |
| R-12 | Emulation misreported. | Mandatory labels. | Report schema rejects missing label for AMD64 targets. |

