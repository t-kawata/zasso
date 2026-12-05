---
type: "Page"
title: "6. Exact Windows/x64 MSVC build"
description: "`lane/windows-build.ps1` uses original `windows-dev.ps1` helper; standard builder; toolkit path/work required. Stages Opus x64 static /MD via Visual Studio 18 2026 CMake, PJSIP solution dependency gra"
sources: 
  - resource: "sources/pjsip-build-guide.md"
    id: "pjsip-build-guide-9"
    title: "6. Exact Windows/x64 MSVC build"
  - resource: "sources/revision-input.md"
    id: "revision-6-exact-windows-x64-msvc-build"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "71dc6610446b6e8975733c912aa905c9261abae0101e175cfd74c540f394adcb"
x-requires: [pages/pjsip-build-guide/3-source-acquisition-freeze-once-identical-per-lane, pages/pjsip-build-guide/1-contract-and-filesystem]
x-source-alias: "sources/pjsip-build-guide.md"
x-source-span: "207-239"
x-topic: "pjsip-build-guide"
---
## 6. Exact Windows/x64 MSVC build
`lane/windows-build.ps1` uses original `windows-dev.ps1` helper; standard builder; toolkit path/work required. Stages Opus x64 static /MD via Visual Studio 18 2026 CMake, PJSIP solution dependency graph `/t:pjsua` Release|x64 then combined-lib project (ensures transitive sources built), combined archive machine check, merged configured headers, C probe native compile+execution, evidence tar. `/m:4`, v145 (v143 only if installed), detected installed SDK recorded. For byte-reproducible baseline pin exact SDK/toolset instead of highest installed: source script Get-Sdk returns selected highest; final environment lock must match. Script doesn't install SDK or rewrite project architecture. Absent Release|x64 => stop/inspect actual tagged solution, not invent an x64 target.

```bash
cd "$LAB"
python3 lab.py exec windows --seconds 28800 --ps "& C:/ci/work/native/$RUN/kit/lane/windows-build.ps1 -Phase all -Work C:/ci/work/native/$RUN -Src C:/ci/work/native/$RUN/pjproject -OpusSrc C:/ci/work/native/$RUN/opus -Kit C:/ci/work/native/$RUN/kit"
python3 lab.py get windows "C:/ci/work/native/$RUN/stage.tar.gz" "$HOME/pjsip-rust-kit/out/$RUN-windows-stage.tar.gz"
```
Build flags: `/p:Configuration=Release /p:Platform=x64 /p:BuildToolset=v145 /p:PlatformToolset=v145 /p:BuildProjectReferences=true /p:WindowsTargetPlatformVersion=ACTUAL /p:WholeProgramOptimization=false`. `BuildToolset` is PJSIP property per documentation; also standard PlatformToolset override. Fresh source REQUIRED: archive discovery expects exactly1 combined lib under pjproject/lib; rejects stale Debug/x86 duplicates. Header union roots pjlib/include, pjlib-util/include, pjnath/include, pjmedia/include, pjsip/include; collisions require identical content. Library name actual target suffix discovered, not hard-coded versioned filename.

Windows config_site.h: PJSUA_MAX_ACC32, SSL+Schannel, Opus1 + exact Opus library basename `opus.lib`, video0, WebRTC AEC/AEC3 0. Match compiler `/D` from pinned win64 props: helper lists `PJ_WIN32=1,WIN64,PJ_WIN64=1,PJ_M_X86_64=1`; confirm actual source props. Header compilation /MD; C probe links combined archive+opus and explicit Windows OS libs. Exact definitions+system lib list carried into Rust bundle; don't guess include-only `PJ_WIN32` is enough without checking source architecture. MSVC headers/COFF probe/later Rust ABI size+alignment+offset gates detect mismatch, but not full arbitrary API coverage.

Static combined archive `libpjproject-TARGET-CONFIG.lib` contains project libraries; not a DLL import library. Opus still separate `.lib`; OS libraries still SDK imports. `.lib` extension alone ambiguous: `dumpbin /headers`/members/symbols and link probe prove intended kind/arch. No copying some random third_party .lib until links stop failing. OpenSSL DLL not needed for Schannel profile; Windows-native TLS uses system trust/configuration semantics different from OpenSSL; higher-level cert policy tests still required.

### 6.1 Upstream Windows native suite supplement
Combined-lib/probe isn't full native regression. Build suite projects with same config/SDK/env/Opus search paths; exact project discovered+validated. Example inside initialized developer PS with `$Src,$OpusPrefix` defined:
```powershell
$env:INCLUDE="$OpusPrefix\include;$env:INCLUDE"; $env:LIB="$OpusPrefix\lib;$env:LIB"
foreach($m in @('pjlib','pjlib-util','pjnath','pjmedia','pjsip')) {
 $projects=@(Get-ChildItem "$Src\$m\build" -Filter '*test*.vcxproj')
 if($projects.Count -ne 1){throw "test project discovery ambiguous: $m; inspect source and select exact project"}
 Native msbuild.exe @($projects[0].FullName,'/m:4','/p:Configuration=Release','/p:Platform=x64','/p:BuildToolset=v145','/p:PlatformToolset=v145')
 $exe=@(Get-ChildItem "$Src\$m\bin" -Filter '*test*.exe')
 if($exe.Count -ne 1){throw "test executable discovery ambiguous: $m"}
 Push-Location "$Src\$m\bin"
 try { Native $exe[0].FullName @() } finally { Pop-Location }
}
```
Pass same exact SDK override if source props choose a different installed SDK. Whole operation under original lab exec timeout; log all suites. If suite project depends on solution-only graph, build inspected solution target by its project name first (same rationale as pjsua); no silent omission. Device-dependent tests vs headless required subset recorded as §5.3. C probe/FFI tests required regardless of optional full-suite result. No claim this generic discovery replaces inspection when several projects/binaries exist.

