#!/usr/bin/env bash
# run-graphify-step0.sh — the fail-fast Step 0 of /graphify-rfc.
#
# The smooth verdict gate runs before heading deduplication can change the
# source. A failed gate records Step 0 as an error and exits without running
# deduplication or end-step, so the scheduler never sees a completed Step 0
# with no graph.
set -euo pipefail

source_path="$1"
status_path="$2"
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
run_id="$(date +%s)-$$"

node "$script_dir/update-step-status.js" --graphify-status="$status_path" begin-run --run-id="$run_id"
node "$script_dir/update-step-status.js" --graphify-status="$status_path" start-step 0

if ! node "$script_dir/verify-smooth-verdict.mjs" --package="$(dirname "$source_path")" --write; then
  node "$script_dir/update-step-status.js" --graphify-status="$status_path" fail-step 0 || true
  exit 1
fi

node "$script_dir/deduplicate-headings.js" "$source_path"
node "$script_dir/update-step-status.js" --graphify-status="$status_path" end-step 0
