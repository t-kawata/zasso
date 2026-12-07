#!/bin/bash
# Behavioural contracts for non-destructive shutdown.
# @verifies C001
# @verifies C008
# @verifies C010
#

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"

make_fake_vmrun() {
  dir=$1
  fake="$dir/vmrun"
  cat > "$fake" <<'EOF'
#!/bin/bash
state=${FAKE_VMRUN_STATE:?}
if [ -n "${FAKE_VMRUN_LOG:-}" ]; then
  printf '%s\n' "$*" >> "$FAKE_VMRUN_LOG"
fi
touch "$state"
if [ "$1" = "-T" ] && [ "$2" = "fusion" ]; then shift 2; fi
if [ "$1" = "-vp" ]; then shift 2; fi
case "$1" in
  list)
    count=$(grep -c . "$state" 2>/dev/null) || count=0
    echo "Total running VMs: $count"
    cat "$state" 2>/dev/null
    ;;
  suspend)
    grep -vxF "$2" "$state" > "$state.tmp" 2>/dev/null || true
    mv -f "$state.tmp" "$state"
    ;;
  stop)
    grep -vxF "$2" "$state" > "$state.tmp" 2>/dev/null || true
    mv -f "$state.tmp" "$state"
    ;;
  start)
    echo "$2" >> "$state"
    ;;
  *) ;;
esac
exit 0
EOF
  chmod +x "$fake"
  printf '%s\n' "$fake"
}

down_fixture() {
  home=$(new_test_home)
  state_init "$home" "1.0.0" >/dev/null 2>&1
  mkdir -p "$home/vms/win.vmwarevm" "$home/vms/ubuntu.vmwarevm"
  win="$home/vms/win.vmwarevm/win.vmx"
  ubu="$home/vms/ubuntu.vmwarevm/ubuntu.vmx"
  printf 'guestOS = "windows11-64"\n' > "$win"
  printf 'guestOS = "ubuntu-64"\n' > "$ubu"
  state_set "$home" '.vms.windows.path' "$win" >/dev/null
  state_set "$home" '.vms.ubuntu.path' "$ubu" >/dev/null
  state_set "$home" '.installation_id' 'test-installation' >/dev/null
  printf '%s\n' "$home"
}

begin_test "down on stopped VMs is a safe no-op"
home=$(down_fixture)
fake_dir=$(new_test_home)
vmrun=$(make_fake_vmrun "$fake_dir")
state_file="$fake_dir/running"; : > "$state_file"
FIVEOS_VMRUN="$vmrun"; FAKE_VMRUN_STATE="$state_file"
export FIVEOS_VMRUN FAKE_VMRUN_STATE
"$PROJECT_DIR/5os-down.sh" --state-dir "$home" --noninteractive >/dev/null 2>&1
assert_status 0 $? "down status"
assert_file_exists "$home/vms/win.vmwarevm/win.vmx"
assert_file_exists "$home/vms/ubuntu.vmwarevm/ubuntu.vmx"
cleanup_test_home "$fake_dir"
cleanup_test_home "$home"

begin_test "down stops running VMs without deleting their disks"
home=$(down_fixture)
fake_dir=$(new_test_home)
vmrun=$(make_fake_vmrun "$fake_dir")
state_file="$fake_dir/running"
printf '%s\n' "$home/vms/win.vmwarevm/win.vmx" "$home/vms/ubuntu.vmwarevm/ubuntu.vmx" > "$state_file"
FIVEOS_VMRUN="$vmrun"; FAKE_VMRUN_STATE="$state_file"
export FIVEOS_VMRUN FAKE_VMRUN_STATE
"$PROJECT_DIR/5os-down.sh" --state-dir "$home" --noninteractive >/dev/null 2>&1
assert_status 0 $? "down status"
assert_eq "0" "$(wc -l < "$state_file" | tr -d " ")" "both powered off"
assert_file_exists "$home/vms/win.vmwarevm/win.vmx"
assert_file_exists "$home/vms/ubuntu.vmwarevm/ubuntu.vmx"
cleanup_test_home "$fake_dir"
cleanup_test_home "$home"

begin_test "down twice is idempotent"
home=$(down_fixture)
fake_dir=$(new_test_home)
vmrun=$(make_fake_vmrun "$fake_dir")
state_file="$fake_dir/running"
printf '%s\n' "$home/vms/win.vmwarevm/win.vmx" > "$state_file"
FIVEOS_VMRUN="$vmrun"; FAKE_VMRUN_STATE="$state_file"
export FIVEOS_VMRUN FAKE_VMRUN_STATE
"$PROJECT_DIR/5os-down.sh" --state-dir "$home" --noninteractive >/dev/null 2>&1
assert_status 0 $? "first down"
"$PROJECT_DIR/5os-down.sh" --state-dir "$home" --noninteractive >/dev/null 2>&1
assert_status 0 $? "second down"
cleanup_test_home "$fake_dir"
cleanup_test_home "$home"

