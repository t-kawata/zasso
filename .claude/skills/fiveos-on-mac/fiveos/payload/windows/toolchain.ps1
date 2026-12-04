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

$marker = [ordered]@{
    platform = "windows-toolchain"
    node = $NodeVersion
    git = $GitVersion
    cmake = $CMakeVersion
    ninja = $NinjaVersion
    rustup = $RustupVersion
    msvc = $vsRoot
    completed_at = (Get-Date).ToUniversalTime().ToString("o")
} | ConvertTo-Json -Depth 4
Set-Content -Path (Join-Path $State "toolchain.json") -Value $marker -Encoding UTF8

Write-Output "FiveOS Windows toolchain complete."
