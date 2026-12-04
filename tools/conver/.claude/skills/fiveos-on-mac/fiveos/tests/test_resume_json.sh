#!/bin/bash
# Contracts for --resume.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"

run_up() {
  home=$1
  shift
  /bin/bash "$PROJECT_DIR/5os-up.sh" --state-dir "$home" "$@"
}

begin_test "resume names the first incomplete stage and the pending gate"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
state_stage_set "$home" "S00" "ready" '{}' >/dev/null 2>&1
state_stage_set "$home" "S01" "awaiting_user" '{"reason":"fusion-absent"}' >/dev/null 2>&1
printf 'M11\n' > "$home/state/pending_steps"
out=$(run_up "$home" --resume --json 2>/dev/null)
assert_status 0 $? "resume"
assert_contains "$out" '"schema":"fiveos-resume/v1"' "schema"
assert_contains "$out" '"stage":"S01"' "first incomplete stage"
assert_contains "$out" '"pending":["M11"]' "pending"
assert_contains "$out" '"requires_reboot":false' "reboot flag"
assert_contains "$out" '"resume_command":"./5os-up.sh --noninteractive"' "resume command"
cleanup_test_home "$home"

begin_test "a pending M09 marks the run as reboot-required"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
printf 'M09\n' > "$home/state/pending_steps"
out=$(run_up "$home" --resume --json 2>/dev/null)
assert_status 0 $? "resume reboot"
assert_contains "$out" '"requires_reboot":true' "reboot required"
cleanup_test_home "$home"

finish_tests