begin_test "status reports managed paths and makes no changes"
home=$(down_fixture)
fake_dir=$(new_test_home)
vmrun=$(make_fake_vmrun "$fake_dir")
state_file="$fake_dir/running"; : > "$state_file"
FIVEOS_VMRUN="$vmrun"; FAKE_VMRUN_STATE="$state_file"
export FIVEOS_VMRUN FAKE_VMRUN_STATE
out=$("$PROJECT_DIR/5os-down.sh" --state-dir "$home" --status 2>/dev/null)
assert_status 0 $? "status"
assert_contains "$out" "test-installation" "installation id"
assert_contains "$out" "Windows VM" "windows line"
assert_contains "$out" "Ubuntu VM" "ubuntu line"
cleanup_test_home "$fake_dir"
cleanup_test_home "$home"

begin_test "an encrypted VM without a keychain password falls back to SSH shutdown"
home=$(down_fixture)
fake_dir=$(new_test_home)
vmrun=$(make_fake_vmrun "$fake_dir")
state_file="$fake_dir/running"
printf '%s\n' "$home/vms/win.vmwarevm/win.vmx" > "$state_file"
printf 'encryption.keySafe = "dmfvsafe"\n' >> "$home/vms/win.vmwarevm/win.vmx"
state_set "$home" '.ssh.aliases.win_arm64' 'fiveos-win-arm64' >/dev/null
state_set "$home" '.ssh.aliases.ubuntu_arm64' 'fiveos-ubuntu-arm64' >/dev/null
fake_ssh="$fake_dir/ssh"
cat > "$fake_ssh" <<'EOF'
#!/bin/bash
state=${FAKE_VMRUN_STATE:?}
vmx=${FAKE_POWEROFF_VMX:?}
case "$*" in
  *"exit 0"*) exit 0 ;;
  *poweroff*|*shutdown*) grep -vxF "$vmx" "$state" > "$state.tmp" 2>/dev/null || true; mv -f "$state.tmp" "$state"; exit 0 ;;
esac
exit 0
EOF
chmod +x "$fake_ssh"
fake_security="$fake_dir/security"
printf '#!/bin/bash\nexit 1\n' > "$fake_security"
chmod +x "$fake_security"
FIVEOS_VMRUN="$vmrun"; FAKE_VMRUN_STATE="$state_file"
FIVEOS_SSH="$fake_ssh"; FAKE_POWEROFF_VMX="$home/vms/win.vmwarevm/win.vmx"
FIVEOS_KEYCHAIN_SECURITY="$fake_security"
unset FIVEOS_VM_PASSWORD
export FIVEOS_VMRUN FAKE_VMRUN_STATE FIVEOS_SSH FAKE_POWEROFF_VMX FIVEOS_KEYCHAIN_SECURITY
"$PROJECT_DIR/5os-down.sh" --state-dir "$home" --noninteractive --graceful-stop >/dev/null 2>&1
assert_status 0 $? "down status"
assert_eq "0" "$(wc -l < "$state_file" | tr -d " ")" "VM powered off over SSH"
assert_file_exists "$home/vms/win.vmwarevm/win.vmx"
unset FIVEOS_KEYCHAIN_SECURITY
cleanup_test_home "$fake_dir"
cleanup_test_home "$home"

begin_test "down stops a leftover payload listener and clears its pid"
home=$(down_fixture)
fake_dir=$(new_test_home)
vmrun=$(make_fake_vmrun "$fake_dir")
state_file="$fake_dir/running"; : > "$state_file"
sleep 60 >/dev/null 2>&1 &
payload_pid=$!
state_set "$home" '.windows.payload_server_pid' "$payload_pid" >/dev/null
FIVEOS_VMRUN="$vmrun"; FAKE_VMRUN_STATE="$state_file"
export FIVEOS_VMRUN FAKE_VMRUN_STATE
"$PROJECT_DIR/5os-down.sh" --state-dir "$home" --noninteractive >/dev/null 2>&1
assert_status 0 $? "down status"
if kill -0 "$payload_pid" 2>/dev/null; then
  assert_eq "stopped" "running" "payload listener"
fi
kill "$payload_pid" 2>/dev/null || true
wait "$payload_pid" 2>/dev/null
assert_eq "" "$(state_get "$home" '.windows.payload_server_pid')" "pid cleared"
cleanup_test_home "$fake_dir"
cleanup_test_home "$home"

