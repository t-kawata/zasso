---
type: "Procedure"
title: "payload/windows/toolchain.ps1"
description: "Execution asset shipped with the FiveOS bundle: payload/windows/toolchain.ps1."
sources: 
  - resource: "payload/windows/toolchain.ps1"
    id: "exec-asset-windows-toolchain-ps1"
    title: "payload/windows/toolchain.ps1"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-kind: "text"
x-asset-path: "payload/windows/toolchain.ps1"
x-asset-sha256: "9c87978c45ba2faa033cabb2e926ddd33ddf283b9ce0b2d05edcd219b78a13ac"
x-content-sha256: "b90303d22421612de249d1946364af743c0e43e83b12854aff137481f0e17d21"
x-requires: [pages/fiveos-readme/files]
x-source-span: "1-397"
x-topic: "assets"
---
## payload/windows/toolchain.ps1

Execution asset shipped with the FiveOS bundle: payload/windows/toolchain.ps1.

- role: Procedure
- governing concept: [Files](../fiveos-readme/files.md) (pages/fiveos-readme/files)
- asset hash: `9c87978c45ba2faa033cabb2e926ddd33ddf283b9ce0b2d05edcd219b78a13ac`
- source span: lines 1-397

```powershell
# FiveOS Windows toolchain provisioning.
#
# Installs per-architecture Node.js, Git, CMake, Ninja, Rust targets, and one
# MSVC Build Tools installation with both ARM64 and x64 components. Installs
# into C:\fiveos so the two architecture contexts never collide.

[CmdletBinding()]
param(
    [string]$NodeVersion = "26.13.1",
    [string]$GitVersion = "2.56.1",
    [string]$CMakeVersion = "4.5.0",
    [string]$NinjaVersion = "1.13.2",
    [string]$LlvmVersion = "23.1.7",
    [string]$RustupVersion = "1.29.3"
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Root = "C:\fiveos"
$Tools = Join-Path $Root "tools"
$State = Join-Path $Root "state"
foreach ($path in @($Tools, $State)) { New-Item -ItemType Directory -Force -Path $path | Out-Null }

function Get-File([string]$Url, [string]$OutFile) {
    Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $OutFile
}

function Assert-Hash([string]$Path, [string]$Expected) {
    if (-not $Expected) { return }
    $actual = (Get-FileHash -Algorithm SHA256 -Path $Path).Hash.ToLowerInvariant()
    if ($actual -ne $Expected.ToLowerInvariant()) {
        throw "SHA-256 mismatch: $Path"
    }
}

function Expand-Zip([string]$Zip, [string]$Destination) {
    New-Item -ItemType Directory -Force -Path $Destination | Out-Null
    Expand-Archive -Path $Zip -DestinationPath $Destination -Force
}

# LLVM/libclang: bindgen loads libclang.dll in-process, so each Windows
# architecture needs a matching DLL. Official LLVM Windows releases carry a
# Sigstore attestation instead of an Authenticode signature; the attested
# SHA-256 is the authenticity root and the Authenticode status is recorded.
$LlvmPaths = @{
    "arm64" = "C:\fiveos\tools\llvm-arm64"
    "amd64" = "C:\fiveos\tools\llvm-amd64"
}
$LlvmReleases = @{
    "arm64" = @{
        Name = "LLVM-$LlvmVersion-woa64.msi"
        Sha256 = "27bc304f1e9244c48c057f97170a7414e6b620bd5d7b9cdcfb137836d554f325"
    }
    "amd64" = @{
        Name = "LLVM-$LlvmVersion-win64.msi"
        Sha256 = "cd0b22824b56c238f1049d87d62e849469b1cc8e8101b594e1d96d66d12ddbac"
    }
}

function Find-LibClang([string]$Root) {
    if (-not (Test-Path $Root)) { return $null }
    $found = Get-ChildItem -Path $Root -Filter "libclang.dll" -Recurse -ErrorAction SilentlyContinue |
        Where-Object { $_.Directory.Name -eq "bin" } | Select-Object -First 1
    if ($found) { return $found.FullName }
    return $null
}

function Get-PeMachine([string]$Path) {
    $stream = [IO.File]::OpenRead($Path)
    try {
        $reader = New-Object IO.BinaryReader($stream)
        $stream.Position = 0x3C
        $peOffset = $reader.ReadInt32()
        $stream.Position = $peOffset + 4
        return $reader.ReadUInt16()
    } finally {
        $stream.Dispose()
    }
}

function Find-PeLibClang([string]$Root, [int]$Machine) {
    if (-not (Test-Path $Root)) { return $null }
    foreach ($dll in Get-ChildItem -Path $Root -Filter "libclang.dll" -Recurse -ErrorAction SilentlyContinue) {
        if ((Get-PeMachine $dll.FullName) -eq $Machine) { return $dll.FullName }
    }
    return $null
}

function Assert-LlvmAttestation([string]$Name, [string]$Expected) {
    $url = "https://github.com/llvm/llvm-project/releases/download/llvmorg-$LlvmVersion/$Name.jsonl"
    $bundle = Join-Path $env:TEMP ("fiveos-" + $Name + ".jsonl")
    Get-File $url $bundle
    $document = Get-Content $bundle -Raw | ConvertFrom-Json
    $payloadJson = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($document.dsseEnvelope.payload))
    $payload = $payloadJson | ConvertFrom-Json
    $subject = $payload.subject | Where-Object { $_.name -eq $Name } | Select-Object -First 1
    if (-not $subject) { throw "LLVM attestation names no subject: $Name" }
    if ($subject.digest.sha256.ToLowerInvariant() -ne $Expected.ToLowerInvariant()) {
        throw "LLVM attestation digest mismatch: $Name"
    }
    Remove-Item $bundle -Force
}

function Assert-LlvmAuthenticode([string]$Path) {
    $signature = Get-AuthenticodeSignature -FilePath $Path
    $status = $signature.Status.ToString()
    # Official LLVM MSIs are NotSigned; any other non-Valid status means the
    # file was modified or the signature chain is untrusted.
    if ($status -ne "Valid" -and $status -ne "NotSigned") {
        throw "LLVM Authenticode verification failed for $($Path): $status"
    }
    return $status
}

function Install-Llvm([string]$Arch) {
    $release = $LlvmReleases[$Arch]
    $target = $LlvmPaths[$Arch]
    $msi = Join-Path $env:TEMP $release.Name
    $url = "https://github.com/llvm/llvm-project/releases/download/llvmorg-$LlvmVersion/$($release.Name)"
    Get-File $url $msi
    Assert-Hash $msi $release.Sha256
    Assert-LlvmAttestation $release.Name $release.Sha256
    $authenticode = Assert-LlvmAuthenticode $msi
    New-Item -ItemType Directory -Force -Path $target | Out-Null
    # An administrative install expands the package tree under TARGETDIR without
    # registering LLVM in Add/Remove Programs or touching Program Files.
    $process = Start-Process msiexec.exe -ArgumentList @("/a", "`"$msi`"", "/qn", "TARGETDIR=`"$target`"") -Wait -PassThru
    if ($process.ExitCode -ne 0) {
        throw "LLVM administrative install failed ($Arch): $($process.ExitCode)"
    }
    Remove-Item $msi -Force
    $dll = Find-LibClang $target
    if (-not $dll) { throw "libclang.dll not found under $target" }
    return [ordered]@{
        libclang = $dll
        libclang_path = (Split-Path $dll -Parent)
        authenticode = $authenticode
    }
}

