#!/bin/bash
# Contracts for lib/fusion.sh.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/fusion.sh"

make_fake_vmrun() {
  dir=$1
  fake="$dir/vmrun"
  cat > "$fake" <<'EOF'
#!/bin/bash
state=${FAKE_VMRUN_STATE:?}
touch "$state"
if [ "$1" = "-T" ] && [ "$2" = "fusion" ]; then
  shift 2
fi
case "$1" in
  list)
    count=$(grep -c . "$state" 2>/dev/null) || count=0
    echo "Total running VMs: $count"
    cat "$state" 2>/dev/null
    ;;
  start)
    echo "$2" >> "$state"
    echo "${3:-nogui}" >> "$state.mode"
    ;;
  stop)
    grep -vxF "$2" "$state" > "$state.tmp" 2>/dev/null || true
    mv -f "$state.tmp" "$state"
    ;;
  getGuestIPAddress)
    echo "172.16.250.10"
    ;;
  *)
    ;;
esac
exit 0
EOF
  chmod +x "$fake"
  printf '%s\n' "$fake"
}

begin_test "fusion list distinguishes running from stopped VMs"
dir=$(new_test_home)
state="$dir/running"
vmrun=$(make_fake_vmrun "$dir")
FIVEOS_VMRUN="$vmrun"
FAKE_VMRUN_STATE="$state"
export FIVEOS_VMRUN FAKE_VMRUN_STATE
assert_status 1 "$(fusion_running "/tmp/a.vmx"; echo $?)" "stopped check"
assert_status 0 "$(fusion_start "/tmp/a.vmx"; echo $?)" "start"
assert_status 0 "$(fusion_running "/tmp/a.vmx"; echo $?)" "running check"
assert_status 0 "$(fusion_stop "/tmp/a.vmx"; echo $?)" "stop"
assert_status 1 "$(fusion_running "/tmp/a.vmx"; echo $?)" "stopped after stop"
cleanup_test_home "$dir"

begin_test "fusion start uses the GUI mode by default"
dir=$(new_test_home)
state="$dir/running"
vmrun=$(make_fake_vmrun "$dir")
FIVEOS_VMRUN="$vmrun"; FAKE_VMRUN_STATE="$state"; export FIVEOS_VMRUN FAKE_VMRUN_STATE
assert_status 0 "$(fusion_start "/tmp/gui.vmx"; echo $?)" "gui start"
assert_eq "gui" "$(tail -1 "$state.mode")" "default start mode"
cleanup_test_home "$dir"

begin_test "an explicit headless start mode remains available"
dir=$(new_test_home)
state="$dir/running"
vmrun=$(make_fake_vmrun "$dir")
FIVEOS_VMRUN="$vmrun"; FAKE_VMRUN_STATE="$state"; export FIVEOS_VMRUN FAKE_VMRUN_STATE
assert_status 0 "$(FIVEOS_VM_START_MODE=headless fusion_start "/tmp/headless.vmx"; echo $?)" "headless start"
assert_eq "nogui" "$(tail -1 "$state.mode")" "explicit headless mode"
cleanup_test_home "$dir"

begin_test "wait for power-off is bounded and succeeds when the VM stops"
dir=$(new_test_home)
state="$dir/running"
vmrun=$(make_fake_vmrun "$dir")
FIVEOS_VMRUN="$vmrun"; FAKE_VMRUN_STATE="$state"; export FIVEOS_VMRUN FAKE_VMRUN_STATE
fusion_start "/tmp/b.vmx" >/dev/null 2>&1
( sleep 1; fusion_stop "/tmp/b.vmx" >/dev/null 2>&1 ) &
fusion_wait_powered_off "/tmp/b.vmx" 5 >/dev/null 2>&1
assert_status 0 $? "power off wait"
cleanup_test_home "$dir"

begin_test "guest IP and UUID are read from their authoritative sources"
dir=$(new_test_home)
vmx="$dir/m.vmwarevm/m.vmx"
mkdir -p "$(dirname "$vmx")"
printf 'uuid.bios = "56 4d 00 11 22 33 44 55-66 77 88 99 aa bb cc dd"\nguestOS = "windows11-64"\n' > "$vmx"
FIVEOS_VMRUN=$(make_fake_vmrun "$dir")
FAKE_VMRUN_STATE="$dir/running"; export FIVEOS_VMRUN FAKE_VMRUN_STATE
assert_eq "172.16.250.10" "$(fusion_get_ip "$vmx")" "guest ip"
assert_eq '56 4d 00 11 22 33 44 55-66 77 88 99 aa bb cc dd' "$(fusion_vm_uuid "$vmx")" "uuid"
assert_eq "windows11-64" "$(fusion_vmx_guest_os "$vmx")" "guest os"
cleanup_test_home "$dir"

