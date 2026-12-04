#!/bin/bash
# Host, resource, Fusion, and network preflight.
#
# All checks are read-only. A missing prerequisite returns a documented exit
# status; it never mutates the host.

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi
if ! command -v run_with_timeout >/dev/null 2>&1; then
  . "$(dirname "${BASH_SOURCE[0]}")/timeout.sh"
fi

preflight_required_commands() {
  missing=""
  for command_name in \
    curl jq shasum ssh ssh-keygen scp security shlock hdiutil uuidgen \
    sw_vers uname sysctl df awk sed grep head perl iconv base64 openssl \
    python3 defaults stat \
    cargo rustc node npm git cc c++ cmake ninja; do
    command -v "$command_name" >/dev/null 2>&1 || missing="$missing $command_name"
  done
  if [ -n "$missing" ]; then
    printf '[fiveos] Missing required host commands:%s\n' "$missing" >&2
    return 4
  fi
  return 0
}

preflight_parse_inet() {
  printf '%s\n' "$1" | awk '
    {
      for (i = 1; i <= NF; i++) {
        if ($i == "inet") { print $(i + 1); exit }
      }
    }
  '
}

preflight_netmask_prefix() {
  perl -e '
    my $m = shift;
    if ($m =~ /^0x/i) {
      $m = hex($m);
    } elsif ($m =~ /^\d+\.\d+\.\d+\.\d+$/) {
      my @o = split /\./, $m;
      $m = ($o[0] << 24) | ($o[1] << 16) | ($o[2] << 8) | $o[3];
    } else {
      $m = 0xffffff00;
    }
    my $c = 0;
    $c++ while $c < 32 && ($m & (1 << (31 - $c)));
    print $c;
  ' "$1"
}

preflight_host_facts() {
  home=$1
  macos=$(sw_vers -productVersion 2>/dev/null || true)
  arch=$(uname -m 2>/dev/null || true)
  cpus=$(sysctl -n hw.ncpu 2>/dev/null || echo 1)
  ram=$(sysctl -n hw.memsize 2>/dev/null || echo 0)
  model=$(sysctl -n hw.model 2>/dev/null || echo unknown)
  translated=$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)

  if [ "$arch" != "arm64" ]; then
    log_error "This implementation requires an Apple Silicon (arm64) host; got [$arch]."
    return 4
  fi
  if [ "$translated" = "1" ]; then
    log_error "The script is running through x86 translation; run it natively."
    return 4
  fi
  if [ -z "$macos" ]; then
    log_error "Could not determine the macOS version."
    return 4
  fi

  state_set "$home" '.host.macos' "$macos" >/dev/null
  state_set "$home" '.host.arch' "$arch" >/dev/null
  state_set "$home" '.host.cpus' "$cpus" >/dev/null
  state_set "$home" '.host.ram_bytes' "$ram" >/dev/null
  state_set "$home" '.host.model' "$model" >/dev/null
  state_set "$home" '.host.translated' "$translated" >/dev/null
  state_stage_set "$home" "S00" "ready" '{"host":"verified"}' >/dev/null
  return 0
}

preflight_fusion() {
  home=$1
  app=${FIVEOS_FUSION_APP:-/Applications/VMware Fusion.app}

  if [ ! -d "$app" ]; then
    state_set "$home" '.fusion.state' "absent" >/dev/null
    state_set "$home" '.fusion.app_path' "$app" >/dev/null
    state_stage_set "$home" "S01" "awaiting_user" '{"reason":"fusion-absent"}' >/dev/null
    return 3
  fi

  version=${FIVEOS_FUSION_VERSION:-}
  build=${FIVEOS_FUSION_BUILD:-}
  if [ -z "$version" ]; then
    version=$(defaults read "$app/Contents/Info.plist" CFBundleShortVersionString 2>/dev/null || true)
  fi
  if [ -z "$build" ]; then
    build=$(defaults read "$app/Contents/Info.plist" CFBundleVersion 2>/dev/null || true)
  fi
  vmrun=${FIVEOS_VMRUN:-"$app/Contents/Library/vmrun"}

  if [ -z "$version" ]; then
    log_error "Fusion is present but its version cannot be read: $app"
    state_set "$home" '.fusion.state' "unreadable" >/dev/null
    return 3
  fi
  if [ ! -x "$vmrun" ]; then
    log_error "vmrun is missing or not executable: $vmrun"
    state_set "$home" '.fusion.state' "broken" >/dev/null
    return 3
  fi
  if ! run_with_timeout 30 "$vmrun" -T fusion list >/dev/null 2>&1; then
    log_error "vmrun cannot query Fusion. Open Fusion once and accept its license."
    state_set "$home" '.fusion.state' "unusable" >/dev/null
    return 3
  fi

  state_set "$home" '.fusion.version' "$version" >/dev/null
  state_set "$home" '.fusion.build' "$build" >/dev/null
  state_set "$home" '.fusion.app_path' "$app" >/dev/null
  state_set "$home" '.fusion.vmrun' "$vmrun" >/dev/null
  state_set "$home" '.fusion.state' "configured" >/dev/null
  state_stage_set "$home" "S01" "ready" '{"fusion":"verified"}' >/dev/null
  return 0
}

