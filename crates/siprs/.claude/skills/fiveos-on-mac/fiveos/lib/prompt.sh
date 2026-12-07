#!/bin/bash
# Manual Intervention Protocol (MIP).
#
# One step at a time. The script explains why, gives the exact UI path, states
# what it will check, and waits for a functional predicate. Enter is never
# approval. A denial is not retried. A timeout leaves a resumable step.
#
# All prompt output goes to stderr; stdout is reserved for the final Markdown.
#

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi

FIVEOS_INTERACTIVE=${FIVEOS_INTERACTIVE:-1}
FIVEOS_MIP_FORCE_INTERACTIVE=${FIVEOS_MIP_FORCE_INTERACTIVE:-0}
FIVEOS_MIP_TTY=${FIVEOS_MIP_TTY:-/dev/tty}
FIVEOS_MIP_POLL_FIRST=${FIVEOS_MIP_POLL_FIRST:-2}
FIVEOS_MIP_POLL_LATER=${FIVEOS_MIP_POLL_LATER:-5}
FIVEOS_MIP_OPEN_CMD=${FIVEOS_MIP_OPEN_CMD:-open}

MIP_WHY=""
MIP_ACTION=""
MIP_IMPACT=""
MIP_CHECK_DESC=""
MIP_OPEN_URL=""
MIP_REPRINT=0
MIP_LAST_REASON=""

_mip_out() {
  printf '%s\n' "$*" >&2
}

# Chooses the English or Japanese text without changing the default.
_mip_msg() {
  if [ "${FIVEOS_LANG:-en}" = "ja" ]; then
    printf '%s' "$2"
  else
    printf '%s' "$1"
  fi
}

_mip_rule() {
  _mip_out "------------------------------------------------------------"
}

_mip_indent() {
  printf '%s\n' "$1" | sed 's/^/  /' >&2
}

_mip_heading() {
  [ -n "$2" ] || return 0
  _mip_out "$1"
  _mip_indent "$2"
}

_mip_is_interactive() {
  [ "${FIVEOS_INTERACTIVE:-1}" = "1" ] || return 1
  if [ "${FIVEOS_MIP_FORCE_INTERACTIVE:-0}" = "1" ]; then
    return 0
  fi
  [ -r "$FIVEOS_MIP_TTY" ] || return 1
  ( exec 3<"$FIVEOS_MIP_TTY" ) 2>/dev/null || return 1
  return 0
}

_mip_state_set() {
  step=$1
  value=$2
  note=${3:-}
  if command -v state_manual_set >/dev/null 2>&1 && [ -n "${FIVEOS_HOME:-}" ]; then
    state_manual_set "$FIVEOS_HOME" "$step" "$value" "$note" >/dev/null 2>&1 || true
  fi
}

_mip_pending_add() {
  step=$1
  [ -n "${FIVEOS_HOME:-}" ] || return 0
  mkdir -p "$FIVEOS_HOME/state" 2>/dev/null || true
  file="$FIVEOS_HOME/state/pending_steps"
  [ -f "$file" ] && grep -qx "$step" "$file" && return 0
  printf '%s\n' "$step" >> "$file" 2>/dev/null || true
}

_mip_pending_remove() {
  step=$1
  [ -n "${FIVEOS_HOME:-}" ] || return 0
  file="$FIVEOS_HOME/state/pending_steps"
  [ -f "$file" ] || return 0
  grep -vx "$step" "$file" > "$file.tmp.$$" 2>/dev/null || true
  mv -f "$file.tmp.$$" "$file" 2>/dev/null || rm -f "$file.tmp.$$"
}

mip_pending_ids() {
  [ -n "${FIVEOS_HOME:-}" ] || return 0
  file="$FIVEOS_HOME/state/pending_steps"
  [ -f "$file" ] && cat "$file"
}

mip_pending_file() {
  printf '%s/state/pending_steps' "${FIVEOS_HOME:-}"
}

# Delegates to the gate registry when the library is loaded; the fallback keeps
# the MIP usable in isolation.
mip_pending_json() {
  if command -v gate_pending_json >/dev/null 2>&1; then
    gate_pending_json "${FIVEOS_HOME:-}" "" "false"
    return $?
  fi
  jq -n --argjson pending "[]" \
    '{schema:"fiveos-pending/v1", stage:"", pending:$pending, resume_command:"./5os-up.sh --noninteractive", requires_reboot:false}'
}