begin_test "an existing Windows ARM VM is discovered with its real settings"
dir=$(new_test_home)
vmroot="$dir/VMs"
mkdir -p "$vmroot/Windows 11.vmwarevm" "$vmroot/Ubuntu.vmwarevm"
win="$vmroot/Windows 11.vmwarevm/Windows 11.vmx"
ubu="$vmroot/Ubuntu.vmwarevm/Ubuntu.vmx"
cat > "$win" <<'EOF'
guestOS = "arm-windows11-64"
memsize = "8192"
numvcpus = "4"
ethernet0.generatedAddress = "00:0c:29:a4:a6:e1"
encryption.keySafe = "vmware:key/list"
EOF
printf 'guestOS = "arm-ubuntu-64"\n' > "$ubu"
leases="$dir/leases"
printf 'lease 192.168.83.128 {\n  hardware ethernet 00:0c:29:a4:a6:e1;\n}\n' > "$leases"
FIVEOS_VM_DIR="$vmroot"
FIVEOS_VM_DISCOVERY_DIRS="$vmroot"
FIVEOS_NAT_LEASES="$leases"
export FIVEOS_VM_DIR FIVEOS_VM_DISCOVERY_DIRS FIVEOS_NAT_LEASES
assert_eq "$win" "$(fusion_find_windows_vm)" "windows discovery"
assert_eq "$ubu" "$(fusion_find_ubuntu_vm)" "ubuntu discovery"
assert_eq "8192" "$(fusion_vm_memory_mb "$win")" "memory"
assert_eq "4" "$(fusion_vm_cpus "$win")" "cpus"
assert_eq "00:0c:29:a4:a6:e1" "$(fusion_vm_mac "$win")" "mac"
assert_status 0 "$(fusion_vm_is_encrypted "$win"; echo $?)" "encrypted"
assert_eq "192.168.83.128" "$(fusion_lease_ip "$(fusion_vm_mac "$win")")" "lease ip"
unset FIVEOS_VM_DIR FIVEOS_VM_DISCOVERY_DIRS FIVEOS_NAT_LEASES
cleanup_test_home "$dir"

begin_test "a missing or unsigned DMG is not accepted"
fusion_verify_dmg "/nonexistent/fiveos.dmg" >/dev/null 2>&1
assert_status 1 $? "missing dmg"

begin_test "network verification requires vmnet1 and a working vmrun"
dir=$(new_test_home)
vmrun=$(make_fake_vmrun "$dir")
FIVEOS_VMRUN="$vmrun"; FAKE_VMRUN_STATE="$dir/running"; export FIVEOS_VMRUN FAKE_VMRUN_STATE
FIVEOS_VMNET1_PRESENT=1
export FIVEOS_VMNET1_PRESENT
fusion_verify_network
assert_status 0 $? "network verified"
FIVEOS_VMNET1_PRESENT=0
fusion_verify_network >/dev/null 2>&1
assert_status 3 $? "network missing"
unset FIVEOS_VMNET1_PRESENT
cleanup_test_home "$dir"

begin_test "a keychain password is used without a terminal"
dir=$(new_test_home)
fake=$(new_fake_bin)
printf '#!/bin/bash\nprintf "secret\\n"\n' > "$fake/security"
chmod +x "$fake/security"
FIVEOS_KEYCHAIN_SECURITY="$fake/security"; export FIVEOS_KEYCHAIN_SECURITY
FIVEOS_INTERACTIVE=0; export FIVEOS_INTERACTIVE
FUSION_VM_PASSWORD=""; unset FIVEOS_VM_PASSWORD
fusion_vm_password_ensure >/dev/null 2>&1
assert_status 0 $? "password ensured"
assert_eq "secret" "$FUSION_VM_PASSWORD" "password captured"
unset FIVEOS_KEYCHAIN_SECURITY
cleanup_test_home "$fake"
cleanup_test_home "$dir"
begin_test "a non-interactive run fails when the keychain has no password"
dir=$(new_test_home)
fake=$(new_fake_bin)
printf '#!/bin/bash\nexit 1\n' > "$fake/security"
chmod +x "$fake/security"
FIVEOS_KEYCHAIN_SECURITY="$fake/security"; export FIVEOS_KEYCHAIN_SECURITY
FIVEOS_INTERACTIVE=0; export FIVEOS_INTERACTIVE
FUSION_VM_PASSWORD=""; unset FIVEOS_VM_PASSWORD
fusion_vm_password_ensure >/dev/null 2>&1
assert_status 3 $? "password required"
unset FIVEOS_KEYCHAIN_SECURITY
cleanup_test_home "$fake"
cleanup_test_home "$dir"
finish_tests
