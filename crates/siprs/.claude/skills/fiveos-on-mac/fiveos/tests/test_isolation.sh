#!/bin/bash
# Proves that the suite runs inside one disposable temp root.
# The run-tests.sh EXIT trap removes that root even when tests fail.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/state.sh"

begin_test "the suite uses an isolated temp root"
case "${TMPDIR:-}" in
  *fiveos-suite.*) ;;
  *) _fail "TMPDIR is not the suite root: ${TMPDIR:-unset}" ;;
esac
probe="$TMPDIR/fiveos-isolation-probe"
printf 'ok' > "$probe"
assert_file_exists "$probe"
assert_eq "ok" "$(cat "$probe")" "probe content"

begin_test "state, keys, and reports are created below the suite root"
home=$(new_test_home)
case "$home" in
  "${TMPDIR}"/*) ;;
  *) _fail "test home escaped the suite root: $home" ;;
esac
state_init "$home" "1.0.0" >/dev/null 2>&1
assert_file_exists "$home/state/manifest.json"
cleanup_test_home "$home"

finish_tests
