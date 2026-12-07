#!/bin/bash
# Contracts for the read-only --gate-check mode.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"
. "$LIB_DIR/timeout.sh"
. "$LIB_DIR/gate.sh"

FIVEOS_PROJECT_DIR="$PROJECT_DIR"
export FIVEOS_PROJECT_DIR
GATE_REGISTRY="$PROJECT_DIR/gates.json"
export GATE_REGISTRY

hash_state() {
  home=$1
  if [ ! -d "$home" ]; then
    printf 'absent\n'
    return 0
  fi
  ( cd "$home" && find . -type f -print | LC_ALL=C sort | while IFS= read -r file; do
      printf '%s ' "$file"
      shasum -a 256 "$file" | awk '{print $1}'
    done )
}

run_up() {
  home=$1
  shift
  /bin/bash "$PROJECT_DIR/5os-up.sh" --state-dir "$home" "$@"
}

fake_fusion() {
  root=$1
  app="$root/Fusion.app"
  mkdir -p "$app/Contents/Library"
  cat > "$app/Contents/Info.plist" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleShortVersionString</key><string>26.0.1</string>
<key>CFBundleVersion</key><string>25689522</string>
</dict></plist>
EOF
  cat > "$app/Contents/Library/vmrun" <<'EOF'
#!/bin/sh
exit 0
EOF
  chmod +x "$app/Contents/Library/vmrun"
  printf '%s\n' "$app"
}

begin_test "a passing predicate exits 0 and returns passed JSON"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
app=$(fake_fusion "$home")
out=$(FIVEOS_FUSION_APP="$app" FIVEOS_VMRUN="$app/Contents/Library/vmrun" \
  FIVEOS_FUSION_VERSION="26.0.1" FIVEOS_FUSION_BUILD="25689522" \
  run_up "$home" --gate-check M03 --json 2>/dev/null)
status=$?
assert_status 0 "$status" "M03 pass"
assert_contains "$out" '"status":"passed"' "passed status"
cleanup_test_home "$home"

begin_test "a pending predicate exits 3 and does not claim success"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
out=$(run_up "$home" --gate-check M18 --json 2>/dev/null)
status=$?
assert_status 3 "$status" "M18 pending"
assert_contains "$out" '"status":"pending"' "pending status"
cleanup_test_home "$home"

begin_test "a denied predicate exits 2"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
deny=$(new_fake_bin)
cat > "$deny/probe" <<'EOF'
#!/bin/sh
exit 2
EOF
chmod +x "$deny/probe"
out=$(FIVEOS_AUDIO_PROBE="$deny/probe" run_up "$home" --gate-check M06 --json 2>/dev/null)
status=$?
assert_status 2 "$status" "M06 denied"
assert_contains "$out" '"status":"denied"' "denied status"
cleanup_test_home "$deny"
cleanup_test_home "$home"

begin_test "an unknown gate exits 4"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
out=$(run_up "$home" --gate-check M99 --json 2>/dev/null)
status=$?
assert_status 4 "$status" "unknown gate"
assert_contains "$out" '"status":"unknown"' "unknown status"
cleanup_test_home "$home"

begin_test "gate-check is read-only and does not acquire the lifecycle lock"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
app=$(fake_fusion "$home")
before=$(hash_state "$home")
FIVEOS_FUSION_APP="$app" FIVEOS_VMRUN="$app/Contents/Library/vmrun" \
  FIVEOS_FUSION_VERSION="26.0.1" FIVEOS_FUSION_BUILD="25689522" \
  run_up "$home" --gate-check M03 --json >/dev/null 2>&1
after=$(hash_state "$home")
assert_eq "$before" "$after" "state must not change"
assert_file_absent "$home/run/lifecycle.lock"
cleanup_test_home "$home"

begin_test "a recorded denial is denied even when the predicate reports pending"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
state_manual_set "$home" M18 denied "user denied"
out=$(run_up "$home" --gate-check M18 --json 2>/dev/null)
status=$?
assert_status 2 "$status" "denied status"
assert_contains "$out" '"status":"denied"' "denied JSON"
cleanup_test_home "$home"

finish_tests
