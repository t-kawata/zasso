#!/bin/bash
# Contract for automatic Ubuntu VM creation. Skipped when Fusion is absent.
# The VM is created entirely under the suite temp root and deleted afterwards.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/fusion.sh"
. "$LIB_DIR/ubuntu.sh"

if [ ! -x "$(fusion_vmcli 2>/dev/null)" ]; then
  printf 'test_vmcreate.sh: Fusion vmcli absent; skipped\n'
  exit 0
fi

begin_test "vmcli creates an EFI Ubuntu VM with both CD-ROMs and NAT"
dir=$(new_test_home)
mkdir -p "$dir/vms"
printf 'installer' > "$dir/ubuntu.iso"
printf 'seed' > "$dir/seed.iso"
vmx=$(ubuntu_vm_create "$dir" "$dir/vms" FiveOSUbuntuTest "$dir/ubuntu.iso" "$dir/seed.iso")
assert_status 0 $? "create status"
assert_file_exists "$vmx"
text=$(cat "$vmx")
assert_contains "$text" 'guestOS = "arm-ubuntu-64"' "guest os"
assert_contains "$text" 'firmware = "efi"' "efi"
assert_contains "$text" 'memsize = "10240"' "memory"
assert_contains "$text" 'numvcpus = "4"' "cpus"
assert_contains "$text" 'sata0:0.fileName = "'"$dir"'/ubuntu.iso"' "installer cd"
assert_contains "$text" 'sata0:1.fileName = "'"$dir"'/seed.iso"' "seed cd"
assert_contains "$text" 'ethernet0.connectionType = "nat"' "nat"
assert_contains "$text" 'nvme0:0.present = "TRUE"' "nvme disk"
cleanup_test_home "$dir"

begin_test "the created VM is not started and leaves no runner"
running=$(fusion_list 2>/dev/null | grep -c "FiveOSUbuntuTest" || true)
assert_eq "0" "$running" "no test VM running"

finish_tests
