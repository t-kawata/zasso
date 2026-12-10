#!/usr/bin/env sh
# zed-meta-launch.sh — launch Zed with the muse-only Meta proxy.
#
# Why the proxy: muse-ember-1.1 emits commentary text and tool calls as
# separate Responses items; Meta's Anthropic-compatible endpoint flattens a
# commentary-only response into stop_reason "end_turn", so Claude Code ends
# the turn mid-work. The proxy coalesces those turns upstream and hands
# Claude Code one continuous turn.
#
# This launcher is the muse-only path. For a session that offers both
# deepseek-flash and muse-ember-1.1, use zed-deepseek-launch.sh instead.
set -eu

usage() {
  cat <<'USAGE'
Usage:
  zed-meta-launch.sh <META_API_KEY> [-- <zed args...>]

Keys:
  <META_API_KEY>  Meta credential. Exported as ANTHROPIC_AUTH_TOKEN and
                  forwarded to https://api.meta.ai through the local proxy.
                  The proxy receives it from the client, never stores it.

Scope:
  This launcher is muse-only: every logical model maps to muse-ember-1.1 at
  max reasoning effort. Use zed-deepseek-launch.sh for one session that offers
  deepseek-flash (default, high effort) and muse-ember-1.1 together, with a
  literal DeepSeek pass-through.

What it does:
  - starts the Meta turn-coalescing proxy (loopback, ephemeral port)
  - points Claude Code / Claude Agent at the proxy via ANTHROPIC_BASE_URL
  - launches Zed from the same environment
  - stops the proxy when Zed (or this script) stops; no orphan proxy

Examples:
  ./zed-meta-launch.sh sk-meta-xxxx
  ./zed-meta-launch.sh sk-meta-xxxx -- ~/src/my-project

Notes:
  - Works in POSIX sh on macOS, Linux, and Windows Git Bash/MSYS/Cygwin/WSL.
  - On native Windows PowerShell/cmd.exe, run this via Git Bash or WSL.
  - Requires Node >= 18 (the proxy has zero npm dependencies).
USAGE
}

if [ "${1-}" = "-h" ] || [ "${1-}" = "--help" ]; then
  usage
  exit 0
fi
if [ "${1-}" = "" ]; then
  usage >&2
  exit 1
fi

META_API_KEY=$1
shift || true
if [ "${1-}" = "--" ]; then
  shift || true
fi

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(dirname -- "$SCRIPT_DIR")
. "$REPO_ROOT/scripts/lib/zed-proxy-launch.sh"

zed_require_node
zed_proxy_traps

# This launcher serves only muse-ember-1.1, so the client intent is max.
# The proxy also enforces max upstream for muse.
export CLAUDE_CODE_EFFORT_LEVEL="max"
zed_proxy_start "$ZED_META_UPSTREAM" "" ""

export ANTHROPIC_BASE_URL="http://127.0.0.1:$ZED_PROXY_PORT"
export ANTHROPIC_AUTH_TOKEN="$META_API_KEY"
export ANTHROPIC_MODEL="muse-ember-1.1"
export ANTHROPIC_DEFAULT_OPUS_MODEL="muse-ember-1.1"
export ANTHROPIC_DEFAULT_SONNET_MODEL="muse-ember-1.1"
export ANTHROPIC_DEFAULT_HAIKU_MODEL="muse-ember-1.1"
export CLAUDE_CODE_SUBAGENT_MODEL="muse-ember-1.1"
export CLAUDE_CODE_MAX_CONTEXT_TOKENS=1048576

echo "zed-meta-launch: meta proxy on http://127.0.0.1:$ZED_PROXY_PORT (upstream https://api.meta.ai)" >&2

if ! ZED_CMD=$(zed_find_zed); then
  echo "Could not find the Zed launcher command." >&2
  echo "Install the 'zed' CLI, or edit this script to point to your Zed executable." >&2
  exit 1
fi

zed_launch_and_wait "$ZED_CMD" "$@"
zed_proxy_stop
trap - EXIT INT TERM HUP
exit 0
