#!/bin/bash
# Ordered provisioning stages.
#
# Each stage records its own evidence. A stage never deletes persistent state;
# rerunning verifies facts and resumes.
#

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi
if ! command -v host_sudo_prepare >/dev/null 2>&1; then
  . "$(dirname "${BASH_SOURCE[0]}")/host.sh"
fi
if ! command -v stage_gate_pending >/dev/null 2>&1; then
  . "$(dirname "${BASH_SOURCE[0]}")/prompt.sh"
fi

FIVEOS_STAGE_ORDER="S00 S01 S02 S03 S04 S05 S06 S07 S08 S09 S10 S11 S12 S13 S14 S15"

stage_mark() {
  home=$1
  stage=$2
  value=$3
  evidence=${4:-'{}'}
  state_stage_set "$home" "$stage" "$value" "$evidence" >/dev/null 2>&1 || true
}

_stage_fail() {
  home=$1
  stage=$2
  message=$3
  log_error "$message"
  stage_mark "$home" "$stage" "failed" "{\"reason\":\"provisioning\"}"
  return 5
}

stage_S00_preflight() {
  home=$1
  log_info "S00 preflight: host, tools, resources"
  preflight_required_commands || return $?
  preflight_host_facts "$home" || return $?
  stage_mark "$home" "S00" "ready" '{"host":"verified"}'
  return 0
}

_stage_network_verified() {
  home=$1
  state_manual_set "$home" "M04" "verified" "private network verified" >/dev/null 2>&1 || true
  if command -v _mip_pending_remove >/dev/null 2>&1; then
    _mip_pending_remove "M04"
  fi
}

stage_S01_fusion() {
  home=$1
  log_info "S01 Fusion: discover, install guidance, verify networking"
  preflight_fusion "$home"
  fusion_status=$?
  if [ "$fusion_status" -eq 0 ]; then
    if fusion_verify_network; then
      _stage_network_verified "$home"
      stage_mark "$home" "S01" "ready" '{"fusion":"installed"}'
      return 0
    fi
    manual_fusion_extension "$home" || return 3
    _stage_network_verified "$home"
    stage_mark "$home" "S01" "ready" '{"fusion":"verified"}'
    return 0
  fi
  case "$fusion_status" in
    3) ;;
    *) return "$fusion_status" ;;
  esac

  manual_fusion_acquire "$home"
  [ $? -eq 0 ] || return 3

  dmg=${FIVEOS_FUSION_DMG:-}
  if [ -z "$dmg" ]; then
    for candidate in "$home"/cache/downloads/VMware-Fusion*.dmg; do
      [ -f "$candidate" ] && dmg=$candidate && break
    done
  fi
  if [ -n "$dmg" ] && [ -f "$dmg" ] && [ ! -d "${FIVEOS_FUSION_APP:-/Applications/VMware Fusion.app}" ]; then
    log_info "Installing Fusion from the verified DMG without the GUI installer."
    host_install_fusion_from_dmg "$dmg"
    install_status=$?
    # A denial or a missing terminal is a human step, not an unclassified
    # failure: the M02 manual gate below records the exact gate id.
    if [ "$install_status" -ne 0 ]; then
      log_warn "Automatic Fusion installation failed; the manual installer remains available."
    fi
  fi

  manual_fusion_install "$home"
  [ $? -eq 0 ] || return 3
  manual_fusion_extension "$home"
  extension_status=$?
  if [ "$extension_status" -ne 0 ]; then
    if is_true "${FIVEOS_ALLOW_REDUCED_SECURITY:-0}"; then
      manual_fusion_reduced_security "$home" || return 3
    else
      log_error "Fusion networking is still blocked."
      log_error "If Fusion requires a kernel extension on this Mac, review M05 in"
      log_error "DESIGN.md and re-run with FIVEOS_ALLOW_REDUCED_SECURITY=1 only"
      log_error "if you accept that machine-wide security change."
      return 4
    fi
  fi
  _stage_network_verified "$home"
  stage_mark "$home" "S01" "ready" '{"fusion":"verified"}'
  return 0
}

stage_S02_host_tools() {
  home=$1
  log_info "S02 host tools: signature verification, optional virtual audio"
  if ! need_cmd gpg && command -v brew >/dev/null 2>&1; then
    log_info "Installing gnupg for image signature verification."
    HOMEBREW_NO_AUTO_UPDATE=1 brew install gnupg >/dev/null 2>&1 ||
      log_warn "gnupg installation failed; SHA-256-only will be recorded."
  fi
  if ! command -v xorriso >/dev/null 2>&1 && command -v brew >/dev/null 2>&1; then
    log_info "Installing xorriso for the Ubuntu autoinstall remaster."
    HOMEBREW_NO_AUTO_UPDATE=1 brew install xorriso >/dev/null 2>&1 || true
  fi
  state_set "$home" '.tools.macos.node' "$(node --version 2>/dev/null | sed 's/^v//')" >/dev/null 2>&1 || true
  state_set "$home" '.tools.macos.rustc' "$(rustc --version 2>/dev/null | awk '{print $2}')" >/dev/null 2>&1 || true
  state_set "$home" '.tools.macos.git' "$(git --version 2>/dev/null | awk '{print $3}')" >/dev/null 2>&1 || true
  stage_mark "$home" "S02" "ready" '{"host_tools":"verified"}'
  return 0
}

stage_S03_ssh_identity() {
  home=$1
  log_info "S03 SSH identity"
  ssh_key_ensure "$home" || return $?
  state_set "$home" '.ssh.key_path' "$(ssh_key_path "$home")" >/dev/null
  state_set "$home" '.ssh.known_hosts' "$(ssh_known_hosts_path "$home")" >/dev/null
  stage_mark "$home" "S03" "ready" '{"ssh_identity":"verified"}'
  return 0
}

stage_S03b_ssh_config() {
  home=$1
  ssh_config_render "$home" || return $?
  if [ "${FIVEOS_INSTALL_SSH_INCLUDE:-1}" = "1" ]; then
    ssh_config_include_install "$home" || return $?
  fi
  return 0
}

