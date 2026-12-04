---
type: "Procedure"
title: "tests/run-tests.sh"
description: "Execution asset shipped with the FiveOS bundle: tests/run-tests.sh."
sources: 
  - resource: "tests/run-tests.sh"
    id: "exec-asset-run-tests-sh"
    title: "tests/run-tests.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-kind: "text"
x-asset-path: "tests/run-tests.sh"
x-asset-sha256: "3ad2921803510c0bea0d9449b4d5fd3972d94bfceb4f6e808ccdb65774d0c48a"
x-content-sha256: "7cb51e8d3b5e5d64724dcde324eacddf4d9561243616dafe262cdfd33428d701"
x-requires: [pages/fiveos-readme/verification]
x-source-span: "1-56"
x-topic: "assets"
---
## tests/run-tests.sh

Execution asset shipped with the FiveOS bundle: tests/run-tests.sh.

- role: Procedure
- governing concept: [Verification](../fiveos-readme/verification.md) (pages/fiveos-readme/verification)
- asset hash: `3ad2921803510c0bea0d9449b4d5fd3972d94bfceb4f6e808ccdb65774d0c48a`
- source span: lines 1-56

```bash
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
```

[^exec-asset-run-tests-sh]

[^exec-asset-run-tests-sh]: tests/run-tests.sh — lines 1-56.
