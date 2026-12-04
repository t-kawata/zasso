#!/bin/bash
# Contracts for the remote-context helpers (container, Windows, Ubuntu, audio).

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/container.sh"
. "$LIB_DIR/windows.sh"
. "$LIB_DIR/ubuntu.sh"
. "$LIB_DIR/audio.sh"

make_fake_ssh() {
  dir=$1
  log=$2
  fake="$dir/ssh"
  cat > "$fake" <<EOF
#!/bin/bash
printf '%s\n' "\$@" >> "$log"
exit 0
EOF
  chmod +x "$fake"
  printf '%s\n' "$fake"
}

begin_test "container_running reads the Docker state, not a PID file"
dir=$(new_test_home)
log="$dir/ssh.log"
fake=$(make_fake_ssh "$dir" "$log")
FIVEOS_SSH="$fake"; export FIVEOS_SSH
cat > "$fake" <<EOF
#!/bin/bash
printf '%s\n' "\$@" >> "$log"
echo true
exit 0
EOF
chmod +x "$fake"
container_running fiveos-ubuntu-arm64 fiveos-amd64-dev
assert_status 0 $? "running"
assert_contains "$(cat "$log")" "docker inspect" "inspect used"
cleanup_test_home "$dir"

begin_test "container stop uses a grace period and never removes the container"
dir=$(new_test_home)
log="$dir/ssh.log"
fake=$(make_fake_ssh "$dir" "$log")
FIVEOS_SSH="$fake"; export FIVEOS_SSH
container_stop fiveos-ubuntu-arm64 fiveos-amd64-dev
assert_status 0 $? "stop"
command_text=$(cat "$log")
assert_contains "$command_text" "docker stop --time 30 fiveos-amd64-dev" "grace stop"
assert_not_contains "$command_text" "docker rm" "must not remove"
cleanup_test_home "$dir"

begin_test "binfmt verification requires the QEMU x86_64 handler with F"
dir=$(new_test_home)
log="$dir/ssh.log"
fake=$(make_fake_ssh "$dir" "$log")
FIVEOS_SSH="$fake"; export FIVEOS_SSH
container_binfmt_ok fiveos-ubuntu-arm64
assert_status 0 $? "binfmt"
text=$(cat "$log")
assert_contains "$text" "qemu-x86_64" "handler name"
assert_contains "$text" "enabled" "enabled flag"
cleanup_test_home "$dir"

begin_test "Windows architecture is read from the running process"
dir=$(new_test_home)
log="$dir/ssh.log"
fake=$(make_fake_ssh "$dir" "$log")
FIVEOS_SSH="$fake"; export FIVEOS_SSH
cat > "$fake" <<EOF
#!/bin/bash
printf '%s\n' "\$@" >> "$log"
echo "Arm64"
exit 0
EOF
chmod +x "$fake"
assert_eq "Arm64" "$(windows_process_arch fiveos-win-arm64)" "process arch"
cleanup_test_home "$dir"

begin_test "Windows administrative execution uses the broker and --"
dir=$(new_test_home)
log="$dir/ssh.log"
fake=$(make_fake_ssh "$dir" "$log")
FIVEOS_SSH="$fake"; export FIVEOS_SSH
windows_admin fiveos-win-arm64 "whoami /user"
assert_status 0 $? "admin"
text=$(cat "$log")
assert_contains "$text" "FiveOSClient.exe" "broker client"
assert_contains "$text" "whoami /user" "command"
cleanup_test_home "$dir"

begin_test "Ubuntu architecture is read from dpkg, not uname alone"
dir=$(new_test_home)
log="$dir/ssh.log"
fake=$(make_fake_ssh "$dir" "$log")
FIVEOS_SSH="$fake"; export FIVEOS_SSH
cat > "$fake" <<EOF
#!/bin/bash
printf '%s\n' "\$@" >> "$log"
echo "amd64"
exit 0
EOF
chmod +x "$fake"
assert_eq "amd64" "$(ubuntu_dpkg_arch fiveos-ubuntu-amd64)" "dpkg arch"
cleanup_test_home "$dir"

begin_test "BlackHole detection reads the CoreAudio device list"
assert_status 0 "$(printf '%s' 'BlackHole 2ch' | audio_text_has_blackhole >/dev/null 2>&1; echo $?)" "blackhole present"
assert_status 1 "$(printf '%s' 'Mac Studio Speakers' | audio_text_has_blackhole >/dev/null 2>&1; echo $?)" "blackhole absent"

begin_test "the audio probe command selects a named device explicitly"
line=$(audio_probe_command "/tmp/probe" play "BlackHole 2ch" 3)
assert_contains "$line" "play" "subcommand"
assert_contains "$line" "BlackHole 2ch" "device"
assert_contains "$line" "--device" "explicit device"

finish_tests