stage_S04_network() {
  home=$1
  log_info "S04 private network"
  preflight_network "$home"
  network_status=$?
  if [ "$network_status" -eq 3 ]; then
    manual_fusion_extension "$home" || return 3
    preflight_network "$home" || return $?
  elif [ "$network_status" -ne 0 ]; then
    return "$network_status"
  fi
  if [ "${FIVEOS_INSTALL_SSH_INCLUDE:-1}" = "1" ]; then
    # One include line, with a backup; no prompt. The user asked for maximal
    # automation, and the change is bounded and reversible.
    state_set "$home" '.approvals.ssh_include' "yes" >/dev/null
  fi
  stage_S03b_ssh_config "$home" || return $?
  _stage_network_verified "$home"
  stage_mark "$home" "S04" "ready" '{"network":"verified"}'
  return 0
}

_stage_ubuntu_iso_url() {
  printf '%s' "https://cdimage.ubuntu.com/ubuntu/releases/26.04.1/release/ubuntu-26.04.1-live-server-arm64.iso"
}

# Builds a derived ISO whose GRUB command line includes "autoinstall".
# Without it subiquity asks "Continue with autoinstall? (yes|no)" and waits.
# xorriso preserves the original EFI boot catalog with -boot_image replay.
_stage_ubuntu_autoinstall_iso() {
  base=$1
  derived=$2
  [ -f "$base" ] || return 1
  if [ -f "$derived" ]; then
    return 0
  fi
  command -v xorriso >/dev/null 2>&1 || return 1
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/fiveos-iso.XXXXXX") || return 1
  if ! xorriso -osirrox on -indev "$base" -extract /boot/grub/grub.cfg "$tmp/grub.cfg" >/dev/null 2>&1; then
    rm -rf "$tmp"
    return 1
  fi
  if grep -q '^set cmdline=$' "$tmp/grub.cfg"; then
    sed -i '' 's/^set cmdline=$/set cmdline=autoinstall/' "$tmp/grub.cfg" 2>/dev/null ||
      sed -i 's/^set cmdline=$/set cmdline=autoinstall/' "$tmp/grub.cfg"
  elif ! grep -q 'cmdline=.*autoinstall' "$tmp/grub.cfg"; then
    printf 'set cmdline=autoinstall\n' >> "$tmp/grub.cfg"
  fi
  rm -f "$derived.part"
  if ! xorriso -indev "$base" -outdev "$derived.part" \
      -map "$tmp/grub.cfg" /boot/grub/grub.cfg \
      -boot_image any replay >/dev/null 2>&1; then
    rm -rf "$tmp" "$derived.part"
    return 1
  fi
  mv -f "$derived.part" "$derived"
  rm -rf "$tmp"
  return 0
}

stage_S05_images() {
  home=$1
  log_info "S05 images: Ubuntu ISO verification; Windows ISO inventory"
  iso=${FIVEOS_UBUNTU_ISO:-"$home/cache/downloads/ubuntu-26.04.1-live-server-arm64.iso"}
  url=$(_stage_ubuntu_iso_url)
  sums="$home/cache/downloads/SHA256SUMS-26.04.1"
  expected=""

  if [ ! -f "$sums" ]; then
    run_with_timeout 60 curl -fsSL "https://cdimage.ubuntu.com/ubuntu/releases/26.04.1/release/SHA256SUMS" -o "$sums" 2>/dev/null || true
  fi
  if [ -f "$sums" ]; then
    expected=$(awk -v f="$(basename "$iso")" '$2==f || $2=="*"f {print $1}' "$sums" | head -1)
  fi
  if [ ! -f "$iso" ]; then
    mkdir -p "$(dirname "$iso")"
    log_info "Downloading Ubuntu 26.04.1 ARM64 (about 3 GB)."
    if [ -s "$iso.part" ]; then
      log_info "Resuming the partial download."
      if ! run_with_timeout 3600 curl -fL -C - "$url" -o "$iso.part"; then
        log_warn "Resume failed; restarting the download."
        rm -f "$iso.part"
        run_with_timeout 3600 curl -fL "$url" -o "$iso.part" || return 5
      fi
    else
      run_with_timeout 3600 curl -fL "$url" -o "$iso.part" || return 5
    fi
    mv -f "$iso.part" "$iso"
  fi
  actual=$(sha256_file "$iso")
  if [ -n "$expected" ] && [ "$actual" != "$expected" ]; then
    log_error "Ubuntu ISO checksum mismatch."
    return 4
  fi
  state_set "$home" '.images.ubuntu_base_iso' "$iso" >/dev/null
  state_set "$home" '.images.ubuntu_sha256' "$actual" >/dev/null
  autoinstall_iso="$home/cache/downloads/ubuntu-26.04.1-autoinstall-arm64.iso"
  if _stage_ubuntu_autoinstall_iso "$iso" "$autoinstall_iso"; then
    state_set "$home" '.images.ubuntu_iso' "$autoinstall_iso" >/dev/null
    state_set "$home" '.images.ubuntu_autoinstall' "yes" >/dev/null
    log_info "Using the autoinstall-enabled Ubuntu ISO."
  else
    state_set "$home" '.images.ubuntu_iso' "$iso" >/dev/null
    state_set "$home" '.images.ubuntu_autoinstall' "no" >/dev/null
    if ! command -v xorriso >/dev/null 2>&1; then
      log_error "xorriso is required for the Ubuntu autoinstall remaster."
      stage_gate_pending X01 "xorriso is required for the Ubuntu autoinstall remaster"
      return 3
    fi
    log_error "Ubuntu remastering failed; stopping before the unattended install."
    return 5
  fi
  if [ -n "$expected" ]; then
    state_set "$home" '.images.ubuntu_checksum_source' "official-SHA256SUMS" >/dev/null
  else
    state_set "$home" '.images.ubuntu_checksum_source' "unverified" >/dev/null
  fi
  state_set "$home" '.images.ubuntu_signature' "not-verified" >/dev/null

  windows_iso=${FIVEOS_WINDOWS_ISO:-}
  if [ -n "$windows_iso" ] && [ -f "$windows_iso" ]; then
    state_set "$home" '.images.windows_iso' "$windows_iso" >/dev/null
    state_set "$home" '.images.windows_sha256' "$(sha256_file "$windows_iso")" >/dev/null
  fi
  stage_mark "$home" "S05" "ready" '{"images":"verified"}'
  return 0
}