function Install-VsLlvmFallback([string]$Arch) {
    # The VS component is acceptable only when it carries a DLL for the target
    # PE machine; an x64-only tree cannot satisfy the ARM64 context.
    $machine = if ($Arch -eq "arm64") { 0xAA64 } else { 0x8664 }
    $llvmRoot = Join-Path $vsRoot "VC\Tools\Llvm"
    $dll = Find-PeLibClang $llvmRoot $machine
    if ($dll) { return $dll }
    $installer = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\setup.exe"
    if (-not (Test-Path $installer)) { return $null }
    $process = Start-Process -FilePath $installer -ArgumentList @(
        "modify", "--installPath", $vsRoot,
        "--add", "Microsoft.VisualStudio.Component.VC.Llvm.Clang",
        "--quiet", "--wait", "--norestart"
    ) -Wait -PassThru
    if ($process.ExitCode -ne 0 -and $process.ExitCode -ne 3010) { return $null }
    return (Find-PeLibClang $llvmRoot $machine)
}

function Install-LlvmArchitecture([string]$Arch) {
    $target = $LlvmPaths[$Arch]
    $dll = Find-LibClang $target
    if ($dll) {
        return [ordered]@{
            libclang = $dll
            libclang_path = (Split-Path $dll -Parent)
            authenticode = "already-present"
        }
    }
    try {
        return (Install-Llvm $Arch)
    } catch {
        Write-Warning "Official LLVM install failed for ${Arch}: $($_.Exception.Message)"
        $fallback = Install-VsLlvmFallback $Arch
        if (-not $fallback) { throw "No architecture-matched libclang.dll available for $Arch" }
        return [ordered]@{
            libclang = $fallback
            libclang_path = (Split-Path $fallback -Parent)
            authenticode = "vs-component"
        }
    }
}

