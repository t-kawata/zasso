#!/bin/bash
# Contracts for the structured pending queue.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"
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

begin_test "an empty queue returns an empty array with the resume command"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
out=$(run_up "$home" --pending --json 2>/dev/null)
assert_status 0 $? "pending empty"
assert_contains "$out" '"schema":"fiveos-pending/v1"' "schema"
assert_contains "$out" '"pending":[]' "empty array"
assert_contains "$out" '"resume_command":"./5os-up.sh --noninteractive"' "resume command"
cleanup_test_home "$home"

begin_test "a pending id is joined with registry metadata"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
printf 'M11\n' > "$home/state/pending_steps"
out=$(run_up "$home" --pending --json 2>/dev/null)
assert_status 0 $? "pending one"
assert_contains "$out" '"id":"M11"' "gate id"
assert_contains "$out" '"class":"consent"' "gate class"
assert_contains "$out" '"verify":"manual_check_M11"' "verify descriptor"
assert_contains "$out" '"requires_reboot":false' "reboot flag"
cleanup_test_home "$home"

begin_test "the pending queue is read-only"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
printf 'M11\nM18\n' > "$home/state/pending_steps"
before=$(find "$home" -type f -print | LC_ALL=C sort | while IFS= read -r file; do
  printf '%s ' "$file"; shasum -a 256 "$file" | awk '{print $1}'
done)
run_up "$home" --pending --json >/dev/null 2>&1
after=$(find "$home" -type f -print | LC_ALL=C sort | while IFS= read -r file; do
  printf '%s ' "$file"; shasum -a 256 "$file" | awk '{print $1}'
done)
assert_eq "$before" "$after" "pending must not mutate state"
cleanup_test_home "$home"

begin_test "a reboot requirement records M09 in the structured queue"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
FIVEOS_HOME="$home" bash -c '
  . "$1/lib/common.sh"
  . "$1/lib/state.sh"
  . "$1/lib/manual.sh"
  manual_reboot_required "$FIVEOS_HOME" "BlackHole is installed but its audio engine has not started yet."
' _ "$PROJECT_DIR" >/dev/null 2>&1
status=$?
assert_status 3 "$status" "reboot pending"
out=$(run_up "$home" --pending --json 2>/dev/null)
assert_contains "$out" '"id":"M09"' "M09 pending"
assert_contains "$out" '"requires_reboot":true' "reboot flag"
cleanup_test_home "$home"

finish_tests
