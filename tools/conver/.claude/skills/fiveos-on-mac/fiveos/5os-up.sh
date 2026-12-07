#!/bin/bash
# FiveOS — provision or resume the five-target development environment.
#
# The final operations document is the only stdout output, and only on success.
# All progress, prompts, and diagnostics go to stderr.

set -u

PROJECT_DIR=$(cd "$(dirname "$0")" && pwd)
export FIVEOS_PROJECT_DIR="$PROJECT_DIR"

. "$PROJECT_DIR/lib/common.sh"
. "$PROJECT_DIR/lib/host.sh"
. "$PROJECT_DIR/lib/timeout.sh"
. "$PROJECT_DIR/lib/lock.sh"
. "$PROJECT_DIR/lib/state.sh"
. "$PROJECT_DIR/lib/cli.sh"
. "$PROJECT_DIR/lib/prompt.sh"
. "$PROJECT_DIR/lib/preflight.sh"
. "$PROJECT_DIR/lib/fusion.sh"
. "$PROJECT_DIR/lib/sshcfg.sh"
. "$PROJECT_DIR/lib/container.sh"
. "$PROJECT_DIR/lib/windows.sh"
. "$PROJECT_DIR/lib/ubuntu.sh"
. "$PROJECT_DIR/lib/audio.sh"
. "$PROJECT_DIR/lib/manual.sh"
. "$PROJECT_DIR/lib/gate.sh"
. "$PROJECT_DIR/lib/validate.sh"
. "$PROJECT_DIR/lib/report.sh"
. "$PROJECT_DIR/lib/build-gate.sh"
. "$PROJECT_DIR/lib/stages.sh"

LOCK_HELD=0
CURRENT_STAGE=""
KEEP_PAYLOAD_SERVER=0

cleanup() {
  if command -v audio_stream_stop >/dev/null 2>&1; then
    audio_stream_stop 2>/dev/null || true
  fi
  if command -v host_sudo_stop >/dev/null 2>&1; then
    host_sudo_stop 2>/dev/null || true
  fi
  if [ "${KEEP_PAYLOAD_SERVER:-0}" != "1" ] &&
     command -v _payload_http_stop >/dev/null 2>&1 && [ -n "${FIVEOS_HOME:-}" ]; then
    _payload_http_stop "$FIVEOS_HOME" 2>/dev/null || true
  fi
  if [ "$LOCK_HELD" = "1" ]; then
    lock_release "$FIVEOS_HOME" 2>/dev/null || true
  fi
}

on_signal() {
  signal=$1
  if [ -n "$CURRENT_STAGE" ] && [ -n "${FIVEOS_HOME:-}" ]; then
    state_stage_set "$FIVEOS_HOME" "$CURRENT_STAGE" "interrupted" \
      "{\"reason\":\"signal\",\"signal\":\"$signal\"}" >/dev/null 2>&1 || true
  fi
  log_warn "Interrupted by $signal. Persistent resources were not deleted."
  cleanup
  case "$signal" in
    INT) exit 130 ;;
    TERM) exit 143 ;;
    HUP) exit 129 ;;
    *) exit 10 ;;
  esac
}

trap cleanup EXIT
trap 'on_signal INT' INT
trap 'on_signal TERM' TERM
trap 'on_signal HUP' HUP

_resolve_home() {
  if [ -n "${CLI_STATE_DIR:-}" ]; then
    FIVEOS_HOME=$CLI_STATE_DIR
  elif [ -n "${FIVEOS_HOME:-}" ]; then
    FIVEOS_HOME=$FIVEOS_HOME
  else
    FIVEOS_HOME="$HOME/.fiveos"
  fi
  export FIVEOS_HOME
}

_source_config() {
  config_file=${CLI_CONFIG:-"$FIVEOS_HOME/config.env"}
  if [ -f "$config_file" ]; then
    # The file contains only FIVEOS_* assignments created by the operator.
    . "$config_file"
  fi
  if [ -n "${CLI_STATE_DIR:-}" ]; then
    FIVEOS_HOME=$CLI_STATE_DIR
    export FIVEOS_HOME
  fi
  if [ -n "${CLI_VM_DIR:-}" ]; then
    FIVEOS_VM_DIR=$CLI_VM_DIR
  elif [ -z "${FIVEOS_VM_DIR:-}" ]; then
    FIVEOS_VM_DIR="$HOME/FiveOS-VMs"
  fi
  export FIVEOS_VM_DIR
  FIVEOS_TZ=${FIVEOS_TZ:-Asia/Tokyo}
  FIVEOS_JA_LOCALE=${FIVEOS_JA_LOCALE:-ja_JP.UTF-8}
  FIVEOS_NODE_VERSION=${FIVEOS_NODE_VERSION:-26.13.1}
  export FIVEOS_TZ FIVEOS_JA_LOCALE FIVEOS_NODE_VERSION
}

