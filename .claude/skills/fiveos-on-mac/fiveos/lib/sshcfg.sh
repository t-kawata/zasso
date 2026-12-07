#!/bin/bash
# Managed SSH identity, configuration, and invocation.
#
# Every alias is a real SSH destination. Host keys are strict; the managed
# configuration is included from the user's config by one explicit line.

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi
if ! command -v run_with_timeout >/dev/null 2>&1; then
  . "$(dirname "${BASH_SOURCE[0]}")/timeout.sh"
fi

ssh_key_path() {
  home=$1
  configured=$(state_get "$home" '.ssh.key_path' 2>/dev/null || true)
  [ -n "$configured" ] || configured="$home/keys/id_ed25519_fiveos"
  printf '%s' "$configured"
}

ssh_known_hosts_path() {
  home=$1
  configured=$(state_get "$home" '.ssh.known_hosts' 2>/dev/null || true)
  [ -n "$configured" ] || configured="$home/ssh/known_hosts"
  printf '%s' "$configured"
}

ssh_managed_config_path() {
  home=$1
  printf '%s' "${FIVEOS_SSH_MANAGED_CONFIG:-$home/ssh/config}"
}

ssh_user_config_path() {
  printf '%s' "${FIVEOS_SSH_CONFIG:-$HOME/.ssh/config}"
}

ssh_key_ensure() {
  home=$1
  key=$(ssh_key_path "$home")
  mkdir -p "$(dirname "$key")" || return 1
  chmod 700 "$(dirname "$key")" 2>/dev/null || true
  if [ -f "$key" ] && [ -f "$key.pub" ]; then
    chmod 600 "$key" 2>/dev/null || true
    return 0
  fi
  if ! ssh-keygen -q -t ed25519 -a 100 -N "" -C "fiveos-managed" -f "$key" >/dev/null 2>&1; then
    log_error "ssh-keygen failed for $key"
    return 5
  fi
  chmod 600 "$key"
  chmod 644 "$key.pub"
  return 0
}

ssh_public_key() {
  home=$1
  key=$(ssh_key_path "$home")
  [ -f "$key.pub" ] || return 1
  cat "$key.pub"
}

ssh_alias() {
  home=$1
  name=$2
  state_get "$home" ".ssh.aliases.$name" 2>/dev/null || true
}

ssh_config_render() {
  home=$1
  key=$(ssh_key_path "$home")
  known=$(ssh_known_hosts_path "$home")
  a_win_arm=$(ssh_alias "$home" win_arm64)
  a_win_amd=$(ssh_alias "$home" win_amd64)
  a_ubu_arm=$(ssh_alias "$home" ubuntu_arm64)
  a_ubu_amd=$(ssh_alias "$home" ubuntu_amd64)
  windows_ip=$(state_get "$home" '.network.windows_ip' 2>/dev/null || true)
  ubuntu_ip=$(state_get "$home" '.network.ubuntu_ip' 2>/dev/null || true)

  [ -n "$a_win_arm" ] && [ -n "$a_win_amd" ] || return 4
  [ -n "$a_ubu_arm" ] && [ -n "$a_ubu_amd" ] || return 4
  [ -n "$windows_ip" ] && [ -n "$ubuntu_ip" ] || return 4

  managed=$(ssh_managed_config_path "$home")
  mkdir -p "$(dirname "$managed")" || return 1
  {
    printf '# Managed by FiveOS. Do not edit by hand.\n'
    printf 'Host %s\n' "$a_win_arm"
    printf '  HostName %s\n  User fiveos-arm64\n  Port 22\n' "$windows_ip"
    printf '  IdentityFile %s\n  IdentitiesOnly yes\n' "$key"
    printf '  UserKnownHostsFile %s\n  StrictHostKeyChecking yes\n' "$known"
    printf '  ServerAliveInterval 15\n  ServerAliveCountMax 3\n\n'
    printf 'Host %s\n' "$a_win_amd"
    printf '  HostName %s\n  User fiveos-amd64\n  Port 22\n' "$windows_ip"
    printf '  IdentityFile %s\n  IdentitiesOnly yes\n' "$key"
    printf '  UserKnownHostsFile %s\n  StrictHostKeyChecking yes\n' "$known"
    printf '  ServerAliveInterval 15\n  ServerAliveCountMax 3\n\n'
    printf 'Host %s\n' "$a_ubu_arm"
    printf '  HostName %s\n  User fiveos\n  Port 22\n' "$ubuntu_ip"
    printf '  IdentityFile %s\n  IdentitiesOnly yes\n' "$key"
    printf '  UserKnownHostsFile %s\n  StrictHostKeyChecking yes\n' "$known"
    printf '  ServerAliveInterval 15\n  ServerAliveCountMax 3\n\n'
    printf 'Host %s\n' "$a_ubu_amd"
    printf '  HostName 127.0.0.1\n  User fiveos\n  Port 2222\n'
    printf '  ProxyJump %s\n' "$a_ubu_arm"
    printf '  IdentityFile %s\n  IdentitiesOnly yes\n' "$key"
    printf '  UserKnownHostsFile %s\n  StrictHostKeyChecking yes\n' "$known"
    printf '  ServerAliveInterval 15\n  ServerAliveCountMax 3\n'
  } | atomic_write "$managed" || return 1
  return 0
}

ssh_config_includes_managed() {
  home=$1
  config=$(ssh_user_config_path)
  managed=$(ssh_managed_config_path "$home")
  [ -f "$config" ] || return 1
  grep -Fxq "Include $managed" "$config"
}

