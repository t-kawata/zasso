#!/bin/bash
# FiveOS — stop the managed environment without deleting it.
#
# Only the two managed .vmx files and the one managed container are touched.
# No disk, volume, key, alias, or source tree is removed.
#

set -u

PROJECT_DIR=$(cd "$(dirname "$0")" && pwd)
export FIVEOS_PROJECT_DIR="$PROJECT_DIR"

. "$PROJECT_DIR/lib/common.sh"
. "$PROJECT_DIR/lib/timeout.sh"
. "$PROJECT_DIR/lib/lock.sh"
. "$PROJECT_DIR/lib/state.sh"
. "$PROJECT_DIR/lib/cli.sh"
. "$PROJECT_DIR/lib/fusion.sh"
. "$PROJECT_DIR/lib/sshcfg.sh"
. "$PROJECT_DIR/lib/container.sh"
. "$PROJECT_DIR/lib/windows.sh"
. "$PROJECT_DIR/lib/ubuntu.sh"

LOCK_HELD=0

cleanup() {
  if [ "$LOCK_HELD" = "1" ]; then
    lock_release "$FIVEOS_HOME" 2>/dev/null || true
  fi
}
trap cleanup EXIT

_resolve_home() {
  if [ -n "${CLI_STATE_DIR:-}" ]; then
    FIVEOS_HOME=$CLI_STATE_DIR
  elif [ -n "${FIVEOS_HOME:-}" ]; then
    FIVEOS_HOME=$FIVEOS_HOME
  else
    FIVEOS_HOME="$HOME/.fiveos"
  fi
  export FIVEOS_HOME
  config_file=${CLI_CONFIG:-"$FIVEOS_HOME/config.env"}
  if [ -f "$config_file" ]; then
    . "$config_file"
  fi
  if [ -n "${CLI_STATE_DIR:-}" ]; then
    FIVEOS_HOME=$CLI_STATE_DIR
    export FIVEOS_HOME
  fi
}

_down_report_status() {
  manifest=$(state_manifest "$FIVEOS_HOME")
  if [ ! -f "$manifest" ]; then
    printf 'No managed installation at %s\n' "$(display_path "$FIVEOS_HOME")"
    return 0
  fi
  win=$(state_get "$FIVEOS_HOME" '.vms.windows.path' 2>/dev/null || true)
  ubu=$(state_get "$FIVEOS_HOME" '.vms.ubuntu.path' 2>/dev/null || true)
  container_name=$(state_get "$FIVEOS_HOME" '.container.name' 2>/dev/null || echo fiveos-amd64-dev)
  printf 'Installation: %s\n' "$(state_get "$FIVEOS_HOME" '.installation_id')"
  printf 'Windows VM:   %s\n' "$(display_path "${win:-not recorded}")"
  printf 'Ubuntu VM:    %s\n' "$(display_path "${ubu:-not recorded}")"
  if [ -n "$win" ] && fusion_running "$win"; then
    printf 'Windows VM:   running\n'
  else
    printf 'Windows VM:   stopped or unknown\n'
  fi
  if [ -n "$ubu" ] && fusion_running "$ubu"; then
    printf 'Ubuntu VM:    running\n'
  else
    printf 'Ubuntu VM:    stopped or unknown\n'
  fi
  alias_ubu=$(state_get "$FIVEOS_HOME" '.ssh.aliases.ubuntu_arm64' 2>/dev/null || true)
  if [ -n "$alias_ubu" ] && ssh_test "$alias_ubu"; then
    if container_running "$alias_ubu" "$container_name"; then
      printf 'Container:    %s running\n' "$container_name"
    else
      printf 'Container:    %s stopped\n' "$container_name"
    fi
  else
    printf 'Container:    unreachable (Ubuntu SSH unavailable)\n'
  fi
  return 0
}

_down_detect_active() {
  home=$1
  active=""
  alias_win=$(state_get "$home" '.ssh.aliases.win_arm64' 2>/dev/null || true)
  alias_ubu=$(state_get "$home" '.ssh.aliases.ubuntu_arm64' 2>/dev/null || true)
  alias_amd=$(state_get "$home" '.ssh.aliases.ubuntu_amd64' 2>/dev/null || true)
  container_name=$(state_get "$home" '.container.name' 2>/dev/null || echo fiveos-amd64-dev)

  if [ -n "$alias_ubu" ] && ssh_test "$alias_ubu"; then
    if ssh_run "$alias_ubu" "pgrep -af 'cargo|ninja|cc1plus' | grep -v pgrep" >/dev/null 2>&1; then
      active="$active ubuntu-arm64-build"
    fi
    if container_running "$alias_ubu" "$container_name"; then
      if ssh_run "$alias_ubu" "docker top $container_name 2>/dev/null | grep -E 'cargo|ninja|cc1plus' | grep -v grep" >/dev/null 2>&1; then
        active="$active container-build"
      fi
    fi
  fi
  if [ -n "$alias_amd" ] && ssh_test "$alias_amd"; then
    if ssh_run "$alias_amd" "pgrep -af 'cargo|ninja|cc1plus' | grep -v pgrep" >/dev/null 2>&1; then
      active="$active ubuntu-amd64-build"
    fi
  fi
  if [ -n "$alias_win" ] && ssh_test "$alias_win"; then
    if ssh_run "$alias_win" "if (Get-Process cargo,link,cl -ErrorAction SilentlyContinue) { exit 1 } else { exit 0 }" >/dev/null 2>&1; then
      :
    else
      active="$active windows-build"
    fi
  fi
  ACTIVE_WORK=$(printf '%s' "$active" | sed 's/^ *//')
  [ -n "$ACTIVE_WORK" ]
}

