#!/bin/bash
# Machine-readable gate registry and read-only gate dispatch.
#
# The registry is the single owner of gate class, text, and verification name.
# This library never mutates state: verification is read-only by contract.
#

set -u

GATE_LIB_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
if [ -z "${FIVEOS_PROJECT_DIR:-}" ]; then
  FIVEOS_PROJECT_DIR=$(cd "$GATE_LIB_DIR/.." && pwd)
fi
GATE_REGISTRY=${FIVEOS_GATE_REGISTRY:-"$FIVEOS_PROJECT_DIR/gates.json"}

GATE_CLASS_AUTO="auto"
GATE_CLASS_CONSENT="consent"
GATE_CLASS_GUI="gui"
GATE_CLASS_PORTAL="portal"
GATE_CLASS_OOBE="oobe"
GATE_CLASS_REBOOT="reboot"
GATE_CLASS_HARDWARE="hardware"
GATE_CLASS_EXTERNAL="external"

GATE_PASS=0
GATE_DENIED=2
GATE_PENDING=3
GATE_UNKNOWN=4
GATE_REFUSED=4
GATE_FAILED=5

GATE_ID=""
GATE_STAGE=""
GATE_CLASS=""
GATE_TITLE=""
GATE_WHY=""
GATE_ACTIONS_JSON="[]"
GATE_VERIFY=""
GATE_TIMEOUT=""
GATE_FALLBACKS_JSON="[]"
GATE_SAFETY_JSON="[]"

gate_registry_validate() {
  [ -f "$GATE_REGISTRY" ] || return 1
  jq -e '
    .schema == "fiveos-gates/v1"
    and (.steps | type == "array")
    and (.steps | length > 0)
    and all(.steps[];
      (.id | type == "string")
      and (.stage | type == "string")
      and (.class | type == "string")
      and (.title.en | type == "string")
      and (.why.en | type == "string")
      and (.actions | type == "array")
      and (.verify.name | type == "string")
      and (.timeout_seconds | type == "number")
    )
  ' "$GATE_REGISTRY" >/dev/null 2>&1
}

gate_ids() {
  jq -r '.steps[].id' "$GATE_REGISTRY" 2>/dev/null
}

gate_info() {
  id=$1
  [ -n "$id" ] || return "$GATE_UNKNOWN"
  entry=$(jq -c --arg id "$id" '.steps[] | select(.id == $id)' "$GATE_REGISTRY" 2>/dev/null)
  [ -n "$entry" ] || return "$GATE_UNKNOWN"
  GATE_ID=$(printf '%s' "$entry" | jq -r '.id')
  GATE_STAGE=$(printf '%s' "$entry" | jq -r '.stage')
  GATE_CLASS=$(printf '%s' "$entry" | jq -r '.class')
  GATE_TITLE=$(printf '%s' "$entry" | jq -r '.title.en')
  GATE_WHY=$(printf '%s' "$entry" | jq -r '.why.en')
  GATE_ACTIONS_JSON=$(printf '%s' "$entry" | jq -c '.actions')
  GATE_VERIFY=$(printf '%s' "$entry" | jq -r '.verify.name')
  GATE_TIMEOUT=$(printf '%s' "$entry" | jq -r '.timeout_seconds')
  GATE_FALLBACKS_JSON=$(printf '%s' "$entry" | jq -c '.fallbacks // []')
  GATE_SAFETY_JSON=$(printf '%s' "$entry" | jq -c '.safety // []')
  return 0
}

gate_check() {
  id=$1
  gate_info "$id" || return "$GATE_UNKNOWN"
  if ! declare -F "manual_check_$id" >/dev/null 2>&1; then
    return "$GATE_UNKNOWN"
  fi
  "manual_check_$id" >/dev/null 2>&1
  status=$?
  case "$status" in
    0) return "$GATE_PASS" ;;
    2) return "$GATE_DENIED" ;;
    5) return "$GATE_FAILED" ;;
  esac
  # A recorded denial is a blocker even when the predicate cannot observe it.
  if command -v state_manual_get >/dev/null 2>&1 && [ -n "${FIVEOS_HOME:-}" ]; then
    if [ "$(state_manual_get "$FIVEOS_HOME" "$id" 2>/dev/null || true)" = "denied" ]; then
      return "$GATE_DENIED"
    fi
  fi
  return "$GATE_PENDING"
}

gate_status_json() {
  id=$1
  status=$2
  evidence=${3:-}
  jq -c -n \
    --arg id "$id" \
    --arg status "$status" \
    --arg evidence "$evidence" \
    --arg checked_at "$(now_iso 2>/dev/null || date -u +%Y-%m-%dT%H:%M:%SZ)" \
    '{schema:"fiveos-gate-check/v1", id:$id, status:$status, checked_at:$checked_at, evidence:$evidence, next:(if $status == "passed" then "resume" elif $status == "denied" then "blocked" elif $status == "infrastructure" then "repair" else "wait" end)}'
}

