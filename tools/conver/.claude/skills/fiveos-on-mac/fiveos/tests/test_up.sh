#!/bin/bash
# Behavioural contracts for the up orchestration and its stdout discipline.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"

begin_test "plan does not create state and prints the ordered stages"
home=$(new_test_home)
rmdir "$home"
out=$("$PROJECT_DIR/5os-up.sh" --state-dir "$home" --plan 2>/dev/null)
status=$?
assert_status 0 "$status" "plan status"
assert_contains "$out" "S00" "first stage"
assert_contains "$out" "S15" "last stage"
assert_contains "$out" "changes nothing" "no-change promise"
assert_file_absent "$home/state/manifest.json"
[ -d "$home" ] && cleanup_test_home "$home"

begin_test "plan explains the machine, the work, the human steps, and the limits"
home=$(new_test_home)
rmdir "$home"
out=$("$PROJECT_DIR/5os-up.sh" --state-dir "$home" --plan 2>/dev/null)
status=$?
assert_status 0 "$status" "plan status"
assert_contains "$out" "What this does" "purpose"
assert_contains "$out" "What I found on this Mac" "detected facts"
assert_contains "$out" "What will happen" "automatic work"
assert_contains "$out" "What you will do" "human steps"
assert_contains "$out" "What will NOT happen" "safety limits"
assert_contains "$out" "Estimated time" "time estimate"
assert_contains "$out" "Next step" "next action"
assert_contains "$out" "Download VMware Fusion" "M01 title"
assert_contains "$out" "automatic" "automatic markers"
assert_contains "$out" "No managed installation" "state summary"
assert_contains "$out" "changes nothing" "read-only promise"
assert_file_absent "$home/state/manifest.json"
[ -d "$home" ] && cleanup_test_home "$home"

begin_test "plan with existing state shows progress and the resume point"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
state_set "$home" '.host.macos' '26.5.2' >/dev/null
state_set "$home" '.host.arch' 'arm64' >/dev/null
state_set "$home" '.host.cpus' '12' >/dev/null
state_set "$home" '.host.ram_bytes' '34359738368' >/dev/null
state_stage_set "$home" "S00" "ready" '{}' >/dev/null
state_manual_set "$home" "M01" "verified" "done" >/dev/null
state_manual_set "$home" "M02" "awaiting_user" "next" >/dev/null
out=$("$PROJECT_DIR/5os-up.sh" --state-dir "$home" --plan 2>/dev/null)
assert_status 0 $? "plan status"
assert_contains "$out" "Where it stands" "progress section"
assert_contains "$out" "S00" "completed stage"
assert_contains "$out" "M02" "pending step"
assert_contains "$out" "resumes" "resume hint"
cleanup_test_home "$home"

begin_test "stage helpers keep diagnostic stdout off the final document"
# The bootstrap prints RESULT=ok; it must not precede the Markdown on stdout.
text=$(cat "$LIB_DIR/ubuntu.sh")
assert_contains "$text" 'bash $remote" >/dev/null' "bootstrap stdout suppressed"

begin_test "the AMD64 image build outlasts the default SSH timeout"
# QEMU-emulated apt and cargo routinely exceed two minutes. The build must
# carry its own budget or the stage is killed halfway and leaves no image.
text=$(cat "$LIB_DIR/container.sh")
assert_contains "$text" "container_build_timeout" "named build budget"
assert_contains "$text" 'FIVEOS_SSH_TIMEOUT=$container_build_timeout' "build timeout applied"

begin_test "S12 adopts an existing persistent container instead of recreating it"
# docker run is valid only on first creation. Every later start must reuse the
# named container so the home volume and its state survive.
text=$(cat "$LIB_DIR/stages.sh")
assert_contains "$text" 'container_ensure "$alias_name" "fiveos-amd64-dev"' "ensure path"
assert_not_contains "$text" 'container_run_persistent "$alias_name" "fiveos-amd64-dev"' "no direct create"
# A recreated container generates new host keys; the old pinned entry would
# make StrictHostKeyChecking refuse the alias forever.
assert_contains "$text" 'ssh_known_hosts_reset_host "$home" 127.0.0.1 2222' "host key refresh"
assert_contains "$(cat "$LIB_DIR/container.sh")" "flags:.*F" "fixed-binary flag required"
assert_contains "$(cat "$LIB_DIR/container.sh")" "credentials flag (C) is not" "C flag rationale"
# The Windows dispatcher redirects cargo into a per-architecture target tree;
# the default src/audio-probe/target path never contains the probe.
assert_contains "$text" 'CARGO_TARGET_DIR' "per-architecture target"
assert_contains "$text" 'CARGO_BUILD_TARGET' "target triple path"

begin_test "the autoinstall stage is promoted when SSH proves completion"
# S08 records "configured" while the unattended installer runs. Without a
# promotion, the overall report stays degraded forever, even after S10
# verifies the guest.
text=$(cat "$LIB_DIR/stages.sh")
assert_contains "$text" 'ubuntu_autoinstall_complete' "S08 promotion evidence"

