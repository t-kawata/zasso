#!/bin/bash
# Contracts for lib/prompt.sh: the novice-facing manual-step protocol.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"
. "$LIB_DIR/prompt.sh"

export FIVEOS_NO_SLEEP=1
export FIVEOS_MIP_POLL_FIRST=0
export FIVEOS_MIP_POLL_LATER=0

prompt_home() {
  home=$(new_test_home)
  FIVEOS_HOME="$home"
  export FIVEOS_HOME
  state_init "$home" "1.0.0" >/dev/null 2>&1
}

set_text() {
  MIP_WHY="The Mac is blocking the audio input device."
  MIP_ACTION="1. Open System Settings.
2. Go to Privacy & Security > Microphone.
3. Enable VMware Fusion."
  MIP_IMPACT="No reboot. Does not change the default device."
  MIP_CHECK_DESC="A real capture in the guest returns frames."
  MIP_OPEN_URL="x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone"
}

begin_test "--lang ja translates every manual step and the prompt chrome"
FIVEOS_LANG=ja
export FIVEOS_LANG
for title in \
  "Download VMware Fusion" \
  "Launch and license VMware Fusion" \
  "Allow VMware's system software" \
  "Reduced Security for VMware's kernel extension" \
  "Install Windows 11 ARM64" \
  "Run the one-time Windows bootstrap" \
  "Install Ubuntu 26.04 ARM64" \
  "Install the virtual audio loopback" \
  "Allow audio input for the probe" \
  "Select the guest audio input"; do
  mip_translate_ja "$title" || true
  assert_contains "$MIP_TITLE_JA" "" "title translated: $title"
  [ -n "$MIP_TITLE_JA" ] || assert_eq "translated" "missing: $title" "$title"
done
set_text
MIP_WHY=""
MIP_ACTION=""
MIP_IMPACT=""
MIP_CHECK_DESC=""
out=$(mip_render M15 "Select the guest audio input" 2>&1 >/dev/null)
assert_contains "$out" "ゲストの音声入力を選択" "Japanese title"
assert_contains "$out" "理由" "why heading"
assert_contains "$out" "操作" "action heading"
assert_contains "$out" "確認内容" "check heading"
FIVEOS_LANG=en
export FIVEOS_LANG

begin_test "a satisfied predicate completes without prompting"
prompt_home
set_text
FIVEOS_INTERACTIVE=0
out=$(mip_wait M06 "Fusion microphone" 5 true 2>&1 >/dev/null)
status=$?
assert_status 0 "$status" "ready status"
assert_contains "$out" "M06" "step id"
assert_contains "$out" "COMPLETE" "completion word"
assert_eq "verified" "$(state_manual_get "$FIVEOS_HOME" M06)" "state"
cleanup_test_home "$FIVEOS_HOME"

begin_test "noninteractive pending exits 3, writes no stdout, lists the step"
prompt_home
set_text
FIVEOS_INTERACTIVE=0
stdout=$(mip_wait M06 "Fusion microphone" 5 false 2>/dev/null)
status=$?
assert_status 3 "$status" "pending status"
assert_empty "$stdout" "stdout must stay clean"
stderr=$(mip_wait M06 "Fusion microphone" 5 false 2>&1 >/dev/null)
assert_contains "$stderr" "M06" "step id in stderr"
assert_contains "$stderr" "Non-interactive" "noninteractive notice"
assert_contains "$(mip_pending_ids)" "M06" "pending list"
assert_eq "awaiting_user" "$(state_manual_get "$FIVEOS_HOME" M06)" "state"
cleanup_test_home "$FIVEOS_HOME"

begin_test "the step text contains why, action, impact, check, and keys"
prompt_home
set_text
FIVEOS_INTERACTIVE=1
FIVEOS_MIP_FORCE_INTERACTIVE=1
out=$(mip_render M07 "Probe microphone" 2>&1 >/dev/null)
assert_contains "$out" "WHY" "why heading"
assert_contains "$out" "DO THIS" "action heading"
assert_contains "$out" "IMPACT" "impact heading"
assert_contains "$out" "I WILL CHECK" "check heading"
assert_contains "$out" "System Settings" "concrete path"
assert_contains "$out" "[o]" "open key"
assert_contains "$out" "[r]" "repeat key"
assert_contains "$out" "[q]" "quit key"
cleanup_test_home "$FIVEOS_HOME"

begin_test "interactive polling waits for a pending predicate to become ready"
prompt_home
set_text
FIVEOS_INTERACTIVE=1
FIVEOS_MIP_FORCE_INTERACTIVE=1
FIVEOS_MIP_TTY=/dev/null
count_file=$(mktemp "${TMPDIR:-/tmp}/fiveos-count.XXXXXX")
printf '0' > "$count_file"
eventually() {
  c=$(cat "$count_file")
  c=$((c + 1))
  printf '%s' "$c" > "$count_file"
  [ "$c" -ge 3 ]
}
out=$(mip_wait M06 "Fusion microphone" 30 eventually 2>&1 >/dev/null)
status=$?
assert_status 0 "$status" "eventual ready"
[ "$(cat "$count_file")" -ge 3 ] || _fail "predicate was not polled"
assert_contains "$out" "COMPLETE" "completion"
rm -f "$count_file"
cleanup_test_home "$FIVEOS_HOME"

