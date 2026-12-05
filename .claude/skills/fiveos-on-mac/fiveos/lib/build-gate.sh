#!/bin/bash
# Optional native-build prerequisite gate.
#
# This gate is deliberately separate from readiness G01-G14. It answers one
# question: can this environment compile a native product on every target?
# A missing prerequisite is reported here and never changes readiness.
# The gate is read-only and idempotent.

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi

BUILD_GATE_MISSING=""
BUILD_GATE_MIN_RAM_GIB=${FIVEOS_BUILD_MIN_RAM_GIB:-16}
BUILD_GATE_MIN_FREE_GIB=${FIVEOS_BUILD_MIN_FREE_GIB:-40}

_build_gate_add() {
  item=$1
  if [ -n "$BUILD_GATE_MISSING" ]; then
    BUILD_GATE_MISSING="$BUILD_GATE_MISSING $item"
  else
    BUILD_GATE_MISSING=$item
  fi
}

build_gate_ram_gib() {
  bytes=$(sysctl -n hw.memsize 2>/dev/null || printf '0')
  awk -v value="$bytes" 'BEGIN { printf "%d", value / 1073741824 }'
}

build_gate_free_gib() {
  free=$(df -g /System/Volumes/Data 2>/dev/null | awk 'NR==2 {print $4}')
  printf '%s' "${free:-0}"
}

build_gate_host_checks() {
  ram=$(build_gate_ram_gib 2>/dev/null || printf '0')
  free=$(build_gate_free_gib 2>/dev/null || printf '0')
  [ -n "$ram" ] || ram=0
  [ -n "$free" ] || free=0
  if [ "$ram" -lt "$BUILD_GATE_MIN_RAM_GIB" ]; then
    _build_gate_add "host:ram(${ram}GiB<${BUILD_GATE_MIN_RAM_GIB}GiB)"
  fi
  if [ "$free" -lt "$BUILD_GATE_MIN_FREE_GIB" ]; then
    _build_gate_add "host:disk(${free}GiB<${BUILD_GATE_MIN_FREE_GIB}GiB)"
  fi
}

_build_gate_rust_target() {
  if [ "$1" = "arm64" ]; then
    printf 'aarch64-pc-windows-msvc'
  else
    printf 'x86_64-pc-windows-msvc'
  fi
}

build_gate_windows_checks() {
  alias_name=$1
  arch=$2
  label="windows-$arch"
  rust_target=$(_build_gate_rust_target "$arch")
  if [ "$arch" = "arm64" ]; then
    compiler_target="arm64"
  else
    compiler_target="x64"
  fi
  if [ -z "$alias_name" ]; then
    _build_gate_add "$label:alias"
    return
  fi
  # FiveOSShell applies env-<arch>.env before PowerShell starts, so cl.exe,
  # VSCMD_ARG_TGT_ARCH, and LIBCLANG_PATH are visible without another
  # VsDevCmd run.
  command_text="\$ErrorActionPreference='SilentlyContinue'; "
  command_text="${command_text}if (Get-Command cl.exe -ErrorAction SilentlyContinue) { 'cl=ok' } else { 'cl=missing' }; "
  command_text="${command_text}if (\$env:VSCMD_ARG_TGT_ARCH -eq '$compiler_target') { 'buildtools=ok' } else { 'buildtools=missing' }; "
  command_text="${command_text}if (\$env:LIBCLANG_PATH -and (Test-Path (Join-Path \$env:LIBCLANG_PATH 'libclang.dll'))) { 'libclang=ok' } else { 'libclang=missing' }; "
  command_text="${command_text}if ((rustup target list --installed) -contains '$rust_target') { 'target=ok' } else { 'target=missing' }; "
  command_text="${command_text}'probe=ok'"
  output=$(ssh_run "$alias_name" "$command_text" 2>/dev/null || true)
  case "$output" in
    *'probe=ok'*) ;;
    *) _build_gate_add "$label:ssh"; return ;;
  esac
  case "$output" in
    *'cl=ok'*) ;;
    *) _build_gate_add "$label:cl.exe" ;;
  esac
  case "$output" in
    *'buildtools=ok'*) ;;
    *) _build_gate_add "$label:build-tools" ;;
  esac
  case "$output" in
    *'libclang=ok'*) ;;
    *) _build_gate_add "$label:libclang.dll" ;;
  esac
  case "$output" in
    *'target=ok'*) ;;
    *) _build_gate_add "$label:$rust_target" ;;
  esac
}

build_gate_ubuntu_checks() {
  alias_name=$1
  label=$2
  packages="libssl-dev uuid-dev libclang-dev libasound2-dev build-essential cmake ninja-build pkg-config"
  if [ -z "$alias_name" ]; then
    _build_gate_add "$label:alias"
    return
  fi
  command_text="for package in $packages; do dpkg-query -W -f='\${Status}' \"\$package\" 2>/dev/null | grep -q 'install ok installed' || printf 'MISSING %s\\n' \"\$package\"; done; printf 'PROBE=ok\\n'"
  output=$(ssh_run "$alias_name" "$command_text" 2>/dev/null || true)
  case "$output" in
    *'PROBE=ok'*) ;;
    *) _build_gate_add "$label:ssh"; return ;;
  esac
  for package in $packages; do
    case "$output" in
      *"MISSING $package"*) _build_gate_add "$label:$package" ;;
    esac
  done
}

build_gate_targets_json() {
  jq -c -n \
    --arg missing "$BUILD_GATE_MISSING" \
    '{schema:"fiveos-build-gate/v1", ok:($missing == ""), missing:($missing | split(" ") | map(select(length > 0)))}'
}

build_gate_run() {
  home=$1
  BUILD_GATE_MISSING=""

  alias_win_arm=$(state_get "$home" '.ssh.aliases.win_arm64' 2>/dev/null || true)
  alias_win_amd=$(state_get "$home" '.ssh.aliases.win_amd64' 2>/dev/null || true)
  alias_ubu_arm=$(state_get "$home" '.ssh.aliases.ubuntu_arm64' 2>/dev/null || true)
  alias_ubu_amd=$(state_get "$home" '.ssh.aliases.ubuntu_amd64' 2>/dev/null || true)

  build_gate_host_checks
  build_gate_windows_checks "$alias_win_arm" "arm64"
  build_gate_windows_checks "$alias_win_amd" "amd64"
  build_gate_ubuntu_checks "$alias_ubu_arm" "ubuntu-arm64"
  build_gate_ubuntu_checks "$alias_ubu_amd" "ubuntu-amd64"

  if [ -z "$BUILD_GATE_MISSING" ]; then
    log_info "BUILD_GATE=pass"
    return 0
  fi
  log_warn "BUILD_GATE=missing:$BUILD_GATE_MISSING"
  return 6
}
