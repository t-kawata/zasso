# FiveOS Windows target self-check.
#
# Builds and runs Rust, C, and C++ where the selected toolchain is present,
# then checks Node.js, Git, and byte-level Unicode handling. Prints GATE lines
# and a final RESULT line.

$ErrorActionPreference = "Continue"
$Work = Join-Path $env:TEMP ("fiveos-check-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $Work | Out-Null
$Failures = 0

function Ok([string]$Name) { Write-Output "GATE=$Name ok" }
function Bad([string]$Name) { Write-Output "GATE=$Name fail"; $script:Failures++ }

$arch = [System.Runtime.InteropServices.RuntimeInformation]::ProcessArchitecture
Write-Output "ARCH=$arch"

# Rust: build, run, and verify a failing test propagates.
if (Get-Command cargo -ErrorAction SilentlyContinue) {
    Push-Location $Work
    cargo new --quiet rustcheck 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) {
        Push-Location rustcheck
        cargo build --quiet 2>$null | Out-Null
        $build = $LASTEXITCODE
        cargo run --quiet 2>$null | Out-Null
        $run = $LASTEXITCODE
        $testCode = @(
            '#[cfg(test)]'
            'mod tests {'
            '    #[test]'
            '    fn deliberately_fails() { assert_eq!(1, 2); }'
            '}'
        )
        $testCode | Add-Content -Path "src\main.rs" -Encoding ASCII
        cargo test --quiet 2>$null | Out-Null
        $test = $LASTEXITCODE
        Pop-Location
        if ($build -eq 0 -and $run -eq 0 -and $test -ne 0) { Ok "G08" } else { Bad "G08" }
    } else {
        Bad "G08"
        Pop-Location
    }
    Pop-Location
} else {
    Bad "G08"
}

# C and C++ through the selected MSVC target.
if (Get-Command cl -ErrorAction SilentlyContinue) {
    Push-Location $Work
    Set-Content -Path "a.c" -Value "int main(void){return 0;}" -Encoding ASCII
    cl /nologo /Fe:a.exe a.c 2>$null | Out-Null
    $cBuild = $LASTEXITCODE
    & .\a.exe 2>$null | Out-Null
    $cOk = ($cBuild -eq 0) -and (Test-Path "a.exe") -and ($LASTEXITCODE -eq 0)
    if ($cOk) { Ok "G09c" } else { Bad "G09c" }
    Set-Content -Path "a.cpp" -Value "#include <iostream>`nint main(){std::cout << 1; return 0;}" -Encoding ASCII
    cl /nologo /EHsc /Fe:a++.exe a.cpp 2>$null | Out-Null
    $cppBuild = $LASTEXITCODE
    & .\a++.exe 2>$null | Out-Null
    $cppOk = ($cppBuild -eq 0) -and (Test-Path "a++.exe") -and ($LASTEXITCODE -eq 0)
    if ($cppOk) { Ok "G09cpp" } else { Bad "G09cpp" }
    Pop-Location
} else {
    Bad "G09c"
    Bad "G09cpp"
}

if (Get-Command node -ErrorAction SilentlyContinue) {
    node -e "process.exit(process.arch ? 0 : 1)" 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { Ok "G10node" } else { Bad "G10node" }
} else {
    Bad "G10node"
}

if (Get-Command git -ErrorAction SilentlyContinue) {
    Push-Location $Work
    git init -q repo 2>$null | Out-Null
    Push-Location repo
    git config user.email fiveos@example.invalid
    git config user.name FiveOS
    $text = "こんにちは😀e" + [char]0x0301
    [IO.File]::WriteAllText((Join-Path (Get-Location) "日本語 file.txt"), $text, (New-Object System.Text.UTF8Encoding -ArgumentList $false))
    git add . 2>$null | Out-Null
    git commit -qm check 2>$null | Out-Null
    $gitOk = $LASTEXITCODE -eq 0
    Pop-Location
    Pop-Location
    if ($gitOk) { Ok "G10git" } else { Bad "G10git" }
} else {
    Bad "G10git"
}

$source = Join-Path $Work "unicode.txt"
$text = "ASCII 日本語 😀 e" + [char]0x0301
[IO.File]::WriteAllText($source, $text, (New-Object System.Text.UTF8Encoding -ArgumentList $false))
$directory = Join-Path $Work "日本語 ディレクトリ"
New-Item -ItemType Directory -Force -Path $directory | Out-Null
$destination = Join-Path $directory "ファイル 名.txt"
Copy-Item -Path $source -Destination $destination -Force
$sourceBytes = [IO.File]::ReadAllBytes($source)
$destinationBytes = [IO.File]::ReadAllBytes($destination)
if ([Convert]::ToBase64String($sourceBytes) -eq [Convert]::ToBase64String($destinationBytes)) {
    Ok "G11"
} else {
    Bad "G11"
}

Remove-Item $Work -Recurse -Force -ErrorAction SilentlyContinue

if ($Failures -eq 0) {
    Write-Output "RESULT=ok"
    exit 0
}
Write-Output "RESULT=fail failures=$Failures"
exit 1
