---
type: "Page"
title: "PJSIP five-triple build"
description: "PJSIP 2.17 is built for five target triples with native ARM64 lanes and recorded artifacts."
sources: 
  - resource: "sources/fiveos.md"
    id: "fiveos-pjsip-five-triple-build"
    title: "PJSIP five-triple build"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "eb8c01255cb7a5230c08a887e26070b6e4158312ab0a6e0d8528826329e8ee32"
x-requires: [pages/fiveos/target-matrix]
x-source-alias: "sources/fiveos.md"
x-source-span: "939-971"
x-topic: "fiveos"
---
## PJSIP five-triple build

PJSIP 2.17 is built for five target triples with native ARM64 lanes and recorded artifacts.

### 5.4 PJSIP Windows ARM64 lane

- Source: PJSIP 2.17 tarball, SHA-256 `065fe06c06788d97c35f563796d59f00ce52fe9558a52d7b490a042a966facce`.
- Opus: 1.4 tarball, SHA-256 `c9b32b4253be5ae63d1ff16eea06b94b5f0f2951b7a02aceef58e3a3ce49c51f`.
- Build tool: fiveos Windows Build Tools; locate `MSBuild.exe` via `C:\fiveos\vs` or `vswhere`; use `VsDevCmd -host_arch=arm64 -arch=arm64`.
- Opus CMake: `-G "Visual Studio 17 2022" -A ARM64`; config `Release`.
- PJSIP: `MSBuild pjproject-vs14.sln /p:Configuration=Release /p:Platform=ARM64 /p:BuildToolset=v143 /p:PlatformToolset=v143`.
- Library projects: same list as the x64 lane.
- Archive match: `*-ARM64-ARM64-*-Release.lib`.
- Probe defines: `PJ_M_ARM64=1`; the MSVC ARM64 compiler supplies `_WIN32`/`_M_ARM64`; PJSIP `config.h` auto-detects `PJ_WIN32`/`PJ_WIN64`. Do not define `PJ_M_X86_64`. Explicit `PJ_WIN32`/`PJ_WIN64` definitions are optional and must match the project.
- Stage path: `vendor/prebuilt/aarch64-pc-windows-msvc`.
- Evidence: compiler banner, `dumpbin /headers` machine `ARM64`, probe output, fiveos toolchain path, Windows SDK version, Build Tools version.
- The pjsip-prebuilt Windows provision script MUST be parameterized by platform/arch and MUST use the fiveos toolchain rather than installing a second Build Tools instance.
- The stage root MUST be local to the fiveos Windows VM; artifact retrieval uses `fiveos operate --copy` or an equivalent verified copy.

### 5.5 PJSIP Linux ARM64 lane

- Host: fiveos Ubuntu 26.04 ARM64 VM, native aarch64.
- Dependencies: `build-essential`, `pkg-config`, `libssl-dev`, `uuid-dev`, `libasound2-dev`, `cmake`, `ninja-build`.
- Opus: native `./configure --disable-shared --enable-static --with-pic`; `make`.
- PJSIP: native `./configure --disable-video --disable-libwebrtc --disable-upnp --disable-pjsua2 --with-opus=<prefix> --with-ssl=/usr`; `make dep`; `make`.
- Target name: `aarch64-unknown-linux-gnu`; verify from `build.mak` `TARGET_NAME`.
- Stage path: `vendor/prebuilt/aarch64-unknown-linux-gnu`.
- Static libraries: `libssl.a`, `libcrypto.a`, `libuuid.a`, `libopus.a`; ALSA remains dynamic.
- Evidence: `uname -m`, compiler version, `pkg-config` values, `nm` symbol probe, native C probe `PJSIP_PROBE_OK`.
- `scripts/linux/build-linux.sh` MUST accept `PJSIP_TRIPLE` and `PJSIP_LINUX_PLATFORM` or a platform argument; no hard-coded `x86_64-unknown-linux-gnu`/`linux/amd64`.
- The build MAY run in a `linux/arm64` container inside the fiveos Ubuntu VM or natively; native is preferred.
- The artifact copy back to the repository MUST be hash-verified.

