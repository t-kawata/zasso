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
