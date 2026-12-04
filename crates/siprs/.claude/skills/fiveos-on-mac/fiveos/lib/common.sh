#!/bin/bash
# FiveOS shared primitives: logging, redaction, atomic files, JSON, quoting.
#
# Bash 3.2 compatible. Sourced by every other library and both lifecycle
# scripts. No function here may write to stdout except the explicit getters;
# progress and diagnostics belong on stderr.

set -u

FIVEOS_VERSION="1.0.0"
FIVEOS_SCHEMA_VERSION=1

FIVEOS_EXIT_OK=0
FIVEOS_EXIT_USAGE=2
FIVEOS_EXIT_USER=3
FIVEOS_EXIT_PREREQ=4
FIVEOS_EXIT_PROVISION=5
FIVEOS_EXIT_VALIDATION=6
FIVEOS_EXIT_LOCK=7
FIVEOS_EXIT_SHUTDOWN=8
FIVEOS_EXIT_REDUCED=9
FIVEOS_EXIT_INTERNAL=10

FIVEOS_DEBUG=${FIVEOS_DEBUG:-0}

# Removes values that must never reach a terminal, a log, or a report.
# The marker is intentionally stable so tests can assert redaction happened.
redact_text() {
  sed -E \
    -e 's/(-gp[[:space:]]+)("[^"]*"|'\''[^'\'']*'\''|[^[:space:]]+)/\1[REDACTED]/g' \
    -e 's/([Pp]assword[[:space:]]*[=:][[:space:]]*)[^[:space:]]+/\1[REDACTED]/g' \
    -e 's/([Tt]oken[[:space:]]*[=:][[:space:]]*)[^[:space:]]+/\1[REDACTED]/g' \
    -e 's/([Ss]ecret[[:space:]]*[=:][[:space:]]*)[^[:space:]]+/\1[REDACTED]/g' \
    -e 's/(Authorization:[[:space:]]*Bearer[[:space:]]+)[^[:space:]]+/\1[REDACTED]/g' \
    -e 's/-----BEGIN [A-Z ]*PRIVATE KEY-----.*/-----BEGIN [REDACTED] PRIVATE KEY-----/g'
}

_log() {
  level=$1
  shift
  stamp=$(date '+%H:%M:%S')
  printf '[fiveos %s %s] %s\n' "$stamp" "$level" "$(printf '%s' "$*" | redact_text)" >&2
}

log_info() { _log INFO "$@"; }
log_warn() { _log WARN "$@"; }
log_error() { _log ERROR "$@"; }
log_debug() { [ "$FIVEOS_DEBUG" = "1" ] && _log DEBUG "$@"; return 0; }

# Terminates with a documented exit status. The message is redacted.
die() {
  status=$1
  shift
  log_error "$*"
  exit "$status"
}

need_cmd() { command -v "$1" >/dev/null 2>&1; }

require_cmd() {
  if ! need_cmd "$1"; then
    log_error "Required command not found: $1"
    return 1
  fi
  return 0
}

is_true() {
  case "${1:-}" in
    1|true|TRUE|yes|YES|on|ON) return 0 ;;
    *) return 1 ;;
  esac
}

is_tty() { [ -t 0 ] && [ -t 1 ]; }

now_iso() { date '+%Y-%m-%dT%H:%M:%S%z'; }
now_utc() { date -u '+%Y-%m-%dT%H:%M:%SZ'; }

new_installation_id() {
  uuidgen 2>/dev/null | tr '[:upper:]' '[:lower:]'
}

sha256_file() {
  shasum -a 256 "$1" | awk '{print $1}'
}

# Writes stdin to a protected temporary file in the destination directory and
# renames it. A same-filesystem rename is atomic on macOS.
atomic_write() {
  destination=$1
  directory=$(dirname "$destination")
  mkdir -p "$directory" || return 1
  temporary="$directory/.$(basename "$destination").tmp.$$"
  if ! cat > "$temporary"; then
    rm -f "$temporary"
    return 1
  fi
  chmod 600 "$temporary" || { rm -f "$temporary"; return 1; }
  mv -f "$temporary" "$destination"
}

