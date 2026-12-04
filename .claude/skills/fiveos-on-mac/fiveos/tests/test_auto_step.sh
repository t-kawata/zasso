#!/bin/bash
# Contracts for the safe auto-step policy.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"
. "$LIB_DIR/timeout.sh"
. "$LIB_DIR/gate.sh"

FIVEOS_PROJECT_DIR="$PROJECT_DIR"
export FIVEOS_PROJECT_DIR
GATE_REGISTRY="$PROJECT_DIR/gates.json"
export GATE_REGISTRY

run_up() {
  home=$1
  shift
  /bin/bash "$PROJECT_DIR/5os-up.sh" --state-dir "$home" "$@"
}

begin_test "an auto class runs its whitelisted action"
gate_auto_M03() { return 0; }
gate_auto_step M03 >/dev/null 2>&1
assert_status 0 $? "auto class"

begin_test "a consent class returns 3 without a privileged action"
gate_auto_step M11 >/dev/null 2>&1
assert_status 3 $? "consent class"

begin_test "a reboot class is refused with 4"
gate_auto_step M09 >/dev/null 2>&1
assert_status 4 $? "reboot class"

begin_test "an unknown id is refused with 4"
gate_auto_step M99 >/dev/null 2>&1
assert_status 4 $? "unknown id"

begin_test "the CLI refuses a consent class without mutating state"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
before=$(find "$home" -type f -print | LC_ALL=C sort | while IFS= read -r file; do
  printf '%s ' "$file"; shasum -a 256 "$file" | awk '{print $1}'
done)
out=$(run_up "$home" --auto-step M11 --json 2>/dev/null)
status=$?
after=$(find "$home" -type f -print | LC_ALL=C sort | while IFS= read -r file; do
  printf '%s ' "$file"; shasum -a 256 "$file" | awk '{print $1}'
done)
assert_status 3 "$status" "consent CLI"
assert_contains "$out" '"privileged":false' "no privileged action"
assert_eq "$before" "$after" "state must not change"
cleanup_test_home "$home"

begin_test "the CLI refuses a destructive class with 4"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
out=$(run_up "$home" --auto-step M09 --json 2>/dev/null)
assert_status 4 $? "destructive CLI"
assert_contains "$out" '"reason":"destructive-or-reboot"' "refusal reason"
cleanup_test_home "$home"

finish_tests