_ensure_aliases() {
  prefix=${CLI_ALIAS_PREFIX:-fiveos}
  case "$prefix" in
    *[!a-z0-9-]*) die 2 "Alias prefix may contain only a-z, 0-9, and hyphen." ;;
  esac
  if [ -z "$(state_get "$FIVEOS_HOME" '.ssh.aliases.win_arm64' 2>/dev/null || true)" ]; then
    state_set "$FIVEOS_HOME" '.ssh.aliases.win_arm64' "$prefix-win-arm64" >/dev/null
    state_set "$FIVEOS_HOME" '.ssh.aliases.win_amd64' "$prefix-win-amd64" >/dev/null
    state_set "$FIVEOS_HOME" '.ssh.aliases.ubuntu_arm64' "$prefix-ubuntu-arm64" >/dev/null
    state_set "$FIVEOS_HOME" '.ssh.aliases.ubuntu_amd64' "$prefix-ubuntu-amd64" >/dev/null
  fi
  state_set "$FIVEOS_HOME" '.timezone' "$FIVEOS_TZ" >/dev/null
}

_plan_kv() {
  printf '  %-14s %s\n' "$1" "$2"
}

_plan_stage() {
  printf '  %-5s %-48s %s\n' "$1" "$2" "$3"
}

_print_plan() {
  app=${FIVEOS_FUSION_APP:-/Applications/VMware Fusion.app}
  manifest=$(state_manifest "$FIVEOS_HOME")
  macos=$(sw_vers -productVersion 2>/dev/null || echo unknown)
  arch=$(uname -m 2>/dev/null || echo unknown)
  cpus=$(sysctl -n hw.ncpu 2>/dev/null || echo 0)
  ram_bytes=$(sysctl -n hw.memsize 2>/dev/null || echo 0)
  ram_gib=$(awk -v value="$ram_bytes" 'BEGIN { printf "%d", value / 1073741824 }')
  free_gib=$(df -g /System/Volumes/Data 2>/dev/null | awk 'NR==2 {print $4}')
  model=$(sysctl -n hw.model 2>/dev/null || echo unknown)

  if [ -d "$app" ]; then
    fusion_version=$(defaults read "$app/Contents/Info.plist" CFBundleShortVersionString 2>/dev/null || true)
    fusion_state="installed${fusion_version:+ ($fusion_version)}"
  else
    fusion_state="not installed"
  fi
  if ifconfig vmnet1 2>/dev/null | grep -q 'inet '; then
    vmnet_state="vmnet1 present"
  else
    nat_base=$(awk '$1=="answer" && $2=="VNET_8_HOSTONLY_SUBNET" {print $3}' "/Library/Preferences/VMware Fusion/networking" 2>/dev/null | head -1)
    nat_conf="/Library/Preferences/VMware Fusion/vmnet8/nat.conf"
    nat_gateway=$(awk -F= '/^[[:space:]]*ip[[:space:]]*=/ {gsub(/[[:space:]]/,"",$2); print $2; exit}' "$nat_conf" 2>/dev/null)
    nat_host_ip=$(printf '%s\n' "$nat_base" | awk -F. '{print $1"."$2"."$3".1"}')
    nat_if=""
    for candidate_if in $(ifconfig -a 2>/dev/null | awk '/^[a-zA-Z0-9]+:/ {sub(":","",$1); print $1}'); do
      if ifconfig "$candidate_if" 2>/dev/null | grep -q "inet $nat_host_ip "; then
        nat_if=$candidate_if
        break
      fi
    done
    if [ -n "$nat_base" ] && [ -n "$nat_if" ]; then
      vmnet_state="NAT $nat_base/24 via $nat_if (vmnet1 absent)"
    else
      vmnet_state="absent"
    fi
  fi
  if audio_blackhole_present; then
    audio_state="virtual loopback installed (BlackHole 2ch)"
  elif audio_physical_input_present; then
    audio_state="physical input present"
  else
    audio_state="none (no physical input; BlackHole not installed)"
  fi
  windows_iso_found=$(fusion_find_windows_iso 2>/dev/null || true)
  if [ -n "$windows_iso_found" ] && [ -f "$windows_iso_found" ]; then
    windows_iso_state="cached: $windows_iso_found"
  else
    windows_iso_state="not found (Fusion download or FIVEOS_WINDOWS_ISO)"
  fi
  ubuntu_iso=${FIVEOS_UBUNTU_ISO:-"$FIVEOS_HOME/cache/downloads/ubuntu-26.04.1-live-server-arm64.iso"}
  if [ -f "$ubuntu_iso" ]; then
    ubuntu_iso_state="downloaded: $ubuntu_iso"
  else
    ubuntu_iso_state="not downloaded (about 3 GB, checked by SHA-256)"
  fi
  windows_vmx=$(fusion_find_windows_vm 2>/dev/null || true)
  ubuntu_vmx=$(fusion_find_ubuntu_vm 2>/dev/null || true)
  [ -n "$windows_vmx" ] || windows_vmx="$FIVEOS_VM_DIR/FiveOS-Windows11-ARM64.vmwarevm/FiveOS-Windows11-ARM64.vmx"
  [ -n "$ubuntu_vmx" ] || ubuntu_vmx="$FIVEOS_VM_DIR/FiveOS-Ubuntu-2604-ARM64.vmwarevm/FiveOS-Ubuntu-2604-ARM64.vmx"
  user_config=${FIVEOS_SSH_CONFIG:-$HOME/.ssh/config}
  managed_config="$FIVEOS_HOME/ssh/config"
  if [ -f "$user_config" ] && grep -Fq "Include $managed_config" "$user_config" 2>/dev/null; then
    ssh_state="managed include present"
  else
    ssh_state="not installed (one Include line will be offered)"
  fi

  printf 'FiveOS plan — read-only preview\n\n'
  printf 'What this does\n'
  printf '  Builds and verifies five development contexts on this Mac Studio:\n'
  printf '  macOS ARM64 (host), Windows 11 ARM64, Windows AMD64, Ubuntu 26.04\n'
  printf '  ARM64, and Ubuntu 26.04 AMD64 in a persistent container.\n'
  printf '  This command changes nothing.\n\n'

  printf 'What I found on this Mac\n'
  _plan_kv "Host:" "$model, macOS $macos, $arch, ${cpus} cores, ${ram_gib} GiB RAM"
  _plan_kv "Free disk:" "${free_gib:-unknown} GiB on the data volume"
  _plan_kv "Fusion:" "$fusion_state"
  _plan_kv "Private net:" "$vmnet_state"
  _plan_kv "Audio input:" "$audio_state"
  _plan_kv "Windows ISO:" "$windows_iso_state"
  _plan_kv "Ubuntu ISO:" "$ubuntu_iso_state"
  if [ -f "$windows_vmx" ]; then
    windows_guest=$(fusion_vmx_guest_os "$windows_vmx")
    windows_mem=$(fusion_vm_memory_mb "$windows_vmx")
    windows_cpu=$(fusion_vm_cpus "$windows_vmx")
    windows_mac=$(fusion_vm_mac "$windows_vmx")
    windows_lease=$(fusion_lease_ip "$windows_mac" 2>/dev/null || true)
    windows_enc="not encrypted"
    fusion_vm_is_encrypted "$windows_vmx" && windows_enc="encrypted (vTPM)"
    _plan_kv "Windows VM:" "present: $windows_vmx"
    _plan_kv "" "  $windows_guest, ${windows_cpu} vCPU, ${windows_mem} MB, $windows_enc"
    _plan_kv "" "  MAC $windows_mac, NAT IP ${windows_lease:-unknown}"
  else
    _plan_kv "Windows VM:" "not created (the M10 guide will walk through it)"
  fi
  if [ -f "$ubuntu_vmx" ]; then
    _plan_kv "Ubuntu VM:" "present: $ubuntu_vmx"
  else
    _plan_kv "Ubuntu VM:" "not created (the M14 guide will walk through it)"
  fi
  if [ -f "$windows_vmx" ] && fusion_vm_is_encrypted "$windows_vmx"; then
    _plan_kv "VM password:" "stored by Fusion in the login Keychain; one access prompt"
  fi
  _plan_kv "SSH config:" "$ssh_state"
  _plan_kv "State root:" "$FIVEOS_HOME"
  _plan_kv "VM root:" "$FIVEOS_VM_DIR"
  if [ -f "$manifest" ]; then
    _plan_kv "Installation:" "$(json_get_file "$manifest" '.installation_id')"
  else
    _plan_kv "Installation:" "No managed installation yet"
  fi
  printf '\n'

  printf 'What will happen (automatic where possible)\n'
  printf '  Phase 1  Host and Fusion\n'
  _plan_stage S00 "Check this Mac, tools, CPU/RAM/disk" "automatic"
  _plan_stage S01 "Find or install VMware Fusion" "automatic + you"
  _plan_stage S02 "Host tools; optional signature tool" "automatic"
  _plan_stage S03 "Create the managed SSH key" "automatic"
  _plan_stage S04 "Private network and four SSH aliases" "automatic"
  printf '  Phase 2  Images and VMs\n'
  _plan_stage S05 "Verify Ubuntu ISO; inventory Windows ISO" "automatic"
  _plan_stage S06 "Locate or explicitly adopt the two VMs" "automatic"
  printf '  Phase 3  Guest installation\n'
  _plan_stage S07 "Install Windows 11 ARM64" "needs you"
  _plan_stage S08 "Install Ubuntu 26.04 ARM64 from a seed" "needs you"
  _plan_stage S09 "One-time elevated Windows bootstrap" "needs you"
  _plan_stage S10 "Ubuntu packages, Docker, binfmt, locale" "automatic"
  printf '  Phase 4  Toolchains and audio\n'
  _plan_stage S11 "Windows Node/Git/Rust/MSVC/CMake/Ninja" "automatic"
  _plan_stage S12 "Persistent Ubuntu AMD64 container" "automatic"
  _plan_stage S13 "Audio routes and bounded probes" "automatic + you"
  printf '  Phase 5  Verification\n'
  _plan_stage S14 "Run readiness gates G01-G14" "automatic"
  _plan_stage S15 "Publish readiness report and usage document" "automatic"
  printf '\n'

  printf 'What you will do (the script waits and verifies each one)\n'
  printf '  M01  Download VMware Fusion from Broadcom          needed first\n'
  printf '  M02  Launch Fusion and accept the license          install automated\n'
  printf '  M03  Gatekeeper "Open Anyway"                      only if blocked\n'
  printf '  M04  Allow VMware system software                  likely needed\n'
  printf '  M05  Reduced Security for a VMware kext            only if required\n'
  printf '  M06  Fusion microphone permission                  during audio\n'
  printf '  M07  Probe microphone permission                   during audio\n'
  printf '  M08  Install BlackHole 2ch virtual loopback        automatic if no mic\n'
  printf '  M09  Restart the Mac                               only if M08/M05 requires\n'
  if [ -f "$windows_vmx" ]; then
    printf '  M10  Install Windows 11 ARM64                      detected; skipped\n'
  else
    printf '  M10  Install Windows 11 ARM64                      needed\n'
  fi
  printf '  M11  Run the one-time elevated bootstrap           needed once\n'
  printf '  M12  Windows microphone privacy                    automated in bootstrap\n'
  printf '  M13  Windows auto-logon                            automated (security tradeoff)\n'
  printf '  M14  Install Ubuntu 26.04 ARM64                    needed\n'
  printf '  M15  Select the Sound Card input per VM            during audio\n'
  printf '  M16  Connect a physical microphone                 alternative to M08\n'
  printf '  M17  macOS Local Network permission                only if prompted\n'
  printf '  M18  Firewall allow or payload ISO fallback        only if blocked\n'
  printf '\n'

  printf 'What will NOT happen\n'
  printf '  - The script will not restart or shut down this Mac.\n'
  printf '  - It will not delete VMs, disks, containers, volumes, keys, or source.\n'
  printf '  - It will not change the host language, region, login shell, or locale.\n'
  printf '  - It will not change global audio defaults, disable UAC, disable SIP,\n'
  printf '    edit the TCC database, or expose SSH to the LAN.\n\n'

  printf 'Resources (estimates; measured free disk is shown above)\n'
  printf '  CPU: 4 vCPU Windows + 4 vCPU Ubuntu, host keeps at least 4.\n'
  printf '  RAM: 12 GiB Windows + 10 GiB Ubuntu, host keeps at least 10 GiB.\n'
  printf '  Disk: about 212 GiB (100 Windows + 80 Ubuntu + ~20 container + ~12 images).\n\n'

  printf 'Estimated time\n'
  printf '  First provisioning is usually 1-3 hours. Windows/Visual Studio download\n'
  printf '  and installation dominate. Later runs reuse the installed state.\n\n'

  if [ -f "$manifest" ]; then
    printf 'Where it stands\n'
    state_get "$FIVEOS_HOME" '
      (.stages // {}) | to_entries[] | "  \(.key) \(.value.state)"
    ' 2>/dev/null | sort || true
    pending=$(state_pending_ids "$FIVEOS_HOME" 2>/dev/null || true)
    if [ -n "$pending" ]; then
      printf '  Pending manual steps: %s\n' "$pending"
    fi
    printf 'Next step\n'
    printf '  ./5os-up.sh — resumes at the first pending stage or manual step.\n\n'
  else
    printf 'Next step\n'
    printf '  ./5os-up.sh — starts at S00 and the first prompt is M01.\n'
    printf '  ./5os-up.sh --check — diagnostic only; never prints a success document.\n\n'
  fi
}

_print_pending() {
  pending=$(mip_pending_ids | tr '\n' ' ')
  if [ -n "$pending" ]; then
    if [ "${FIVEOS_LANG:-en}" = "ja" ]; then
      log_warn "未完了の手動ステップ: $pending"
    else
      log_warn "Pending manual steps: $pending"
    fi
  fi
  if [ "${FIVEOS_LANG:-en}" = "ja" ]; then
    log_warn "同じコマンドを再実行すると、最初の未完了ステップから再開します。"
  else
    log_warn "Run the same command again to resume at the first pending step."
  fi
}

_run_check() {
  if [ ! -f "$(state_manifest "$FIVEOS_HOME")" ]; then
    log_warn "NOT READY: no managed installation exists at $FIVEOS_HOME."
    log_warn "Run ./5os-up.sh to create it."
    return 6
  fi
  log_info "Diagnostic check (no changes)"
  preflight_all "$FIVEOS_HOME"
  preflight_status=$?
  if [ "$preflight_status" -eq 3 ]; then
    log_warn "NOT READY: a manual prerequisite is still pending."
    _print_pending
    return 3
  fi
  if [ "$preflight_status" -ne 0 ]; then
    log_warn "NOT READY: preflight failed with status $preflight_status."
    return "$preflight_status"
  fi
  if validate_all "$FIVEOS_HOME"; then
    log_info "All gates report ready."
    return 0
  fi
  log_warn "NOT READY: one or more gates failed. No success document was produced."
  return 6
}

# The native build gate is intentionally outside validate_all. It answers a
# different question from readiness, and a stopped target must not turn into a
# readiness regression. It is read-only.
# Exact command: ./5os-up.sh --build-check
_run_build_check() {
  log_info "Native build prerequisite check (no changes)"
  if [ "$CLI_JSON" = "1" ]; then
    build_gate_run "$FIVEOS_HOME" >/dev/null 2>&1
    status=$?
    build_gate_targets_json
    return "$status"
  fi
  build_gate_run "$FIVEOS_HOME"
  return $?
}

_run_persistence() {
  if [ "$(state_get "$FIVEOS_HOME" '.gates.overall' 2>/dev/null || true)" != "ready" ]; then
    log_error "Persistence check requires an installation that has passed all gates."
    return 6
  fi
  alias_win=$(state_get "$FIVEOS_HOME" '.ssh.aliases.win_arm64')
  alias_ubu=$(state_get "$FIVEOS_HOME" '.ssh.aliases.ubuntu_arm64')
  alias_amd=$(state_get "$FIVEOS_HOME" '.ssh.aliases.ubuntu_amd64')
  token=$(new_installation_id)
  log_info "Writing persistence sentinels."
  ssh_run "$alias_win" "Set-Content -Path C:\\fiveos\\persistence-sentinel.txt -Value '$token'" >/dev/null 2>&1 || return 6
  ssh_run "$alias_ubu" "printf '%s\\n' '$token' > /home/fiveos/persistence-sentinel.txt" >/dev/null 2>&1 || return 6
  ssh_run "$alias_amd" "printf '%s\\n' '$token' > /home/fiveos/persistence-sentinel.txt" >/dev/null 2>&1 || return 6

  log_info "Stopping the environment through 5os-down.sh."
  FIVEOS_INTERNAL_LOCK_HELD=1 "$PROJECT_DIR/5os-down.sh" --noninteractive --graceful-stop >/dev/null 2>&1 || {
    log_error "Shutdown during persistence check did not complete."
    return 8
  }

  win_vmx=$(state_get "$FIVEOS_HOME" '.vms.windows.path')
  ubu_vmx=$(state_get "$FIVEOS_HOME" '.vms.ubuntu.path')
  fusion_start "$win_vmx" || return 6
  fusion_start "$ubu_vmx" || return 6
  windows_wait_ssh "$alias_win" 30 >/dev/null 2>&1 || return 6
  ubuntu_wait_ssh "$alias_ubu" 30 >/dev/null 2>&1 || return 6
  container_ensure "$alias_ubu" "fiveos-amd64-dev" "fiveos-amd64-dev:1" \
    "127.0.0.1:2222" "fiveos-amd64-home" "/run/user/1000/pulse" || return 6
  ubuntu_wait_ssh "$alias_amd" 30 >/dev/null 2>&1 || return 6

  win_value=$(ssh_run "$alias_win" "Get-Content C:\\fiveos\\persistence-sentinel.txt" 2>/dev/null | tr -d '\r')
  ubu_value=$(ssh_run "$alias_ubu" "cat /home/fiveos/persistence-sentinel.txt" 2>/dev/null | tr -d '\r')
  amd_value=$(ssh_run "$alias_amd" "cat /home/fiveos/persistence-sentinel.txt" 2>/dev/null | tr -d '\r')
  if [ "$win_value" = "$token" ] && [ "$ubu_value" = "$token" ] && [ "$amd_value" = "$token" ]; then
    state_set "$FIVEOS_HOME" '.persistence.last_check' "ok" >/dev/null
    log_info "Persistence round-trip passed."
    return 0
  fi
  log_error "Persistence sentinel mismatch. No data was deleted."
  state_set "$FIVEOS_HOME" '.persistence.last_check' "failed" >/dev/null
  return 6
}

_first_incomplete_stage() {
  for stage_name in $FIVEOS_STAGE_ORDER; do
    stage_state=$(state_stage_state "$FIVEOS_HOME" "$stage_name" 2>/dev/null || printf 'absent')
    if [ "$stage_state" != "ready" ]; then
      printf '%s' "$stage_name"
      return 0
    fi
  done
  printf ''
}

_requires_reboot() {
  if grep -qx 'M09' "$FIVEOS_HOME/state/pending_steps" 2>/dev/null; then
    printf 'true'
    return 0
  fi
  if [ "$(state_get "$FIVEOS_HOME" '.audio.reboot_required // false' 2>/dev/null || printf 'false')" = "true" ]; then
    printf 'true'
    return 0
  fi
  printf 'false'
}

_run_gate_check() {
  if ! gate_registry_validate; then
    log_error "The gate registry is missing or invalid: $GATE_REGISTRY"
    return 10
  fi
  if ! gate_info "$CLI_GATE_ID"; then
    if [ "$CLI_JSON" = "1" ]; then
      gate_status_json "$CLI_GATE_ID" "unknown" "the registry has no such gate"
    else
      printf '%s: unknown\n' "$CLI_GATE_ID"
    fi
    return 4
  fi
  gate_check "$CLI_GATE_ID"
  check_status=$?
  status_name=$(gate_status_name "$check_status")
  evidence="functional predicate evaluated by $GATE_VERIFY"
  if [ "$CLI_JSON" = "1" ]; then
    gate_status_json "$GATE_ID" "$status_name" "$evidence"
  else
    printf '%s: %s\n' "$GATE_ID" "$status_name"
  fi
  return "$check_status"
}

_run_pending() {
  stage_name=$(_first_incomplete_stage)
  reboot=$(_requires_reboot)
  if [ "$CLI_JSON" = "1" ]; then
    gate_pending_json "$FIVEOS_HOME" "$stage_name" "$reboot"
  else
    mip_pending_ids
  fi
  return 0
}

_run_resume() {
  stage_name=$(_first_incomplete_stage)
  reboot=$(_requires_reboot)
  pending_json=$(gate_pending_json "$FIVEOS_HOME" "$stage_name" "$reboot")
  pending_ids=$(printf '%s' "$pending_json" | jq -c '[.pending[].id]')
  jq -c -n \
    --arg stage "$stage_name" \
    --argjson pending "$pending_ids" \
    --argjson requires_reboot "$reboot" \
    '{schema:"fiveos-resume/v1", stage:$stage, pending:$pending, requires_reboot:$requires_reboot, resume_command:"./5os-up.sh --noninteractive"}'
  return 0
}

_run_auto_step() {
  if ! gate_info "$CLI_GATE_ID"; then
    if [ "$CLI_JSON" = "1" ]; then
      gate_auto_status_json "$CLI_GATE_ID" "unknown" "the registry has no such gate"
    else
      printf '%s: unknown\n' "$CLI_GATE_ID"
    fi
    return 4
  fi
  gate_auto_step "$CLI_GATE_ID"
  auto_status=$?
  case "$auto_status" in
    0)
      status_name="done"
      reason=""
      ;;
    3)
      status_name="human-required"
      reason="consent-or-gui"
      ;;
    4)
      status_name="refused"
      reason="destructive-or-reboot"
      ;;
    *)
      status_name="failed"
      reason="auto-action-failed"
      ;;
  esac
  if [ "$CLI_JSON" = "1" ]; then
    gate_auto_status_json "$GATE_ID" "$status_name" "$reason"
  else
    printf '%s: %s\n' "$GATE_ID" "$status_name"
  fi
  return "$auto_status"
}

