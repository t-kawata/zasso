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
