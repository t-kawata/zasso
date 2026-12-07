#!/bin/bash
# Windows guest operations through the four-stage SSH contract.
#
# The SSH alias selects the PowerShell process architecture. Administrative
# work is delegated to the local SYSTEM broker.

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi
if ! command -v ssh_run >/dev/null 2>&1; then
  . "$(dirname "${BASH_SOURCE[0]}")/sshcfg.sh"
fi
if ! command -v retry_with_backoff >/dev/null 2>&1; then
  . "$(dirname "${BASH_SOURCE[0]}")/timeout.sh"
fi

windows_wait_ssh() {
  alias_name=$1
  attempts=${2:-30}
  retry_with_backoff "$attempts" ssh_test "$alias_name"
}

windows_process_arch() {
  alias_name=$1
  ssh_run "$alias_name" \
    "[System.Runtime.InteropServices.RuntimeInformation]::ProcessArchitecture" 2>/dev/null | tr -d '\r'
}

windows_node_arch() {
  alias_name=$1
  ssh_run "$alias_name" "node -p process.arch" 2>/dev/null | tr -d '\r'
}

# A first managed connection may precede any host key. The failure is
# infrastructure, so record the key once and retry; strict checking stays on.
windows_bootstrap_marker() {
  alias_name=$1
  home=${2:-${FIVEOS_HOME:-}}
  host=${3:-}
  output=$(ssh_run "$alias_name" "Test-Path 'C:\\fiveos\\state\\bootstrap.json'" 2>&1)
  result=$(printf '%s' "$output" | tr -d '\r')
  [ "$result" = "True" ] && return 0
  if printf '%s' "$output" | grep -qiE 'Host key verification failed|host key is known'; then
    [ -n "$home" ] && [ -n "$host" ] || return 1
    ssh_known_hosts_add "$home" "$host" 22 >/dev/null 2>&1 || return 1
    result=$(ssh_run "$alias_name" "Test-Path 'C:\\fiveos\\state\\bootstrap.json'" 2>/dev/null | tr -d '\r')
    [ "$result" = "True" ] && return 0
  fi
  return 1
}

windows_admin() {
  alias_name=$1
  command_text=$2
  ssh_run "$alias_name" "C:\\fiveos\\bin\\FiveOSClient.exe --pipe fiveos-admin -- $command_text"
}

windows_audio_run() {
  alias_name=$1
  command_text=$2
  ssh_run "$alias_name" "C:\\fiveos\\bin\\FiveOSClient.exe --pipe fiveos-audio -- $command_text"
}

windows_pe_machine() {
  alias_name=$1
  executable=$2
  ssh_run "$alias_name" "C:\\fiveos\\bin\\FiveOSPe.exe '$executable'" 2>/dev/null | tr -d '\r'
}

windows_tool_versions() {
  alias_name=$1
  ssh_run "$alias_name" "node --version; git --version; rustc --version; cmake --version | Select-Object -First 1" 2>/dev/null | tr -d '\r'
}

windows_run_payload() {
  alias_name=$1
  remote_path=$2
  ssh_run "$alias_name" "& '$remote_path'" >/dev/null 2>&1
}