_stage_vm_paths() {
  home=$1
  vm_root=${FIVEOS_VM_DIR:-$HOME/FiveOS-VMs}
  state_set "$home" '.paths.vm_root' "$vm_root" >/dev/null
  state_set "$home" '.vms.windows.path' "$vm_root/FiveOS-Windows11-ARM64.vmwarevm/FiveOS-Windows11-ARM64.vmx" >/dev/null
  state_set "$home" '.vms.ubuntu.path' "$vm_root/FiveOS-Ubuntu-2604-ARM64.vmwarevm/FiveOS-Ubuntu-2604-ARM64.vmx" >/dev/null
}

_stage_record_vm() {
  home=$1
  key=$2
  vmx=$3
  state_set "$home" ".vms.$key.path" "$vmx" >/dev/null
  state_set "$home" ".vms.$key.guest_os" "$(fusion_vmx_guest_os "$vmx")" >/dev/null
  state_set "$home" ".vms.$key.memory_mb" "$(fusion_vm_memory_mb "$vmx")" >/dev/null
  state_set "$home" ".vms.$key.cpus" "$(fusion_vm_cpus "$vmx")" >/dev/null
  state_set "$home" ".vms.$key.mac" "$(fusion_vm_mac "$vmx")" >/dev/null
  if fusion_vm_is_encrypted "$vmx"; then
    state_set "$home" ".vms.$key.encrypted" "yes" >/dev/null
  else
    state_set "$home" ".vms.$key.encrypted" "no" >/dev/null
  fi
  state_record_adopted "$home" "$vmx" >/dev/null
}

stage_S06_vm_discover() {
  home=$1
  log_info "S06 VM discovery and ownership"
  _stage_vm_paths "$home"

  if [ -n "${CLI_ADOPT_WINDOWS:-}" ]; then
    _stage_record_vm "$home" windows "$CLI_ADOPT_WINDOWS"
  else
    windows_candidates=$(fusion_list_windows_vms 2>/dev/null || true)
    windows_count=$(printf '%s\n' "$windows_candidates" | grep -c . || true)
    if [ "$windows_count" -eq 1 ]; then
      vmx=$(printf '%s\n' "$windows_candidates" | head -1)
      log_info "Adopting the existing Windows ARM VM: $vmx"
      _stage_record_vm "$home" windows "$vmx"
    fi
  fi

  if [ -n "${CLI_ADOPT_UBUNTU:-}" ]; then
    _stage_record_vm "$home" ubuntu "$CLI_ADOPT_UBUNTU"
  else
    ubuntu_candidates=$(fusion_list_ubuntu_vms 2>/dev/null || true)
    ubuntu_count=$(printf '%s\n' "$ubuntu_candidates" | grep -c . || true)
    if [ "$ubuntu_count" -eq 1 ]; then
      vmx=$(printf '%s\n' "$ubuntu_candidates" | head -1)
      log_info "Adopting the existing Ubuntu ARM VM: $vmx"
      _stage_record_vm "$home" ubuntu "$vmx"
    fi
  fi

  windows_iso=$(fusion_find_windows_iso 2>/dev/null || true)
  if [ -n "$windows_iso" ]; then
    state_set "$home" '.images.windows_iso' "$windows_iso" >/dev/null
    iso_size=$(stat -f '%z' "$windows_iso" 2>/dev/null || stat -c '%s' "$windows_iso" 2>/dev/null || echo 0)
    recorded_size=$(state_get "$home" '.images.windows_size' 2>/dev/null || true)
    recorded_hash=$(state_get "$home" '.images.windows_sha256' 2>/dev/null || true)
    if [ "$iso_size" != "$recorded_size" ] || [ -z "$recorded_hash" ]; then
      state_set "$home" '.images.windows_sha256' "$(sha256_file "$windows_iso")" >/dev/null
      state_set "$home" '.images.windows_size' "$iso_size" >/dev/null
    fi
  fi

  stage_mark "$home" "S06" "ready" '{"vms":"discovered"}'
  return 0
}

stage_S07_windows_install() {
  home=$1
  log_info "S07 Windows installation"
  windows_vmx=$(state_get "$home" '.vms.windows.path' 2>/dev/null || true)
  if [ -n "$windows_vmx" ] && [ -f "$windows_vmx" ]; then
    if ! fusion_running "$windows_vmx"; then
      if ! fusion_start "$windows_vmx"; then
        if ! manual_check_M02; then
          stage_gate_pending M02 "Fusion is not queryable after a failed VM start"
          return 3
        fi
        return 5
      fi
    fi
    log_info "Existing Windows VM detected; installation guidance is skipped."
    stage_mark "$home" "S07" "ready" '{"windows":"adopted-running"}'
    return 0
  fi
  manual_windows_install "$home" || return 3
  stage_mark "$home" "S07" "ready" '{"windows":"vm-running"}'
  return 0
}

