#!/bin/bash
# Contracts for lib/validate.sh's gate aggregation.
#
# The readiness renderer used by G14 shares the shell's global variable space.
# A gate failure recorded before G14 must survive that render, otherwise a
# stopped environment is reported as ready.
. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"
. "$LIB_DIR/report.sh"
. "$LIB_DIR/validate.sh"

# Builds a state directory complete enough that report_render succeeds, so the
# G14 path resets any shared accumulator instead of bailing out early.
new_ready_home() {
  home=$(new_test_home)
  state_init "$home" "1.0.0" >/dev/null 2>&1
  state_set "$home" '.installation_id' '11111111-2222-3333-4444-555555555555' >/dev/null
  state_set "$home" '.host.model' 'Mac14,13' >/dev/null
  state_set "$home" '.host.macos' '26.5.2' >/dev/null
  state_set "$home" '.host.arch' 'arm64' >/dev/null
  state_set "$home" '.fusion.version' '26H1u1' >/dev/null
  state_set "$home" '.fusion.build' '25689522' >/dev/null
  state_set "$home" '.network.windows_ip' '172.16.250.10' >/dev/null
  state_set "$home" '.network.ubuntu_ip' '172.16.250.11' >/dev/null
  state_set "$home" '.ssh.aliases.win_arm64' 'fiveos-win-arm64' >/dev/null
  state_set "$home" '.ssh.aliases.win_amd64' 'fiveos-win-amd64' >/dev/null
  state_set "$home" '.ssh.aliases.ubuntu_arm64' 'fiveos-ubuntu-arm64' >/dev/null
  state_set "$home" '.ssh.aliases.ubuntu_amd64' 'fiveos-ubuntu-amd64' >/dev/null
  state_set "$home" '.tools.macos.node' '26.5.0' >/dev/null
  state_set "$home" '.tools.windows.pwsh' '7.7.0' >/dev/null
  state_set "$home" '.tools.ubuntu.node' '26.13.1' >/dev/null
  state_set "$home" '.container.name' 'fiveos-amd64-dev' >/dev/null
  state_set "$home" '.container.image' 'fiveos-amd64-dev:1' >/dev/null
  state_set "$home" '.container.digest' 'sha256:abcdef' >/dev/null
  state_set "$home" '.audio.route' 'virtual loopback BlackHole 2ch' >/dev/null
  printf '%s\n' "$home"
}

# Deterministic stand-ins for the machine-dependent gates. The G14 renderer is
# left real because it is the component that historically cleared the shared
# accumulator.
validate_g01_host() { return 0; }
validate_g02_identity() { return 0; }
validate_g04_ssh() { return 0; }
validate_g05_architecture() { return 0; }
validate_g06_admin() { return 0; }
validate_g07_tools() { return 0; }
validate_g08_g11_targets() { return 0; }
validate_g12_audio() { return 0; }
validate_g13_persistence() { return 0; }

begin_test "a failing gate is not cleared by the G14 readiness render"
home=$(new_ready_home)
validate_g03_running() { return 1; }
FIVEOS_LANG=en validate_all "$home" >/dev/null 2>&1
assert_status 6 $? "failing gate status"
cleanup_test_home "$home"

begin_test "every gate passing reports ready"
home=$(new_ready_home)
validate_g03_running() { return 0; }
FIVEOS_LANG=en validate_all "$home" >/dev/null 2>&1
assert_status 0 $? "all gates status"
assert_eq "ready" "$(state_get "$home" '.gates.overall')" "overall state"
cleanup_test_home "$home"

finish_tests
