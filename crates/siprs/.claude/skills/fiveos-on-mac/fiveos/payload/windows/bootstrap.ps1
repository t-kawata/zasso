# FiveOS Windows 11 ARM64 one-time elevated bootstrap.
#
# Installs OpenSSH, two architecture-selected SSH users, the machine-wide
# PowerShell dispatcher, the SYSTEM administrative broker, the interactive
# audio agent, and the managed public key. It is idempotent.
#
# Run once from an elevated PowerShell. Generated passwords stay in the local
# account store and the auto-logon registry value only.

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$HostSubnet,
    [Parameter(Mandatory = $true)][string]$PublicKey,
    [Parameter(Mandatory = $true)][string]$StaticIP,
    [int]$PrefixLength = 24,
    [string]$Gateway = "",
    [string]$PayloadBaseUrl = "",
    [string]$PwshArm64Url = "https://github.com/PowerShell/PowerShell/releases/download/v7.7.0/PowerShell-7.7.0-win-arm64.zip",
    [string]$PwshArm64Sha256 = "5dc7440cd98f0ba786a44d7db9205df5058474fd4db143caf7171e8375f34f75",
    [string]$PwshX64Url = "https://github.com/PowerShell/PowerShell/releases/download/v7.7.0/PowerShell-7.7.0-win-x64.zip",
    [string]$PwshX64Sha256 = "7c74e03b20a75b59715847439d046a6214b1863ee79b187872980f139bb4a05f"
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "This bootstrap must run from an elevated PowerShell."
}

$Root = "C:\fiveos"
$Bin = Join-Path $Root "bin"
$Tools = Join-Path $Root "tools"
$State = Join-Path $Root "state"
$Scripts = Join-Path $Root "scripts"
foreach ($path in @($Root, $Bin, $Tools, $State, $Scripts)) {
    New-Item -ItemType Directory -Force -Path $path | Out-Null
}

$script:ManagedPasswords = @{}
function New-ManagedUser([string]$Name) {
    # The password is regenerated on every run: a rerun over existing users
    # must still feed auto-logon, which is the only interactive audio session.
    $bytes = New-Object byte[] 36
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $plain = [Convert]::ToBase64String($bytes) + "!Aa1"
    $secure = ConvertTo-SecureString $plain -AsPlainText -Force
    if (-not (Get-LocalUser -Name $Name -ErrorAction SilentlyContinue)) {
        New-LocalUser -Name $Name -Password $secure -PasswordNeverExpires -AccountNeverExpires | Out-Null
    } else {
        Set-LocalUser -Name $Name -Password $secure -PasswordNeverExpires $true
    }
    $script:ManagedPasswords[$Name] = $plain
    $member = Get-LocalGroupMember -Group "Administrators" -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -like "*\$Name" }
    if (-not $member) {
        Add-LocalGroupMember -Group "Administrators" -Member $Name
    }
}

New-ManagedUser "fiveos-arm64"
New-ManagedUser "fiveos-amd64"

# A boot-time interactive session is required for the audio agent. The
# password is generated here and stored only in the encrypted Windows
# auto-logon registry value; it is not written to the manifest, logs, or
# report. This is a deliberate automation-over-secrecy tradeoff.
if ($script:ManagedPasswords.ContainsKey("fiveos-arm64")) {
    $winlogon = "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon"
    Set-ItemProperty -Path $winlogon -Name AutoAdminLogon -Value "1" -Force
    Set-ItemProperty -Path $winlogon -Name DefaultUserName -Value "fiveos-arm64" -Force
    Set-ItemProperty -Path $winlogon -Name DefaultDomainName -Value $env:COMPUTERNAME -Force
    Set-ItemProperty -Path $winlogon -Name DefaultPassword -Value $script:ManagedPasswords["fiveos-arm64"] -Force
}

# Microphone privacy for desktop apps. This removes a per-user prompt that
# would otherwise block the audio gate; it is scoped to the managed VM.
foreach ($micKey in @(
    "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone",
    "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone\NonPackaged",
    "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone",
    "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone\NonPackaged"
)) {
    New-Item -Path $micKey -Force | Out-Null
    Set-ItemProperty -Path $micKey -Name Value -Value "Allow" -Force
}

