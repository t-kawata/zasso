# EVOLVE-PJSIP-BUILD-WITH-ARM64

Edition: 2026-12-04.
Role: revision input for `/build-okf-skill update pjsip-build-okf docs/EVOLVE-PJSIP-BUILD-WITH-ARM64.md`.
Status: design input; not a final contract.
Language: English. ASCII only. No CJK. Repo-relative paths are authoritative.

## 0. Reading contract

- Every heading, table, bullet, and code block is claim-bearing.
- `MUST` denotes design intent for the build-guide revision; a generated guide is retrieval, not runtime certification.
- This document is the PJSIP build-guide revision source. It does not define the NAT laboratory or the consumer application.
- Direct edits to generated `okf/` concepts are prohibited. Use `/build-okf-bootstrap` or `/build-okf-skill` as specified by the installed skill state.
- If the `pjsip-build-okf` baseline is absent, restore it before applying this revision. If no canonical baseline exists, build a new skill from this document and record the bootstrap decision.

## 1. Goal

- Extend the PJSIP 2.17 native build guide from three lanes to five lanes.
- Existing lanes: Linux x86_64 GNU, macOS ARM64, Windows x86_64 MSVC.
- New lanes: Linux ARM64 GNU, Windows ARM64 MSVC.
- Keep the same source version, feature pins, artifact schema, manifest schema, and probe obligations.
- No CMake configuration of PJSIP itself. No MinGW. No Wine. No Mac-to-Windows cross-link. No remote runner.
- All computation is local to the target operating system.

## 2. Source-verified facts

| Id | Fact | Source |
|---|---|---|
| F-01 | PJSIP 2.17 is the pinned source. | `pjproject-2.17.tar.gz`; SHA-256 `065fe06c06788d97c35f563796d59f00ce52fe9558a52d7b490a042a966facce`. |
| F-02 | Opus 1.4 is the pinned static codec source. | `opus-1.4.tar.gz`; SHA-256 `c9b32b4253be5ae63d1ff16eea06b94b5f0f2951b7a02aceef58e3a3ce49c51f`. |
| F-03 | The PJSIP VS solution contains ARM64 configurations. | `pjproject-vs14.sln`; `pjlib/build/pjlib.vcxproj`. |
| F-04 | PJSIP ARM64 props set `TargetCPU=ARM64` and `PJ_M_ARM64=1`. | `build/vs/pjproject-vs14-arm64-common-defaults.props`; `build/vs/pjproject-vs14-common-config.props`. |
| F-05 | PJSIP VS library names use `$(ProjectName)-$(TargetCPU)-$(Platform)-vc14-$(Configuration)`. x64: `*-x86_64-x64-*`; ARM64: `*-ARM64-ARM64-*`. | `build/vs/pjproject-vs14-common-defaults.props`. |
| F-06 | PJSIP 2.17 `aconfigure.ac` handles `aarch64*` and `arm64*`. | PJSIP 2.17 `aconfigure.ac`. |
| F-07 | FiveOS Windows toolchain already installs MSVC Build Tools ARM64/x64, Windows 11 SDK 26100, CMake, Ninja, and the two Rust targets. | `fiveos/payload/windows/toolchain.ps1`. |
| F-08 | FiveOS Ubuntu has `build-essential`, `cmake`, `ninja-build`, `pkg-config`, `libasound2-dev`; it needs `libssl-dev` and `uuid-dev` for PJSIP. | `fiveos/payload/ubuntu/bootstrap.sh`; Dockerfile. |
| F-09 | The current Linux lane hard-codes `x86_64-unknown-linux-gnu` and `linux/amd64`. | `scripts/linux/build-linux.sh`. |
| F-10 | The current Windows lane hard-codes `Platform=x64`, `TargetCPU=x86_64`, and `*-x86_64-x64-*` library matching. | `scripts/windows/provision.ps1`. |

## 3. Lane matrix

| Lane | Host | Driver | TLS | CRT | CMake role |
|---|---|---|---|---|---|
| Linux x86_64 GNU | Ubuntu x86_64 | GNU `configure` + `make`, gcc | OpenSSL | n/a | none |
| macOS ARM64 | macOS ARM64 | GNU `configure` + `make`, Apple Clang | OpenSSL 3 | n/a | none |
| Windows x86_64 MSVC | Windows x86_64 or Windows ARM64 x64 emulation | Visual Studio 18 2026 MSBuild, v145, Release x64 | Schannel | `/MD` | static Opus only |
| Linux ARM64 GNU | Ubuntu ARM64 | GNU `configure` + `make`, gcc | OpenSSL | n/a | none |
| Windows ARM64 MSVC | Windows ARM64 | Visual Studio 18 2026 MSBuild, v145, Release ARM64 | Schannel | `/MD` | static Opus only |

