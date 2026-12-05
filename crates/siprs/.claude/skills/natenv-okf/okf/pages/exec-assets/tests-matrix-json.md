---
type: "Reference"
title: "EXEC_ASSETS/tests/matrix.json"
description: "Target/profile/peer acceptance matrix."
sources: 
  - resource: "EXEC_ASSETS/tests/matrix.json"
    id: "exec-asset-tests-matrix-json"
    title: "EXEC_ASSETS/tests/matrix.json"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/tests/matrix.json"
x-asset-sha256: "b08abca8caca825e08f0c8bdf3f99968516852163708125b6f85b93a9e16b1ce"
x-content-sha256: "6ab132d775de6de3e9026c21cad83a6078c9fde8a3df472ee7489073bfd0c056"
x-requires: [pages/fiveos/cross-os-acceptance]
x-source-span: "1-19"
x-topic: "exec-assets"
---
## EXEC_ASSETS/tests/matrix.json

Target/profile/peer acceptance matrix.

- role: Reference
- governing concept: pages/fiveos/cross-os-acceptance
- asset hash: `b08abca8caca825e08f0c8bdf3f99968516852163708125b6f85b93a9e16b1ce`
- source span: lines 1-19

```json
{
  "schema": "natenv-fiveos-matrix/v1",
  "entries": [
    {"id": "p2p-macos-winarm64", "kind": "p2p", "clients": ["macos-arm64", "windows-arm64"], "profile": "single-basic", "required": true},
    {"id": "p2p-winarm64-winamd64", "kind": "p2p", "clients": ["windows-arm64", "windows-amd64"], "profile": "single-basic", "required": true},
    {"id": "p2p-winarm64-ubuntuarm64", "kind": "p2p", "clients": ["windows-arm64", "ubuntu-arm64"], "profile": "single-basic", "required": true},
    {"id": "p2p-ubuntuarm64-macos", "kind": "p2p", "clients": ["ubuntu-arm64", "macos-arm64"], "profile": "single-basic", "required": true},
    {"id": "p2p-ubuntuamd64-ubuntuarm64", "kind": "p2p", "clients": ["ubuntu-amd64", "ubuntu-arm64"], "profile": "single-basic", "required": true},
    {"id": "p2p-double", "kind": "p2p", "clients": ["ubuntu-arm64", "windows-arm64"], "profile": "double-basic", "required": true},
    {"id": "p2p-relay-only", "kind": "p2p", "clients": ["windows-arm64", "ubuntu-arm64"], "profile": "single-symmetric", "required": true},
    {"id": "p2p-cut", "kind": "p2p-fault", "clients": ["windows-arm64", "ubuntu-arm64"], "profile": "fault-cut", "required": true},
    {"id": "voip-register", "kind": "voip", "clients": ["windows-arm64", "ubuntu-arm64"], "profile": "single-basic", "required": true},
    {"id": "voip-rtp", "kind": "voip-media", "clients": ["windows-arm64", "ubuntu-arm64"], "profile": "single-basic", "required": true},
    {"id": "voip-turn", "kind": "voip-turn", "clients": ["windows-arm64", "ubuntu-arm64"], "profile": "single-basic", "required": true},
    {"id": "voip-pbx", "kind": "voip-pbx", "clients": ["macos-arm64", "ubuntu-arm64"], "profile": "single-basic", "required": true},
    {"id": "nat-qualification", "kind": "nat", "clients": ["windows-amd64"], "profile": "single-eim-apdm", "required": true},
    {"id": "fault-udp-block", "kind": "fault", "clients": ["windows-arm64"], "profile": "fault-udp-block", "required": true}
  ]
}
```

[^exec-asset-tests-matrix-json]

[^exec-asset-tests-matrix-json]: EXEC_ASSETS/tests/matrix.json — lines 1-19.