preflight_network() {
  home=$1
  if [ "${FIVEOS_VMNET1_INET:-}" != "" ]; then
    inet_line=$FIVEOS_VMNET1_INET
  else
    inet_line=$(ifconfig vmnet1 2>/dev/null | grep 'inet ' | head -1 || true)
  fi

  # Fusion 26 on macOS 26 may expose the NAT network as bridge101 instead of
  # vmnet8, and may not instantiate vmnet1 until a VM uses host-only. NAT is a
  # host-only network with address translation, so it satisfies the private
  # management path. Static addresses .10/.11 sit outside the DHCP range.
  if [ -z "$inet_line" ]; then
    networking_file=${FIVEOS_NETWORKING_FILE:-"/Library/Preferences/VMware Fusion/networking"}
    nat_conf=${FIVEOS_NAT_CONF:-"/Library/Preferences/VMware Fusion/vmnet8/nat.conf"}
    nat_base=$(awk '$1=="answer" && $2=="VNET_8_HOSTONLY_SUBNET" {print $3}' "$networking_file" 2>/dev/null | head -1)
    nat_gateway=$(awk -F= '/^[[:space:]]*ip[[:space:]]*=/ {gsub(/[[:space:]]/,"",$2); print $2; exit}' "$nat_conf" 2>/dev/null)
    if [ -z "$nat_base" ]; then
      log_warn "No host-only vmnet1 and no Fusion NAT subnet were found."
      state_set "$home" '.network.state' "absent" >/dev/null
      return 3
    fi
    base=$(printf '%s\n' "$nat_base" | awk -F. '{print $1"."$2"."$3".0"}')
    prefix=24
    host_ip=$(printf '%s\n' "$base" | awk -F. '{print $1"."$2"."$3".1"}')
    nat_gateway=${nat_gateway:-$(printf '%s\n' "$base" | awk -F. '{print $1"."$2"."$3".2"}')}
    host_if=${FIVEOS_NAT_HOST_IF:-}
    if [ -z "$host_if" ]; then
      for candidate_if in $(ifconfig -a 2>/dev/null | awk '/^[a-zA-Z0-9]+:/ {sub(":","",$1); print $1}'); do
        if ifconfig "$candidate_if" 2>/dev/null | grep -q "inet $host_ip "; then
          host_if=$candidate_if
          break
        fi
      done
    fi
    if [ -z "$host_if" ]; then
      log_warn "Fusion NAT subnet $base exists, but no host interface has $host_ip."
      state_set "$home" '.network.state' "absent" >/dev/null
      return 3
    fi
    subnet="$base/$prefix"
    windows_ip=$(printf '%s\n' "$base" | awk -F. '{print $1"."$2"."$3".10"}')
    ubuntu_ip=$(printf '%s\n' "$base" | awk -F. '{print $1"."$2"."$3".11"}')
    state_set "$home" '.network.mode' "nat" >/dev/null
    state_set "$home" '.network.nat_host_if' "$host_if" >/dev/null
    state_set "$home" '.network.nat_gateway' "$nat_gateway" >/dev/null
    state_set "$home" '.network.nat_dns' "$nat_gateway" >/dev/null
    state_set "$home" '.network.host_ip' "$host_ip" >/dev/null
  else
    ip=$(preflight_parse_inet "$inet_line")
    mask=$(printf '%s\n' "$inet_line" | awk '{for(i=1;i<=NF;i++) if($i=="netmask"){print $(i+1); exit}}')
    prefix=$(preflight_netmask_prefix "${mask:-0xffffff00}")
    base=$(printf '%s\n' "$ip" | awk -F. '{print $1"."$2"."$3".0"}')
    subnet="$base/$prefix"
    windows_ip=$(printf '%s\n' "$base" | awk -F. '{print $1"."$2"."$3".10"}')
    ubuntu_ip=$(printf '%s\n' "$base" | awk -F. '{print $1"."$2"."$3".11"}')
    state_set "$home" '.network.mode' "hostonly" >/dev/null
    state_set "$home" '.network.vmnet1_ip' "$ip" >/dev/null
  fi

  if [ "${FIVEOS_SKIP_PING:-0}" != "1" ]; then
    managed_windows=$(state_get "$home" '.network.windows_ip' 2>/dev/null || true)
    managed_ubuntu=$(state_get "$home" '.network.ubuntu_ip' 2>/dev/null || true)
    for candidate in "$windows_ip" "$ubuntu_ip"; do
      # Our own managed guests answering is expected on rerun.
      if [ "$candidate" = "$managed_windows" ] || [ "$candidate" = "$managed_ubuntu" ]; then
        continue
      fi
      if ping -c 1 -W 1000 "$candidate" >/dev/null 2>&1; then
        log_error "Address $candidate already responds on $subnet; choose another."
        return 4
      fi
    done
  fi

  state_set "$home" '.network.vmnet1_subnet' "$subnet" >/dev/null
  state_set "$home" '.network.windows_ip' "$windows_ip" >/dev/null
  state_set "$home" '.network.ubuntu_ip' "$ubuntu_ip" >/dev/null
  state_set "$home" '.network.state' "configured" >/dev/null
  state_stage_set "$home" "S04" "ready" '{"network":"verified"}' >/dev/null
  return 0
}

preflight_all() {
  home=$1
  preflight_required_commands || return $?
  preflight_host_facts "$home" || return $?
  preflight_fusion "$home"
  fusion_status=$?
  preflight_network "$home"
  network_status=$?

  if [ "$fusion_status" -eq 3 ] || [ "$network_status" -eq 3 ]; then
    return 3
  fi
  if [ "$fusion_status" -ne 0 ]; then
    return "$fusion_status"
  fi
  if [ "$network_status" -ne 0 ]; then
    return "$network_status"
  fi
  return 0
}