ssh_config_conflict() {
  home=$1
  config=$(ssh_user_config_path)
  managed=$(ssh_managed_config_path "$home")
  [ -f "$config" ] || return 1
  if grep -Fxq "Include $managed" "$config"; then
    return 1
  fi
  for name in win_arm64 win_amd64 ubuntu_arm64 ubuntu_amd64; do
    alias_name=$(ssh_alias "$home" "$name")
    [ -n "$alias_name" ] || continue
    if grep -Eq "^[[:space:]]*Host[[:space:]]+$alias_name([[:space:]]|$)" "$config"; then
      log_error "SSH alias $alias_name already exists in $config."
      log_error "Choose a different --alias-prefix or remove that entry."
      return 0
    fi
  done
  return 1
}

ssh_config_include_install() {
  home=$1
  managed=$(ssh_managed_config_path "$home")
  config=$(ssh_user_config_path)

  if [ ! -f "$managed" ]; then
    ssh_config_render "$home" || return $?
  fi
  if ssh_config_includes_managed "$home"; then
    return 0
  fi
  if ssh_config_conflict "$home"; then
    return 4
  fi

  mkdir -p "$(dirname "$config")" || return 1
  chmod 700 "$(dirname "$config")" 2>/dev/null || true
  if [ -f "$config" ]; then
    cp "$config" "$config.bak" || return 1
    chmod 600 "$config.bak" 2>/dev/null || true
    {
      printf 'Include %s\n\n' "$managed"
      cat "$config"
    } | atomic_write "$config" || return 1
  else
    {
      printf 'Include %s\n' "$managed"
    } | atomic_write "$config" || return 1
  fi
  return 0
}

# Removes all keys for one host during a just-provisioned instance. This is
# the bounded re-trust used when an installer's live SSH key is replaced by
# the installed system's key. It is never used during ordinary startup.
ssh_known_hosts_reset_host() {
  home=$1
  host=$2
  port=${3:-22}
  known=$(ssh_known_hosts_path "$home")
  [ -f "$known" ] || return 0
  if [ "$port" = "22" ]; then
    target=$host
  else
    target="[$host]:$port"
  fi
  ssh-keygen -R "$target" -f "$known" >/dev/null 2>&1 || true
  chmod 600 "$known" 2>/dev/null || true
  return 0
}

ssh_known_hosts_add() {
  home=$1
  host=$2
  port=${3:-22}
  known=$(ssh_known_hosts_path "$home")
  keyscan=${FIVEOS_SSH_KEYSCAN:-ssh-keyscan}
  mkdir -p "$(dirname "$known")" || return 1

  if [ "$port" = "22" ]; then
    target=$host
    scan_args=""
  else
    target="[$host]:$port"
    scan_args="-p $port"
  fi

  line=$($keyscan $scan_args -t ed25519 "$host" 2>/dev/null | grep -v '^#' | head -1 || true)
  if [ -z "$line" ]; then
    log_error "Could not obtain the SSH host key for $target."
    return 1
  fi
  # Normalize the host/port field while preserving the key and comment.
  key_field=$(printf '%s\n' "$line" | awk '{print $2" "$3}')
  entry="$target $key_field"
  if ! grep -Fxq "$entry" "$known" 2>/dev/null; then
    printf '%s\n' "$entry" >> "$known" || return 1
  fi
  chmod 600 "$known"
  return 0
}

# Records a host key that is reachable only through a jump host (the
# container's sshd on the Ubuntu VM loopback).
ssh_known_hosts_add_via() {
  home=$1
  jump=$2
  host=$3
  port=$4
  known=$(ssh_known_hosts_path "$home")
  mkdir -p "$(dirname "$known")" || return 1
  line=$(ssh_run "$jump" "ssh-keyscan -p $port -t ed25519 $host 2>/dev/null" 2>/dev/null | grep -v '^#' | head -1 || true)
  if [ -z "$line" ]; then
    log_error "Could not obtain the container host key through $jump."
    return 1
  fi
  key_field=$(printf '%s\n' "$line" | awk '{print $2" "$3}')
  entry="[$host]:$port $key_field"
  if ! grep -Fxq "$entry" "$known" 2>/dev/null; then
    printf '%s\n' "$entry" >> "$known" || return 1
  fi
  chmod 600 "$known"
  return 0
}

ssh_known_hosts_fingerprint() {
  host=$1
  port=${2:-22}
  keyscan=${FIVEOS_SSH_KEYSCAN:-ssh-keyscan}
  if [ "$port" = "22" ]; then
    $keyscan -t ed25519 "$host" 2>/dev/null | ssh-keygen -lf - 2>/dev/null | awk '{print $2}'
  else
    $keyscan -p "$port" -t ed25519 "$host" 2>/dev/null | ssh-keygen -lf - 2>/dev/null | awk '{print $2}'
  fi
}

_ssh_binary() {
  printf '%s' "${FIVEOS_SSH:-ssh}"
}

ssh_run() {
  alias_name=$1
  command=$2
  bin=$(_ssh_binary)
  run_with_timeout "${FIVEOS_SSH_TIMEOUT:-120}" \
    "$bin" -o BatchMode=yes -o ConnectTimeout=15 -o LogLevel=ERROR "$alias_name" -- "$command"
}

ssh_run_script() {
  alias_name=$1
  shell=${2:-bash}
  bin=$(_ssh_binary)
  run_with_timeout "${FIVEOS_SSH_TIMEOUT:-900}" \
    "$bin" -T -o BatchMode=yes -o ConnectTimeout=15 -o LogLevel=ERROR "$alias_name" -- "$shell -s"
}

ssh_test() {
  alias_name=$1
  # "exit 0" is valid in both POSIX shells and PowerShell; "true" is not
  # a PowerShell command.
  ssh_run "$alias_name" "exit 0" >/dev/null 2>&1
}
