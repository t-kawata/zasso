---
type: "Page"
title: "Glossary"
description: "The documentation uses these terms consistently."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-28"
    title: "Glossary"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "43ad755682c1c94dde98ff2a154757cc36cdecb3aecb2ff267cfbfa7bca7bdcd"
x-requires: [pages/fiveos-readme/limitations]
x-source-span: "676-692"
x-topic: "fiveos-readme"
---
## Glossary

The documentation uses these terms consistently.

| Term | Meaning |
|---|---|
| Target | One of the five addressable environments: `macos-arm64`, `windows-arm64`, `windows-amd64`, `ubuntu-arm64`, or `ubuntu-amd64`. |
| Context | A target when discussing audio capture; the five contexts are the five targets. |
| Stage | A provisioning step `S00`–`S15`, recorded in the manifest. |
| Manual step | A human action `M01`–`M18`, rendered by the MIP with an exact functional check. |
| Gate | A functional readiness check `G01`–`G14`. |
| MIP | Manual intervention and permission protocol: one step at a time, exact UI path, functional polling, and explicit denial handling. |
| Readiness | `~/.fiveos/state/readiness.json`; `overall=ready` only when every gate passes. |
| Managed key | The ed25519 key at `~/.fiveos/keys/id_ed25519_fiveos`, used by all four aliases. |
| Container | `fiveos-amd64-dev`, the persistent AMD64 Ubuntu 26.04 container in the Ubuntu VM. |
| Sentinel round-trip | The first-provisioning down/up test that proves persistence (G13). |
| BlackHole | The virtual loopback audio device that provides the host input on this Mac. |
