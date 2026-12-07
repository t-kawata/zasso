#!/bin/bash
# Safe Fusion primitives.
#
# Only the managed .vmx paths are ever started or stopped. vmrun guest
# credentials are never used; guest operations go through SSH.
#

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi
if ! command -v run_with_timeout >/dev/null 2>&1; then
  . "$(dirname "${BASH_SOURCE[0]}")/timeout.sh"
fi

fusion_vmrun() {
  if [ -n "${FIVEOS_VMRUN:-}" ]; then
    printf '%s' "$FIVEOS_VMRUN"
    return 0
  fi
  app=${FIVEOS_FUSION_APP:-/Applications/VMware Fusion.app}
  printf '%s/Contents/Library/vmrun' "$app"
}

fusion_vmcli() {
  if [ -n "${FIVEOS_VMCLI:-}" ]; then
    printf '%s' "$FIVEOS_VMCLI"
    return 0
  fi
  app=${FIVEOS_FUSION_APP:-/Applications/VMware Fusion.app}
  printf '%s/Contents/Library/vmcli' "$app"
}

fusion_vdisk_manager() {
  app=${FIVEOS_FUSION_APP:-/Applications/VMware Fusion.app}
  printf '%s/Contents/Library/vmware-vdiskmanager' "$app"
}

# Prints running .vmx paths, one per line, without vmrun's header.
fusion_list() {
  vmrun=$(fusion_vmrun)
  output=$(run_with_timeout 60 "$vmrun" -T fusion list 2>/dev/null) || return 1
  printf '%s\n' "$output" | sed '1d' | grep -v '^[[:space:]]*$' || true
  return 0
}

fusion_running() {
  vmx=$1
  fusion_list | grep -Fx "$vmx" >/dev/null 2>&1
}

# The lab GUI is mandatory: the VMware console carries the OOBE, the audio
# routing, and every human gate. Headless is an explicit opt-out for automated
# packaging only; an unknown value falls back to the mandatory GUI mode.
FIVEOS_VM_START_MODE=${FIVEOS_VM_START_MODE:-gui}
FIVEOS_VM_GUI_TIMEOUT=${FIVEOS_VM_GUI_TIMEOUT:-60}

fusion_start() {
  vmx=$1
  if fusion_running "$vmx"; then
    return 0
  fi
  if fusion_vm_is_encrypted "$vmx"; then
    fusion_vm_password_ensure "$vmx" || return $?
  fi
  case "${FIVEOS_VM_START_MODE}" in
    headless|nogui)
      fusion_run_privileged 300 start "$vmx" nogui >/dev/null 2>&1 || return 1
      attempt=0
      while [ "$attempt" -lt 30 ]; do
        fusion_running "$vmx" && return 0
        attempt=$((attempt + 1))
        [ "${FIVEOS_NO_SLEEP:-0}" = "1" ] || sleep 1
      done
      return 1
      ;;
    *)
      fusion_vm_start_gui "$vmx" || return 1
      return 0
      ;;
  esac
}

# A state-preserving suspend followed by the graphical application is the
# recovery from an explicit headless start; a hard power-off is never used.
fusion_vm_show_console() {
  vmx=$1
  if fusion_running "$vmx"; then
    fusion_vm_password_ensure "$vmx" || return $?
    fusion_run_privileged 300 suspend "$vmx" >/dev/null 2>&1 || true
  fi
  open -a "VMware Fusion" "$vmx" >/dev/null 2>&1 || return 1
  elapsed=0
  while [ "$elapsed" -lt "$FIVEOS_VM_GUI_TIMEOUT" ]; do
    fusion_running "$vmx" && return 0
    elapsed=$((elapsed + 1))
    [ "${FIVEOS_NO_SLEEP:-0}" = "1" ] || sleep 1
  done
  return 1
}

