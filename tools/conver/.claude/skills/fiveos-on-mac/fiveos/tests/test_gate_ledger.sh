#!/bin/bash
# Contracts for the durable gate ledger.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"

begin_test "a verified gate records attempts, evidence, and verified_at"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
state_gate_set "$home" "M11" "verified" "2" "abc123" "both users authenticate" >/dev/null 2>&1
assert_status 0 $? "ledger write"
state=$(state_get "$home" '.manual_steps.M11.state')
attempts=$(state_get "$home" '.manual_steps.M11.attempts')
evidence=$(state_get "$home" '.manual_steps.M11.evidence_sha256')
verified=$(state_get "$home" '.manual_steps.M11.verified_at')
assert_eq "verified" "$state" "state"
assert_eq "2" "$attempts" "attempts"
assert_eq "abc123" "$evidence" "evidence"
assert_nonempty "$verified" "verified_at"
cleanup_test_home "$home"

begin_test "a waiting gate records attempts without verified_at"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
state_gate_set "$home" "M11" "awaiting_user" "1" "" "waiting for the human" >/dev/null 2>&1
state=$(state_get "$home" '.manual_steps.M11.state')
attempts=$(state_get "$home" '.manual_steps.M11.attempts')
verified=$(state_get "$home" '.manual_steps.M11.verified_at // "absent"')
assert_eq "awaiting_user" "$state" "state"
assert_eq "1" "$attempts" "attempts"
assert_eq "absent" "$verified" "no verified_at"
cleanup_test_home "$home"

begin_test "the ledger write leaves no temporary file"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
state_gate_set "$home" "M11" "verified" "1" "abc" "" >/dev/null 2>&1
leftovers=$(find "$home/state" -name '*.tmp.*' -print | wc -l | tr -d ' ')
assert_eq "0" "$leftovers" "temporary files"
cleanup_test_home "$home"

finish_tests
