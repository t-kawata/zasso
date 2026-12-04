#!/bin/bash
# Contracts for lib/state.sh.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/state.sh"

begin_test "state_init creates a versioned manifest with identity and paths"
home=$(new_test_home)
state_init "$home" "1.0.0"
assert_status 0 $? "init status"
manifest=$(state_manifest "$home")
assert_file_exists "$manifest"
assert_mode 600 "$manifest" "manifest mode"
assert_eq "1" "$(state_get "$home" '.schema_version')" "schema"
assert_eq "1.0.0" "$(state_get "$home" '.implementation_version')" "implementation"
assert_nonempty "$(state_get "$home" '.installation_id')" "installation id"
assert_eq "$home" "$(state_get "$home" '.paths.state_root')" "state root"
assert_eq "object" "$(state_get "$home" '.stages | type')" "stages container"
assert_eq "object" "$(state_get "$home" '.manual_steps | type')" "manual step container"
cleanup_test_home "$home"

begin_test "state_set updates a nested value without touching siblings"
home=$(new_test_home)
state_init "$home" "1.0.0"
state_set "$home" '.host.model' 'Mac14,13'
state_set "$home" '.host.cpus' '12'
assert_eq "Mac14,13" "$(state_get "$home" '.host.model')" "model"
assert_eq "12" "$(state_get "$home" '.host.cpus')" "cpus"
cleanup_test_home "$home"

begin_test "stage state and evidence are durable"
home=$(new_test_home)
state_init "$home" "1.0.0"
state_stage_set "$home" "S00" "ready" '{"detail":"host"}'
assert_eq "ready" "$(state_stage_state "$home" "S00")" "stage state"
assert_eq "host" "$(state_get "$home" '.stages.S00.evidence.detail')" "evidence"
cleanup_test_home "$home"

begin_test "manual steps distinguish pending, awaiting_user, verified, denied"
home=$(new_test_home)
state_init "$home" "1.0.0"
state_manual_set "$home" "M01" "awaiting_user" "Fusion download"
assert_eq "awaiting_user" "$(state_manual_get "$home" "M01")" "awaiting"
assert_eq "Fusion download" "$(state_get "$home" '.manual_steps.M01.note')" "note"
state_manual_set "$home" "M01" "verified" "signature ok"
assert_eq "verified" "$(state_manual_get "$home" "M01")" "verified"
assert_nonempty "$(state_get "$home" '.manual_steps.M01.verified_at')" "verified_at"
cleanup_test_home "$home"

begin_test "schema migration preserves prior state and writes a backup"
home=$(new_test_home)
mkdir -p "$home/state"
printf '%s' '{"schema_version":0,"legacy":"keep","stages":{}}' > "$home/state/manifest.json"
chmod 600 "$home/state/manifest.json"
state_init "$home" "1.0.0"
assert_status 0 $? "migration status"
assert_eq "1" "$(state_get "$home" '.schema_version')" "migrated schema"
assert_eq "keep" "$(state_get "$home" '.legacy')" "legacy preserved"
assert_file_exists "$home/state/manifest.json.bak"
cleanup_test_home "$home"

begin_test "invalid manifest JSON is rejected without being overwritten"
home=$(new_test_home)
mkdir -p "$home/state"
printf 'not json' > "$home/state/manifest.json"
state_init "$home" "1.0.0"
assert_status 4 $? "invalid manifest status"
assert_eq "not json" "$(cat "$home/state/manifest.json")" "file preserved"
cleanup_test_home "$home"

finish_tests
