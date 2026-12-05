---
type: "Page"
title: "Performance expectations"
description: "Performance follows from where each architecture actually executes."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-25"
    title: "Performance expectations"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "4be34ff7216bf31ed1b393b3fc79444d0bf1e1584aebc7ce894493877e883a73"
x-requires: [pages/fiveos-readme/troubleshooting]
x-source-span: "621-637"
x-topic: "fiveos-readme"
---
## Performance expectations

Performance follows from where each architecture actually executes.

- macOS, Windows ARM64, and Ubuntu ARM64 execute natively.
- Windows AMD64 executes under Windows' x64 emulation; Ubuntu AMD64 executes
  under QEMU user-mode emulation. Both are functional but slower than native.
  No benchmark, timing, or instruction-equivalence claim is made.
- All five targets can run concurrently; the two VMs are the resource ceiling.
- This build measured 4 vCPU and 8 GiB for Windows and 4 vCPU and 10 GiB for
  Ubuntu. `--plan` budgets up to 12 GiB for Windows and keeps at least 10 GiB
  for the host.
- Disk budget is about 212 GiB: 100 Windows, 80 Ubuntu, ≈20 container, ≈12
  images.
- First provisioning usually takes 1–3 hours, dominated by Windows and Visual
  Studio downloads and installation. Later runs reuse the installed state and
  are much shorter.
