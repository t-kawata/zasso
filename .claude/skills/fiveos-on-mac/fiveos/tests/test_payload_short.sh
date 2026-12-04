#!/bin/bash
# Contracts for the no-clipboard Windows bootstrap paths.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"
. "$LIB_DIR/sshcfg.sh"
. "$LIB_DIR/stages.sh"

FIVEOS_PROJECT_DIR="$PROJECT_DIR"
export FIVEOS_PROJECT_DIR

fixture() {
  home=$(new_test_home)
  state_init "$home" "1.0.0" >/dev/null 2>&1
  ssh_key_ensure "$home" >/dev/null 2>&1
  state_set "$home" '.network.vmnet1_subnet' "192.168.83.0/24" >/dev/null
  state_set "$home" '.network.windows_ip' "192.168.83.10" >/dev/null
  state_set "$home" '.network.nat_gateway' "192.168.83.2" >/dev/null
  printf '%s\n' "$home"
}

begin_test "the /b short endpoint embeds every bootstrap argument"
home=$(fixture)
_payload_write_short "$home" "192.168.83.1" 63036 "token-123"
assert_status 0 $? "short endpoint"
short="$home/payload/http/b"
assert_file_exists "$short"
text=$(cat "$short")
assert_contains "$text" "http://192.168.83.1:63036/token-123" "base url"
assert_contains "$text" "bootstrap.ps1" "bootstrap path"
assert_contains "$text" "-HostSubnet '192.168.83.0/24'" "subnet"
assert_contains "$text" "-StaticIP '192.168.83.10'" "static ip"
assert_contains "$text" "-Gateway '192.168.83.2'" "gateway"
assert_contains "$text" "-PublicKey 'ssh-ed25519" "public key"
assert_contains "$text" "-PayloadBaseUrl \$base" "payload base"
assert_contains "$text" "UseBasicParsing" "basic parsing"
assert_contains "$text" "Get-FileHash" "hash check"
cleanup_test_home "$home"

begin_test "the payload ISO contains a double-click run.cmd with arguments"
home=$(fixture)
_payload_iso_build "$home" >/dev/null 2>&1
assert_status 0 $? "iso build"
run_cmd="$home/payload/windows-iso/run.cmd"
assert_file_exists "$run_cmd"
text=$(cat "$run_cmd")
assert_contains "$text" "bootstrap.ps1" "bootstrap script"
assert_contains "$text" "-StaticIP \"192.168.83.10\"" "static ip"
assert_contains "$text" "-HostSubnet \"192.168.83.0/24\"" "subnet"
cleanup_test_home "$home"

finish_tests
