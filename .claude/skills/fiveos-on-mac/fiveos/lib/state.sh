#!/bin/bash
# Durable installation state.
#
# The manifest is the single source of truth. It is written atomically and is
# never trusted blindly: callers re-verify the facts it records. Schema
# migrations preserve the prior manifest as manifest.json.bak.

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi

state_manifest_path() {
  printf '%s/state/manifest.json' "$1"
}

state_manifest() {
  state_manifest_path "$1"
}

_state_default_manifest() {
  home=$1
  version=$2
  installation_id=$(new_installation_id)
  [ -n "$installation_id" ] || installation_id="fiveos-$(date +%s)-$$"
  vm_root=${FIVEOS_VM_DIR:-"$HOME/FiveOS-VMs"}
  created=$(now_iso)
  cat <<EOF
{
  "schema_version": 1,
  "implementation_version": "$version",
  "installation_id": "$installation_id",
  "created_at": "$created",
  "updated_at": "$created",
  "paths": {
    "state_root": "$home",
    "vm_root": "$vm_root",
    "payload": "$home/payload",
    "images": "$home/cache/downloads"
  },
  "host": {},
  "fusion": {},
  "network": {},
  "vms": {},
  "ssh": { "aliases": {}, "host_key_fingerprints": {} },
  "images": {},
  "tools": {},
  "container": {},
  "stages": {},
  "manual_steps": {},
  "audio": { "approvals": {} },
  "ownership": { "created": [], "adopted": [] },
  "secret_refs": {}
}
EOF
}

_state_migrate() {
  home=$1
  version=$2
  manifest=$(state_manifest_path "$home")
  backup="$manifest.bak"
  cp "$manifest" "$backup" || return 1
  chmod 600 "$backup"

  temporary="$manifest.tmp.$$"
  jq --arg version "$version" '
    .schema_version = 1
    | .implementation_version //= $version
    | .stages //= {}
    | .manual_steps //= {}
    | .paths //= {}
    | .host //= {}
    | .fusion //= {}
    | .network //= {}
    | .network.private_subnet //= .network.vmnet1_subnet
    | .network.vmnet1_subnet //= .network.private_subnet
    | .vms //= {}
    | .ssh //= { "aliases": {}, "host_key_fingerprints": {} }
    | .images //= {}
    | .tools //= {}
    | .container //= {}
    | .audio //= { "approvals": {} }
    | .ownership //= { "created": [], "adopted": [] }
    | .secret_refs //= {}
    | .updated_at = (now | todateiso8601)
  ' "$manifest" > "$temporary" || { rm -f "$temporary"; return 1; }
  chmod 600 "$temporary"
  mv -f "$temporary" "$manifest"
}

state_init() {
  home=$1
  version=${2:-$FIVEOS_VERSION}
  mkdir -p "$home/state" "$home/logs" "$home/keys" "$home/ssh" \
    "$home/cache/downloads" "$home/payload" "$home/run" "$home/src" || return 1
  chmod 700 "$home" "$home/keys" "$home/run" 2>/dev/null || true

  manifest=$(state_manifest_path "$home")
  if [ -f "$manifest" ]; then
    if ! jq empty "$manifest" >/dev/null 2>&1; then
      log_error "State manifest is not valid JSON: $manifest"
      return 4
    fi
    schema=$(jq -r '.schema_version // 0' "$manifest" 2>/dev/null)
    case "$schema" in
      ''|*[!0-9]*)
        log_error "State manifest has an invalid schema version."
        return 4
        ;;
    esac
    if [ "$schema" -gt "$FIVEOS_SCHEMA_VERSION" ]; then
      log_error "State manifest schema $schema is newer than this implementation."
      return 4
    fi
    if [ "$schema" -lt "$FIVEOS_SCHEMA_VERSION" ]; then
      log_warn "Migrating state manifest schema $schema to $FIVEOS_SCHEMA_VERSION."
      _state_migrate "$home" "$version" || return 4
    fi
    return 0
  fi

  _state_default_manifest "$home" "$version" | atomic_write "$manifest" || return 1
  return 0
}

state_validate() {
  manifest=$(state_manifest_path "$1")
  jq empty "$manifest" >/dev/null 2>&1
}

# One canonical network model. Every listener, route, and static address is
# validated against it. A missing field is a repair condition, never a default.
network_validate() {
  home=$1
  host_ip=$(state_get "$home" '.network.host_ip' 2>/dev/null || true)
  private_subnet=$(state_get "$home" '(.network.private_subnet // .network.vmnet1_subnet)' 2>/dev/null || true)
  windows_ip=$(state_get "$home" '.network.windows_ip' 2>/dev/null || true)
  ubuntu_ip=$(state_get "$home" '.network.ubuntu_ip' 2>/dev/null || true)
  gateway=$(state_get "$home" '.network.nat_gateway' 2>/dev/null || true)
  if [ -z "$host_ip" ] || [ -z "$private_subnet" ] || [ -z "$windows_ip" ] || [ -z "$ubuntu_ip" ] || [ -z "$gateway" ]; then
    log_error "NETWORK_STATE_INVALID: host_ip, private_subnet, windows_ip, ubuntu_ip, and gateway are required."
    return 1
  fi
  return 0
}

