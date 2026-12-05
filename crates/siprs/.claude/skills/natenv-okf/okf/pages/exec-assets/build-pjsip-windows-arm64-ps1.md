---
type: "Procedure"
title: "EXEC_ASSETS/build/pjsip-windows-arm64.ps1"
description: "PJSIP/Opus ARM64 build on fiveos Windows; stage; copy."
sources: 
  - resource: "EXEC_ASSETS/build/pjsip-windows-arm64.ps1"
    id: "exec-asset-build-pjsip-windows-arm64-ps1"
    title: "EXEC_ASSETS/build/pjsip-windows-arm64.ps1"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/build/pjsip-windows-arm64.ps1"
x-asset-sha256: "2cf298a133efb0f989835444ad8da6f71f86e1f0c45ca7f075f6dd44e31324d2"
x-content-sha256: "5797e26329fba2fdb83b169bb88e5e5644a88311518d445b5bf229f4b84b01a3"
x-requires: [pages/fiveos/pjsip-five-triple-build]
x-source-span: "1-10"
x-topic: "exec-assets"
---
## EXEC_ASSETS/build/pjsip-windows-arm64.ps1

PJSIP/Opus ARM64 build on fiveos Windows; stage; copy.

- role: Procedure
- governing concept: pages/fiveos/pjsip-five-triple-build
- asset hash: `2cf298a133efb0f989835444ad8da6f71f86e1f0c45ca7f075f6dd44e31324d2`
- source span: lines 1-10

```powershell
# Build the PJSIP/Opus artifact set natively on the fiveos Windows ARM64 VM.
param(
    [string]$StageRoot = 'C:\pjsip-stage',
    [string]$RepoRoot = (Get-Location).Path
)
$ErrorActionPreference = 'Stop'
if ($env:PROCESSOR_ARCHITECTURE -ne 'ARM64') { throw 'requires Windows ARM64' }
$provision = Join-Path $RepoRoot 'crates\pjsip-prebuilt\scripts\windows\provision.ps1'
if (-not (Test-Path $provision)) { throw "missing $provision" }
& $provision -Platform ARM64 -Arch arm64 -StageRoot $StageRoot
```

[^exec-asset-build-pjsip-windows-arm64-ps1]

[^exec-asset-build-pjsip-windows-arm64-ps1]: EXEC_ASSETS/build/pjsip-windows-arm64.ps1 — lines 1-10.
