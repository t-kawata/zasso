#!/bin/bash
# Native-build prerequisite contracts (NAT5-F-01 .. NAT5-F-14).
#
# These tests separate the optional build toolchain from the mandatory
# G01-G14 readiness gates. A stopped target may fail the build gate without
# making normal readiness report a different result.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"
. "$LIB_DIR/build-gate.sh"

TOOLCHAIN="$PROJECT_DIR/payload/windows/toolchain.ps1"
BOOTSTRAP="$PROJECT_DIR/payload/ubuntu/bootstrap.sh"
DOCKERFILE="$PROJECT_DIR/payload/ubuntu/Dockerfile"

begin_test "the Windows toolchain installs official LLVM for both architectures"
text=$(cat "$TOOLCHAIN")
assert_contains "$text" "LLVM-" "official LLVM release"
assert_contains "$text" "woa64" "Windows ARM64 LLVM release"
assert_contains "$text" "win64" "Windows x64 LLVM release"
assert_contains "$text" 'llvm-arm64' "ARM64 install path"
assert_contains "$text" 'llvm-amd64' "AMD64 install path"

begin_test "the Windows toolchain verifies SHA-256 and Authenticode"
text=$(cat "$TOOLCHAIN")
assert_contains "$text" "Assert-Hash" "SHA-256 verification"
assert_contains "$text" "Get-AuthenticodeSignature" "Authenticode verification"
# The official LLVM MSI carries a Sigstore bundle instead of an Authenticode
# signature, so the release digest is read from the attested DSSE payload.
assert_contains "$text" "dsseEnvelope" "Sigstore attestation payload"
assert_contains "$text" "authenticode" "recorded Authenticode status"

begin_test "the Windows toolchain checks libclang.dll for both architectures"
text=$(cat "$TOOLCHAIN")
assert_contains "$text" "libclang.dll" "libclang probe"
assert_contains "$text" "Find-LibClang" "libclang locator"
assert_contains "$text" "LIBCLANG_PATH" "libclang environment"
assert_contains "$text" "libclang_path" "recorded libclang path"
assert_contains "$text" "toolchain.json" "toolchain manifest"

begin_test "the VS LLVM component is a fallback, not the primary source"
text=$(cat "$TOOLCHAIN")
assert_contains "$text" "Microsoft.VisualStudio.Component.VC.Llvm.Clang" "fallback component"
assert_contains "$text" "0xAA64" "ARM64 PE machine check"
assert_contains "$text" "0x8664" "AMD64 PE machine check"

begin_test "Ubuntu bootstrap installs the native build headers"
text=$(cat "$BOOTSTRAP")
assert_contains "$text" "libssl-dev" "OpenSSL headers"
assert_contains "$text" "uuid-dev" "UUID headers"
assert_contains "$text" "libclang-dev" "libclang headers"
assert_contains "$text" "libasound2-dev" "ALSA headers"
assert_contains "$text" "build-essential" "compiler toolchain"
assert_contains "$text" "cmake" "CMake"
assert_contains "$text" "ninja-build" "Ninja"
assert_contains "$text" "pkg-config" "pkg-config"

begin_test "the AMD64 container installs the same native build headers"
text=$(cat "$DOCKERFILE")
assert_contains "$text" "libssl-dev" "OpenSSL headers"
assert_contains "$text" "uuid-dev" "UUID headers"
assert_contains "$text" "libclang-dev" "libclang headers"
assert_contains "$text" "libasound2-dev" "ALSA headers"
assert_contains "$text" "build-essential" "compiler toolchain"
assert_contains "$text" "cmake" "CMake"
assert_contains "$text" "ninja-build" "Ninja"
assert_contains "$text" "pkg-config" "pkg-config"

begin_test "the optional build gate is separate from G01-G14 readiness"
up_text=$(cat "$PROJECT_DIR/5os-up.sh")
assert_contains "$up_text" "--build-check" "documented build-check command"
validate_text=$(cat "$LIB_DIR/validate.sh")
assert_not_contains "$validate_text" "build_gate" "readiness does not call the build gate"
registry=$(cat "$PROJECT_DIR/gates.json")
assert_contains "$registry" '"buildGate"' "registry entry"
assert_contains "$registry" '"blocksReadiness": false' "non-blocking contract"
assert_eq "18" "$(jq '[.steps[] | select(.id | startswith("M"))] | length' "$PROJECT_DIR/gates.json")" "manual gate count unchanged"

begin_test "the source documentation names the new prerequisites"
readme=$(cat "$PROJECT_DIR/README.md")
assert_contains "$readme" "LIBCLANG_PATH" "libclang environment"
assert_contains "$readme" "llvm-arm64" "LLVM install path"
assert_contains "$readme" "192.168.83.12" "second Windows alias"
assert_contains "$readme" "build-check" "optional build gate command"
assert_contains "$readme" "libssl-dev" "Ubuntu package"
design=$(cat "$PROJECT_DIR/DESIGN.md")
assert_contains "$design" "libclang" "design libclang boundary"
assert_contains "$design" "build gate" "design build gate"
trace=$(cat "$PROJECT_DIR/TRACEABILITY.md")
assert_contains "$trace" "NAT5-F-01" "requirement traceability"

begin_test "the build gate checks the Build Tools environment per architecture"
gate_text=$(cat "$LIB_DIR/build-gate.sh")
assert_contains "$gate_text" "VSCMD_ARG_TGT_ARCH" "target compiler environment"
assert_contains "$gate_text" "build-tools" "Build Tools missing item"