state_get() {
  home=$1
  expression=$2
  manifest=$(state_manifest_path "$home")
  [ -f "$manifest" ] || return 1
  json_get_file "$manifest" "$expression"
}

state_set() {
  home=$1
  expression=$2
  value=$3
  manifest=$(state_manifest_path "$home")
  json_set_file "$manifest" "$expression" "$value" || return 1
  json_set_file "$manifest" '.updated_at' "$(now_iso)" >/dev/null 2>&1 || true
  return 0
}

state_set_json() {
  home=$1
  expression=$2
  value=$3
  manifest=$(state_manifest_path "$home")
  json_set_json_file "$manifest" "$expression" "$value" || return 1
  json_set_file "$manifest" '.updated_at' "$(now_iso)" >/dev/null 2>&1 || true
  return 0
}

state_stage_set() {
  home=$1
  stage=$2
  stage_state=$3
  evidence=${4:-'{}'}
  manifest=$(state_manifest_path "$home")
  temporary="$manifest.tmp.$$"
  jq --arg stage "$stage" --arg state "$stage_state" --argjson evidence "$evidence" \
    '.stages[$stage] = { "state": $state, "evidence": $evidence, "updated_at": (now | todateiso8601) }
     | .updated_at = (now | todateiso8601)' \
    "$manifest" > "$temporary" || { rm -f "$temporary"; return 1; }
  chmod 600 "$temporary"
  mv -f "$temporary" "$manifest"
}

state_stage_state() {
  home=$1
  stage=$2
  state_get "$home" ".stages[\"$stage\"].state // \"absent\""
}

state_manual_set() {
  home=$1
  step=$2
  step_state=$3
  note=${4:-}
  manifest=$(state_manifest_path "$home")
  temporary="$manifest.tmp.$$"
  if [ "$step_state" = "verified" ]; then
    jq --arg step "$step" --arg state "$step_state" --arg note "$note" \
      '.manual_steps[$step] = {
         "state": $state,
         "note": $note,
         "updated_at": (now | todateiso8601),
         "verified_at": (now | todateiso8601)
       }
       | .updated_at = (now | todateiso8601)' \
      "$manifest" > "$temporary" || { rm -f "$temporary"; return 1; }
  else
    jq --arg step "$step" --arg state "$step_state" --arg note "$note" \
      '.manual_steps[$step] = {
         "state": $state,
         "note": $note,
         "updated_at": (now | todateiso8601)
       }
       | .updated_at = (now | todateiso8601)' \
      "$manifest" > "$temporary" || { rm -f "$temporary"; return 1; }
  fi
  chmod 600 "$temporary"
  mv -f "$temporary" "$manifest"
}

state_manual_get() {
  home=$1
  step=$2
  state_get "$home" ".manual_steps[\"$step\"].state // \"absent\""
}

state_manual_note() {
  home=$1
  step=$2
  state_get "$home" ".manual_steps[\"$step\"].note // \"\""
}

# Records a gate outcome without discarding the legacy manual_steps fields.
state_gate_set() {
  home=$1
  step=$2
  step_state=$3
  attempts=${4:-0}
  evidence=${5:-}
  note=${6:-}
  manifest=$(state_manifest_path "$home")
  temporary="$manifest.tmp.$$"
  jq --arg step "$step" --arg state "$step_state" --argjson attempts "$attempts" \
     --arg evidence "$evidence" --arg note "$note" \
    '.manual_steps[$step] = ((.manual_steps[$step] // {})
       + {
           "state": $state,
           "attempts": $attempts,
           "evidence_sha256": $evidence,
           "note": $note,
           "updated_at": (now | todateiso8601)
         })
     | if $state == "verified" then
         .manual_steps[$step].verified_at = (now | todateiso8601)
       else .
       end
     | .updated_at = (now | todateiso8601)' \
    "$manifest" > "$temporary" || { rm -f "$temporary"; return 1; }
  chmod 600 "$temporary"
  mv -f "$temporary" "$manifest"
}

state_pending_ids() {
  home=$1
  state_get "$home" '
    .manual_steps
    | to_entries
    | map(select(.value.state != "verified" and .value.state != "skipped") | .key)
    | join(" ")
  '
}

state_record_created() {
  home=$1
  resource=$2
  manifest=$(state_manifest_path "$home")
  temporary="$manifest.tmp.$$"
  jq --arg resource "$resource" \
    '.ownership.created = ((.ownership.created // []) + [$resource] | unique)
     | .updated_at = (now | todateiso8601)' \
    "$manifest" > "$temporary" || { rm -f "$temporary"; return 1; }
  chmod 600 "$temporary"
  mv -f "$temporary" "$manifest"
}

state_record_adopted() {
  home=$1
  resource=$2
  manifest=$(state_manifest_path "$home")
  temporary="$manifest.tmp.$$"
  jq --arg resource "$resource" \
    '.ownership.adopted = ((.ownership.adopted // []) + [$resource] | unique)
     | .updated_at = (now | todateiso8601)' \
    "$manifest" > "$temporary" || { rm -f "$temporary"; return 1; }
  chmod 600 "$temporary"
  mv -f "$temporary" "$manifest"
}