json_get_file() {
  file=$1
  expression=$2
  value=$(jq -r "$expression" "$file" 2>/dev/null) || return 1
  # jq prints the literal null for a missing key. Callers treat a missing
  # value as empty, never as the string "null".
  [ "$value" = "null" ] && value=""
  printf '%s\n' "$value"
}

json_set_file() {
  file=$1
  expression=$2
  value=$3
  temporary="$file.tmp.$$"
  # Only a strict JSON scalar is parsed as JSON. An IPv4 address such as
  # 172.16.250.10 contains dots but is a string, not a number.
  if printf '%s' "$value" | grep -Eq '^(-?(0|[1-9][0-9]*)(\.[0-9]+)?|true|false|null)$'; then
    jq --argjson value "$value" "$expression = \$value" "$file" > "$temporary" || {
      rm -f "$temporary"
      return 1
    }
  else
    jq --arg value "$value" "$expression = \$value" "$file" > "$temporary" || {
      rm -f "$temporary"
      return 1
    }
  fi
  chmod 600 "$temporary"
  mv -f "$temporary" "$file"
}

json_set_json_file() {
  file=$1
  expression=$2
  value=$3
  temporary="$file.tmp.$$"
  jq --argjson value "$value" "$expression = \$value" "$file" > "$temporary" || {
    rm -f "$temporary"
    return 1
  }
  chmod 600 "$temporary"
  mv -f "$temporary" "$file"
}

# POSIX-shell single quoting. Safe for paths, spaces, quotes, and newlines.
quote_sh() {
  printf "'%s'" "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"
}

# Renders a path for display with the home directory as `~`, so output stays
# portable across Macs and user accounts.
display_path() {
  value=$1
  case "$value" in
    "$HOME") printf '~' ;;
    "$HOME"/*) printf '~/%s' "${value#"$HOME"/}" ;;
    *) printf '%s' "$value" ;;
  esac
}

# Encodes a UTF-8 string for PowerShell -EncodedCommand (UTF-16LE + base64).
b64_utf16le() {
  printf '%s' "$1" | iconv -f UTF-8 -t UTF-16LE | base64 | tr -d '\n'
}

# True when the file has no group/other permissions.
is_private_mode() {
  mode=$(stat -f '%Lp' "$1" 2>/dev/null || stat -c '%a' "$1" 2>/dev/null)
  case "$mode" in
    600|700) return 0 ;;
    *) return 1 ;;
  esac
}

# Copies a file with an explicit mode, never following a symlink destination.
install_private_file() {
  source_file=$1
  destination=$2
  if [ -L "$destination" ]; then
    log_error "Refusing to write through symlink: $destination"
    return 1
  fi
  mkdir -p "$(dirname "$destination")"
  cp "$source_file" "$destination.tmp.$$" || return 1
  chmod 600 "$destination.tmp.$$" || return 1
  mv -f "$destination.tmp.$$" "$destination"
}

# Reads a yes/no answer with a safe default. Never treats Enter as approval for
# a destructive action; callers pass a safe default.
confirm() {
  question=$1
  default=${2:-no}
  if [ "${FIVEOS_INTERACTIVE:-1}" != "1" ] || [ ! -r /dev/tty ]; then
    [ "$default" = "yes" ]
    return $?
  fi
  if [ "$default" = "yes" ]; then
    suffix="[Y/n]"
  else
    suffix="[y/N]"
  fi
  printf '%s %s ' "$question" "$suffix" >&2
  IFS= read -r answer < /dev/tty || answer=""
  case "${answer:-}" in
    '') [ "$default" = "yes" ] ;;
    y|Y|yes|YES) return 0 ;;
    *) return 1 ;;
  esac
}