begin_test "fast down hard-stops VMs without SSH probing"
home=$(down_fixture)
fake_dir=$(new_test_home)
vmrun=$(make_fake_vmrun "$fake_dir")
state_file="$fake_dir/running"
printf '%s\n' "$home/vms/win.vmwarevm/win.vmx" "$home/vms/ubuntu.vmwarevm/ubuntu.vmx" > "$state_file"
state_set "$home" '.ssh.aliases.win_arm64' 'fiveos-win-arm64' >/dev/null
state_set "$home" '.ssh.aliases.ubuntu_arm64' 'fiveos-ubuntu-arm64' >/dev/null
fake_ssh="$fake_dir/ssh"
printf '#!/bin/bash\nprintf "%%s\\n" "$*" >> "%s"\nexit 1\n' "$fake_dir/ssh.log" > "$fake_ssh"
chmod +x "$fake_ssh"
FIVEOS_VMRUN="$vmrun"; FAKE_VMRUN_STATE="$state_file"
FIVEOS_SSH="$fake_ssh"; FAKE_VMRUN_LOG="$fake_dir/vmrun.log"
export FIVEOS_VMRUN FAKE_VMRUN_STATE FIVEOS_SSH FAKE_VMRUN_LOG
"$PROJECT_DIR/5os-down.sh" --state-dir "$home" --noninteractive --fast >/dev/null 2>&1
assert_status 0 $? "fast down status"
assert_eq "0" "$(wc -l < "$state_file" | tr -d ' ')" "both powered off"
assert_contains "$(cat "$fake_dir/vmrun.log")" "hard" "hard stop requested"
assert_eq "0" "$(grep -c 'fiveos-win-arm64' "$fake_dir/ssh.log" 2>/dev/null || true)" "no windows ssh probe"
cleanup_test_home "$fake_dir"
cleanup_test_home "$home"

begin_test "fast down skips the container probe when the Ubuntu VM is off"
home=$(down_fixture)
fake_dir=$(new_test_home)
vmrun=$(make_fake_vmrun "$fake_dir")
state_file="$fake_dir/running"
printf '%s\n' "$home/vms/win.vmwarevm/win.vmx" > "$state_file"
state_set "$home" '.ssh.aliases.ubuntu_arm64' 'fiveos-ubuntu-arm64' >/dev/null
fake_ssh="$fake_dir/ssh"
printf '#!/bin/bash\nprintf "%%s\\n" "$*" >> "%s"\nexit 1\n' "$fake_dir/ssh.log" > "$fake_ssh"
chmod +x "$fake_ssh"
FIVEOS_VMRUN="$vmrun"; FAKE_VMRUN_STATE="$state_file"; FIVEOS_SSH="$fake_ssh"
export FIVEOS_VMRUN FAKE_VMRUN_STATE FIVEOS_SSH
"$PROJECT_DIR/5os-down.sh" --state-dir "$home" --noninteractive --fast >/dev/null 2>&1
assert_status 0 $? "fast down status"
if [ -f "$fake_dir/ssh.log" ]; then
  assert_eq "0" "$(wc -l < "$fake_dir/ssh.log" | tr -d ' ')" "no ssh probe"
fi
cleanup_test_home "$fake_dir"
cleanup_test_home "$home"

begin_test "encrypted VM with a keychain password suspends first"
home=$(down_fixture)
fake_dir=$(new_test_home)
vmrun=$(make_fake_vmrun "$fake_dir")
state_file="$fake_dir/running"
win_vmx="$home/vms/win.vmwarevm/win.vmx"
printf '%s\n' "$win_vmx" > "$state_file"
printf 'encryption.keySafe = "dmfvsafe"\n' >> "$win_vmx"
fake_security="$fake_dir/security"
cat > "$fake_security" <<'EOF'
#!/bin/bash
echo fake-password
exit 0
EOF
chmod +x "$fake_security"
FIVEOS_VMRUN="$vmrun"
FAKE_VMRUN_STATE="$state_file"
FIVEOS_KEYCHAIN_SECURITY="$fake_security"
FAKE_VMRUN_LOG="$fake_dir/vmrun.log"
unset FIVEOS_VM_PASSWORD
export FIVEOS_VMRUN FAKE_VMRUN_STATE FIVEOS_KEYCHAIN_SECURITY FAKE_VMRUN_LOG
"$PROJECT_DIR/5os-down.sh" --state-dir "$home" --noninteractive --graceful-stop >/dev/null 2>&1
assert_status 0 $? "down status"
assert_contains "$(cat "$fake_dir/vmrun.log")" "suspend" "suspend requested"
assert_eq "0" "$(grep -c ' stop ' "$fake_dir/vmrun.log" 2>/dev/null || true)" "no soft stop"
assert_eq "0" "$(wc -l < "$state_file" | tr -d ' ')" "VM stopped"
assert_file_exists "$win_vmx"
unset FIVEOS_KEYCHAIN_SECURITY FAKE_VMRUN_LOG
cleanup_test_home "$fake_dir"
cleanup_test_home "$home"

finish_tests