function Set-EnvironmentValue([string]$Arch, [string]$Name, [string]$Value) {
    $file = Join-Path $State ("env-" + $Arch + ".env")
    $lines = @(Get-Content $file | Where-Object { $_ -notmatch "^$([regex]::Escape($Name))=" })
    $lines += "$Name=$Value"
    Set-Content -Path $file -Value $lines -Encoding ASCII
}

# Node.js: official per-architecture ZIPs, verified against SHASUMS256.
function Install-Node([string]$Arch) {
    $target = Join-Path $Tools ("node-" + $Arch)
    if (Test-Path (Join-Path $target "node.exe")) { return }
    $name = "node-v$NodeVersion-win-$Arch.zip"
    $base = "https://nodejs.org/dist/v$NodeVersion"
    $zip = Join-Path $env:TEMP $name
    $sums = Join-Path $env:TEMP "fiveos-node-shasums.txt"
    Get-File "$base/$name" $zip
    Get-File "$base/SHASUMS256.txt" $sums
    $expected = (Get-Content $sums | Where-Object { $_ -match [regex]::Escape($name) } |
        ForEach-Object { ($_ -split "\s+")[0] } | Select-Object -First 1)
    Assert-Hash $zip $expected
    $temp = Join-Path $env:TEMP ("fiveos-node-" + $Arch)
    Expand-Zip $zip $temp
    New-Item -ItemType Directory -Force -Path $target | Out-Null
    Copy-Item -Path (Join-Path $temp "node-v$NodeVersion-win-$Arch\*") -Destination $target -Recurse -Force
    Remove-Item $temp -Recurse -Force
    Remove-Item $zip, $sums -Force
}

# Git for Windows: portable self-extracting archives.
function Install-Git([string]$Arch, [string]$Suffix) {
    $target = Join-Path $Tools ("git-" + $Arch)
    if (Test-Path (Join-Path $target "cmd\git.exe")) { return }
    $name = "PortableGit-$GitVersion-$Suffix.7z.exe"
    $url = "https://github.com/git-for-windows/git/releases/download/v$GitVersion.windows.1/$name"
    $exe = Join-Path $env:TEMP $name
    Get-File $url $exe
    & $exe "-o$target" "-y" | Out-Null
    Remove-Item $exe -Force
}

function Install-CMake([string]$Arch, [string]$Suffix) {
    $target = Join-Path $Tools ("cmake-" + $Arch)
    if (Test-Path (Join-Path $target "bin\cmake.exe")) { return }
    $name = "cmake-$CMakeVersion-windows-$Suffix.zip"
    $url = "https://github.com/Kitware/CMake/releases/download/v$CMakeVersion/$name"
    $zip = Join-Path $env:TEMP $name
    Get-File $url $zip
    $temp = Join-Path $env:TEMP ("fiveos-cmake-" + $Arch)
    Expand-Zip $zip $temp
    New-Item -ItemType Directory -Force -Path $target | Out-Null
    $inner = Get-ChildItem -Path $temp -Directory | Select-Object -First 1
    Copy-Item -Path (Join-Path $inner.FullName "*") -Destination $target -Recurse -Force
    Remove-Item $temp -Recurse -Force
    Remove-Item $zip -Force
}

function Install-Ninja([string]$Arch, [string]$Suffix) {
    $target = Join-Path $Tools ("ninja-" + $Arch)
    if (Test-Path (Join-Path $target "ninja.exe")) { return }
    $name = "ninja-$Suffix.zip"
    $url = "https://github.com/ninja-build/ninja/releases/download/v$NinjaVersion/$name"
    $zip = Join-Path $env:TEMP $name
    Get-File $url $zip
    Expand-Zip $zip $target
    Remove-Item $zip -Force
}