# Deterministic stand-ins for the machine-dependent parts of the gate.
build_gate_ram_gib() { printf '32\n'; }
build_gate_free_gib() { printf '200\n'; }

new_build_home() {
  home=$(new_test_home)
  state_init "$home" "1.0.0" >/dev/null 2>&1
  state_set "$home" '.ssh.aliases.win_arm64' 'fiveos-win-arm64' >/dev/null
  state_set "$home" '.ssh.aliases.win_amd64' 'fiveos-win-amd64' >/dev/null
  state_set "$home" '.ssh.aliases.ubuntu_arm64' 'fiveos-ubuntu-arm64' >/dev/null
  state_set "$home" '.ssh.aliases.ubuntu_amd64' 'fiveos-ubuntu-amd64' >/dev/null
  printf '%s\n' "$home"
}

begin_test "the build gate passes when every prerequisite is present"
home=$(new_build_home)
ssh_run() {
  case "$1" in
    fiveos-win-arm64|fiveos-win-amd64) printf 'cl=ok\nbuildtools=ok\nlibclang=ok\ntarget=ok\nprobe=ok\n' ;;
    fiveos-ubuntu-arm64|fiveos-ubuntu-amd64) printf 'PROBE=ok\n' ;;
  esac
}
FIVEOS_LANG=en build_gate_run "$home" >/dev/null 2>&1
assert_status 0 $? "all prerequisites present"
cleanup_test_home "$home"

begin_test "the build gate reports the exact missing Ubuntu package"
home=$(new_build_home)
ssh_run() {
  case "$1" in
    fiveos-win-arm64|fiveos-win-amd64) printf 'cl=ok\nbuildtools=ok\nlibclang=ok\ntarget=ok\nprobe=ok\n' ;;
    fiveos-ubuntu-arm64) printf 'MISSING libclang-dev\nPROBE=ok\n' ;;
    fiveos-ubuntu-amd64) printf 'PROBE=ok\n' ;;
  esac
}
output=$(FIVEOS_LANG=en build_gate_run "$home" 2>&1)
assert_status 6 $? "missing package status"
assert_contains "$output" "libclang-dev" "exact missing package"
assert_contains "$output" "ubuntu-arm64" "target named"
cleanup_test_home "$home"

begin_test "the build gate reports a missing Windows libclang"
home=$(new_build_home)
ssh_run() {
  case "$1" in
    fiveos-win-arm64) printf 'cl=ok\nbuildtools=ok\nlibclang=missing\ntarget=ok\nprobe=ok\n' ;;
    fiveos-win-amd64) printf 'cl=ok\nbuildtools=ok\nlibclang=ok\ntarget=ok\nprobe=ok\n' ;;
    fiveos-ubuntu-arm64|fiveos-ubuntu-amd64) printf 'PROBE=ok\n' ;;
  esac
}
output=$(FIVEOS_LANG=en build_gate_run "$home" 2>&1)
assert_status 6 $? "missing libclang status"
assert_contains "$output" "windows-arm64" "target named"
assert_contains "$output" "libclang.dll" "missing item named"
cleanup_test_home "$home"

begin_test "the build gate reports host memory below the threshold"
home=$(new_build_home)
build_gate_ram_gib() { printf '8\n'; }
ssh_run() {
  case "$1" in
    fiveos-win-arm64|fiveos-win-amd64) printf 'cl=ok\nbuildtools=ok\nlibclang=ok\ntarget=ok\nprobe=ok\n' ;;
    fiveos-ubuntu-arm64|fiveos-ubuntu-amd64) printf 'PROBE=ok\n' ;;
  esac
}
output=$(FIVEOS_LANG=en build_gate_run "$home" 2>&1)
assert_status 6 $? "low memory status"
assert_contains "$output" "ram" "memory item named"
cleanup_test_home "$home"

begin_test "the build gate reports a missing Build Tools environment"
home=$(new_build_home)
ssh_run() {
  case "$1" in
    fiveos-win-arm64) printf 'cl=ok\nbuildtools=missing\nlibclang=ok\ntarget=ok\nprobe=ok\n' ;;
    fiveos-win-amd64) printf 'cl=ok\nbuildtools=ok\nlibclang=ok\ntarget=ok\nprobe=ok\n' ;;
    fiveos-ubuntu-arm64|fiveos-ubuntu-amd64) printf 'PROBE=ok\n' ;;
  esac
}
output=$(FIVEOS_LANG=en build_gate_run "$home" 2>&1)
assert_status 6 $? "missing Build Tools status"
assert_contains "$output" "windows-arm64" "target named"
assert_contains "$output" "build-tools" "missing item named"
cleanup_test_home "$home"

begin_test "the build gate reports an unreachable target instead of passing it"
home=$(new_build_home)
ssh_run() {
  case "$1" in
    fiveos-win-arm64|fiveos-win-amd64) printf 'cl=ok\nbuildtools=ok\nlibclang=ok\ntarget=ok\nprobe=ok\n' ;;
    # A stopped container returns no probe sentinel; silence must never be
    # read as "all packages installed".
    fiveos-ubuntu-arm64) printf 'PROBE=ok\n' ;;
    fiveos-ubuntu-amd64) printf '' ;;
  esac
}
output=$(FIVEOS_LANG=en build_gate_run "$home" 2>&1)
assert_status 6 $? "unreachable target status"
assert_contains "$output" "ubuntu-amd64:ssh" "unreachable target named"
cleanup_test_home "$home"

finish_tests
