#!/bin/bash
# Contracts for lib/timeout.sh.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/timeout.sh"

begin_test "run_with_timeout returns the child status on success"
output=$(run_with_timeout 5 printf 'ok')
assert_status 0 $? "success status"
assert_eq "ok" "$output" "child stdout"

begin_test "run_with_timeout returns 124 on expiry"
run_with_timeout 1 sleep 5
assert_status 124 $? "timeout status"

begin_test "run_with_timeout keeps stderr separate"
run_with_timeout 5 sh -c 'printf out; printf err >&2' >"$TMPDIR/fiveos-out.$$" 2>"$TMPDIR/fiveos-err.$$"
assert_eq "out" "$(cat "$TMPDIR/fiveos-out.$$")" "stdout"
assert_eq "err" "$(cat "$TMPDIR/fiveos-err.$$")" "stderr"
rm -f "$TMPDIR/fiveos-out.$$" "$TMPDIR/fiveos-err.$$"

begin_test "retry_with_backoff succeeds after transient failures"
FIVEOS_NO_SLEEP=1; export FIVEOS_NO_SLEEP
count=0
always_third() {
  count=$((count + 1))
  [ "$count" -ge 3 ]
}
retry_with_backoff 5 always_third
assert_status 0 $? "retry status"
assert_eq 3 "$count" "attempts"

begin_test "retry_with_backoff stops at the limit"
count=0
never() {
  count=$((count + 1))
  return 1
}
retry_with_backoff 3 never
assert_status 1 $? "retry failure status"
assert_eq 3 "$count" "bounded attempts"
unset FIVEOS_NO_SLEEP

finish_tests
