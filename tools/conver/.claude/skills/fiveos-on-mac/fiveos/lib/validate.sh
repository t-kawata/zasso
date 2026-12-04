#!/bin/bash
# Readiness gates G01-G14.
#
# Each gate is functional. Environment labels are never accepted as proof.

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi

_validate_record() {
  home=$1
  gate=$2
  result=$3
  detail=${4:-}
  state_set "$home" ".gates.$gate" "$result" >/dev/null 2>&1 || true
  if [ -n "$detail" ]; then
    state_set "$home" ".gates.${gate}_detail" "$detail" >/dev/null 2>&1 || true
  fi
  if [ "$result" = "ok" ]; then
    log_info "Gate $gate: ok"
  else
    log_warn "Gate $gate: $result${detail:+ ($detail)}"
  fi
}

_validate_required_alias() {
  home=$1
  key=$2
  state_get "$home" ".ssh.aliases.$key" 2>/dev/null || true
}

validate_g01_host() {
  home=$1
  arch=$(state_get "$home" '.host.arch' 2>/dev/null || true)
  os=$(state_get "$home" '.host.macos' 2>/dev/null || true)
  if [ "$arch" = "arm64" ] && [ -n "$os" ]; then
    _validate_record "$home" G01 ok "$os $arch"
    return 0
  fi
  _validate_record "$home" G01 fail "host facts missing"
  return 1
}

validate_g02_identity() {
  home=$1
  win=$(state_get "$home" '.vms.windows.path' 2>/dev/null || true)
  ubu=$(state_get "$home" '.vms.ubuntu.path' 2>/dev/null || true)
  if [ -f "$win" ] && [ -f "$ubu" ]; then
    _validate_record "$home" G02 ok "$win $ubu"
    return 0
  fi
  _validate_record "$home" G02 fail "managed .vmx paths missing"
  return 1
}

validate_g03_running() {
  home=$1
  win=$(state_get "$home" '.vms.windows.path' 2>/dev/null || true)
  ubu=$(state_get "$home" '.vms.ubuntu.path' 2>/dev/null || true)
  if fusion_running "$win" && fusion_running "$ubu"; then
    _validate_record "$home" G03 ok
    return 0
  fi
  _validate_record "$home" G03 fail "one or both VMs are not running"
  return 1
}

validate_g04_ssh() {
  home=$1
  local failures=""
  for key in win_arm64 win_amd64 ubuntu_arm64 ubuntu_amd64; do
    alias_name=$(_validate_required_alias "$home" "$key")
    if [ -z "$alias_name" ] || ! ssh_test "$alias_name"; then
      failures="$failures $key"
    fi
  done
  if [ -z "$failures" ]; then
    _validate_record "$home" G04 ok
    return 0
  fi
  _validate_record "$home" G04 fail "unreachable:$failures"
  return 1
}

validate_g05_architecture() {
  home=$1
  local failures=""
  host_arch=$(uname -m 2>/dev/null || true)
  [ "$host_arch" = "arm64" ] || failures="$failures host"

  alias_win_arm=$(_validate_required_alias "$home" win_arm64)
  alias_win_amd=$(_validate_required_alias "$home" win_amd64)
  alias_ubu_arm=$(_validate_required_alias "$home" ubuntu_arm64)
  alias_ubu_amd=$(_validate_required_alias "$home" ubuntu_amd64)

  [ "$(windows_process_arch "$alias_win_arm" 2>/dev/null)" = "Arm64" ] || failures="$failures win-arm64"
  [ "$(windows_process_arch "$alias_win_amd" 2>/dev/null)" = "X64" ] || failures="$failures win-amd64"
  [ "$(ubuntu_dpkg_arch "$alias_ubu_arm" 2>/dev/null)" = "arm64" ] || failures="$failures ubuntu-arm64"
  [ "$(ubuntu_dpkg_arch "$alias_ubu_amd" 2>/dev/null)" = "amd64" ] || failures="$failures ubuntu-amd64"

  if [ -z "$failures" ]; then
    _validate_record "$home" G05 ok
    return 0
  fi
  _validate_record "$home" G05 fail "wrong:$failures"
  return 1
}

validate_g06_admin() {
  home=$1
  local failures=""
  alias_ubu_arm=$(_validate_required_alias "$home" ubuntu_arm64)
  alias_ubu_amd=$(_validate_required_alias "$home" ubuntu_amd64)
  alias_win=$(_validate_required_alias "$home" win_arm64)

  ubuntu_sudo_ok "$alias_ubu_arm" || failures="$failures ubuntu-sudo"
  ssh_run "$alias_ubu_amd" "sudo -n true" >/dev/null 2>&1 || failures="$failures container-sudo"
  windows_admin "$alias_win" "whoami /user" 2>/dev/null | grep -qi 'NT AUTHORITY\\SYSTEM' || failures="$failures windows-system"

  if [ -z "$failures" ]; then
    _validate_record "$home" G06 ok
    return 0
  fi
  _validate_record "$home" G06 fail "admin:$failures"
  return 1
}