fusion_vm_start_gui() {
  vmx=$1
  if fusion_running "$vmx"; then
    fusion_vm_show_console "$vmx"
    return $?
  fi
  if fusion_vm_is_encrypted "$vmx"; then
    fusion_vm_password_ensure "$vmx" || return $?
  fi
  fusion_run_privileged 300 start "$vmx" gui >/dev/null 2>&1
  run_status=$?
  if [ "$run_status" -ne 0 ]; then
    open -a "VMware Fusion" "$vmx" >/dev/null 2>&1 || return "$run_status"
  fi
  elapsed=0
  while [ "$elapsed" -lt "$FIVEOS_VM_GUI_TIMEOUT" ]; do
    fusion_running "$vmx" && return 0
    elapsed=$((elapsed + 1))
    [ "${FIVEOS_NO_SLEEP:-0}" = "1" ] || sleep 1
  done
  return 1
}

fusion_stop_soft() {
  local vmx=$1
  local soft_timeout=${FIVEOS_SOFT_STOP_SECONDS:-${FIVEOS_STOP_WAIT_SECONDS:-60}}
  if fusion_vm_is_encrypted "$vmx"; then
    fusion_vm_password_ensure "$vmx" || return $?
  fi
  fusion_run_privileged "$soft_timeout" stop "$vmx" soft >/dev/null 2>&1
}

# Explicit alias used by the lifecycle scripts and tests.
fusion_stop() { fusion_stop_soft "$@"; }

fusion_wait_powered_off() {
  vmx=$1
  deadline=$2
  elapsed=0
  while [ "$elapsed" -lt "$deadline" ]; do
    if ! fusion_running "$vmx"; then
      return 0
    fi
    elapsed=$((elapsed + 1))
    [ "${FIVEOS_NO_SLEEP:-0}" = "1" ] || sleep 1
  done
  return 124
}

# A state-preserving stop for a VM whose guest tools cannot shut it down.
# Encrypted VMs need the keychain password on the vmrun command line.
fusion_vm_suspend() {
  local vmx=$1
  local suspend_timeout=${FIVEOS_SUSPEND_SECONDS:-60}
  if fusion_vm_is_encrypted "$vmx"; then
    fusion_vm_password_ensure "$vmx" || return $?
  fi
  fusion_run_privileged "$suspend_timeout" suspend "$vmx" >/dev/null 2>&1 || return 1
  fusion_wait_powered_off "$vmx" "${FIVEOS_SUSPEND_WAIT_SECONDS:-60}"
}

fusion_get_ip() {
  vmx=$1
  if fusion_vm_is_encrypted "$vmx"; then
    fusion_vm_password_ensure "$vmx" || return $?
  fi
  fusion_run_privileged 300 getGuestIPAddress "$vmx" -wait 2>/dev/null
}

fusion_vm_uuid() {
  vmx=$1
  sed -n 's/^[[:space:]]*uuid\.bios[[:space:]]*=[[:space:]]*"\(.*\)".*/\1/p' "$vmx" | head -1
}

fusion_vmx_guest_os() {
  vmx=$1
  sed -n 's/^[[:space:]]*guestOS[[:space:]]*=[[:space:]]*"\(.*\)".*/\1/p' "$vmx" | head -1
}

fusion_vmx_value() {
  vmx=$1
  key=$2
  sed -n "s/^[[:space:]]*$key[[:space:]]*=[[:space:]]*\"\(.*\)\".*/\1/p" "$vmx" | head -1
}

fusion_vm_is_encrypted() {
  vmx=$1
  grep -q '^[[:space:]]*encryption\.keySafe[[:space:]]*=' "$vmx" 2>/dev/null
}

fusion_vm_mac() {
  vmx=$1
  value=$(fusion_vmx_value "$vmx" "ethernet0.generatedAddress")
  [ -n "$value" ] || value=$(fusion_vmx_value "$vmx" "ethernet0.address")
  printf '%s' "$value"
}

fusion_vm_memory_mb() { fusion_vmx_value "$1" "memsize"; }
fusion_vm_cpus() { fusion_vmx_value "$1" "numvcpus"; }

