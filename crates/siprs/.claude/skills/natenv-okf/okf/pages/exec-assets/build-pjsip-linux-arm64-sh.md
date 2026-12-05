---
type: "Procedure"
title: "EXEC_ASSETS/build/pjsip-linux-arm64.sh"
description: "PJSIP/Opus ARM64 build; deps; stage; hash."
sources: 
  - resource: "EXEC_ASSETS/build/pjsip-linux-arm64.sh"
    id: "exec-asset-build-pjsip-linux-arm64-sh"
    title: "EXEC_ASSETS/build/pjsip-linux-arm64.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/build/pjsip-linux-arm64.sh"
x-asset-sha256: "b39c70c0899aa14e4b09cf1542e5e9625fab46613df3a07d927431fa9ab28c2c"
x-content-sha256: "911b2e3189238e059a0074e0b03b26802b0b6d86cf63a2a2f4a0f940d5d6d654"
x-requires: [pages/fiveos/pjsip-five-triple-build]
x-source-span: "1-10"
x-topic: "exec-assets"
---
## EXEC_ASSETS/build/pjsip-linux-arm64.sh

PJSIP/Opus ARM64 build; deps; stage; hash.

- role: Procedure
- governing concept: pages/fiveos/pjsip-five-triple-build
- asset hash: `b39c70c0899aa14e4b09cf1542e5e9625fab46613df3a07d927431fa9ab28c2c`
- source span: lines 1-10

```bash
#!/usr/bin/env bash
# Build the PJSIP/Opus artifact set natively on the fiveos Ubuntu ARM64 VM.
set -euo pipefail
[[ $(uname -m) == aarch64 ]] || { echo 'requires aarch64' >&2; exit 2; }
repo=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
script="$repo/crates/pjsip-prebuilt/scripts/linux/build-linux.sh"
[[ -x $script ]] || { echo "missing $script" >&2; exit 2; }
export PJSIP_TRIPLE=aarch64-unknown-linux-gnu
export PJSIP_LINUX_PLATFORM=linux/arm64
exec "$script" --stage-only
```

[^exec-asset-build-pjsip-linux-arm64-sh]

[^exec-asset-build-pjsip-linux-arm64-sh]: EXEC_ASSETS/build/pjsip-linux-arm64.sh — lines 1-10.