- The fiveos Windows Build Tools tree on this host is Visual Studio 18 2026 with toolset v145.
- A lane uses v143 only if that toolset is actually installed on the host; it never installs a second Build Tools tree (NAT5-PB-08).
- The Windows lane records the actual toolset in the build record; a v143 claim without an installed v143 toolset is invalid.

## 4. Requirements

| Id | Requirement |
|---|---|
| NAT5-PB-01 | The guide documents all five lanes and the exact host/toolchain for each. |
| NAT5-PB-02 | Linux ARM64 uses native `./configure`, `make dep`, `make`; target name is read from `build.mak`, not assumed. |
| NAT5-PB-03 | Linux ARM64 stages `libssl.a`, `libcrypto.a`, `libuuid.a`, and `libopus.a`; ALSA remains dynamic. |
| NAT5-PB-04 | Windows ARM64 uses `MSBuild pjproject-vs14.sln` with `/p:Platform=ARM64`, `/p:Configuration=Release`, `/p:BuildToolset=v145`, `/p:PlatformToolset=v145`. The v145 toolset is the one installed by the fiveos Visual Studio 18 2026 Build Tools tree; v143 is used only if it is actually installed on the host. |
| NAT5-PB-05 | Windows ARM64 Opus is built with CMake `-G "Visual Studio 18 2026" -A ARM64`. |
| NAT5-PB-06 | Windows ARM64 library matching uses `*-ARM64-ARM64-*-Release.lib`; x64 remains `*-x86_64-x64-*-Release.lib`. |
| NAT5-PB-07 | Windows ARM64 probe uses `PJ_M_ARM64=1`; `_WIN32`/`_M_ARM64` come from MSVC; `PJ_WIN32`/`PJ_WIN64` are auto-detected; `PJ_M_X86_64` is forbidden. |
| NAT5-PB-08 | Both Windows lanes use the fiveos Build Tools tree; no second `C:\BuildTools` install. |
| NAT5-PB-09 | The Linux lane accepts `PJSIP_TRIPLE` and `PJSIP_LINUX_PLATFORM` (or an equivalent documented platform argument); no hard-coded x86_64. |
| NAT5-PB-10 | The Windows lane accepts documented platform/arch/stage parameters; no hard-coded x64. |
| NAT5-PB-11 | Each lane writes `BUILD-RECORD.json`, `native-manifest.json`, `link-closure.json`, `PROBE.txt`, and SHA-256 sidecars. |
| NAT5-PB-12 | Each lane's native probe executes and reports `PJSIP_PROBE_OK`; Windows ARM64 `dumpbin /headers` reports machine `ARM64`. |
| NAT5-PB-13 | The artifact set is staged under the exact Rust triple: `aarch64-unknown-linux-gnu`, `aarch64-pc-windows-msvc`, plus the three existing triples. |
| NAT5-PB-14 | No partial lane or partial matrix is presented as a successful build. |
| NAT5-PB-15 | The guide records source freeze, patch policy, compiler/ABI/defines/features/system dependencies, and clean-clone rebuild expectations. |
| NAT5-PB-16 | The guide never configures PJSIP with CMake, never uses MinGW/Wine, and never cross-links from macOS. |

## 5. File operations

| Path | Operation |
|---|---|
| `pages/pjsip-build-guide/*` | add Linux ARM64 and Windows ARM64 lane concepts; update the lane matrix and prerequisites. |
| `pages/pjsip-build-guide/5-exact-posix-build-linux-x64-mac-arm64` | extend to Linux ARM64; update target-name detection and dependency list. |
| `pages/pjsip-build-guide/6-exact-windows-x64-msvc-build` | add Windows ARM64; update platform, toolset, Opus, library matching, probe defines. |
| `pages/pjsip-build-guide/3-source-acquisition-freeze-once-identical-per-lane` | include the two new lanes in the freeze/verification statement. |
| `source/` | update the guide source and manifest; preserve the PJSIP source SHA and Opus SHA. |
| `EXEC_ASSETS/` | update lane scripts or add lane action concepts only if the skill ships executable assets. |
| `SKILL.md` | regenerate; the traversal manual remains generated. |

## 6. Acceptance

### 6.1 Step 4 build evidence (this host)

The evidence below was produced by the Step 4 lane runs in `~/shyme/doors/crates/pjsip-prebuilt/vendor/prebuilt/`.