# Latest DHCP lease for a MAC on Fusion's NAT network, when readable.
fusion_lease_ip() {
  mac=$1
  leases=${FIVEOS_NAT_LEASES:-/var/db/vmware/vmnet-dhcpd-vmnet8.leases}
  [ -r "$leases" ] || return 1
  awk -v mac="$(printf '%s' "$mac" | tr 'A-F' 'a-f')" '
    /^lease / { ip=$2; gsub(/[{}]/,"",ip) }
    $1=="hardware" && $2=="ethernet" {
      candidate=tolower($3); gsub(/;/,"",candidate)
      if (candidate==mac) last=ip
    }
    END { if (last!="") print last }
  ' "$leases"
}

# All .vmx candidates in the managed and Fusion-default locations.
fusion_all_vmx() {
  if [ -n "${FIVEOS_VM_DISCOVERY_DIRS:-}" ]; then
    roots=$(printf '%s' "$FIVEOS_VM_DISCOVERY_DIRS" | tr ':' '\n')
  else
    roots=$(printf '%s\n' \
      "${FIVEOS_VM_DIR:-}" \
      "$HOME/Virtual Machines.localized" \
      "$HOME/Documents/Virtual Machines.localized" \
      "$HOME/Virtual Machines")
  fi
  printf '%s\n' "$roots" | while IFS= read -r root; do
    [ -n "$root" ] && [ -d "$root" ] || continue
    find "$root" -maxdepth 3 -name '*.vmx' -print 2>/dev/null
  done | awk '!seen[$0]++'
}

fusion_find_vm_by_guest() {
  pattern=$1
  fusion_all_vmx | while IFS= read -r vmx; do
    guest=$(fusion_vmx_guest_os "$vmx")
    case "$guest" in
      $pattern) printf '%s\n' "$vmx"; exit 0 ;;
    esac
  done
}

fusion_list_by_guest() {
  pattern=$1
  fusion_all_vmx | while IFS= read -r vmx; do
    guest=$(fusion_vmx_guest_os "$vmx")
    case "$guest" in
      $pattern) printf '%s\n' "$vmx" ;;
    esac
  done
}

fusion_list_windows_vms() { fusion_list_by_guest 'arm-windows*'; }
fusion_list_ubuntu_vms() { fusion_list_by_guest 'arm-ubuntu*'; }

fusion_find_windows_vm() {
  fusion_list_windows_vms | head -1
}

fusion_find_ubuntu_vm() {
  fusion_list_ubuntu_vms | head -1
}

# Fusion's own Windows ISO cache, plus an explicit override.
fusion_find_windows_iso() {
  if [ -n "${FIVEOS_WINDOWS_ISO:-}" ] && [ -f "$FIVEOS_WINDOWS_ISO" ]; then
    printf '%s' "$FIVEOS_WINDOWS_ISO"
    return 0
  fi
  for directory in \
    "$HOME/Virtual Machines.localized/VMWIsoImages" \
    "$HOME/Documents/Virtual Machines.localized/VMWIsoImages"; do
    [ -d "$directory" ] || continue
    found=$(find "$directory" -maxdepth 1 -iname '*windows*arm64*.iso' -print 2>/dev/null | head -1)
    if [ -n "$found" ]; then
      printf '%s' "$found"
      return 0
    fi
  done
  return 1
}

# Fusion stores the VM encryption password in the login Keychain. Accessing it
# triggers one macOS Keychain prompt; choose Always Allow to avoid a repeat.
FUSION_VM_PASSWORD=${FUSION_VM_PASSWORD:-}

# Reads the login Keychain without a terminal. The bounded wait keeps an
# unattended run from hanging behind a hidden Keychain dialog.
FIVEOS_KEYCHAIN_TIMEOUT_SECONDS=${FIVEOS_KEYCHAIN_TIMEOUT_SECONDS:-180}

