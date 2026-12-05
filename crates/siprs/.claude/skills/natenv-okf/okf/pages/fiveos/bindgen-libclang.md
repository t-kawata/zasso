---
type: "Page"
title: "Bindgen libclang"
description: "doors-core bindgen runs on each target with a target-appropriate libclang or a recorded generated-binding fallback."
sources: 
  - resource: "sources/fiveos.md"
    id: "fiveos-bindgen-libclang"
    title: "Bindgen libclang"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "aec9c9e9d5a3d67d9ee1260e492643e31cea4e9fa4fe96f864b37ae32d7f6305"
x-requires: [pages/fiveos/pjsip-five-triple-build]
x-source-alias: "sources/fiveos.md"
x-source-span: "972-999"
x-topic: "fiveos"
---
## Bindgen libclang

doors-core bindgen runs on each target with a target-appropriate libclang or a recorded generated-binding fallback.

### 5.6 bindgen and libclang

- doors-core build time requires libclang; the native C toolchain is not sufficient.
- Windows ARM64: ARM64 `libclang.dll`; path recorded in `LIBCLANG_PATH` in `env-arm64.env`.
- Windows AMD64: x64 `libclang.dll`; path recorded in `env-amd64.env`.
- Ubuntu ARM64/AMD64: `libclang-dev`; `clang-sys` discovers the shared library.
- macOS: Xcode Command Line Tools libclang.
- `bindgen_surface.rs` MUST pass `--target=<rust-triple>` and the manifest `defines` (`PJ_M_ARM64=1` for Windows ARM64).
- Fallback if Windows ARM64 libclang is unavailable: commit per-triple generated bindings plus the header-tree hash; `build.rs` MUST verify the hash before using them. The fallback MUST NOT permit hand-written native enum values.
- Fallback layout: `crates/doors-core/src/build/generated/<triple>/bindings.rs` plus `<triple>.sha256`; `build.rs` compares the recorded header-tree hash before use; the generator command and host libclang version are recorded beside the binding.
- The fiveos Windows toolchain update MUST verify `libclang.dll` for both ARM64 and x64, not only `cl.exe`.

### 5.7 fiveos toolchain reuse

- Windows:
  - Existing `C:\fiveos\vs` Build Tools are authoritative; do not install a second Copy under `C:\BuildTools`.
  - Existing `C:\fiveos\tools\cmake-arm64`, `cmake-amd64`, `rust`, and Rust targets are authoritative.
  - Add LLVM/libclang to the toolchain and record it in `C:\fiveos\state\toolchain.json`.
- Ubuntu:
  - Add `libssl-dev`, `uuid-dev`, `libclang-dev` to `payload/ubuntu/bootstrap.sh` and `payload/ubuntu/Dockerfile`.
  - The AMD64 container MUST receive the same packages for doors-core build/test.
- macOS:
  - No new system package; Xcode clang/libclang; record version.