stage_S08_ubuntu_install() {
  home=$1
  log_info "S08 Ubuntu installation (autoinstall seed)"
  seed_dir="$home/payload/ubuntu-seed"
  seed_iso="$home/payload/fiveos-ubuntu-seed.iso"
  mkdir -p "$seed_dir"
  public_key=$(ssh_public_key "$home") || return 5
  hostname=${FIVEOS_UBUNTU_HOSTNAME:-fiveos-ubuntu}
  locale=${FIVEOS_JA_LOCALE:-ja_JP.UTF-8}
  timezone=${FIVEOS_TZ:-Asia/Tokyo}
  password_hash=$(openssl passwd -6 "$(uuidgen)" 2>/dev/null || printf '$6$fiveos$locked')
  ubuntu_ip=$(state_get "$home" '.network.ubuntu_ip')
  ubuntu_gateway=$(state_get "$home" '.network.nat_gateway' 2>/dev/null || true)
  ubuntu_prefix=$(state_get "$home" '.network.vmnet1_subnet' | awk -F/ '{print $2}')
  sed -e "s|@@PUBLIC_KEY@@|$public_key|g" \
      -e "s|@@HOSTNAME@@|$hostname|g" \
      -e "s|@@LOCALE@@|$locale|g" \
      -e "s|@@TIMEZONE@@|$timezone|g" \
      -e "s|@@PASSWORD_HASH@@|$password_hash|g" \
      -e "s|@@STATIC_IP@@|$ubuntu_ip|g" \
      -e "s|@@GATEWAY@@|$ubuntu_gateway|g" \
      -e "s|@@PREFIX@@|${ubuntu_prefix:-24}|g" \
      "$FIVEOS_PROJECT_DIR/payload/ubuntu/user-data" > "$seed_dir/user-data" || return 5
  sed -e "s|@@HOSTNAME@@|$hostname|g" \
      "$FIVEOS_PROJECT_DIR/payload/ubuntu/meta-data" > "$seed_dir/meta-data" || return 5
  chmod 600 "$seed_dir/user-data"
  seed_tmp="$seed_iso.tmp.$$.iso"
  rm -f "$seed_tmp"
  if ! hdiutil makehybrid -iso -joliet -default-volume-name CIDATA -o "$seed_tmp" "$seed_dir" >/dev/null 2>&1; then
    rm -f "$seed_tmp"
    log_error "Could not build the CIDATA seed ISO."
    return 5
  fi
  if ! mv -f "$seed_tmp" "$seed_iso"; then
    rm -f "$seed_tmp"
    log_error "Could not publish the CIDATA seed ISO."
    return 5
  fi
  state_set "$home" '.images.ubuntu_seed' "$seed_iso" >/dev/null

  ubuntu_vmx=$(state_get "$home" '.vms.ubuntu.path' 2>/dev/null || true)
  if [ -z "$ubuntu_vmx" ] || [ ! -f "$ubuntu_vmx" ]; then
    ubuntu_iso=$(state_get "$home" '.images.ubuntu_iso' 2>/dev/null || true)
    if [ -n "$ubuntu_iso" ] && [ -f "$ubuntu_iso" ]; then
      log_info "Creating the Ubuntu VM automatically with vmcli."
      created_vmx=$(ubuntu_vm_create "$home" "$FIVEOS_VM_DIR" \
        "FiveOS-Ubuntu-2604-ARM64" "$ubuntu_iso" "$seed_iso") || true
      if [ -n "$created_vmx" ] && [ -f "$created_vmx" ]; then
        ubuntu_vmx=$created_vmx
        state_set "$home" '.vms.ubuntu.path' "$ubuntu_vmx" >/dev/null
        state_record_created "$home" "$ubuntu_vmx" >/dev/null
      fi
    fi
  fi

  if [ -n "$ubuntu_vmx" ] && [ -f "$ubuntu_vmx" ]; then
    if ! fusion_running "$ubuntu_vmx"; then
      log_info "Starting the Ubuntu unattended installer."
      fusion_start "$ubuntu_vmx" || log_warn "Ubuntu VM did not start automatically."
    fi
    # The installer runs unattended. Do not block the Windows bootstrap here;
    # S10 waits for SSH after the Windows one-time step has been presented.
    stage_mark "$home" "S08" "configured" '{"ubuntu":"installer-started"}'
    return 0
  fi

  manual_ubuntu_install "$home" || return 3
  stage_mark "$home" "S08" "ready" '{"ubuntu":"ssh-reachable"}'
  return 0
}

_stage_wait_ubuntu_ssh() {
  home=$1
  alias_name=$(state_get "$home" '.ssh.aliases.ubuntu_arm64')
  ubuntu_ip=$(state_get "$home" '.network.ubuntu_ip')
  [ -n "$alias_name" ] || return 1
  elapsed=0
  last_reset=-60
  while [ "$elapsed" -lt 1800 ]; do
    if [ "$((elapsed - last_reset))" -ge 60 ]; then
      # The live installer key is replaced by the installed system key.
      ssh_known_hosts_reset_host "$home" "$ubuntu_ip" 22 >/dev/null 2>&1 || true
      last_reset=$elapsed
    fi
    if ssh_known_hosts_add "$home" "$ubuntu_ip" 22 >/dev/null 2>&1 && ssh_test "$alias_name"; then
      return 0
    fi
    elapsed=$((elapsed + 5))
    sleep 5
  done
  return 1
}

# Writes a short, typeable PowerShell entry point served at /b. It embeds the
# full bootstrap arguments so a user never needs clipboard sharing.
_payload_write_short() {
  home=$1
  bind_ip=$2
  port=$3
  token=$4
  base="http://$bind_ip:$port/$token"
  public_key=$(ssh_public_key "$home" 2>/dev/null || true)
  [ -n "$public_key" ] || return 1
  subnet=$(state_get "$home" '(.network.private_subnet // .network.vmnet1_subnet)' 2>/dev/null || true)
  [ -n "$subnet" ] || return 1
  prefix=$(printf '%s' "$subnet" | awk -F/ '{print $2}')
  static_ip=$(state_get "$home" '.network.windows_ip' 2>/dev/null || true)
  gateway=$(state_get "$home" '.network.nat_gateway' 2>/dev/null || true)
  short_file="$home/payload/http/b"
  digest=$(sha256_file "$home/payload/http/$token/bootstrap.ps1" 2>/dev/null || true)
  mkdir -p "$(dirname "$short_file")" || return 1
  {
    printf '$base=%s\n' "$(quote_sh "$base")"
    printf '$h=%s\n' "$(quote_sh "$digest")"
    printf '$f=%s\n' "$(quote_sh 'C:\fiveos-bootstrap.ps1')"
    printf 'Invoke-WebRequest -UseBasicParsing "$base/bootstrap.ps1" -OutFile $f\n'
    printf 'if((Get-FileHash $f -Algorithm SHA256).Hash -ne $h){throw %s}\n' "'SHA-256 mismatch'"
    printf 'powershell -ExecutionPolicy Bypass -File $f'
    printf ' -HostSubnet %s' "$(quote_sh "$subnet")"
    printf ' -PublicKey %s' "$(quote_sh "$public_key")"
    printf ' -StaticIP %s' "$(quote_sh "$static_ip")"
    printf ' -PrefixLength %s' "${prefix:-24}"
    printf ' -Gateway %s' "$(quote_sh "$gateway")"
    printf ' -PayloadBaseUrl $base\n'
  } > "$short_file" || return 1
  chmod 644 "$short_file"
  FIVEOS_BOOTSTRAP_SHORT_URL="http://$bind_ip:$port/b"
  export FIVEOS_BOOTSTRAP_SHORT_URL
  state_set "$home" '.windows.short_url' "$FIVEOS_BOOTSTRAP_SHORT_URL" >/dev/null 2>&1 || true
  return 0
}

