#!/bin/bash
# Contract tests for the machine-readable gate registry.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"
. "$LIB_DIR/gate.sh"

FIVEOS_PROJECT_DIR="$PROJECT_DIR"
export FIVEOS_PROJECT_DIR
GATE_REGISTRY="$PROJECT_DIR/gates.json"
export GATE_REGISTRY

begin_test "the registry declares the fiveos-gates schema and a steps array"
assert_file_exists "$GATE_REGISTRY"
assert_status 0 "$(jq -e '.schema == "fiveos-gates/v1"' "$GATE_REGISTRY" >/dev/null 2>&1; echo $?)" "schema"

begin_test "M01 through M18 are present exactly once"
ids=$(jq -r '.steps[] | select(.id | startswith("M")) | .id' "$GATE_REGISTRY" | sort)
expected=$(for n in $(seq -w 1 18); do printf 'M%s\n' "$n"; done)
assert_eq "$expected" "$ids" "gate ids"
count=$(jq '[.steps[] | select(.id | startswith("M"))] | length' "$GATE_REGISTRY")
assert_eq "18" "$count" "manual gate count"

begin_test "the auxiliary keychain, console, remaster, and installer gates are present once"
for auxiliary_id in K01 G01 G02 X01; do
  auxiliary_count=$(jq --arg id "$auxiliary_id" '[.steps[] | select(.id == $id)] | length' "$GATE_REGISTRY")
  assert_eq "1" "$auxiliary_count" "gate $auxiliary_id"
done

begin_test "every step carries the fields the skill consumes"
for id in $(jq -r '.steps[].id' "$GATE_REGISTRY"); do
  for key in id stage class title why actions verify timeout_seconds fallbacks safety; do
    value=$(jq -r --arg id "$id" --arg key "$key" '.steps[] | select(.id == $id) | .[$key]' "$GATE_REGISTRY")
    if [ -z "$value" ] || [ "$value" = "null" ]; then
      _fail "$id is missing $key"
    fi
  done
done
pass_current

begin_test "every class is from the allowed vocabulary"
for class in $(jq -r '.steps[].class' "$GATE_REGISTRY" | sort -u); do
  case "$class" in
    auto|consent|gui|portal|oobe|reboot|hardware|external) ;;
    *) _fail "unknown class: $class" ;;
  esac
done
pass_current

begin_test "every verify descriptor names a manual_check function that exists"
for name in $(jq -r '.steps[].verify.name' "$GATE_REGISTRY"); do
  if ! grep -q "^${name}()" "$LIB_DIR/manual.sh"; then
    _fail "missing predicate function: $name"
  fi
done
pass_current

begin_test "gate_registry_validate accepts the shipped registry"
gate_registry_validate >/dev/null 2>&1
assert_status 0 $? "registry validation"

begin_test "the prerequisites block is present"
count=$(jq '.prerequisites | length' "$GATE_REGISTRY")
if [ "$count" -lt 4 ]; then
  _fail "expected at least four prerequisite records, got $count"
fi
pass_current

finish_tests