### 6.2 CRT / diagnostic variants
Do not build PJSIP Debug /MTd + Opus Release/MD + Rust default MSVC together. Baseline Release/MD also used by Rust `cargo test` debug build. Native diagnostic variant: create fresh source tree, compatible /MD native config with /Zi/PDB and no LTCG as approved; ensure native artifacts/metadata under separate content ID. Keep full compile/link logs showing actual /MD or /MDd flags. `/DEFAULTLIB` directives `dumpbin /directives` may supplement but not fully prove every object setting. Do not use `/NODEFAULTLIB` or `/FORCE:MULTIPLE` to hide mismatch; unresolved libs/LNK2038 are evidence, not nuisance. PDBs included when produced; don't promise Release generates them automatically.

### 6.3 Windows ARM64 MSVC (native)
Host: Windows 11 ARM64, native ARM64. Use the existing fiveos Build Tools tree (`C:\fiveos\vs`, or the path reported by `vswhere`); do not install a second Build Tools instance. Import the ARM64 environment with `VsDevCmd.bat -host_arch=arm64 -arch=arm64` and confirm `cl.exe` resolves under `HostARM64\ARM64`.

Opus: CMake `-G "Visual Studio 18 2026" -A ARM64 -DCMAKE_BUILD_TYPE=Release` with `OPUS_BUILD_SHARED_LIBRARY=OFF`, `OPUS_BUILD_TESTING=OFF`, `OPUS_BUILD_PROGRAMS=OFF`. Stage `opus.lib` under `deps/opus/lib` and the flat headers under `third_party/opus` so the vs14 projects resolve `<opus/opus.h>` without project edits.

PJSIP: the same library-project list as §6, built with `MSBuild pjproject-vs14.sln /m:4 /t:<library projects> /p:Configuration=Release /p:Platform=ARM64 /p:BuildToolset=v145 /p:PlatformToolset=v145 /p:WholeProgramOptimization=false`. Match archives with `*-ARM64-ARM64-*-Release.lib`; the x64 lane keeps `*-x86_64-x64-*-Release.lib`. Discover the actual target suffix; do not hard-code a versioned filename. A missing ARM64 configuration means stop and inspect the tagged solution, not invent one.

`config_site.h` is the §6 set (PJSUA limits, Schannel, Opus, SRTP, video 0, WebRTC AEC/AEC3 0). The native probe defines `PJ_M_ARM64=1`; `_WIN32` and `_M_ARM64` come from the MSVC ARM64 compiler, and `PJ_WIN32`/`PJ_WIN64` are auto-detected by the PJSIP headers. Do not define `PJ_M_X86_64`; explicit `PJ_WIN32`/`PJ_WIN64` definitions are optional and must match the project. Compile with `/MD`, link the staged contract archives plus Opus and the Windows OS import libraries, run the probe on the target, and require `PJSIP_PROBE_OK`. Prove every contract archive with `dumpbin /headers`; the machine must read `ARM64`, not `x64` or `8664`.

Stage under `vendor/prebuilt/aarch64-pc-windows-msvc` with `BUILD-RECORD.json`, `native-manifest.json`, `link-closure.json`, `PROBE.txt`, and SHA-256 sidecars. Evidence: compiler banner, `dumpbin` machine lines, probe output, fiveos Build Tools path, Windows SDK version, and the Opus generator/architecture. The stage root is local to the fiveos Windows VM; retrieve it with a verified copy.

[^pjsip-build-guide-9]

[^pjsip-build-guide-9]: 6. Exact Windows/x64 MSVC build — sources/pjsip-build-guide.md, lines 207-239.

### 6.4 Windows ARM64 evidence on this host
The fiveos Build Tools tree is Visual Studio 18 2026 under `C:\fiveos\vs`; `HostARM64` `cl.exe` is 19.52.37029; the build uses `/p:BuildToolset=v145 /p:PlatformToolset=v145`; `dumpbin /headers` reports machine `AA64` (ARM64) for the contract archives; the native probe prints `PJSIP_PROBE_OK`; manifest `75f759b5f06d8dca5f50bf138747a1c42ab154f498559f8396fdeccf002bc753`.
`pjsua_core.c` is compiled with `/Od` because Visual Studio 18 ARM64 `cl.exe` raises C1001 at `pjsua_core.c:2030` under `/O1` and `/O2`. The switch is per-file through `ForceImportAfterCppTargets=od.targets`; every other source keeps `/O2`; `native-manifest.json` records `patches: []` and the pinned archive hash `065fe06c06788d97c35f563796d59f00ce52fe9558a52d7b490a042a966facce`.