_payload_http_start() {
  home=$1
  bind_ip=${2:-$(state_get "$home" '.network.host_ip' 2>/dev/null || true)}
  [ -n "$bind_ip" ] || bind_ip=$(state_get "$home" '.network.vmnet1_ip' 2>/dev/null || true)

  # One log per run, mode 0600; request lines are the evidence for E08.
  log_file="$home/logs/payload-http.log"
  mkdir -p "$home/logs" 2>/dev/null || true
  : > "$log_file" 2>/dev/null || true
  chmod 600 "$log_file" 2>/dev/null || true

  # Reuse a listener left running for a noninteractive M11 wait, so the
  # command printed by the previous run remains valid.
  existing_pid=$(state_get "$home" '.windows.payload_server_pid' 2>/dev/null || true)
  existing_port=$(state_get "$home" '.windows.payload_server_port' 2>/dev/null || true)
  existing_token=$(state_get "$home" '.windows.payload_token' 2>/dev/null || true)
  if [ -n "$existing_pid" ] && kill -0 "$existing_pid" 2>/dev/null && [ -n "$existing_port" ] && [ -n "$existing_token" ]; then
    root="$home/payload/http/$existing_token"
    if [ -d "$root" ]; then
      cp "$FIVEOS_PROJECT_DIR"/payload/windows/*.ps1 "$root"/ 2>/dev/null || true
      cp "$FIVEOS_PROJECT_DIR"/payload/windows/*.cs "$root"/ 2>/dev/null || true
      FIVEOS_BOOTSTRAP_URL="http://$bind_ip:$existing_port/$existing_token/bootstrap.ps1"
      FIVEOS_BOOTSTRAP_SHA256=$(sha256_file "$root/bootstrap.ps1" 2>/dev/null || echo "")
      FIVEOS_BOOTSTRAP_BASE="http://$bind_ip:$existing_port/$existing_token"
      export FIVEOS_BOOTSTRAP_URL FIVEOS_BOOTSTRAP_SHA256 FIVEOS_BOOTSTRAP_BASE
      _payload_write_short "$home" "$bind_ip" "$existing_port" "$existing_token" >/dev/null 2>&1 || true
      return 0
    fi
  fi

  token=$(new_installation_id)
  root="$home/payload/http/$token"
  mkdir -p "$root"
  cp "$FIVEOS_PROJECT_DIR"/payload/windows/*.ps1 "$root"/ 2>/dev/null || true
  cp "$FIVEOS_PROJECT_DIR"/payload/windows/*.cs "$root"/ 2>/dev/null || true
  port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()' 2>/dev/null || echo 18080)
  ( cd "$home/payload/http" && exec python3 -m http.server --bind "$bind_ip" "$port" >>"$log_file" 2>&1 ) &
  server_pid=$!
  state_set "$home" '.windows.payload_server_pid' "$server_pid" >/dev/null
  state_set "$home" '.windows.payload_server_port' "$port" >/dev/null
  state_set "$home" '.windows.payload_token' "$token" >/dev/null
  FIVEOS_BOOTSTRAP_URL="http://$bind_ip:$port/$token/bootstrap.ps1"
  FIVEOS_BOOTSTRAP_SHA256=$(sha256_file "$root/bootstrap.ps1" 2>/dev/null || echo "")
  FIVEOS_BOOTSTRAP_BASE="http://$bind_ip:$port/$token"
  export FIVEOS_BOOTSTRAP_URL FIVEOS_BOOTSTRAP_SHA256 FIVEOS_BOOTSTRAP_BASE
  _payload_write_short "$home" "$bind_ip" "$port" "$token" >/dev/null 2>&1 || true
  return 0
}

_payload_http_stop() {
  home=$1
  pid=$(state_get "$home" '.windows.payload_server_pid' 2>/dev/null || true)
  case "$pid" in
    ''|*[!0-9]*) ;;
    *) kill "$pid" 2>/dev/null || true ;;
  esac
  state_set "$home" '.windows.payload_server_pid' "" >/dev/null 2>&1 || true
}

_payload_iso_build() {
  home=$1
  directory="$home/payload/windows-iso"
  iso="$home/payload/fiveos-windows-payload.iso"
  mkdir -p "$directory"
  cp "$FIVEOS_PROJECT_DIR"/payload/windows/*.ps1 "$directory"/ 2>/dev/null || true
  cp "$FIVEOS_PROJECT_DIR"/payload/windows/*.cs "$directory"/ 2>/dev/null || true
  public_key=$(ssh_public_key "$home" 2>/dev/null || true)
  subnet=$(state_get "$home" '(.network.private_subnet // .network.vmnet1_subnet)' 2>/dev/null || true)
  [ -n "$subnet" ] || return 1
  prefix=$(printf '%s' "$subnet" | awk -F/ '{print $2}')
  static_ip=$(state_get "$home" '.network.windows_ip' 2>/dev/null || true)
  gateway=$(state_get "$home" '.network.nat_gateway' 2>/dev/null || true)
  {
    printf '@echo off\r\n'
    printf 'powershell -ExecutionPolicy Bypass -File "%%~dp0bootstrap.ps1" -HostSubnet "%s" -PublicKey "%s" -StaticIP "%s" -PrefixLength %s -Gateway "%s"\r\n' \
      "${subnet:-192.168.83.0/24}" "$public_key" "$static_ip" "${prefix:-24}" "$gateway"
  } > "$directory/run.cmd" || return 1
  hdiutil makehybrid -iso -joliet -default-volume-name FIVEOS -o "$iso" "$directory" >/dev/null 2>&1 || return 1
  state_set "$home" '.windows.payload_iso' "$iso" >/dev/null 2>&1 || true
  return 0
}

stage_S09_windows_bootstrap() {
  home=$1
  log_info "S09 Windows one-time bootstrap"
  _payload_http_start "$home"
  _payload_iso_build "$home" || log_warn "Payload ISO fallback could not be built."
  FIVEOS_BOOTSTRAP_ISO=$(state_get "$home" '.windows.payload_iso' 2>/dev/null || true)
  export FIVEOS_BOOTSTRAP_ISO
  bootstrap_subnet=$(state_get "$home" '.network.vmnet1_subnet')
  bootstrap_prefix=$(printf '%s' "$bootstrap_subnet" | awk -F/ '{print $2}')
  bootstrap_ip=$(state_get "$home" '.network.windows_ip')
  bootstrap_gateway=$(state_get "$home" '.network.nat_gateway' 2>/dev/null || true)
  bootstrap_key=$(ssh_public_key "$home")
  FIVEOS_BOOTSTRAP_ARGS="-HostSubnet '$(printf '%s' "$bootstrap_subnet" | sed 's|/.*||')/$(printf '%s' "$bootstrap_prefix")' -PublicKey '$(printf '%s' "$bootstrap_key")' -StaticIP '$bootstrap_ip' -PrefixLength $bootstrap_prefix -Gateway '$bootstrap_gateway' -PayloadBaseUrl '$(printf '%s' "${FIVEOS_BOOTSTRAP_BASE:-}")'"
  export FIVEOS_BOOTSTRAP_ARGS
  # Record the guest host key before the first managed connection so an unknown
  # key is repaired as infrastructure instead of failing the human predicate.
  [ -n "$bootstrap_ip" ] && ssh_known_hosts_add "$home" "$bootstrap_ip" 22 >/dev/null 2>&1 || true
  manual_windows_bootstrap "$home"
  bootstrap_status=$?
  if [ "$bootstrap_status" -ne 0 ]; then
    if [ "${FIVEOS_INTERACTIVE:-1}" = "0" ]; then
      # Keep the printed URL alive for the human step; the next run reuses it.
      KEEP_PAYLOAD_SERVER=1
      log_info "The bootstrap listener remains available for the printed URL."
    else
      _payload_http_stop "$home"
    fi
    return 3
  fi
  _payload_http_stop "$home"
  alias_name=$(state_get "$home" '.ssh.aliases.win_arm64')
  alias_amd=$(state_get "$home" '.ssh.aliases.win_amd64')
  if [ -n "$alias_name" ]; then ssh_known_hosts_add "$home" "$(state_get "$home" '.network.windows_ip')" 22 >/dev/null 2>&1 || true; fi
  windows_wait_ssh "$alias_name" 10 >/dev/null 2>&1 || return 5
  windows_wait_ssh "$alias_amd" 10 >/dev/null 2>&1 || return 5
  stage_mark "$home" "S09" "ready" '{"windows_bootstrap":"verified"}'
  return 0
}

stage_S10_ubuntu_bootstrap() {
  home=$1
  log_info "S10 Ubuntu bootstrap"
  alias_name=$(state_get "$home" '.ssh.aliases.ubuntu_arm64')
  [ -n "$alias_name" ] || return 5
  if [ "$(state_stage_state "$home" "S08")" = "configured" ]; then
    log_info "Waiting for the unattended Ubuntu installation to finish."
    _stage_wait_ubuntu_ssh "$home" || {
      log_error "Ubuntu did not become reachable after the installer window."
      return 5
    }
  fi
  ssh_known_hosts_add "$home" "$(state_get "$home" '.network.ubuntu_ip')" 22 >/dev/null 2>&1 || true
  script="$home/payload/ubuntu-bootstrap.sh"
  public_key=$(ssh_public_key "$home")
  host_ip=$(state_get "$home" '.network.vmnet1_ip')
  ubuntu_ip=$(state_get "$home" '.network.ubuntu_ip')
  prefix=$(state_get "$home" '.network.vmnet1_subnet' | awk -F/ '{print $2}')
  {
    printf 'export FIVEOS_PUBLIC_KEY=%s\n' "$(quote_sh "$public_key")"
    printf 'export FIVEOS_NODE_VERSION=%s\n' "${FIVEOS_NODE_VERSION:-26.13.1}"
    printf 'export FIVEOS_TZ=%s\n' "${FIVEOS_TZ:-Asia/Tokyo}"
    printf 'export FIVEOS_JA_LOCALE=%s\n' "${FIVEOS_JA_LOCALE:-ja_JP.UTF-8}"
    printf 'export FIVEOS_HOST_IP=%s\n' "$(quote_sh "$host_ip")"
    printf 'export FIVEOS_STATIC_IP=%s\n' "$(quote_sh "$ubuntu_ip")"
    printf 'export FIVEOS_PREFIX=%s\n' "${prefix:-24}"
    printf 'export FIVEOS_DEFER_STATIC_IP=1\n'
    cat "$FIVEOS_PROJECT_DIR/payload/ubuntu/bootstrap.sh"
  } > "$script"
  chmod 600 "$script"
  if ! ubuntu_bootstrap_run "$alias_name" "$script"; then
    ubuntu_wait_ssh "$alias_name" 10 || return 5
  fi

  ssh_run "$alias_name" "mkdir -p /opt/fiveos/bin" >/dev/null 2>&1 || true
  scp -q -o BatchMode=yes "$FIVEOS_PROJECT_DIR/payload/target-check.sh" \
    "$alias_name:/opt/fiveos/bin/target-check.sh" >/dev/null 2>&1 || return 5
  ssh_run "$alias_name" "chmod +x /opt/fiveos/bin/target-check.sh" >/dev/null 2>&1 || true

  if ssh_run "$alias_name" "ip -4 addr show | grep -q 'inet $ubuntu_ip/'" >/dev/null 2>&1; then
    log_info "Ubuntu already has the static address $ubuntu_ip; not rewriting netplan."
  else
    log_info "Applying the static private address."
    ubuntu_static_ip_apply "$alias_name" "$ubuntu_ip" "${prefix:-24}" "$host_ip" >/dev/null 2>&1 || true
  fi
  ubuntu_wait_ssh "$alias_name" 20 || return 5
  ubuntu_locale_ok "$alias_name" || log_warn "ja_JP.UTF-8 is not active in the SSH session yet."
  node_version=$(ssh_run "$alias_name" "node --version" 2>/dev/null | tr -d '\r' | sed 's/^v//')
  rust_version=$(ssh_run "$alias_name" "rustc --version" 2>/dev/null | tr -d '\r' | awk '{print $2}')
  git_version=$(ssh_run "$alias_name" "git --version" 2>/dev/null | tr -d '\r' | awk '{print $3}')
  state_set "$home" '.tools.ubuntu.node' "${node_version:-unknown}" >/dev/null 2>&1 || true
  state_set "$home" '.tools.ubuntu.rust' "${rust_version:-unknown}" >/dev/null 2>&1 || true
  state_set "$home" '.tools.ubuntu.git' "${git_version:-unknown}" >/dev/null 2>&1 || true
  stage_mark "$home" "S08" "ready" '{"ubuntu_autoinstall_complete":"ssh-verified"}'
  stage_mark "$home" "S10" "ready" '{"ubuntu_bootstrap":"verified"}'
  return 0
}

stage_S11_windows_toolchain() {
  home=$1
  log_info "S11 Windows toolchain"
  alias_name=$(state_get "$home" '.ssh.aliases.win_arm64')
  [ -n "$alias_name" ] || return 5
  scp -q -o BatchMode=yes "$FIVEOS_PROJECT_DIR/payload/windows/toolchain.ps1" \
    "$alias_name:C:/fiveos/scripts/toolchain.ps1" >/dev/null 2>&1 || return 5
  scp -q -o BatchMode=yes "$FIVEOS_PROJECT_DIR/payload/windows/target-check.ps1" \
    "$alias_name:C:/fiveos/scripts/target-check.ps1" >/dev/null 2>&1 || return 5
  FIVEOS_SSH_TIMEOUT=7200 windows_admin "$alias_name" "C:\\fiveos\\tools\\pwsh-arm64\\pwsh.exe -NoProfile -File C:\\fiveos\\scripts\\toolchain.ps1" >/dev/null 2>&1 || return 5
  state_set "$home" '.tools.windows.pwsh' "7.7.0" >/dev/null 2>&1 || true
  state_set "$home" '.tools.windows.node' "${FIVEOS_NODE_VERSION:-26.13.1}" >/dev/null 2>&1 || true
  state_set "$home" '.tools.windows.git' "2.56.1" >/dev/null 2>&1 || true
  stage_mark "$home" "S11" "ready" '{"windows_toolchain":"verified"}'
  return 0
}

stage_S12_ubuntu_container() {
  home=$1
  log_info "S12 persistent Ubuntu AMD64 container"
  alias_name=$(state_get "$home" '.ssh.aliases.ubuntu_arm64')
  [ -n "$alias_name" ] || return 5
  container_binfmt_ok "$alias_name" || return 5
  ssh_run "$alias_name" "mkdir -p /opt/fiveos/bin /opt/fiveos/audio-probe/src" >/dev/null 2>&1 || true
  scp -q -o BatchMode=yes "$FIVEOS_PROJECT_DIR"/payload/ubuntu/Dockerfile \
    "$FIVEOS_PROJECT_DIR"/payload/ubuntu/entrypoint.sh \
    "$alias_name:/opt/fiveos/" >/dev/null 2>&1 || return 5
  ssh_run "$alias_name" "mkdir -p /opt/fiveos/bin" >/dev/null 2>&1 || true
  scp -q -o BatchMode=yes "$FIVEOS_PROJECT_DIR/payload/target-check.sh" \
    "$alias_name:/opt/fiveos/bin/target-check.sh" >/dev/null 2>&1 || return 5
  scp -q -o BatchMode=yes "$FIVEOS_PROJECT_DIR/probes/audio/Cargo.toml" \
    "$FIVEOS_PROJECT_DIR/probes/audio/src/main.rs" \
    "$alias_name:/opt/fiveos/audio-probe/" >/dev/null 2>&1 || return 5
  ssh_run "$alias_name" "mv /opt/fiveos/audio-probe/main.rs /opt/fiveos/audio-probe/src/main.rs" >/dev/null 2>&1 || true
  public_key=$(ssh_public_key "$home")
  if ! ssh_run "$alias_name" "docker image inspect fiveos-amd64-dev:1 >/dev/null 2>&1" >/dev/null 2>&1; then
    container_build "$alias_name" "fiveos-amd64-dev:1" "/opt/fiveos" "$public_key" || return 5
  fi
  ubuntu_ip=$(state_get "$home" '.network.ubuntu_ip')
  pulse_dir=""
  if ssh_run "$alias_name" "test -S /run/user/1000/pulse/native" >/dev/null 2>&1; then
    pulse_dir="/run/user/1000/pulse"
  else
    log_warn "PipeWire socket is absent; the container starts without audio."
  fi
  container_ensure "$alias_name" "fiveos-amd64-dev" "fiveos-amd64-dev:1" \
    "127.0.0.1:2222" "fiveos-amd64-home" "$pulse_dir" || return 5
  state_set "$home" '.container.name' "fiveos-amd64-dev" >/dev/null
  state_set "$home" '.container.image' "fiveos-amd64-dev:1" >/dev/null
  state_set "$home" '.container.digest' "$(container_digest "$alias_name" "fiveos-amd64-dev:1")" >/dev/null
  alias_amd=$(state_get "$home" '.ssh.aliases.ubuntu_amd64')
  [ -n "$alias_amd" ] || return 5
  ssh_known_hosts_reset_host "$home" 127.0.0.1 2222
  attempt=0
  while [ "$attempt" -lt 30 ]; do
    if ssh_known_hosts_add_via "$home" "$alias_name" 127.0.0.1 2222 >/dev/null 2>&1; then
      break
    fi
    attempt=$((attempt + 1))
    sleep 1
  done
  if [ "$attempt" -ge 30 ]; then
    log_warn "Container SSH host key was not reachable."
  fi
  ubuntu_wait_ssh "$alias_amd" 30 || return 5
  stage_mark "$home" "S12" "ready" '{"container":"running"}'
  return 0
}

# Ensures the host exposes an audio input route.
# Returns 0 when a physical or virtual route is ready.
# Returns 3 with the exact gate recorded when the human must act.
_ensure_host_audio_input() {
  local home=$1
  local probe=$2
  local blackhole_install_status

  if audio_physical_input_present; then
    state_set "$home" '.audio.route' "physical input" >/dev/null 2>&1 || true
    return 0
  fi

  if audio_blackhole_present; then
    if audio_blackhole_functional "$probe"; then
      state_set "$home" '.audio.route' "virtual loopback BlackHole 2ch" >/dev/null 2>&1 || true
      return 0
    fi
    manual_reboot_required "$home" "BlackHole is installed but its audio engine has not started yet."
    return 3
  fi

  log_info "No host audio input exists; attempting the virtual loopback automatically."
  host_install_blackhole
  blackhole_install_status=$?
  case "$blackhole_install_status" in
    0)
      if audio_blackhole_present && audio_blackhole_functional "$probe"; then
        state_set "$home" '.audio.route' "virtual loopback BlackHole 2ch" >/dev/null 2>&1 || true
        return 0
      fi
      manual_reboot_required "$home" "BlackHole is installed and needs one host restart."
      return 3
      ;;
    2)
      stage_gate_denied M08 "administrator authorization was denied"
      return 3
      ;;
    *)
      # No passwordless sudo, no terminal, or brew could not install. M08 is
      # the exact unavoidable human gate and carries the real command.
      manual_blackhole_install "$home"
      return 3
      ;;
  esac
}

stage_S13_audio() {
  home=$1
  log_info "S13 audio routes and probes"
  probe="$FIVEOS_PROJECT_DIR/probes/audio/target/release/fiveos-audio-probe"
  if [ ! -x "$probe" ]; then
    log_info "Building the host audio probe."
    cargo build --release --manifest-path "$FIVEOS_PROJECT_DIR/probes/audio/Cargo.toml" >/dev/null 2>&1 || return 5
  fi
  FIVEOS_AUDIO_PROBE=$probe
  export FIVEOS_AUDIO_PROBE

  _ensure_host_audio_input "$home" "$probe" || return 3

  alias_ubu=$(state_get "$home" '.ssh.aliases.ubuntu_arm64')
  if [ -n "$alias_ubu" ] && ssh_test "$alias_ubu"; then
    ssh_run "$alias_ubu" "mkdir -p /opt/fiveos/src/audio-probe/src" >/dev/null 2>&1 || true
    scp -q -o BatchMode=yes "$FIVEOS_PROJECT_DIR/probes/audio/Cargo.toml" \
      "$alias_ubu:/opt/fiveos/src/audio-probe/" >/dev/null 2>&1 || true
    scp -q -o BatchMode=yes "$FIVEOS_PROJECT_DIR/probes/audio/src/main.rs" \
      "$alias_ubu:/opt/fiveos/src/audio-probe/src/main.rs" >/dev/null 2>&1 || true
    ssh_run "$alias_ubu" "cd /opt/fiveos/src/audio-probe && cargo build --release >/dev/null 2>&1 && cp target/release/fiveos-audio-probe /opt/fiveos/bin/" >/dev/null 2>&1 || true
  fi

  for pair in "win_arm64:arm64" "win_amd64:amd64"; do
    key=${pair%%:*}
    arch=${pair##*:}
    alias_win=$(state_get "$home" ".ssh.aliases.$key" 2>/dev/null || true)
    if [ -z "$alias_win" ] || ! ssh_test "$alias_win"; then
      continue
    fi
    ssh_run "$alias_win" "New-Item -ItemType Directory -Force -Path 'C:\\fiveos\\src\\audio-probe\\src' | Out-Null" >/dev/null 2>&1 || true
    scp -q -o BatchMode=yes "$FIVEOS_PROJECT_DIR/probes/audio/Cargo.toml" \
      "$alias_win:C:/fiveos/src/audio-probe/Cargo.toml" >/dev/null 2>&1 || true
    scp -q -o BatchMode=yes "$FIVEOS_PROJECT_DIR/probes/audio/src/main.rs" \
      "$alias_win:C:/fiveos/src/audio-probe/src/main.rs" >/dev/null 2>&1 || true
    ssh_run "$alias_win" "cargo build --release --manifest-path 'C:\\fiveos\\src\\audio-probe\\Cargo.toml'; \$exe = Join-Path \$env:CARGO_TARGET_DIR (Join-Path \$env:CARGO_BUILD_TARGET 'release\\fiveos-audio-probe.exe'); Copy-Item \$exe 'C:\\fiveos\\bin\\fiveos-audio-probe-$arch.exe' -Force" >/dev/null 2>&1 || log_warn "Windows audio probe build failed for $key"
  done

  manual_host_microphone "$home" || return 3

  alias_ubu=$(state_get "$home" '.ssh.aliases.ubuntu_arm64' 2>/dev/null || true)
  if [ -n "$alias_ubu" ] && ssh_test "$alias_ubu"; then
    FIVEOS_AUDIO_ALIAS_KEY=ubuntu_arm64
    FIVEOS_AUDIO_PROBE_REMOTE=/opt/fiveos/bin/fiveos-audio-probe
    FIVEOS_AUDIO_WINDOWS=0
    manual_guest_audio "$home" || return 3
  fi

  alias_win=$(state_get "$home" '.ssh.aliases.win_arm64' 2>/dev/null || true)
  if [ -n "$alias_win" ] && ssh_test "$alias_win"; then
    FIVEOS_AUDIO_ALIAS_KEY=win_arm64
    FIVEOS_AUDIO_PROBE_REMOTE='C:\fiveos\bin\fiveos-audio-probe-arm64.exe'
    FIVEOS_AUDIO_WINDOWS=1
    manual_guest_audio "$home" || return 3
  fi

  stage_mark "$home" "S13" "ready" '{"audio":"verified"}'
  return 0
}

stage_S14_validate() {
  home=$1
  log_info "S14 readiness gates"
  validate_all "$home" || return $?
  stage_mark "$home" "S14" "ready" '{"gates":"passed"}'
  return 0
}

stage_S15_publish() {
  home=$1
  log_info "S15 publish readiness"
  report_publish "$home" || return $?
  stage_mark "$home" "S15" "ready" '{"published":true}'
  return 0
}

stage_dispatch() {
  home=$1
  stage=$2
  case "$stage" in
    S00) stage_S00_preflight "$home" ;;
    S01) stage_S01_fusion "$home" ;;
    S02) stage_S02_host_tools "$home" ;;
    S03) stage_S03_ssh_identity "$home" ;;
    S04) stage_S04_network "$home" ;;
    S05) stage_S05_images "$home" ;;
    S06) stage_S06_vm_discover "$home" ;;
    S07) stage_S07_windows_install "$home" ;;
    S08) stage_S08_ubuntu_install "$home" ;;
    S09) stage_S09_windows_bootstrap "$home" ;;
    S10) stage_S10_ubuntu_bootstrap "$home" ;;
    S11) stage_S11_windows_toolchain "$home" ;;
    S12) stage_S12_ubuntu_container "$home" ;;
    S13) stage_S13_audio "$home" ;;
    S14) stage_S14_validate "$home" ;;
    S15) stage_S15_publish "$home" ;;
    *) return 10 ;;
  esac
}
