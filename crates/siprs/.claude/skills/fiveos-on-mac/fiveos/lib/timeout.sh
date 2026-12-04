#!/bin/bash
# Bounded execution and retry helpers.
#
# macOS has no timeout(1). The watchdog below is portable to Bash 3.2 and
# returns 124 when the deadline expires, a conventional timeout status.

set -u

_timeout_sleep() {
  if [ "${FIVEOS_NO_SLEEP:-0}" = "1" ]; then
    return 0
  fi
  sleep "$1"
}

# Runs a command with a wall-clock deadline. Child stdout/stderr are inherited.
# Usage: run_with_timeout SECONDS command [args...]
run_with_timeout() {
  deadline=$1
  shift

  "$@" &
  child=$!

  (
    elapsed=0
    while [ "$elapsed" -lt "$deadline" ]; do
      kill -0 "$child" 2>/dev/null || exit 0
      _timeout_sleep 1
      elapsed=$((elapsed + 1))
    done
    kill -TERM "$child" 2>/dev/null
    _timeout_sleep 1
    kill -KILL "$child" 2>/dev/null
  ) >/dev/null 2>&1 &
  watchdog=$!

  wait "$child" 2>/dev/null
  status=$?
  kill "$watchdog" 2>/dev/null
  wait "$watchdog" 2>/dev/null

  if [ "$status" -eq 143 ] || [ "$status" -eq 137 ]; then
    return 124
  fi
  return "$status"
}

# Retries a predicate with bounded exponential backoff (1,2,4,8,16 seconds).
# Usage: retry_with_backoff ATTEMPTS command [args...]
retry_with_backoff() {
  attempts=$1
  shift
  attempt=1
  delay=1
  while [ "$attempt" -le "$attempts" ]; do
    if "$@"; then
      return 0
    fi
    if [ "$attempt" -eq "$attempts" ]; then
      return 1
    fi
    _timeout_sleep "$delay"
    attempt=$((attempt + 1))
    delay=$((delay * 2))
    [ "$delay" -gt 16 ] && delay=16
  done
  return 1
}