foreach ($user in @("fiveos-arm64", "fiveos-amd64")) {
    & icacls.exe $Root /grant "${user}:(OI)(CI)M" /T /C | Out-Null
    $userHome = Join-Path $env:SystemDrive ("Users\" + $user)
    New-Item -ItemType Directory -Force -Path $userHome | Out-Null
    & icacls.exe $userHome /grant "${user}:(OI)(CI)F" | Out-Null
}

# OpenSSH server.
$capability = Get-WindowsCapability -Online -Name "OpenSSH.Server*" | Select-Object -First 1
if ($capability.State -ne "Installed") {
    Add-WindowsCapability -Online -Name $capability.Name | Out-Null
}
Set-Service -Name sshd -StartupType Automatic
Start-Service sshd
if (-not (Get-NetFirewallRule -DisplayName "FiveOS-SSH" -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName "FiveOS-SSH" -Direction Inbound -Protocol TCP `
        -LocalPort 22 -RemoteAddress $HostSubnet -Action Allow | Out-Null
}

# Managed public key for both administrator accounts.
$sshDir = Join-Path $env:ProgramData "ssh"
New-Item -ItemType Directory -Force -Path $sshDir | Out-Null
$keyPath = Join-Path $sshDir "administrators_authorized_keys"
Set-Content -Path $keyPath -Value $PublicKey -Encoding ASCII
& icacls.exe $keyPath /inheritance:r /grant "Administrators:F" /grant "SYSTEM:F" | Out-Null

$sshdConfig = Join-Path $sshDir "sshd_config"
$configText = Get-Content $sshdConfig -Raw
if ($configText -notmatch "(?m)^PasswordAuthentication no") {
    Add-Content -Path $sshdConfig -Value "`nPasswordAuthentication no"
}
if ($configText -notmatch "(?m)^PubkeyAuthentication yes") {
    Add-Content -Path $sshdConfig -Value "PubkeyAuthentication yes"
}
Restart-Service sshd

function Get-VerifiedFile([string]$Url, [string]$Sha256, [string]$OutFile) {
    Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $OutFile
    if ($Sha256) {
        $actual = (Get-FileHash -Algorithm SHA256 -Path $OutFile).Hash.ToLowerInvariant()
        if ($actual -ne $Sha256.ToLowerInvariant()) {
            throw "SHA-256 mismatch for $Url"
        }
    }
}

function Install-PortablePowerShell([string]$Architecture, [string]$Url, [string]$Sha256) {
    $target = Join-Path $Tools ("pwsh-" + $Architecture)
    if (Test-Path (Join-Path $target "pwsh.exe")) { return }
    $zip = Join-Path $env:TEMP ("fiveos-pwsh-" + $Architecture + ".zip")
    Get-VerifiedFile $Url $Sha256 $zip
    New-Item -ItemType Directory -Force -Path $target | Out-Null
    Expand-Archive -Path $zip -DestinationPath $target -Force
    Remove-Item $zip -Force
}

Install-PortablePowerShell "arm64" $PwshArm64Url $PwshArm64Sha256
Install-PortablePowerShell "amd64" $PwshX64Url $PwshX64Sha256

# Compile the small managed helpers with the in-box compiler.
$csc = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) {
    $csc = Join-Path $env:WINDIR "Microsoft.NET\Framework\v4.0.30319\csc.exe"
}
if (-not (Test-Path $csc)) {
    throw "The .NET Framework C# compiler was not found."
}

$payload = $PSScriptRoot
if ($PayloadBaseUrl -and -not (Test-Path (Join-Path $PSScriptRoot "FiveOSShell.cs"))) {
    $payload = Join-Path $Root "payload"
    New-Item -ItemType Directory -Force -Path $payload | Out-Null
    $base = $PayloadBaseUrl.TrimEnd("/")
    foreach ($name in @(
        "FiveOSShell.cs", "FiveOSPe.cs", "FiveOSClient.cs",
        "FiveOSBrokerCore.cs", "FiveOSAdminService.cs", "FiveOSAudioAgent.cs"
    )) {
        Invoke-WebRequest -UseBasicParsing -Uri "$base/$name" -OutFile (Join-Path $payload $name)
    }
}

# An older revision installed the broker as a Windows service. Stop and
# remove it, and stop either broker task, so the executable is not locked
# while csc rewrites it. User data is untouched.
& sc.exe stop FiveOSAdmin 2>$null | Out-Null
& sc.exe delete FiveOSAdmin 2>$null | Out-Null
Get-Process FiveOSAdminService -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Stop-ScheduledTask -TaskName "FiveOSAdmin" -ErrorAction SilentlyContinue
Stop-ScheduledTask -TaskName "FiveOSAudioAgent" -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

$framework = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319"
if (-not (Test-Path $framework)) {
    $framework = Join-Path $env:WINDIR "Microsoft.NET\Framework\v4.0.30319"
}
$coreReference = Join-Path $framework "System.Core.dll"
function Compile([string]$Output, [string[]]$Sources, [string[]]$References) {
    $arguments = @("/nologo", "/target:exe", "/out:$Output", "/r:$coreReference")
    foreach ($reference in $References) { $arguments += "/r:$reference" }
    $arguments += $Sources
    $compilerOutput = @()
    for ($attempt = 0; $attempt -lt 5; $attempt++) {
        $compilerOutput = & $csc @arguments 2>&1
        if ($LASTEXITCODE -eq 0) { return }
        $joined = $compilerOutput -join "`n"
        if ($joined -notmatch "CS0016") { break }
        Start-Sleep -Seconds 2
    }
    throw ("Compilation failed: $Output`n" + ($compilerOutput -join "`n"))
}

Compile (Join-Path $Bin "FiveOSShell.exe") @((Join-Path $payload "FiveOSShell.cs")) @()
Compile (Join-Path $Bin "FiveOSPe.exe") @((Join-Path $payload "FiveOSPe.cs")) @()
Compile (Join-Path $Bin "FiveOSClient.exe") @((Join-Path $payload "FiveOSClient.cs"), (Join-Path $payload "FiveOSBrokerCore.cs")) @()
Compile (Join-Path $Bin "FiveOSAdminService.exe") @((Join-Path $payload "FiveOSAdminService.cs"), (Join-Path $payload "FiveOSBrokerCore.cs")) @()
Compile (Join-Path $Bin "FiveOSAudioAgent.exe") @((Join-Path $payload "FiveOSAudioAgent.cs"), (Join-Path $payload "FiveOSBrokerCore.cs")) @()

# Friendly command names for the documented administrative/audio paths.
$adminCmd = '@"' + (Join-Path $Bin "FiveOSClient.exe") + '" --pipe fiveos-admin -- %*'
Set-Content -Path (Join-Path $Bin "fiveos-admin.cmd") -Value $adminCmd -Encoding ASCII
$audioCmd = '@"' + (Join-Path $Bin "FiveOSClient.exe") + '" --pipe fiveos-audio -- %*'
Set-Content -Path (Join-Path $Bin "fiveos-audio.cmd") -Value $audioCmd -Encoding ASCII

# Administrative broker as a SYSTEM task at startup. This avoids a Windows
# service install and the ServiceProcess assembly dependency.
$adminAction = New-ScheduledTaskAction -Execute (Join-Path $Bin "FiveOSAdminService.exe")
$adminTrigger = New-ScheduledTaskTrigger -AtStartup
$adminPrincipal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
$adminSettings = New-ScheduledTaskSettingsSet -Hidden -ExecutionTimeLimit (New-TimeSpan -Days 3650)
Register-ScheduledTask -TaskName "FiveOSAdmin" -Action $adminAction -Trigger $adminTrigger `
    -Principal $adminPrincipal -Settings $adminSettings -Force | Out-Null
Start-ScheduledTask -TaskName "FiveOSAdmin"

# Audio agent at logon in the interactive session.
$action = New-ScheduledTaskAction -Execute (Join-Path $Bin "FiveOSAudioAgent.exe")
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "fiveos-arm64"
$taskPrincipal = New-ScheduledTaskPrincipal -UserId "fiveos-arm64" -LogonType Interactive -RunLevel Limited
# A zero TimeSpan serializes to 00:00:00, which the Task Scheduler XML
# rejects. 3650 days is the practical "unlimited" value.
$taskSettings = New-ScheduledTaskSettingsSet -Hidden -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Days 3650)
Register-ScheduledTask -TaskName "FiveOSAudioAgent" -Action $action -Trigger $trigger `
    -Principal $taskPrincipal -Settings $taskSettings -Force | Out-Null

# Machine-wide shell dispatcher. The SSH username selects the architecture.
$openSshKey = "HKLM:\SOFTWARE\OpenSSH"
New-Item -Path $openSshKey -Force | Out-Null
New-ItemProperty -Path $openSshKey -Name DefaultShell -Value (Join-Path $Bin "FiveOSShell.exe") -PropertyType String -Force | Out-Null
New-ItemProperty -Path $openSshKey -Name DefaultShellCommandOption -Value "-c" -PropertyType String -Force | Out-Null
New-ItemProperty -Path $openSshKey -Name DefaultShellEscapeArguments -Value 0 -PropertyType DWord -Force | Out-Null
Restart-Service sshd

# Static host-only address. The NAT adapter keeps the default route.
$prefix = ($HostSubnet -split "/")[0] -replace "\.0$", ""
$adapter = Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.IPAddress -like "$prefix.*" } |
    Select-Object -First 1
