#!/bin/bash
# Contracts for the S13 host-audio input decision.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"
. "$LIB_DIR/prompt.sh"
. "$LIB_DIR/host.sh"
. "$LIB_DIR/manual.sh"
. "$LIB_DIR/audio.sh"
. "$LIB_DIR/gate.sh"
. "$LIB_DIR/stages.sh"

FIVEOS_PROJECT_DIR="$PROJECT_DIR"
export FIVEOS_PROJECT_DIR
GATE_REGISTRY="$PROJECT_DIR/gates.json"
export GATE_REGISTRY

s13_home() {
  home=$(new_test_home)
  FIVEOS_HOME="$home"
  export FIVEOS_HOME
  state_init "$home" "1.0.0" >/dev/null 2>&1
}

fake_probe() {
  fake=$1
  cat > "$fake/probe" <<'EOF'
#!/bin/bash
exit 0
EOF
  chmod +x "$fake/probe"
}

fake_system_profiler() {
  fake=$1
  mode=$2
  cat > "$fake/system_profiler" <<EOF
#!/bin/bash
if [ -f "$fake/blackhole-installed" ]; then
  echo '{"SPAudioDataType":[{"_name":"BlackHole 2ch","coreaudio_device_input":2}]}'
elif [ "$mode" = "physical" ]; then
  echo '{"SPAudioDataType":[{"_name":"Microphone","coreaudio_device_input":1}]}'
else
  echo '{"SPAudioDataType":[{"_name":"Mac Studio Speakers","coreaudio_device_output":2}]}'
fi
EOF
  chmod +x "$fake/system_profiler"
}

begin_test "S13 records M08 when no input exists and authorization is unavailable"
s13_home
fake=$(new_fake_bin)
fake_probe "$fake"
fake_system_profiler "$fake" none
cat > "$fake/sudo" <<'EOF'
#!/bin/bash
exit 1
EOF
chmod +x "$fake/sudo"
old_path=$PATH
PATH="$fake:$PATH"
export PATH
FIVEOS_INTERACTIVE=0 FIVEOS_HOME="$home" _ensure_host_audio_input "$home" "$fake/probe" >/dev/null 2>&1
assert_status 3 $? "returns 3"
assert_contains "$(cat "$home/state/pending_steps" 2>/dev/null)" "M08" "M08 recorded"
PATH=$old_path
unset FIVEOS_INTERACTIVE
export PATH
cleanup_test_home "$fake"
cleanup_test_home "$home"

begin_test "S13 completes automatically with passwordless sudo and a successful install"
s13_home
fake=$(new_fake_bin)
fake_probe "$fake"
fake_system_profiler "$fake" none
cat > "$fake/brew" <<EOF
#!/bin/bash
touch "$fake/blackhole-installed"
exit 0
EOF
cat > "$fake/sudo" <<'EOF'
#!/bin/bash
exit 0
EOF
chmod +x "$fake/brew" "$fake/sudo"
old_path=$PATH
PATH="$fake:$PATH"
export PATH
FIVEOS_INTERACTIVE=0 FIVEOS_HOME="$home" _ensure_host_audio_input "$home" "$fake/probe" >/dev/null 2>&1
assert_status 0 $? "automatic install"
assert_file_absent "$home/state/pending_steps"
PATH=$old_path
unset FIVEOS_INTERACTIVE
export PATH
cleanup_test_home "$fake"
cleanup_test_home "$home"

begin_test "S13 uses a physical input and records no M08"
s13_home
fake=$(new_fake_bin)
fake_probe "$fake"
fake_system_profiler "$fake" physical
old_path=$PATH
PATH="$fake:$PATH"
export PATH
FIVEOS_HOME="$home" _ensure_host_audio_input "$home" "$fake/probe" >/dev/null 2>&1
assert_status 0 $? "physical input"
assert_file_absent "$home/state/pending_steps"
PATH=$old_path
export PATH
cleanup_test_home "$fake"
cleanup_test_home "$home"

begin_test "S13 records a denial and gate_check reports denied"
s13_home
fake=$(new_fake_bin)
fake_probe "$fake"
fake_system_profiler "$fake" none
cat > "$fake/sudo" <<'EOF'
#!/bin/bash
if [ "$1" = "-v" ]; then exit 1; fi
exit 1
EOF
chmod +x "$fake/sudo"
: > "$fake/tty"
old_path=$PATH
PATH="$fake:$PATH"
export PATH
FIVEOS_INTERACTIVE=1 FIVEOS_SUDO_TTY="$fake/tty" FIVEOS_HOME="$home" \
  _ensure_host_audio_input "$home" "$fake/probe" >/dev/null 2>&1
assert_status 3 $? "returns 3"
assert_eq "denied" "$(state_manual_get "$home" M08)" "denied state"
FIVEOS_HOME="$home" GATE_REGISTRY="$PROJECT_DIR/gates.json" gate_check M08
assert_status 2 $? "gate-check denied"
PATH=$old_path
unset FIVEOS_INTERACTIVE FIVEOS_SUDO_TTY
export PATH
cleanup_test_home "$fake"
cleanup_test_home "$home"

finish_tests
