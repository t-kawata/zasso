---
type: "Procedure"
title: "EXEC_ASSETS/routes/windows-lab-route.ps1"
description: "Add/remove lab prefixes and alias `.12`."
sources: 
  - resource: "EXEC_ASSETS/routes/windows-lab-route.ps1"
    id: "exec-asset-routes-windows-lab-route-ps1"
    title: "EXEC_ASSETS/routes/windows-lab-route.ps1"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/routes/windows-lab-route.ps1"
x-asset-sha256: "3883af795d76c81fcb68fdd7108623dc23cc213b5796cd830fe9b191b33d0649"
x-content-sha256: "b195f1958b82c21966e212aa0fb370e9c454e765b3c61b7dc5b0f75b8c2a0e66"
x-requires: [pages/fiveos/client-routes-and-aliases]
x-source-span: "1-39"
x-topic: "exec-assets"
---
## EXEC_ASSETS/routes/windows-lab-route.ps1

Add/remove lab prefixes and alias `.12`.

- role: Procedure
- governing concept: pages/fiveos/client-routes-and-aliases
- asset hash: `3883af795d76c81fcb68fdd7108623dc23cc213b5796cd830fe9b191b33d0649`
- source span: lines 1-39

```powershell
# Add or remove laboratory routes and the second Windows source alias.
# Run in an elevated PowerShell session. Changes are non-persistent.
param(
    [ValidateSet('Add','Remove')][string]$Action = 'Add',
    [string]$Gateway = '192.168.83.20',
    [string]$Interface = 'Ethernet',
    [string]$AliasAddress = '192.168.83.12',
    [switch]$Alias
)
$ErrorActionPreference = 'Stop'
function Test-Administrator {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}
if (-not (Test-Administrator)) { throw 'administrator required' }
$routes = @(
    @('10.77.0.0','255.255.0.0'),
    @('10.78.0.0','255.255.0.0'),
    @('10.79.0.0','255.255.255.0')
)
foreach ($entry in $routes) {
    $network = $entry[0]
    $mask = $entry[1]
    if ($Action -eq 'Add') {
        $existing = route print -4 | Select-String -SimpleMatch $network
        if (-not $existing) { route add $network mask $mask $Gateway | Out-Null }
    } else {
        route delete $network | Out-Null
    }
}
if ($Alias) {
    if ($Action -eq 'Add') {
        netsh interface ip add address "$Interface" $AliasAddress 255.255.255.0 | Out-Null
    } else {
        netsh interface ip delete address "$Interface" $AliasAddress | Out-Null
    }
}
route print -4 | Select-String -Pattern '10\.77\.|10\.78\.|10\.79\.'
```

[^exec-asset-routes-windows-lab-route-ps1]

[^exec-asset-routes-windows-lab-route-ps1]: EXEC_ASSETS/routes/windows-lab-route.ps1 — lines 1-39.