Install-Node "arm64"
Install-Node "x64"
Install-Git "arm64" "arm64"
Install-Git "amd64" "64-bit"
Install-CMake "arm64" "arm64"
Install-CMake "amd64" "x86_64"
Install-Ninja "arm64" "winarm64"
Install-Ninja "amd64" "win"

# Rust: one ARM64 rustup host with both Windows MSVC targets.
$rustRoot = Join-Path $Tools "rust"
$env:CARGO_HOME = Join-Path $rustRoot "cargo"
$env:RUSTUP_HOME = Join-Path $rustRoot "rustup"
if (-not (Test-Path (Join-Path $env:CARGO_HOME "bin\rustc.exe"))) {
    $url = "https://static.rust-lang.org/rustup/dist/aarch64-pc-windows-msvc/rustup-init.exe"
    # rustup-init infers its role from argv[0]; the file must keep this name.
    $exe = Join-Path $env:TEMP "rustup-init.exe"
    Remove-Item (Join-Path $env:TEMP "fiveos-rustup-init.exe") -Force -ErrorAction SilentlyContinue
    Get-File $url $exe
    Get-File "$url.sha256" "$exe.sha256"
    $expected = ((Get-Content "$exe.sha256" -Raw) -split "\s+")[0]
    Assert-Hash $exe $expected
    & $exe -y --no-modify-path --default-toolchain stable --profile minimal -c rustfmt -c clippy | Out-Null
    Remove-Item $exe, "$exe.sha256" -Force
}
& (Join-Path $env:CARGO_HOME "bin\rustup.exe") target add aarch64-pc-windows-msvc | Out-Null
& (Join-Path $env:CARGO_HOME "bin\rustup.exe") target add x86_64-pc-windows-msvc | Out-Null

# A previous run may have left the bootstrapper running. Two installers must
# not compete for the same files.
if (Get-Process vs_setup_bootstrapper -ErrorAction SilentlyContinue) {
    Write-Output "Waiting for the existing Visual Studio installer..."
    $deadline = (Get-Date).AddMinutes(60)
    while ((Get-Date) -lt $deadline -and (Get-Process vs_setup_bootstrapper -ErrorAction SilentlyContinue)) {
        Start-Sleep -Seconds 10
    }
}

# A Build Tools installation is usable when its environment script and both
# target compilers exist. vswhere is authoritative when present, but an
# installation directed with --installPath does not always create it, so the
# compiler tree itself must also count as proof of readiness.
function Test-BuildToolsReady([string]$Root) {
    if (-not (Test-Path (Join-Path $Root "Common7\Tools\VsDevCmd.bat"))) { return $false }
    $arm64 = Get-ChildItem (Join-Path $Root "VC\Tools\MSVC\*\bin\Hostarm64\arm64\cl.exe") -ErrorAction SilentlyContinue | Select-Object -First 1
    $x64 = Get-ChildItem (Join-Path $Root "VC\Tools\MSVC\*\bin\Hostarm64\x64\cl.exe") -ErrorAction SilentlyContinue | Select-Object -First 1
    return [bool]($arm64 -and $x64)
}

# MSVC Build Tools: official evergreen bootstrapper, Authenticode-verified.
$vsRoot = "C:\fiveos\vs"
$needsVs = -not (Test-BuildToolsReady $vsRoot)
$vswhere = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\vswhere.exe"
if ($needsVs -and (Test-Path $vswhere)) {
    $found = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.ARM64 Microsoft.VisualStudio.Component.VC.Tools.x86.x64 Microsoft.VisualStudio.Component.Windows11SDK.26100 -property installationPath
    if ($found -and (Test-BuildToolsReady $found)) { $needsVs = $false; $vsRoot = $found }
}
if ($needsVs) {
    $bootstrapper = Join-Path $env:TEMP ("fiveos-vs_buildtools-" + [guid]::NewGuid().ToString("N") + ".exe")
    Get-File "https://aka.ms/vs/stable/vs_BuildTools.exe" $bootstrapper
    $signature = Get-AuthenticodeSignature -FilePath $bootstrapper
    if ($signature.Status -ne "Valid") {
        throw "The Visual Studio bootstrapper signature is not valid: $($signature.Status)"
    }
    $arguments = @(
        "--quiet", "--wait", "--norestart", "--nocache",
        "--installPath", $vsRoot,
        "--add", "Microsoft.VisualStudio.Workload.VCTools",
        "--add", "Microsoft.VisualStudio.Component.VC.Tools.ARM64",
        "--add", "Microsoft.VisualStudio.Component.VC.Tools.x86.x64",
        "--add", "Microsoft.VisualStudio.Component.Windows11SDK.26100"
    )
    $process = Start-Process -FilePath $bootstrapper -ArgumentList $arguments -Wait -PassThru
    if ($process.ExitCode -ne 0 -and $process.ExitCode -ne 3010) {
        throw "Visual Studio Build Tools installation failed: $($process.ExitCode)"
    }
    Remove-Item $bootstrapper -Force
}