validate_g07_tools() {
  home=$1
  local failures=""
  alias_win=$(_validate_required_alias "$home" win_arm64)
  alias_ubu_arm=$(_validate_required_alias "$home" ubuntu_arm64)
  alias_ubu_amd=$(_validate_required_alias "$home" ubuntu_amd64)

  for command_name in node npm git rustc cargo; do
    ssh_run "$alias_ubu_arm" "command -v $command_name" >/dev/null 2>&1 || failures="$failures ubuntu-arm64:$command_name"
    ssh_run "$alias_ubu_amd" "command -v $command_name" >/dev/null 2>&1 || failures="$failures ubuntu-amd64:$command_name"
    ssh_run "$alias_win" "if (Get-Command $command_name -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }" >/dev/null 2>&1 || failures="$failures windows:$command_name"
  done

  if [ -z "$failures" ]; then
    _validate_record "$home" G07 ok
    return 0
  fi
  _validate_record "$home" G07 fail "missing:$failures"
  return 1
}

_validate_target_check() {
  home=$1
  alias_name=$2
  checker=$3
  mode=${4:-posix}
  if [ "$mode" = "windows" ]; then
    output=$(ssh_run "$alias_name" "pwsh -NoProfile -File '$checker'" 2>/dev/null || true)
  else
    output=$(ssh_run "$alias_name" "$checker" 2>/dev/null || true)
  fi
  case "$output" in
    *RESULT=ok*) return 0 ;;
    *) return 1 ;;
  esac
}

validate_g08_g11_targets() {
  home=$1
  local failures=""
  alias_win_arm=$(_validate_required_alias "$home" win_arm64)
  alias_win_amd=$(_validate_required_alias "$home" win_amd64)
  alias_ubu_arm=$(_validate_required_alias "$home" ubuntu_arm64)
  alias_ubu_amd=$(_validate_required_alias "$home" ubuntu_amd64)

  "$FIVEOS_PROJECT_DIR/payload/target-check.sh" >/dev/null 2>&1 || failures="$failures macos-arm64"
  _validate_target_check "$home" "$alias_ubu_arm" "/opt/fiveos/bin/target-check.sh" || failures="$failures ubuntu-arm64"
  _validate_target_check "$home" "$alias_ubu_amd" "/opt/fiveos/bin/target-check.sh" || failures="$failures ubuntu-amd64"
  _validate_target_check "$home" "$alias_win_arm" "C:\\fiveos\\scripts\\target-check.ps1" windows || failures="$failures win-arm64"
  _validate_target_check "$home" "$alias_win_amd" "C:\\fiveos\\scripts\\target-check.ps1" windows || failures="$failures win-amd64"

  for gate in G08 G09 G10 G11; do
    if [ -z "$failures" ]; then
      _validate_record "$home" "$gate" ok
    else
      _validate_record "$home" "$gate" fail "target-check:$failures"
    fi
  done
  [ -z "$failures" ]
}

_validate_g12_signal_ok() {
  json=$1
  signal_required=$2
  if [ "$signal_required" = "1" ]; then
    audio_signal_ok "$json"
    return $?
  fi
  frames=$(audio_json_number "$json" frames)
  [ -n "$frames" ] && [ "$frames" -gt 0 ]
}

