#!/bin/bash
# Contracts for --plan --json.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"

run_up() {
  home=$1
  shift
  /bin/bash "$PROJECT_DIR/5os-up.sh" --state-dir "$home" "$@"
}

begin_test "the plan JSON carries host, stages, pending, and resume"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
out=$(run_up "$home" --plan --json 2>/dev/null)
assert_status 0 $? "plan json"
assert_contains "$out" '"schema":"fiveos-plan/v1"' "schema"
assert_contains "$out" '"host"' "host"
assert_contains "$out" '"stages"' "stages"
assert_contains "$out" '"pending"' "pending"
assert_contains "$out" '"resume"' "resume"
cleanup_test_home "$home"

begin_test "the plan JSON is read-only"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
before=$(find "$home" -type f -print | LC_ALL=C sort | while IFS= read -r file; do
  printf '%s ' "$file"; shasum -a 256 "$file" | awk '{print $1}'
done)
run_up "$home" --plan --json >/dev/null 2>&1
after=$(find "$home" -type f -print | LC_ALL=C sort | while IFS= read -r file; do
  printf '%s ' "$file"; shasum -a 256 "$file" | awk '{print $1}'
done)
assert_eq "$before" "$after" "plan must not mutate state"
cleanup_test_home "$home"

finish_tests