| Lane | Evidence | Recorded values |
|---|---|---|
| Windows ARM64 | `BUILD-RECORD.json` | Visual Studio 18 2026 Build Tools under `C:\fiveos\vs`; `HostARM64` `cl.exe` 19.52.37029; `/p:BuildToolset=v145 /p:PlatformToolset=v145`; Opus generator `Visual Studio 18 2026`; manifest hash `75f759b5f06d8dca5f50bf138747a1c42ab154f498559f8396fdeccf002bc753`. |
| Windows ARM64 | `dumpbin /headers` | Machine `AA64` (ARM64) for `pj.lib`, `pjlib-util.lib`, `pjmedia-codec.lib`, `pjmedia.lib`, `pjnath.lib`, `pjsip-simple.lib`. |
| Windows ARM64 | `PROBE.txt` | Native ARM64 C probe prints `PJSIP_PROBE_OK`; `pjsua_create` and `pjsua_destroy` run. |
| Windows ARM64 | archive hashes | `pj.lib` `7520a800aff8c88501de68b0846570ac8102a4a758605bba66016b587e5751d4`; `pjsua.lib` `d992c158ae95e1e6518509411edd28ed8d9b9cd65ff99647e5d13a95ed89b835`. |
| Linux ARM64 | `BUILD-RECORD.json` | Native aarch64 on Ubuntu 26.04.1 LTS; gcc 15.2.0; manifest hash `7b216d7b98266cf0659cde511b78587314b14b32380b4bdfd5cc4993ecd878c0`. |
| Linux ARM64 | `PROBE.txt` | Native aarch64 ELF probe prints `PJSIP_PROBE_OK`. |
| Linux ARM64 | static archives | `libssl.a` `31bf60a42dfc905ec316bd0a360c01a4c755f71d5e958b5c840773e76de1883a`; `libcrypto.a` `5dc4cc8d449dd36ed516dc86991f129513794fe84b05887d9470f7c4c3b42f5f`; `libuuid.a` `f57736b22fcd81ddc9d7b79244a654147cd53db8b771d84f32a6572cd3441e62`; `libopus.a` `ec26ca1fc0e7157dea45228452bd8a8d698ff33bda48d5b510bb73ad8455def3`. |
| Linux ARM64 | `link-closure.json` | OpenSSL 3.5.5 static archives require zstd 1.5.7, jitterentropy 3.6.3, and zlib 1.3.1; `os_libraries` include `asound`, `atomic`, `dl`, `jitterentropy`, `m`, `pthread`, `rt`, `z`, `zstd`. |

- The Windows ARM64 `pjsua_core.c` is compiled with `/Od`. Visual Studio 18 ARM64 `cl.exe` raises C1001 at `pjsua_core.c:2030` under `/O1` and `/O2`. The per-file switch is injected through `ForceImportAfterCppTargets=od.targets`; every other source keeps `/O2`.
- The `/Od` switch changes no pinned source byte: `native-manifest.json` records `patches: []` and the PJSIP archive hash `065fe06c06788d97c35f563796d59f00ce52fe9558a52d7b490a042a966facce`.
- The Linux ARM64 closure is not self-sufficient with `libssl.a` and `libcrypto.a` alone; zstd, jitterentropy, and zlib are part of the static link closure.
- These facts describe this host's evidence. They do not certify another host; a different host records its own toolset and stress.

- The guide names the five lanes and their hosts/toolchains without ambiguity.
- The Windows lanes name Visual Studio 18 2026 and toolset v145; v143 appears only as an if-installed fallback.
- The Windows ARM64 `/Od` deviation names the C1001 trigger, the per-file scope, and the unmodified pinned source.
- The Linux ARM64 link closure names zstd, jitterentropy, and zlib alongside the static OpenSSL archives.
- The guide states the artifact hashes, `PJSIP_PROBE_OK`, and the ARM64 `dumpbin` machine.
- A reader can execute each lane from the guide and produce the exact artifact set.
- Linux ARM64 target name is read from the build tree and matches the staged triple.
- Windows ARM64 `Platform=ARM64` and library matching are explicit.
- The probe defines are correct and do not include x64-only macros.
- The fiveos Build Tools path is authoritative; no duplicate Build Tools instruction.
- Dev and installed verification pass after the update.
- No CJK and no project-specific application name appear in the generated skill.

## 7. Execution order

1. Restore or verify the `pjsip-build-okf` baseline.
2. Update the guide source with the ARM64 lanes.
3. Rebuild the OKF bundle via the installed skill's safe update path.
4. Verify dev and installed.
5. Record the lane matrix and source hashes.
6. Use the guide to execute the Linux ARM64 and Windows ARM64 lanes; record evidence outside the guide.

## 8. Traceability

| Fact/requirement | Source |
|---|---|
| PJSIP version and source hash | PJSIP 2.17 tarball; current build scripts. |
| Opus version and source hash | Opus 1.4 tarball; current build scripts. |
| VS ARM64 configuration | PJSIP 2.17 VS solution/props. |
| POSIX aarch64 support | PJSIP 2.17 `aconfigure.ac`. |
| FiveOS Build Tools and Ubuntu packages | fiveos payload files. |
| Current lane hard-codes | `scripts/linux/build-linux.sh`; `scripts/windows/provision.ps1`. |

## 9. Final disposition

- The build guide gains two native lanes; it does not gain a runtime certificate.
- Linux ARM64 and Windows ARM64 are native builds, not emulation.
- Windows AMD64 remains x64 under Windows emulation; Linux x86_64 remains the container userland.
- The PJSIP and Opus source hashes are unchanged.