_plan_prerequisite_present() {
  prereq_id=$1
  check_name=$2
  case "$prereq_id" in
    P-FUSION-DMG)
      app=${FIVEOS_FUSION_APP:-/Applications/VMware Fusion.app}
      [ -d "$app" ] && return 0
      if [ -n "${FIVEOS_FUSION_DMG:-}" ] && [ -f "$FIVEOS_FUSION_DMG" ]; then
        return 0
      fi
      for candidate in "$FIVEOS_HOME"/cache/downloads/VMware-Fusion*.dmg; do
        [ -f "$candidate" ] && return 0
      done
      return 1
      ;;
    P-WINDOWS-MEDIA)
      if [ -n "${FIVEOS_WINDOWS_ISO:-}" ] && [ -f "$FIVEOS_WINDOWS_ISO" ]; then
        return 0
      fi
      for candidate in "$FIVEOS_HOME"/cache/downloads/*Windows*.iso "$FIVEOS_HOME"/cache/downloads/*windows*.iso; do
        [ -f "$candidate" ] && return 0
      done
      return 1
      ;;
    *)
      "$check_name" >/dev/null 2>&1
      return $?
      ;;
  esac
}

_print_plan_json() {
  app=${FIVEOS_FUSION_APP:-/Applications/VMware Fusion.app}
  macos=$(sw_vers -productVersion 2>/dev/null || printf 'unknown')
  arch=$(uname -m 2>/dev/null || printf 'unknown')
  model=$(sysctl -n hw.model 2>/dev/null || printf 'unknown')
  cpus=$(sysctl -n hw.ncpu 2>/dev/null || printf '0')
  ram_bytes=$(sysctl -n hw.memsize 2>/dev/null || printf '0')
  ram_gib=$(awk -v value="$ram_bytes" 'BEGIN { printf "%d", value / 1073741824 }')
  free_gib=$(df -g /System/Volumes/Data 2>/dev/null | awk 'NR==2 {print $4}')
  if [ -d "$app" ]; then
    fusion_present=true
    fusion_version=$(defaults read "$app/Contents/Info.plist" CFBundleShortVersionString 2>/dev/null || printf '')
  else
    fusion_present=false
    fusion_version=""
  fi
  stages_json=$(for stage_name in $FIVEOS_STAGE_ORDER; do
    stage_state=$(state_stage_state "$FIVEOS_HOME" "$stage_name" 2>/dev/null || printf 'absent')
    jq -c -n --arg id "$stage_name" --arg state "$stage_state" '{id:$id,state:$state}'
  done | jq -s '.')
  pending_json=$(gate_pending_json "$FIVEOS_HOME" "$(_first_incomplete_stage)" "$(_requires_reboot)")
  prerequisites_json=$(for spec in "P-HOST-TOOLS:auto:manual_check_host_tools" "P-SUDO:consent:manual_check_sudo" "P-FUSION-DMG:portal:manual_check_M01" "P-WINDOWS-MEDIA:portal:manual_check_M10" "P-DISK:consent:manual_check_disk"; do
    prereq_id=${spec%%:*}
    rest=${spec#*:}
    prereq_class=${rest%%:*}
    check_name=${rest#*:}
    if _plan_prerequisite_present "$prereq_id" "$check_name"; then
      prereq_status="present"
    else
      prereq_status="missing"
    fi
    jq -c -n --arg id "$prereq_id" --arg class "$prereq_class" --arg status "$prereq_status" '{id:$id,class:$class,status:$status}'
  done | jq -s '.')
  jq -c -n \
    --arg model "$model" --arg macos "$macos" --arg arch "$arch" \
    --argjson cpus "${cpus:-0}" --argjson ram_gib "${ram_gib:-0}" --arg free_gib "${free_gib:-unknown}" \
    --argjson fusion_present "$fusion_present" --arg fusion_version "$fusion_version" \
    --argjson stages "$stages_json" \
    --argjson pending "$pending_json" \
    --argjson prerequisites "$prerequisites_json" \
    '{schema:"fiveos-plan/v1",
      host:{model:$model, macos:$macos, arch:$arch, cpus:$cpus, ram_gib:$ram_gib, free_gib:$free_gib},
      fusion:{present:$fusion_present, version:$fusion_version},
      stages:$stages,
      pending:$pending.pending,
      prerequisites:$prerequisites,
      resume:{stage:$pending.stage, requires_reboot:$pending.requires_reboot, command:$pending.resume_command}}'
}

main() {
  cli_parse_up "$@" || exit 2
  FIVEOS_LANG=$CLI_LANG
  export FIVEOS_LANG
  case "$CLI_MODE" in
    help)
      cli_usage_up
      exit 0
      ;;
  esac

  _resolve_home
  _source_config

  # A bounded step writes an atomic progress record. The agent reads it when
  # the budget expires instead of guessing from silence.
  if [ -n "$CLI_PROGRESS_JSON" ]; then
    mkdir -p "$(dirname "$CLI_PROGRESS_JSON")" 2>/dev/null || true
    printf '{"schema":"fiveos-progress/v1","stage":"%s","step":0,"elapsed":0,"last_line":"starting","updated_at":"%s"}\n' \
      "$(_first_incomplete_stage 2>/dev/null || echo S00)" \
      "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$CLI_PROGRESS_JSON" 2>/dev/null || true
    chmod 600 "$CLI_PROGRESS_JSON" 2>/dev/null || true
  fi

  # Read-only modes must not stop a payload listener left for a human step.
  case "$CLI_MODE" in
    plan|check|build-check|gate-check|pending|resume|auto-step) KEEP_PAYLOAD_SERVER=1 ;;
  esac

  if [ "$CLI_MODE" = "plan" ]; then
    if [ "$CLI_JSON" = "1" ]; then
      _print_plan_json
    else
      _print_plan
    fi
    exit 0
  fi

  case "$CLI_MODE" in
    gate-check)
      _run_gate_check
      exit $?
      ;;
    build-check)
      _run_build_check
      exit $?
      ;;
    pending)
      _run_pending
      exit $?
      ;;
    resume)
      _run_resume
      exit $?
      ;;
    auto-step)
      _run_auto_step
      exit $?
      ;;
  esac

  FIVEOS_INTERACTIVE=1
  if [ "$CLI_NONINTERACTIVE" = "1" ] || [ ! -r /dev/tty ]; then
    FIVEOS_INTERACTIVE=0
  fi
  export FIVEOS_INTERACTIVE
  [ "$CLI_VERBOSE" = "1" ] && FIVEOS_DEBUG=1 && export FIVEOS_DEBUG

  if [ "$CLI_MODE" = "check" ]; then
    _run_check
    exit $?
  fi

  state_init "$FIVEOS_HOME" "$FIVEOS_VERSION" || exit $?
  _ensure_aliases

  if [ "$CLI_MODE" = "persistence" ]; then
    lock_acquire "$FIVEOS_HOME" || exit 7
    LOCK_HELD=1
    _run_persistence
    exit $?
  fi

  lock_acquire "$FIVEOS_HOME" || exit 7
  LOCK_HELD=1

  for stage in $FIVEOS_STAGE_ORDER; do
    CURRENT_STAGE=$stage
    stage_dispatch "$FIVEOS_HOME" "$stage"
    status=$?
    if [ "$status" -eq 0 ]; then
      continue
    fi
    if [ "$status" -eq 3 ]; then
      _print_pending
      exit 3
    fi
    log_error "Stage $stage failed with status $status."
    exit "$status"
  done

  exit 0
}

main "$@"