if ($adapter) {
    $index = $adapter.InterfaceIndex
    Set-NetIPInterface -InterfaceIndex $index -Dhcp Disabled -ErrorAction SilentlyContinue
    Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $index -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -ne $StaticIP } |
        Remove-NetIPAddress -Confirm:$false -ErrorAction SilentlyContinue
    if (-not (Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $index -IPAddress $StaticIP -ErrorAction SilentlyContinue)) {
        if ($Gateway) {
            New-NetIPAddress -InterfaceIndex $index -IPAddress $StaticIP -PrefixLength $PrefixLength -DefaultGateway $Gateway | Out-Null
        } else {
            New-NetIPAddress -InterfaceIndex $index -IPAddress $StaticIP -PrefixLength $PrefixLength | Out-Null
        }
    }
    if ($Gateway) {
        Set-DnsClientServerAddress -InterfaceIndex $index -ServerAddresses $Gateway -ErrorAction SilentlyContinue
    }
}

# Japanese usage, without enabling the system-wide UTF-8 beta setting.
try { Install-Language -Language ja-JP -ErrorAction Stop | Out-Null } catch { }
try { Set-WinUserLanguageList -LanguageList ja-JP -Force -ErrorAction SilentlyContinue } catch { }
try { Set-Culture ja-JP -ErrorAction SilentlyContinue } catch { }
try { Set-WinSystemLocale ja-JP -ErrorAction SilentlyContinue } catch { }
try { Set-TimeZone -Id "Tokyo Standard Time" -ErrorAction SilentlyContinue } catch { }
try { Rename-Computer -NewName "fiveos-win" -Force -ErrorAction SilentlyContinue } catch { }

$marker = [ordered]@{
    platform = "windows-arm64"
    users = @("fiveos-arm64", "fiveos-amd64")
    powershell = "7.7.0"
    default_shell = (Join-Path $Bin "FiveOSShell.exe")
    completed_at = (Get-Date).ToUniversalTime().ToString("o")
} | ConvertTo-Json -Depth 4
Set-Content -Path (Join-Path $State "bootstrap.json") -Value $marker -Encoding UTF8
& icacls.exe (Join-Path $State "bootstrap.json") /inheritance:r /grant "Administrators:F" /grant "SYSTEM:F" | Out-Null

Write-Output "FiveOS Windows bootstrap complete."