_down_stop_payload() {
  home=$1
  pid=$(state_get "$home" '.windows.payload_server_pid' 2>/dev/null || true)
  case "$pid" in
    ''|*[!0-9]*) ;;
    *)
      if kill -0 "$pid" 2>/dev/null; then
        log_info "Stopping the bootstrap payload listener."
        kill "$pid" 2>/dev/null || true
        attempt=0
        while [ "$attempt" -lt 5 ] && kill -0 "$pid" 2>/dev/null; do
          attempt=$((attempt + 1))
          sleep 1
        done
        kill -9 "$pid" 2>/dev/null || true
      fi
      ;;
  esac
  state_set "$home" '.windows.payload_server_pid' "" >/dev/null 2>&1 || true
  return 0
}

_down_stop_container() {
  home=$1
  ubu_vmx=$(state_get "$home" '.vms.ubuntu.path' 2>/dev/null || true)
  # A powered-off VM cannot host the container; skip the 15s SSH probe.
  if [ -n "$ubu_vmx" ] && ! fusion_running "$ubu_vmx" 2>/dev/null; then
    return 0
  fi
  alias_ubu=$(state_get "$home" '.ssh.aliases.ubuntu_arm64' 2>/dev/null || true)
  container_name=$(state_get "$home" '.container.name' 2>/dev/null || echo fiveos-amd64-dev)
  if [ -z "$alias_ubu" ] || ! ssh_test "$alias_ubu"; then
    return 0
  fi
  if container_running "$alias_ubu" "$container_name"; then
    log_info "Stopping persistent container $container_name."
    if [ "$CLI_FAST" = "1" ]; then
      container_stop_fast "$alias_ubu" "$container_name" || return 1
    else
      container_stop "$alias_ubu" "$container_name" || return 1
    fi
    container_running "$alias_ubu" "$container_name" && return 1
  fi
  return 0
}

# Caps each wait so the whole lifecycle fits the down budget.
_down_wait_cap() {
  configured=$1
  [ "${CLI_MAX_SECONDS:-0}" -gt 0 ] || { printf '%s' "$configured"; return 0; }
  elapsed=$(( $(date +%s) - ${down_started:-$(date +%s)} ))
  remaining=$(( CLI_MAX_SECONDS - elapsed ))
  if [ "$remaining" -le 0 ]; then
    printf '0'
  elif [ "$remaining" -lt "$configured" ]; then
    printf '%s' "$remaining"
  else
    printf '%s' "$configured"
  fi
}

