---
type: "Page"
title: "14. Reproducibility/release gate record"
description: "Per lane retain: source tag/base/final commit/tree; patch IDs/hash/order/security dispositions; inputsource tarSHA; generated config_site exact hash; configure args+env/build.mak/os_auto.h; native com"
sources: 
  - resource: "sources/pjsip-build-guide.md"
    id: "pjsip-build-guide-17"
    title: "14. Reproducibility/release gate record"
  - resource: "sources/revision-input.md"
    id: "revision-14-reproducibility-release-gate-record"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "56f489107a6d27036a0959cdd0419ca43568c10cb3c0076e998eb344eeca0618"
x-requires: [pages/pjsip-build-guide/13-relocation-system-dependencies-and-runtime-packaging]
x-source-alias: "sources/pjsip-build-guide.md"
x-source-span: "457-461"
x-topic: "pjsip-build-guide"
---
## 14. Reproducibility/release gate record
Per lane retain: source tag/base/final commit/tree; patch IDs/hash/order/security dispositions; inputsource tarSHA; generated config_site exact hash; configure args+env/build.mak/os_auto.h; native compiler/SDK/toolset/CRT/platform/minOS; Opus sourceSHA+build options; OpenSSL backend/version; actual rawartifact paths/hash; native/probe/suite outputs/counts; bundleCID/archiveSHA; Rust lock/toolchain/libclang/bindgen; build target/features; Rust discovery/execution logs; final binary dependency graph/hash; clean-runtime acceptance. Five lanes must share intendedsource/patchlevel/logicalcapabilities, not necessarily binary hashes/backend.

Pass = no required phase absent, no ignored/missing requiredcodec, no unsupported bindinglayout, no zero-test acceptance, no unknownsyslib silently filled, no plaintext credential in publishedartifact, no unauditedsecurity promotion. Native artifact use is authorized inside repository `third_party`, not global /usr/local mutation. Unmodified original Runbook remains canonical environment/recovery instruction.

[^pjsip-build-guide-17]

[^pjsip-build-guide-17]: 14. Reproducibility/release gate record — sources/pjsip-build-guide.md, lines 457-461.

Step 4 evidence: the Windows ARM64 manifest is `75f759b5f06d8dca5f50bf138747a1c42ab154f498559f8396fdeccf002bc753`; the Linux ARM64 manifest is `7b216d7b98266cf0659cde511b78587314b14b32380b4bdfd5cc4993ecd878c0`; both probes print `PJSIP_PROBE_OK`; `dumpbin` reports `AA64` for the Windows contract archives; the Windows `/Od` deviation and the Linux zstd/jitterentropy/zlib closure are part of the recorded gate.