mip_render() {
  step=$1
  title=$2

  MIP_TITLE_JA=""
  if [ "${FIVEOS_LANG:-en}" = "ja" ] && command -v mip_translate_ja >/dev/null 2>&1; then
    mip_translate_ja "$title" || true
    [ -n "$MIP_TITLE_JA" ] && title=$MIP_TITLE_JA
  fi

  _mip_rule
  _mip_out "[MANUAL $step] $title"
  _mip_out ""
  _mip_heading "$(_mip_msg "WHY" "理由")" "$MIP_WHY"
  [ -n "$MIP_WHY" ] && _mip_out ""
  _mip_heading "$(_mip_msg "DO THIS" "操作")" "$MIP_ACTION"
  [ -n "$MIP_ACTION" ] && _mip_out ""
  _mip_heading "$(_mip_msg "IMPACT" "影響")" "$MIP_IMPACT"
  [ -n "$MIP_IMPACT" ] && _mip_out ""
  _mip_heading "$(_mip_msg "I WILL CHECK" "確認内容")" "$MIP_CHECK_DESC"
  _mip_out ""
  if _mip_is_interactive; then
    if [ -n "$MIP_OPEN_URL" ]; then
      _mip_out "$(_mip_msg "Open the right settings pane automatically: press [o]" "設定画面を自動で開く: [o] を押す")"
    fi
    _mip_out "$(_mip_msg "KEYS  [o] open settings  [r] repeat  [q] stop safely" "キー  [o] 設定を開く  [r] 再表示  [q] 安全に停止")"
  else
    _mip_out ""
    _mip_out "$(_mip_msg "Non-interactive mode: this step cannot be completed automatically." "非対話モード: この手順は自動では完了できません。")"
    _mip_out "$(_mip_msg "Complete it on the Mac, then run this command again." "Mac 上で完了してから、同じコマンドを再実行してください。")"
  fi
  _mip_rule
}

mip_handle_key() {
  key=$1
  MIP_REPRINT=0
  case "$key" in
    r|R)
      MIP_REPRINT=1
      return 0
      ;;
    o|O)
      if [ -n "$MIP_OPEN_URL" ]; then
        if "$FIVEOS_MIP_OPEN_CMD" "$MIP_OPEN_URL" >/dev/null 2>&1; then
          _mip_out "Opened the settings pane. If it did not appear, use the path above."
        else
          _mip_out "Could not open the pane automatically. Use the path above."
        fi
      else
        _mip_out "No automatic link for this step. Use the path above."
      fi
      MIP_REPRINT=1
      return 0
      ;;
    q|Q)
      _mip_out ""
      _mip_out "[STOPPED] $0 was stopped safely. This step is still waiting."
      _mip_out "Nothing was deleted. Run the same command again to resume here."
      return 3
      ;;
    '?'|h|H)
      _mip_out "r = repeat these instructions   o = open settings   q = stop safely"
      return 0
      ;;
    *)
      return 0
      ;;
  esac
}

_mip_mark_verified() {
  step=$1
  _mip_state_set "$step" "verified" "verified by functional check"
  _mip_pending_remove "$step"
  MIP_LAST_REASON="ready"
}

_mip_mark_denied() {
  step=$1
  _mip_state_set "$step" "denied" "user or OS denied the permission"
  _mip_pending_add "$step"
  MIP_LAST_REASON="denied"
}

_mip_mark_waiting() {
  step=$1
  note=$2
  _mip_state_set "$step" "awaiting_user" "$note"
  _mip_pending_add "$step"
  MIP_LAST_REASON="awaiting_user"
}

# A stage that cannot proceed without a human records the exact gate before it
# returns 3. up-step renders the card from this record; an unrecorded return 3
# is the defect this contract exists to prevent.
stage_gate_pending() {
  local gate_id=$1
  local note=${2:-stage requires human action}
  _mip_state_set "$gate_id" "awaiting_user" "$note"
  _mip_pending_add "$gate_id"
  return 3
}

# An explicit denial is a blocker, not a pending step. The id stays in the
# queue so up-step can run the gate predicate and report GATE_DENIED.
stage_gate_denied() {
  local gate_id=$1
  local note=${2:-user or OS denied the permission}
  _mip_state_set "$gate_id" "denied" "$note"
  _mip_pending_add "$gate_id"
  return 3
}

# Evaluates a predicate. 0 = ready, 2 = denied, anything else = pending.
_mip_eval() {
  "$@" >/dev/null 2>&1
  return $?
}