fusion_keychain_service() {
  local vmx=${1:-}
  [ -n "$vmx" ] || vmx=$(fusion_find_windows_vm 2>/dev/null || true)
  printf '%s' "$vmx"
}

# Reads the encrypted VM password into a mode-0600 file. The value is never
# logged, echoed, or placed in argv. Returns 0 value, 2 denied, 3 pending, 5
# infrastructure. The service attribute is the canonical VMX path; the vendor
# label is only a fallback.
fusion_keychain_password() {
  service=$(fusion_keychain_service "${1:-}")
  security_command=${FIVEOS_KEYCHAIN_SECURITY:-security}
  command -v "$security_command" >/dev/null 2>&1 || return 5
  password_file=$(mktemp "${TMPDIR:-/tmp}/fiveos-keychain.XXXXXX") || return 5
  error_file=$(mktemp "${TMPDIR:-/tmp}/fiveos-keychain-err.XXXXXX") || { rm -f "$password_file"; return 5; }
  chmod 600 "$password_file" "$error_file" 2>/dev/null || true

  _keychain_read() {
    "$security_command" "$@" -w >"$password_file" 2>"$error_file" &
    reader_pid=$!
    waited=0
    limit=$(( FIVEOS_KEYCHAIN_TIMEOUT_SECONDS * 10 ))
    while [ "$waited" -lt "$limit" ] && kill -0 "$reader_pid" 2>/dev/null; do
      sleep 0.1
      waited=$((waited + 1))
    done
    if kill -0 "$reader_pid" 2>/dev/null; then
      kill "$reader_pid" 2>/dev/null || true
      wait "$reader_pid" 2>/dev/null || true
      return 3
    fi
    wait "$reader_pid" 2>/dev/null
    return $?
  }

  if [ -n "$service" ]; then
    _keychain_read find-generic-password -s "$service" -a "$USER"
    reader_status=$?
    if [ "$reader_status" -eq 0 ] && [ -s "$password_file" ]; then
      cat "$password_file"
      rm -f "$password_file" "$error_file"
      return 0
    fi
    if [ "$reader_status" -eq 3 ]; then rm -f "$password_file" "$error_file"; return 3; fi
    if grep -qiE 'denied|cancel|not allowed' "$error_file" 2>/dev/null; then
      rm -f "$password_file" "$error_file"
      return 2
    fi
  fi

  _keychain_read find-generic-password -l "VMware Fusion encryption" -a "$USER"
  reader_status=$?
  if [ "$reader_status" -eq 0 ] && [ -s "$password_file" ]; then
    cat "$password_file"
    rm -f "$password_file" "$error_file"
    return 0
  fi
  if [ "$reader_status" -eq 3 ]; then rm -f "$password_file" "$error_file"; return 3; fi
  if grep -qiE 'denied|cancel|not allowed' "$error_file" 2>/dev/null; then
    rm -f "$password_file" "$error_file"
    return 2
  fi
  rm -f "$password_file" "$error_file"
  # Both lookups ran and found no item. That is a human consent step, not an
  # infrastructure failure: the human supplies the password once.
  return 3
}

_fusion_keychain_state_set() {
  value=$1
  [ -n "${FIVEOS_HOME:-}" ] || return 0
  command -v state_set >/dev/null 2>&1 || return 0
  state_set "$FIVEOS_HOME" '.windows.keychain_consent' "$value" >/dev/null 2>&1 || true
}

fusion_vm_password_ensure() {
  local vmx=${1:-}
  local password status
  if [ -n "${FIVEOS_VM_PASSWORD:-}" ]; then
    FUSION_VM_PASSWORD=$FIVEOS_VM_PASSWORD
    return 0
  fi
  if [ -n "$FUSION_VM_PASSWORD" ]; then
    return 0
  fi
  password=$(fusion_keychain_password "$vmx")
  status=$?
  if [ "$status" -eq 0 ] && [ -n "$password" ]; then
    FUSION_VM_PASSWORD=$password
    _fusion_keychain_state_set granted
    return 0
  fi
  if [ "$status" -eq 2 ] || [ "$status" -eq 3 ]; then
    _fusion_keychain_state_set pending
    log_error "The Fusion VM encryption password needs consent. Approve it, then resume."
    return 3
  fi
  log_error "The Fusion VM encryption password is not accessible."
  return 5
}