gate_status_name() {
  case "$1" in
    0) printf 'passed' ;;
    2) printf 'denied' ;;
    3) printf 'pending' ;;
    4) printf 'unknown' ;;
    5) printf 'infrastructure' ;;
    *) printf 'error' ;;
  esac
}

gate_pending_json() {
  home=${1:-${FIVEOS_HOME:-}}
  stage=${2:-}
  reboot=${3:-false}
  file="$home/state/pending_steps"
  entries=""
  if [ -f "$file" ]; then
    while IFS= read -r id; do
      [ -n "$id" ] || continue
      gate_info "$id" || continue
      entry=$(jq -c -n \
        --arg id "$GATE_ID" \
        --arg class "$GATE_CLASS" \
        --arg title "$GATE_TITLE" \
        --arg verify "$GATE_VERIFY" \
        --argjson fallbacks "$GATE_FALLBACKS_JSON" \
        '{id:$id, class:$class, title:{en:$title}, verify:$verify, fallbacks:$fallbacks}')
      entries="$entries$entry"
    done < "$file"
  fi
  # A keychain consent or console requirement is a first-class pending gate even
  # when the legacy pending_steps file is empty.
  for flag in K01 G01; do
    case "$flag" in
      K01) [ "$(state_get "$home" '.windows.keychain_consent' 2>/dev/null || true)" = "pending" ] || continue ;;
      G01) [ "$(state_get "$home" '.windows.console_required' 2>/dev/null || true)" = "pending" ] || continue ;;
    esac
    printf '%s' "$entries" | grep -q "\"id\":\"$flag\"" && continue
    gate_info "$flag" || continue
    entry=$(jq -c -n \
      --arg id "$GATE_ID" \
      --arg class "$GATE_CLASS" \
      --arg title "$GATE_TITLE" \
      --arg verify "$GATE_VERIFY" \
      --argjson fallbacks "$GATE_FALLBACKS_JSON" \
      '{id:$id, class:$class, title:{en:$title}, verify:$verify, fallbacks:$fallbacks}')
    entries="$entries$entry"
  done
  jq -c -n \
    --arg stage "$stage" \
    --argjson pending "[$entries]" \
    --argjson requires_reboot "$reboot" \
    '{schema:"fiveos-pending/v1", stage:$stage, pending:$pending, resume_command:"./5os-up.sh --noninteractive", requires_reboot:$requires_reboot}'
}

gate_auto_M03() {
  app=${FIVEOS_FUSION_APP:-/Applications/VMware Fusion.app}
  [ -d "$app" ] || return 1
  xattr -dr com.apple.quarantine "$app" >/dev/null 2>&1 || true
  open -a "$app" >/dev/null 2>&1 || true
  manual_check_M03
}

gate_auto_X01() {
  command -v xorriso >/dev/null 2>&1 && return 0
  command -v brew >/dev/null 2>&1 || return 1
  HOMEBREW_NO_AUTO_UPDATE=1 brew install xorriso >/dev/null 2>&1 || return 1
  manual_check_X01
}

gate_auto_step() {
  id=$1
  gate_info "$id" || return "$GATE_REFUSED"
  case "$GATE_CLASS" in
    "$GATE_CLASS_AUTO")
      if declare -F "gate_auto_$id" >/dev/null 2>&1; then
        "gate_auto_$id"
        status=$?
        [ "$status" -eq 0 ] && return "$GATE_PASS"
        return "$GATE_FAILED"
      fi
      return "$GATE_FAILED"
      ;;
    "$GATE_CLASS_REBOOT")
      return "$GATE_REFUSED"
      ;;
    "$GATE_CLASS_CONSENT"|"$GATE_CLASS_GUI"|"$GATE_CLASS_PORTAL"|"$GATE_CLASS_OOBE"|"$GATE_CLASS_HARDWARE"|"$GATE_CLASS_EXTERNAL")
      return "$GATE_PENDING"
      ;;
    *)
      return "$GATE_REFUSED"
      ;;
  esac
}

gate_auto_status_json() {
  id=$1
  status=$2
  reason=${3:-}
  jq -c -n --arg id "$id" --arg status "$status" --arg reason "$reason" \
    '{schema:"fiveos-auto-step/v1", id:$id, status:$status, privileged:false, reason:$reason}'
}

gate_ledger_set() {
  home=$1
  id=$2
  status=$3
  attempts=$4
  evidence=$5
  note=${6:-}
  if declare -F state_gate_set >/dev/null 2>&1; then
    state_gate_set "$home" "$id" "$status" "$attempts" "$evidence" "$note"
    return $?
  fi
  return 1
}

gate_list() {
  id=1
  gate_ids | while IFS= read -r gate_id; do
    if gate_info "$gate_id"; then
      printf '%s\t%s\t%s\n' "$GATE_ID" "$GATE_CLASS" "$GATE_TITLE"
    fi
    id=$((id + 1))
  done
}