_down_stop_vm() {
  home=$1
  vmx=$2
  alias_name=$3
  poweroff_command=$4
  stop_wait=$(_down_wait_cap "${FIVEOS_STOP_WAIT_SECONDS:-60}")
  ssh_wait=$(_down_wait_cap "${FIVEOS_SSH_WAIT_SECONDS:-30}")
  suspend_wait=$(_down_wait_cap "${FIVEOS_SUSPEND_WAIT_SECONDS:-60}")
  soft_stop_seconds=$(_down_wait_cap "${FIVEOS_SOFT_STOP_SECONDS:-60}")
  suspend_timeout=$(_down_wait_cap "${FIVEOS_SUSPEND_SECONDS:-60}")

  if [ -z "$vmx" ] || [ ! -f "$vmx" ]; then
    return 0
  fi
  if ! fusion_running "$vmx"; then
    return 0
  fi
  encrypted=0
  password_ready=0
  if fusion_vm_is_encrypted "$vmx"; then
    encrypted=1
    if fusion_vm_password_ensure "$vmx"; then
      password_ready=1
    else
      log_warn "The encrypted VM password is unavailable; using guest shutdown."
    fi
  fi
  if [ "$CLI_FAST" = "1" ]; then
    log_info "Hard stop: $vmx"
    fusion_run_privileged 60 stop "$vmx" hard >/dev/null 2>&1 || true
    if fusion_wait_powered_off "$vmx" "${FIVEOS_DOWN_FAST_WAIT:-20}"; then
      return 0
    fi
    log_error "VM is still running: $vmx"
    return 1
  fi
  if [ "$encrypted" -eq 1 ] && [ "$password_ready" -eq 1 ]; then
    log_info "Stopping encrypted VM by state-preserving suspend: $vmx"
    if FIVEOS_SUSPEND_SECONDS="$suspend_timeout" FIVEOS_SUSPEND_WAIT_SECONDS="$suspend_wait" fusion_vm_suspend "$vmx"; then
      return 0
    fi
    log_warn "Suspend failed; trying a bounded graceful stop."
  fi
  if [ "$encrypted" -eq 0 ] || [ "$password_ready" -eq 1 ]; then
    log_info "Requesting graceful shutdown: $vmx"
    FIVEOS_SOFT_STOP_SECONDS="$soft_stop_seconds" fusion_stop "$vmx" >/dev/null 2>&1 || true
    if fusion_wait_powered_off "$vmx" "$stop_wait"; then
      return 0
    fi
  fi

  log_warn "Guest tools did not power off the VM; trying SSH shutdown."
  if [ -n "$alias_name" ] && ssh_test "$alias_name"; then
    ssh_run "$alias_name" "$poweroff_command" >/dev/null 2>&1 || true
  fi
  if fusion_wait_powered_off "$vmx" "$ssh_wait"; then
    return 0
  fi
  log_warn "Guest shutdown failed; suspending the VM (state preserved)."
  if FIVEOS_SUSPEND_SECONDS="$suspend_timeout" FIVEOS_SUSPEND_WAIT_SECONDS="$suspend_wait" fusion_vm_suspend "$vmx"; then
    return 0
  fi
  log_error "VM is still running: $vmx"
  return 1
}

main() {
  cli_parse_down "$@" || exit 2
  FIVEOS_LANG=$CLI_LANG
  export FIVEOS_LANG
  if [ "$CLI_MODE" = "help" ]; then
    cli_usage_down
    exit 0
  fi

  _resolve_home
  FIVEOS_INTERACTIVE=1
  if [ "$CLI_NONINTERACTIVE" = "1" ] || [ ! -r /dev/tty ]; then
    FIVEOS_INTERACTIVE=0
  fi
  export FIVEOS_INTERACTIVE

  if [ "$CLI_MODE" = "status" ]; then
    _down_report_status
    exit 0
  fi

  manifest=$(state_manifest "$FIVEOS_HOME")
  if [ ! -f "$manifest" ]; then
    log_info "No managed installation at $FIVEOS_HOME; nothing to stop."
    exit 0
  fi

  if [ "${FIVEOS_INTERNAL_LOCK_HELD:-0}" = "1" ]; then
    LOCK_HELD=0
  else
    lock_acquire "$FIVEOS_HOME" || exit 7
    LOCK_HELD=1
  fi

  win_vmx=$(state_get "$FIVEOS_HOME" '.vms.windows.path' 2>/dev/null || true)
  ubu_vmx=$(state_get "$FIVEOS_HOME" '.vms.ubuntu.path' 2>/dev/null || true)
  alias_win=$(state_get "$FIVEOS_HOME" '.ssh.aliases.win_arm64' 2>/dev/null || true)
  alias_ubu=$(state_get "$FIVEOS_HOME" '.ssh.aliases.ubuntu_arm64' 2>/dev/null || true)

  if [ "$CLI_FAST" != "1" ] && _down_detect_active "$FIVEOS_HOME"; then
    log_warn "Managed development work may still be running: $ACTIVE_WORK"
    if [ "$CLI_GRACEFUL" != "1" ]; then
      if [ "$FIVEOS_INTERACTIVE" = "1" ]; then
        if ! confirm "Stop the environment and drain this work?" no; then
          log_warn "Shutdown cancelled; nothing was changed."
          exit 3
        fi
      else
        log_error "Refusing to stop with active work in noninteractive mode."
        log_error "Re-run with --graceful-stop after reviewing the work."
        exit 8
      fi
    fi
  fi

  down_started=$(date +%s)
  failed=0
  _down_stop_payload "$FIVEOS_HOME" || failed=1
  _down_stop_container "$FIVEOS_HOME" || failed=1

  _down_stop_vm "$FIVEOS_HOME" "$ubu_vmx" "$alias_ubu" \
    "sudo systemctl poweroff" || failed=1
  _down_stop_vm "$FIVEOS_HOME" "$win_vmx" "$alias_win" \
    "C:\\fiveos\\bin\\FiveOSClient.exe --pipe fiveos-admin -- shutdown /s /t 0" || failed=1

  if [ "$failed" -ne 0 ]; then
    log_error "Shutdown incomplete. The VMs and container were NOT deleted."
    exit 8
  fi

  state_set "$FIVEOS_HOME" '.lifecycle.last_shutdown' "$(now_iso)" >/dev/null 2>&1 || true
  log_info "Environment stopped. All disks, containers, keys, and data were preserved."
  exit 0
}

main "$@"