begin_test "an explicit denial is blocked, not retried forever"
prompt_home
set_text
FIVEOS_INTERACTIVE=1
FIVEOS_MIP_FORCE_INTERACTIVE=1
FIVEOS_MIP_TTY=/dev/null
calls_file=$(mktemp "${TMPDIR:-/tmp}/fiveos-calls.XXXXXX")
printf '0' > "$calls_file"
denied() {
  c=$(cat "$calls_file")
  c=$((c + 1))
  printf '%s' "$c" > "$calls_file"
  return 2
}
out=$(mip_wait M06 "Fusion microphone" 30 denied 2>&1 >/dev/null)
status=$?
assert_status 3 "$status" "denial status"
assert_contains "$out" "BLOCKED" "blocked word"
assert_eq 1 "$(cat "$calls_file")" "no retry after denial"
rm -f "$calls_file"
assert_eq "denied" "$(state_manual_get "$FIVEOS_HOME" M06)" "denied state"
cleanup_test_home "$FIVEOS_HOME"

begin_test "the deadline stops waiting and preserves the same step"
prompt_home
set_text
FIVEOS_INTERACTIVE=1
FIVEOS_MIP_FORCE_INTERACTIVE=1
FIVEOS_MIP_TTY=/dev/null
out=$(mip_wait M06 "Fusion microphone" 0 false 2>&1 >/dev/null)
status=$?
assert_status 3 "$status" "timeout status"
assert_contains "$out" "not detected" "timeout wording"
assert_eq "awaiting_user" "$(state_manual_get "$FIVEOS_HOME" M06)" "state"
cleanup_test_home "$FIVEOS_HOME"

begin_test "q stops safely and does not complete the step"
prompt_home
set_text
FIVEOS_INTERACTIVE=1
FIVEOS_MIP_FORCE_INTERACTIVE=1
key_file=$(mktemp "${TMPDIR:-/tmp}/fiveos-keys.XXXXXX")
printf 'q' > "$key_file"
FIVEOS_MIP_TTY="$key_file"
out=$(mip_wait M06 "Fusion microphone" 30 false 2>&1 >/dev/null)
status=$?
assert_status 3 "$status" "quit status"
assert_contains "$out" "stopped" "stop wording"
assert_eq "awaiting_user" "$(state_manual_get "$FIVEOS_HOME" M06)" "state"
rm -f "$key_file"
cleanup_test_home "$FIVEOS_HOME"

begin_test "o opens the documented pane through the configured opener"
prompt_home
set_text
marker=$(mktemp "${TMPDIR:-/tmp}/fiveos-open.XXXXXX")
rm -f "$marker"
open_stub() {
  printf '%s\n' "$1" > "$marker"
  return 0
}
FIVEOS_MIP_OPEN_CMD=open_stub
MIP_REPRINT=0
mip_handle_key o
assert_status 0 $? "open key status"
assert_file_exists "$marker"
assert_contains "$(cat "$marker")" "Privacy_Microphone" "pane url"
assert_eq "1" "$MIP_REPRINT" "reprint flag"
rm -f "$marker"
cleanup_test_home "$FIVEOS_HOME"

begin_test "r requests a reprint without advancing"
MIP_REPRINT=0
mip_handle_key r
assert_status 0 $? "repeat status"
assert_eq "1" "$MIP_REPRINT" "reprint flag"
MIP_REPRINT=0
mip_handle_key z
assert_status 0 $? "unknown key status"
assert_eq "0" "$MIP_REPRINT" "unknown key ignored"

begin_test "a verified step is reported as already complete"
prompt_home
set_text
state_manual_set "$FIVEOS_HOME" M06 verified "done earlier"
FIVEOS_INTERACTIVE=0
out=$(mip_wait M06 "Fusion microphone" 5 true 2>&1 >/dev/null)
status=$?
assert_status 0 "$status" "resume status"
assert_contains "$out" "already complete" "resume wording"
cleanup_test_home "$FIVEOS_HOME"

begin_test "stage_gate_pending records awaiting_user in the pending queue"
prompt_home
FIVEOS_INTERACTIVE=0
stage_gate_pending M08 "no terminal"
assert_status 3 $? "pending status"
assert_eq "awaiting_user" "$(state_manual_get "$FIVEOS_HOME" M08)" "state"
assert_contains "$(mip_pending_ids)" "M08" "pending list"
cleanup_test_home "$FIVEOS_HOME"

begin_test "stage_gate_denied records a denial, not a pending step"
prompt_home
FIVEOS_INTERACTIVE=0
stage_gate_denied M08 "denied"
assert_status 3 $? "denied status"
assert_eq "denied" "$(state_manual_get "$FIVEOS_HOME" M08)" "state"
assert_contains "$(mip_pending_ids)" "M08" "pending list"
cleanup_test_home "$FIVEOS_HOME"

finish_tests