validate_g12_audio() {
  home=$1
  if ! audio_blackhole_present && ! audio_physical_input_present; then
    _validate_record "$home" G12 fail "no host input route"
    return 1
  fi
  probe=${FIVEOS_AUDIO_PROBE:-"$FIVEOS_PROJECT_DIR/probes/audio/target/release/fiveos-audio-probe"}
  if [ ! -x "$probe" ]; then
    _validate_record "$home" G12 fail "host probe missing"
    return 1
  fi

  # A capture that returns frames proves the device opened, not that audio
  # crossed the boundary. When the provided sample is available, inject it
  # and require a non-silent waveform in every context.
  signal_required=0
  sample=$(audio_sample_path)
  if [ -f "$sample" ]; then
    pidfile=$(mktemp "${TMPDIR:-/tmp}/fiveos-g12-stream.XXXXXX") || pidfile=""
    if [ -n "$pidfile" ] && audio_stream_start "$probe" "$sample" "BlackHole 2ch" 90 \
      "$FIVEOS_AUDIO_STREAM_START" "$FIVEOS_AUDIO_STREAM_DURATION" "$pidfile"; then
      signal_required=1
    else
      log_warn "G12: sample stream unavailable; checking frame delivery only."
      audio_stream_stop
      [ -n "$pidfile" ] && rm -f "$pidfile" "${pidfile}.log"
    fi
  fi

  alias_win=$(_validate_required_alias "$home" win_arm64)
  alias_win_amd64=$(_validate_required_alias "$home" win_amd64)
  alias_ubu=$(_validate_required_alias "$home" ubuntu_arm64)
  container_name=$(state_get "$home" '.container.name' 2>/dev/null || echo fiveos-amd64-dev)

  host_json=$(audio_host_capture_json "$probe" 2)
  if ! _validate_g12_signal_ok "$host_json" "$signal_required"; then
    audio_stream_stop
    _validate_record "$home" G12 fail "host capture carried no signal"
    return 1
  fi
  ubuntu_json=$(audio_guest_capture_json "$alias_ubu" "/opt/fiveos/bin/fiveos-audio-probe" 2)
  if ! _validate_g12_signal_ok "$ubuntu_json" "$signal_required"; then
    audio_stream_stop
    _validate_record "$home" G12 fail "ubuntu arm64 capture carried no signal"
    return 1
  fi
  container_json=$(audio_container_capture_json "$alias_ubu" "$container_name" 4)
  if ! _validate_g12_signal_ok "$container_json" "$signal_required"; then
    audio_stream_stop
    _validate_record "$home" G12 fail "ubuntu amd64 capture carried no signal"
    return 1
  fi
  windows_arm_json=$(audio_windows_capture_json "$alias_win" \
    "C:\\fiveos\\bin\\fiveos-audio-probe-arm64.exe" 2)
  if ! _validate_g12_signal_ok "$windows_arm_json" "$signal_required"; then
    audio_stream_stop
    _validate_record "$home" G12 fail "windows arm64 capture carried no signal"
    return 1
  fi
  windows_amd_json=$(audio_windows_capture_json "$alias_win_amd64" \
    "C:\\fiveos\\bin\\fiveos-audio-probe-amd64.exe" 2)
  if ! _validate_g12_signal_ok "$windows_amd_json" "$signal_required"; then
    audio_stream_stop
    _validate_record "$home" G12 fail "windows amd64 capture carried no signal"
    return 1
  fi

  audio_stream_stop
  if [ "$signal_required" = "1" ]; then
    _validate_record "$home" G12 ok "five contexts carried a non-silent waveform"
  else
    _validate_record "$home" G12 ok "virtual loopback; frame delivery only"
  fi
  return 0
}

validate_g13_persistence() {
  home=$1
  alias_ubu=$(_validate_required_alias "$home" ubuntu_arm64)
  container_name=$(state_get "$home" '.container.name' 2>/dev/null || echo fiveos-amd64-dev)
  if container_running "$alias_ubu" "$container_name" && container_binfmt_ok "$alias_ubu"; then
    _validate_record "$home" G13 ok
    return 0
  fi
  _validate_record "$home" G13 fail "container or binfmt"
  return 1
}

validate_g14_document() {
  home=$1
  if report_render "$home" >/dev/null 2>&1; then
    _validate_record "$home" G14 ok
    return 0
  fi
  _validate_record "$home" G14 fail "renderer rejected state"
  return 1
}

validate_all() {
  home=$1
  local failed_gates=""
  validate_g01_host "$home" || failed_gates="$failed_gates G01"
  validate_g02_identity "$home" || failed_gates="$failed_gates G02"
  validate_g03_running "$home" || failed_gates="$failed_gates G03"
  validate_g04_ssh "$home" || failed_gates="$failed_gates G04"
  validate_g05_architecture "$home" || failed_gates="$failed_gates G05"
  validate_g06_admin "$home" || failed_gates="$failed_gates G06"
  validate_g07_tools "$home" || failed_gates="$failed_gates G07"
  validate_g08_g11_targets "$home" || failed_gates="$failed_gates G08-G11"
  validate_g12_audio "$home" || failed_gates="$failed_gates G12"
  validate_g13_persistence "$home" || failed_gates="$failed_gates G13"
  validate_g14_document "$home" || failed_gates="$failed_gates G14"

  if [ -z "$failed_gates" ]; then
    state_set "$home" '.gates.overall' "ready" >/dev/null 2>&1 || true
    return 0
  fi
  log_error "Readiness gates failed:$failed_gates"
  state_set "$home" '.gates.overall' "failed" >/dev/null 2>&1 || true
  state_set "$home" '.gates.failed' "$failed_gates" >/dev/null 2>&1 || true
  return 6
}