# vmrun requires -vp for encrypted VMs. The password stays in this shell only.
fusion_run_privileged() {
  timeout=$1
  shift
  vmrun=$(fusion_vmrun)
  if [ -n "$FUSION_VM_PASSWORD" ]; then
    run_with_timeout "$timeout" "$vmrun" -T fusion -vp "$FUSION_VM_PASSWORD" "$@"
  else
    run_with_timeout "$timeout" "$vmrun" -T fusion "$@"
  fi
}

fusion_vm_identity() {
  vmx=$1
  printf 'path=%s\nuuid=%s\nguestOS=%s\n' \
    "$vmx" "$(fusion_vm_uuid "$vmx")" "$(fusion_vmx_guest_os "$vmx")"
}

# Mounts a Fusion DMG read-only and verifies the embedded app's code
# signature. The mount is always detached, even on failure.
fusion_verify_dmg() {
  dmg=$1
  [ -f "$dmg" ] || return 1
  mount=$(mktemp -d "${TMPDIR:-/tmp}/fiveos-dmg.XXXXXX") || return 1
  if ! hdiutil attach -nobrowse -readonly -mountpoint "$mount" "$dmg" >/dev/null 2>&1; then
    rmdir "$mount" 2>/dev/null || true
    return 1
  fi
  app=$(find "$mount" -maxdepth 2 -name "VMware Fusion.app" -type d 2>/dev/null | head -1)
  status=1
  if [ -n "$app" ] && codesign --verify --deep --strict "$app" >/dev/null 2>&1; then
    status=0
  fi
  hdiutil detach "$mount" >/dev/null 2>&1 || true
  rmdir "$mount" 2>/dev/null || true
  return "$status"
}

# Proves that Fusion's host-only network is actually present. A system
# extension/kext approval that is still pending fails here.
fusion_verify_network() {
  if [ "${FIVEOS_VMNET1_PRESENT:-}" != "" ]; then
    present=$FIVEOS_VMNET1_PRESENT
  elif ifconfig vmnet1 2>/dev/null | grep 'inet ' >/dev/null 2>&1; then
    present=1
  else
    # Fusion 26 may expose the private network as NAT on bridge101/100.
    networking_file=${FIVEOS_NETWORKING_FILE:-"/Library/Preferences/VMware Fusion/networking"}
    nat_base=$(awk '$1=="answer" && $2=="VNET_8_HOSTONLY_SUBNET" {print $3}' "$networking_file" 2>/dev/null | head -1)
    nat_host_ip=$(printf '%s\n' "$nat_base" | awk -F. '{print $1"."$2"."$3".1"}')
    present=0
    if [ -n "$nat_base" ] && [ -n "${FIVEOS_NAT_HOST_IF:-}" ]; then
      present=1
    elif [ -n "$nat_base" ]; then
      for candidate_if in $(ifconfig -a 2>/dev/null | awk '/^[a-zA-Z0-9]+:/ {sub(":","",$1); print $1}'); do
        if ifconfig "$candidate_if" 2>/dev/null | grep -q "inet $nat_host_ip "; then
          present=1
          break
        fi
      done
    fi
  fi
  if [ "$present" != "1" ]; then
    log_warn "vmnet1 is absent. Approve VMware's system software, then retry."
    return 3
  fi
  vmrun=$(fusion_vmrun)
  if ! run_with_timeout 30 "$vmrun" -T fusion list >/dev/null 2>&1; then
    log_warn "vmrun cannot query Fusion yet."
    return 3
  fi
  return 0
}
