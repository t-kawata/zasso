#!/bin/bash
# Lifecycle serialization.
#
# shlock(1) is shipped with macOS and records the owning PID. A lock whose PID
# is no longer alive is stale and may be reclaimed; a lock owned by a live
# process is never removed, even by a different invoker.

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi

lock_path_for() {
  printf '%s/run/lifecycle.lock' "$1"
}

lock_acquire() {
  home=$1
  lock_path=$(lock_path_for "$home")
  mkdir -p "$home/run" || return 1

  if shlock -f "$lock_path" -p $$ >/dev/null 2>&1; then
    return 0
  fi

  owner=$(cat "$lock_path" 2>/dev/null || true)
  case "$owner" in
    ''|*[!0-9]*) owner=0 ;;
  esac
  if [ "$owner" -gt 0 ] && kill -0 "$owner" 2>/dev/null; then
    log_error "Another FiveOS lifecycle operation is running (pid $owner)."
    return 7
  fi

  log_warn "Reclaiming stale lifecycle lock from pid ${owner:-unknown}."
  rm -f "$lock_path"
  if shlock -f "$lock_path" -p $$ >/dev/null 2>&1; then
    return 0
  fi
  return 7
}

lock_release() {
  home=$1
  lock_path=$(lock_path_for "$home")
  [ -f "$lock_path" ] || return 0
  owner=$(cat "$lock_path" 2>/dev/null || true)
  if [ "$owner" = "$$" ]; then
    rm -f "$lock_path"
  fi
  return 0
}

lock_holder() {
  home=$1
  lock_path=$(lock_path_for "$home")
  cat "$lock_path" 2>/dev/null || true
}