# Both compilers are part of the contract; a partial Build Tools install must
# fail here rather than during the first native build.
if (-not (Test-BuildToolsReady $vsRoot)) {
    throw "Build Tools is incomplete: cl.exe is missing for ARM64 or x64 under $vsRoot"
}

# libclang is independent of MSVC and is installed before the environment
# capture so LIBCLANG_PATH lands in both env files.
$llvm = [ordered]@{}
foreach ($arch in @("arm64", "amd64")) {
    $llvm[$arch] = Install-LlvmArchitecture $arch
    if (-not (Test-Path $llvm[$arch].libclang)) {
        throw "libclang.dll is missing for $arch after installation"
    }
}

# Capture the MSVC environment for each SSH architecture.
function Capture-Environment([string]$Arch) {
    $vsDevCmd = Join-Path $vsRoot "Common7\Tools\VsDevCmd.bat"
    if (-not (Test-Path $vsDevCmd)) { throw "VsDevCmd.bat not found under $vsRoot" }
    $file = Join-Path $State ("env-" + $Arch + ".env")
    # VsDevCmd spells the 64-bit target "x64"; the SSH identity spells the
    # same architecture "amd64".
    $target = $Arch
    if ($Arch -eq "amd64") { $target = "x64" }
    $command = "call `"$vsDevCmd`" -no_logo -host_arch=arm64 -arch=$target >nul 2>&1 && set"
    $lines = & cmd.exe /c $command
    if ($LASTEXITCODE -ne 0) {
        $vcvars = Join-Path $vsRoot "VC\Auxiliary\Build\vcvarsall.bat"
        if ($Arch -eq "x64") { $triplet = "arm64_x64" } else { $triplet = "arm64" }
        $command = "call `"$vcvars`" $triplet >nul 2>&1 && set"
        $lines = & cmd.exe /c $command
        if ($LASTEXITCODE -ne 0) { throw "Visual C++ environment setup failed for $Arch" }
    }
    $lines | Where-Object { $_ -match "^[A-Za-z_][A-Za-z0-9_]*=" } | Set-Content -Path $file -Encoding ASCII
    & icacls.exe $file /inheritance:r /grant "Administrators:F" /grant "SYSTEM:F" /grant "fiveos-arm64:R" /grant "fiveos-amd64:R" | Out-Null
}
Capture-Environment "arm64"
Capture-Environment "amd64"

# FiveOSShell.cs applies env-<arch>.env before PowerShell starts, so bindgen
# resolves libclang.dll for the matching target architecture.
foreach ($arch in @("arm64", "amd64")) {
    Set-EnvironmentValue $arch "LIBCLANG_PATH" $llvm[$arch].libclang_path
}

$marker = [ordered]@{
    platform = "windows-toolchain"
    node = $NodeVersion
    git = $GitVersion
    cmake = $CMakeVersion
    ninja = $NinjaVersion
    rustup = $RustupVersion
    llvm_version = $LlvmVersion
    llvm = [ordered]@{
        arm64 = $llvm["arm64"]
        amd64 = $llvm["amd64"]
    }
    libclang = [ordered]@{
        arm64 = $llvm["arm64"].libclang
        amd64 = $llvm["amd64"].libclang
    }
    msvc = $vsRoot
    completed_at = (Get-Date).ToUniversalTime().ToString("o")
} | ConvertTo-Json -Depth 4
Set-Content -Path (Join-Path $State "toolchain.json") -Value $marker -Encoding UTF8

Write-Output "FiveOS Windows toolchain complete."
```

[^exec-asset-windows-toolchain-ps1]

[^exec-asset-windows-toolchain-ps1]: payload/windows/toolchain.ps1 — lines 1-397.
