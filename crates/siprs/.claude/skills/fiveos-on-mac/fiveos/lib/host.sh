#!/bin/bash
# Host automation that needs macOS administrator authority.
#
# One authorization is requested only when sudo is not already passwordless.
# The password is typed into sudo's own prompt and is never read, echoed, or
# stored by this script. A short keepalive avoids repeated prompts.
#

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi

HOST_SUDO_KEEPALIVE_PID=""

# Host authority outcomes. Callers must distinguish a denial (the human said no)
# from an unavailable terminal (the human was never asked).
HOST_SUDO_AUTHORIZED=0
HOST_SUDO_DENIED=2
HOST_SUDO_UNAVAILABLE=3

host_sudo_ok() {
  sudo -n true 2>/dev/null
}

host_sudo_prepare() {
  if host_sudo_ok; then
    return "$HOST_SUDO_AUTHORIZED"
  fi
  local host_sudo_tty=${FIVEOS_SUDO_TTY:-/dev/tty}
  if [ "${FIVEOS_INTERACTIVE:-1}" = "1" ] && [ -r "$host_sudo_tty" ]; then
    if [ "${FIVEOS_LANG:-en}" = "ja" ]; then
      log_info "macOS の管理者認証が1回必要です。"
      log_info "パスワードは sudo のプロンプトに入力してください。スクリプトは読み取りません。"
    else
      log_info "macOS administrator authorization is needed once for installation."
      log_info "Type the password into sudo's prompt; this script does not read it."
    fi
    if ! sudo -v < "$host_sudo_tty"; then
      if [ "${FIVEOS_LANG:-en}" = "ja" ]; then
        log_error "管理者認証が許可されませんでした。"
      else
        log_error "Administrator authorization was not granted."
      fi
      return "$HOST_SUDO_DENIED"
    fi
    (
      while sleep 50; do
        sudo -n true 2>/dev/null || exit 0
      done
    ) >/dev/null 2>&1 &
    HOST_SUDO_KEEPALIVE_PID=$!
    return "$HOST_SUDO_AUTHORIZED"
  fi
  if [ "${FIVEOS_LANG:-en}" = "ja" ]; then
    log_error "管理者認証が必要ですが、利用できる端末がありません。"
  else
    log_error "Administrator authorization is required and no terminal is available."
  fi
  return "$HOST_SUDO_UNAVAILABLE"
}

host_sudo() {
  host_sudo_ok || return "$HOST_SUDO_UNAVAILABLE"
  sudo -n "$@"
}

host_sudo_stop() {
  if [ -n "$HOST_SUDO_KEEPALIVE_PID" ]; then
    kill "$HOST_SUDO_KEEPALIVE_PID" 2>/dev/null || true
    HOST_SUDO_KEEPALIVE_PID=""
  fi
}

# Installs Fusion from a verified DMG without the GUI installer. License
# acceptance and first launch remain a human legal action.
host_install_fusion_from_dmg() {
  dmg=$1
  app_destination="/Applications/VMware Fusion.app"
  [ -f "$dmg" ] || return 1
  if [ -d "$app_destination" ]; then
    return 0
  fi
  host_sudo_prepare || return $?

  mount=$(mktemp -d "${TMPDIR:-/tmp}/fiveos-fusion.XXXXXX") || return 1
  if ! host_sudo hdiutil attach -nobrowse -readonly -mountpoint "$mount" "$dmg" >/dev/null 2>&1; then
    rmdir "$mount" 2>/dev/null || true
    return 1
  fi
  source_app=$(find "$mount" -maxdepth 2 -name "VMware Fusion.app" -type d 2>/dev/null | head -1)
  if [ -z "$source_app" ]; then
    host_sudo hdiutil detach "$mount" >/dev/null 2>&1 || true
    rmdir "$mount" 2>/dev/null || true
    return 1
  fi
  if ! codesign --verify --deep --strict "$source_app" >/dev/null 2>&1; then
    host_sudo hdiutil detach "$mount" >/dev/null 2>&1 || true
    rmdir "$mount" 2>/dev/null || true
    return 1
  fi

  host_sudo ditto "$source_app" "$app_destination" || {
    host_sudo hdiutil detach "$mount" >/dev/null 2>&1 || true
    rmdir "$mount" 2>/dev/null || true
    return 1
  }
  host_sudo xattr -dr com.apple.quarantine "$app_destination" >/dev/null 2>&1 || true
  host_sudo hdiutil detach "$mount" >/dev/null 2>&1 || true
  rmdir "$mount" 2>/dev/null || true
  return 0
}

# Installs the virtual audio loopback and tries to load it without a reboot.
host_install_blackhole() {
  if ! command -v brew >/dev/null 2>&1; then
    return 1
  fi
  host_sudo_prepare || return $?
  if ! HOMEBREW_NO_AUTO_UPDATE=1 brew install --cask blackhole-2ch >/dev/null 2>&1; then
    return 1
  fi
  host_sudo launchctl kickstart -k system/com.apple.audio.coreaudiod >/dev/null 2>&1 || true
  sleep 1
  return 0
}

host_restart_coreaudio() {
  host_sudo launchctl kickstart -k system/com.apple.audio.coreaudiod >/dev/null 2>&1
}
