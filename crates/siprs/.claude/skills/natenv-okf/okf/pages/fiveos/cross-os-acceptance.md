---
type: "Page"
title: "Cross-OS acceptance"
description: "Acceptance pairs native and emulated FiveOS clients across single and double NAT and labels emulation explicitly."
sources: 
  - resource: "sources/fiveos.md"
    id: "fiveos-cross-os-acceptance"
    title: "Cross-OS acceptance"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "c687563826e46167da5abae7896ef87c56d31151fb0934e79fd30ab75a19e125"
x-requires: [pages/fiveos/nat-qualification]
x-source-alias: "sources/fiveos.md"
x-source-span: "1051-1071"
x-topic: "fiveos"
---
## Cross-OS acceptance

Acceptance pairs native and emulated FiveOS clients across single and double NAT and labels emulation explicitly.

### 12.1 P2P acceptance

| Id | Scenario | Expected |
|---|---|---|
| P2P-01 | A to B single NAT | direct or relayed exchange; status/hash; source tuples. |
| P2P-02 | D to B double NAT | exchange succeeds; both translation points captured. |
| P2P-03 | macOS to Windows | cross-OS success; native labels. |
| P2P-04 | Windows ARM64 to Windows AMD64 | two aliases; independent NATs; success. |
| P2P-05 | Windows to Ubuntu ARM64 | cross-OS success. |
| P2P-06 | Ubuntu ARM64 to macOS | cross-OS success. |
| P2P-07 | relay-only | relay path observed; no unexpected direct bytes. |
| P2P-08 | identity mismatch | classified failure; no substitution. |
| P2P-09 | cut one router | only that client stops; others continue; OOB alive. |
| P2P-10 | restore | client recovers; baseline rerun passes. |
| P2P-11 | packet capture | exact payload/identity; relay ciphertext only. |
| P2P-12 | stage timing | configured bounds; direct vs relay relation. |

