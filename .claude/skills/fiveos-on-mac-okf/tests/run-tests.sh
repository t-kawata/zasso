#!/bin/bash
# FiveOS test entry point.
#
# Runs every tests/test_*.sh in its own process, then syntax-checks every
# shell file in the deliverable. Exit 0 only when all tests pass.

set -u

ROOT=$(cd "$(dirname "$0")/.." && pwd)
FILTER=${TEST_FILTER:-}
OVERALL=0

# Every test-created file lives under one suite root. The trap removes it even
# when a test fails, so the developer's Mac is not polluted.
SUITE_TMP=$(mktemp -d "${TMPDIR:-/tmp}/fiveos-suite.XXXXXX")
export TMPDIR="$SUITE_TMP"
cleanup_suite() { rm -rf "$SUITE_TMP"; }
trap cleanup_suite EXIT INT TERM

printf 'FiveOS tests — root: %s\n' "$ROOT"

syntax_check() {
  file=$1
  if ! /bin/bash -n "$file" 2>/tmp/fiveos-syntax.$$; then
    printf 'SYNTAX FAIL: %s\n' "$file" >&2
    cat /tmp/fiveos-syntax.$$ >&2
    OVERALL=1
  fi
  rm -f /tmp/fiveos-syntax.$$
}

for file in "$ROOT"/5os-up.sh "$ROOT"/5os-down.sh "$ROOT"/5os-audio-test.sh "$ROOT"/lib/*.sh "$ROOT"/payload/ubuntu/*.sh "$ROOT"/tests/*.sh; do
  [ -f "$file" ] && syntax_check "$file"
done

for test_file in "$ROOT"/tests/test_*.sh; do
  [ -f "$test_file" ] || continue
  name=$(basename "$test_file")
  if [ -n "$FILTER" ]; then
    case "$name" in
      *"$FILTER"*) ;;
      *) continue ;;
    esac
  fi
  printf '\n-- %s --\n' "$name"
  if ! /bin/bash "$test_file"; then
    OVERALL=1
  fi
done

if [ "$OVERALL" -ne 0 ]; then
  printf '\nRESULT: FAIL\n' >&2
  exit 1
fi
printf '\nRESULT: PASS\n'
exit 0
