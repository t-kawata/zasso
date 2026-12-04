#!/bin/bash
# Contracts for lib/preflight.sh.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"
. "$LIB_DIR/preflight.sh"

begin_test "ifconfig output yields the vmnet1 address"
assert_eq "172.16.250.1" \
  "$(preflight_parse_inet 'inet 172.16.250.1 netmask 0xffffff00 broadcast 172.16.250.255')" \
  "inet parse"

begin_test "IPv4 netmask converts to a prefix length"
assert_eq "24" "$(preflight_netmask_prefix '0xffffff00')" "24-bit mask"
assert_eq "16" "$(preflight_netmask_prefix '0xffff0000')" "16-bit mask"
assert_eq "8" "$(preflight_netmask_prefix '255.0.0.0')" "dotted mask"

begin_test "required host commands are present on this Mac"
preflight_required_commands >/dev/null 2>&1
assert_status 0 $? "required commands"

begin_test "a missing required command is a prerequisite failure"
old_path=$PATH
PATH=/nonexistent
preflight_required_commands >/dev/null 2>&1
status=$?
PATH=$old_path
assert_status 4 "$status" "missing commands"

begin_test "host facts are recorded and arm64 is required"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
preflight_host_facts "$home" >/dev/null 2>&1
assert_status 0 $? "host facts"
assert_nonempty "$(state_get "$home" '.host.macos')" "macos version"
assert_eq "arm64" "$(state_get "$home" '.host.arch')" "arch"
[ "$(state_get "$home" '.host.cpus')" -ge 1 ] || _fail "cpus not recorded"
[ "$(state_get "$home" '.host.ram_bytes')" -ge 1 ] || _fail "ram not recorded"
cleanup_test_home "$home"

begin_test "absent Fusion is a user-action state, not a crash"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
FIVEOS_FUSION_APP="$home/does-not-exist.app"
export FIVEOS_FUSION_APP
preflight_fusion "$home" >/dev/null 2>&1
status=$?
assert_status 3 "$status" "fusion absent status"
assert_eq "absent" "$(state_get "$home" '.fusion.state')" "fusion state"
unset FIVEOS_FUSION_APP
cleanup_test_home "$home"

begin_test "installed Fusion and vmrun are recorded"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
app="$home/VMware Fusion.app"
mkdir -p "$app/Contents/Library"
vmrun="$app/Contents/Library/vmrun"
cat > "$vmrun" <<'EOF'
#!/bin/bash
if [ "$1" = "-T" ] && [ "$2" = "fusion" ] && [ "$3" = "list" ]; then
  echo "Total running VMs: 0"
  exit 0
fi
exit 0
EOF
chmod +x "$vmrun"
FIVEOS_FUSION_APP="$app"
FIVEOS_FUSION_VERSION="26H1u1"
FIVEOS_FUSION_BUILD="25689522"
export FIVEOS_FUSION_APP FIVEOS_FUSION_VERSION FIVEOS_FUSION_BUILD
preflight_fusion "$home" >/dev/null 2>&1
assert_status 0 $? "fusion present"
assert_eq "26H1u1" "$(state_get "$home" '.fusion.version')" "version"
assert_eq "configured" "$(state_get "$home" '.fusion.state')" "state"
unset FIVEOS_FUSION_APP FIVEOS_FUSION_VERSION FIVEOS_FUSION_BUILD
cleanup_test_home "$home"

begin_test "vmnet1 parsing and static address selection are deterministic"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
FIVEOS_VMNET1_INET="inet 172.16.250.1 netmask 0xffffff00 broadcast 172.16.250.255"
FIVEOS_SKIP_PING=1
export FIVEOS_VMNET1_INET FIVEOS_SKIP_PING
preflight_network "$home" >/dev/null 2>&1
assert_status 0 $? "network"
assert_eq "172.16.250.0/24" "$(state_get "$home" '.network.vmnet1_subnet')" "subnet"
assert_eq "172.16.250.10" "$(state_get "$home" '.network.windows_ip')" "windows ip"
assert_eq "172.16.250.11" "$(state_get "$home" '.network.ubuntu_ip')" "ubuntu ip"
unset FIVEOS_VMNET1_INET FIVEOS_SKIP_PING
cleanup_test_home "$home"

begin_test "Fusion 26 NAT is used when vmnet1 is absent"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
networking="$home/networking"
natconf="$home/nat.conf"
printf 'answer VNET_8_HOSTONLY_SUBNET 192.168.83.0\n' > "$networking"
printf 'ip = 192.168.83.2\n' > "$natconf"
FIVEOS_NETWORKING_FILE="$networking"
FIVEOS_NAT_CONF="$natconf"
FIVEOS_NAT_HOST_IF="bridge101"
FIVEOS_SKIP_PING=1
export FIVEOS_NETWORKING_FILE FIVEOS_NAT_CONF FIVEOS_NAT_HOST_IF FIVEOS_SKIP_PING
preflight_network "$home" >/dev/null 2>&1
assert_status 0 $? "nat fallback"
assert_eq "nat" "$(state_get "$home" '.network.mode')" "mode"
assert_eq "192.168.83.0/24" "$(state_get "$home" '.network.vmnet1_subnet')" "subnet"
assert_eq "192.168.83.2" "$(state_get "$home" '.network.nat_gateway')" "gateway"
assert_eq "192.168.83.10" "$(state_get "$home" '.network.windows_ip')" "windows ip"
assert_eq "192.168.83.11" "$(state_get "$home" '.network.ubuntu_ip')" "ubuntu ip"
unset FIVEOS_NETWORKING_FILE FIVEOS_NAT_CONF FIVEOS_NAT_HOST_IF FIVEOS_SKIP_PING
cleanup_test_home "$home"

finish_tests