# Waits for a manual step. Usage:
#   mip_wait ID TITLE TIMEOUT PREDICATE [args...]
# Returns 0 when ready, 3 when denied, stopped, timed out, or noninteractive.
mip_wait() {
  step=$1
  title=$2
  timeout=$3
  shift 3

  if [ "${FIVEOS_MIP_TIMEOUT:-}" != "" ]; then
    timeout=$FIVEOS_MIP_TIMEOUT
  fi

  if [ "$#" -eq 0 ]; then
    _mip_out "[ERROR] No verification predicate was supplied for $step."
    _mip_mark_waiting "$step" "missing predicate"
    return 3
  fi

  _mip_eval "$@"
  status=$?
  if [ "$status" -eq 0 ]; then
    if [ "$(state_manual_get "${FIVEOS_HOME:-}" "$step" 2>/dev/null || true)" = "verified" ]; then
      _mip_out "$(_mip_msg "[OK] $step already complete." "[OK] $step は完了済みです。")"
    else
      _mip_out "$(_mip_msg "[OK] $step COMPLETE — $title" "[OK] $step 完了 — $title")"
    fi
    _mip_mark_verified "$step"
    return 0
  fi
  if [ "$status" -eq 2 ]; then
    mip_render "$step" "$title"
    _mip_out ""
    _mip_out "$(_mip_msg "[BLOCKED] $step — permission was denied." "[BLOCKED] $step — 許可が拒否されました。")"
    _mip_out "$(_mip_msg "This blocks the related readiness gate. Change the setting above," "関連する準備完了ゲートがブロックされます。上記の設定を変更し、")"
    _mip_out "$(_mip_msg "then run the same command again. Nothing was deleted." "同じコマンドを再実行してください。何も削除していません。")"
    _mip_mark_denied "$step"
    return 3
  fi

  mip_render "$step" "$title"

  if ! _mip_is_interactive; then
    _mip_mark_waiting "$step" "noninteractive step pending"
    return 3
  fi

  if ! { exec 9<"$FIVEOS_MIP_TTY"; } 2>/dev/null; then
    _mip_out "No terminal is available to read your choice. Stopping safely."
    _mip_mark_waiting "$step" "no terminal for manual step"
    return 3
  fi

  start=$(date +%s)
  next_poll=$start
  last_report=0
  while :; do
    now=$(date +%s)
    elapsed=$((now - start))

    if [ "$now" -ge "$next_poll" ]; then
      _mip_eval "$@"
      status=$?
      if [ "$status" -eq 0 ]; then
        exec 9<&-
        _mip_out "$(_mip_msg "[OK] $step COMPLETE — $title" "[OK] $step 完了 — $title")"
        _mip_mark_verified "$step"
        return 0
      fi
      if [ "$status" -eq 2 ]; then
        exec 9<&-
        _mip_out "$(_mip_msg "[BLOCKED] $step — permission was denied." "[BLOCKED] $step — 許可が拒否されました。")"
        _mip_mark_denied "$step"
        return 3
      fi
      next_poll=$((now + FIVEOS_MIP_POLL_FIRST))
      if [ "$elapsed" -ge 60 ]; then
        next_poll=$((now + FIVEOS_MIP_POLL_LATER))
      fi
    fi

    if [ "$elapsed" -ge "$timeout" ]; then
      exec 9<&-
      _mip_out "$(_mip_msg "[WAITING] $step — permission not detected after ${timeout}s." "[WAITING] $step — ${timeout}秒経過しても許可を検出できません。")"
      _mip_out "$(_mip_msg "The step is saved. Run the same command again to resume here." "この手順は保存されています。同じコマンドを再実行するとここから再開します。")"
      _mip_mark_waiting "$step" "timeout after ${timeout}s"
      return 3
    fi

    key=""
    if IFS= read -r -n 1 -s -t 1 key <&9; then
      mip_handle_key "$key"
      key_status=$?
      if [ "$key_status" -eq 3 ]; then
        exec 9<&-
        _mip_mark_waiting "$step" "stopped by the user"
        return 3
      fi
      if [ "$MIP_REPRINT" = "1" ]; then
        mip_render "$step" "$title"
        MIP_REPRINT=0
      fi
    fi

    if [ "$((elapsed % 5))" -eq 0 ] && [ "$elapsed" -ne "$last_report" ]; then
      _mip_out "$(_mip_msg "Waiting... ${elapsed}s  (I will continue as soon as the check passes)" "待機中... ${elapsed}s（確認が通れば自動で続行します）")"
      last_report=$elapsed
    fi
  done
}

# Japanese catalog; sourced unconditionally, selected at render time.
_mip_ja_catalog="$(dirname "${BASH_SOURCE[0]}")/manual-ja.sh"
if [ -f "$_mip_ja_catalog" ]; then
  . "$_mip_ja_catalog"
fi