begin_test "BlackHole readiness requires a working stream, not just enumeration"
# A freshly installed driver appears in the device list before its IO thread
# starts; opening it then blocks CoreAudio and every guest using it.
text=$(cat "$LIB_DIR/audio.sh")
assert_contains "$text" 'audio_blackhole_functional' "functional predicate"
assert_contains "$text" 'run_with_timeout' "bounded check"
stages=$(cat "$LIB_DIR/stages.sh")
assert_contains "$stages" 'audio_blackhole_functional' "stage uses the predicate"

begin_test "G12 exercises all five execution contexts in sequence"
# ORDER requires device enumeration, opening, capture, playback, and duplex
# across macOS, both Windows identities, and both Ubuntu identities.
text=$(cat "$LIB_DIR/validate.sh")
assert_contains "$text" 'audio_container_capture' "container capture"
assert_contains "$text" 'fiveos-audio-probe-amd64.exe' "windows amd64 capture"
assert_contains "$text" 'win_amd64' "amd64 windows alias"
# PulseAudio clients in the container only flush their buffer on SIGINT;
# SIGTERM discards every frame. The AMD64 context records raw PCM so the
# captured size is the assertion.
assert_contains "$(cat "$LIB_DIR/audio.sh")" 'timeout -s INT' "graceful record stop"
assert_contains "$(cat "$LIB_DIR/audio.sh")" 'parec' "container Pulse capture"
assert_contains "$(cat "$LIB_DIR/container.sh")" '--device /dev/snd' "device passthrough"
assert_contains "$(cat "$LIB_DIR/container.sh")" 'HostConfig.Devices' "drift detection"
# A call to an undefined helper fails every poll without a diagnostic.
assert_not_contains "$text" 'windows_audio_capture' "defined helper name"
assert_not_contains "$(cat "$LIB_DIR/manual.sh")" 'windows_audio_capture' "manual uses the defined helper"

begin_test "check on a fresh host is NOT READY, silent on stdout, and nonzero"
home=$(new_test_home)
rmdir "$home"
stdout=$("$PROJECT_DIR/5os-up.sh" --state-dir "$home" --check 2>/dev/null)
status=$?
assert_status 6 "$status" "check status"
assert_empty "$stdout" "stdout must not contain a success document"
[ -d "$home" ] && cleanup_test_home "$home"

begin_test "noninteractive absence of Fusion stops at M01 with a guided step"
home=$(new_test_home)
rmdir "$home"
FIVEOS_FUSION_APP="$home/missing.app"
export FIVEOS_FUSION_APP
out=$("$PROJECT_DIR/5os-up.sh" --state-dir "$home" --noninteractive 2>&1 >/dev/null)
status=$?
assert_status 3 "$status" "pending status"
assert_contains "$out" "[MANUAL M01]" "step header"
assert_contains "$out" "Non-interactive" "noninteractive notice"
assert_contains "$out" "Broadcom" "concrete acquisition path"
assert_contains "$out" "Pending manual steps: M01" "pending summary"
assert_eq "awaiting_user" "$(state_manual_get "$home" M01)" "durable step state"
assert_eq "fiveos-win-arm64" "$(state_get "$home" .ssh.aliases.win_arm64)" "aliases initialized"
unset FIVEOS_FUSION_APP
cleanup_test_home "$home"

begin_test "a live lock is a distinct exit status, not a hang"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
mkdir -p "$home/run"
shlock -f "$home/run/lifecycle.lock" -p $$ >/dev/null 2>&1
FIVEOS_FUSION_APP="$home/missing.app"
export FIVEOS_FUSION_APP
"$PROJECT_DIR/5os-up.sh" --state-dir "$home" --noninteractive >/dev/null 2>&1
status=$?
assert_status 7 "$status" "lock conflict"
rm -f "$home/run/lifecycle.lock"
unset FIVEOS_FUSION_APP
cleanup_test_home "$home"

begin_test "known human-action stages never return 3 without a gate"
text=$(cat "$LIB_DIR/stages.sh")
# S01: a denied DMG install must fall through to the manual M02 gate.
assert_not_contains "$text" 'install_status" -eq 3' "S01 bare return removed"
# S05: a missing xorriso is an auto gate; a remaster failure is infrastructure.
assert_contains "$text" 'stage_gate_pending X01' "S05 X01 gate"
assert_contains "$text" 'Ubuntu remastering failed' "S05 infrastructure message"
# S07: a failed VM start records M02 when Fusion is not queryable.
assert_contains "$text" 'stage_gate_pending M02' "S07 M02 gate"
# S13: the old bare return is gone.
assert_not_contains "$text" 'blackhole_status" -eq 3' "S13 bare return removed"

finish_tests
