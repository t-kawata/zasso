---
type: "Page"
title: "6. Acceptance"
description: "The evidence below was produced by the Step 4 lane runs in `~/shyme/doors/crates/pjsip-prebuilt/vendor/prebuilt/`."
sources: 
  - resource: "sources/revision-input.md"
    id: "revision-input-6-acceptance"
    title: "6. Acceptance"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "a3e57fc908d687639c091114518b01c4fcb21721662cd9eb362c4b50df717f60"
x-requires: [pages/pjsip-build-guide/preamble]
x-source-alias: "sources/revision-input.md"
x-source-span: "572-606"
x-topic: "revision-input"
---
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

