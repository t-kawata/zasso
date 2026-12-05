---
type: "Procedure"
title: "EXEC_ASSETS/build/collect-artifacts.sh"
description: "Verify and place artifacts in `vendor/prebuilt/<triple>`."
sources: 
  - resource: "EXEC_ASSETS/build/collect-artifacts.sh"
    id: "exec-asset-build-collect-artifacts-sh"
    title: "EXEC_ASSETS/build/collect-artifacts.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/build/collect-artifacts.sh"
x-asset-sha256: "4775715e89225a9de23d447eb482f50fb041c4f6974d8bf3ad529b6e38b34040"
x-content-sha256: "f0415a841e723b2d90865564abb71daccd032da411925d011ac910370f0c4dcc"
x-requires: [pages/fiveos/pjsip-five-triple-build]
x-source-span: "1-19"
x-topic: "exec-assets"
---
## EXEC_ASSETS/build/collect-artifacts.sh

Verify and place artifacts in `vendor/prebuilt/<triple>`.

- role: Procedure
- governing concept: pages/fiveos/pjsip-five-triple-build
- asset hash: `4775715e89225a9de23d447eb482f50fb041c4f6974d8bf3ad529b6e38b34040`
- source span: lines 1-19

```bash
#!/usr/bin/env bash
# Copy one staged artifact set into the repository and record a SHA-256 ledger.
set -euo pipefail
usage() { echo 'usage: collect-artifacts.sh TRIPLE SOURCE DEST' >&2; exit 2; }
triple=${1:?}; source=${2:?}; dest=${3:?}
[[ -d $source ]] || { echo "source missing: $source" >&2; exit 2; }
mkdir -p "$dest"
if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete "$source/" "$dest/"
else
  find "$dest" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
  cp -R "$source"/. "$dest"/
fi
(
  cd "$dest"
  find . -type f -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS
)
printf '{"triple":"%s","dest":"%s","files":%s}\n' "$triple" "$dest" \
  "$(wc -l < "$dest/SHA256SUMS" | tr -d ' ')"
```

[^exec-asset-build-collect-artifacts-sh]

[^exec-asset-build-collect-artifacts-sh]: EXEC_ASSETS/build/collect-artifacts.sh — lines 1-19.
