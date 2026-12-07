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
