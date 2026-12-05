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
