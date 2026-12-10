#!/usr/bin/env sh
# zed-deepseek-launch.sh — launch Zed with DeepSeek and muse available together.
#
# The client (Claude Code / Claude Agent) sends one credential, so the two
# providers are separated by the local proxy: the DeepSeek key stays in the
# agent environment and is passed through unchanged to DeepSeek; the Meta key
# is delivered to the proxy on an anonymous stdin pipe and is never exported,
# written to a log, a ready file, or a command-line argument of the proxy.
set -eu

usage() {
  cat <<'USAGE'
Usage:
  zed-deepseek-launch.sh <DEEPSEEK_API_KEY> <META_API_KEY> [-- <zed args...>]

Keys:
  <DEEPSEEK_API_KEY>  Client credential. Exported as ANTHROPIC_AUTH_TOKEN and
                      forwarded unchanged to https://api.deepseek.com/anthropic.
  <META_API_KEY>      Credential used by the proxy only. It is used only for
                      muse-ember-1.1 on the local Meta proxy. It is never exported
                      to the agent, never
                      placed in the proxy argv or environment, never written to
                      the log or ready file. It reaches the proxy through an
                      anonymous stdin pipe (equivalent to an inherited FD).

Routing:
  deepseek-flash / deepseek-*  -> literal pass-through to
                                  https://api.deepseek.com/anthropic
                                  (method, path, query, headers, request bytes and
                                  response bytes are unchanged; no decoration,
                                  no usage rewrite, no turn coalescing)
  muse-ember-1.1               -> local proxy -> https://api.meta.ai
                                  with the Meta conversion and decoration

Model picker (Zed Claude Agent):
  Default / sonnet / opus / fable = deepseek-flash
  haiku                           = muse-ember-1.1
  Effort: deepseek-flash = high; muse-ember-1.1 = max (the proxy enforces
  max upstream for muse; DeepSeek keeps the client effort).
  Select the row once; the request model chooses the route automatically.

Compatibility:
  -M muse without a Meta key in conver.js falls back to -k, but this launcher
  always requires both keys because it serves both models in one session.

Examples:
  ./zed-deepseek-launch.sh sk-deepseek-xxxx sk-meta-xxxx
  ./zed-deepseek-launch.sh sk-deepseek-xxxx sk-meta-xxxx -- ~/src/my-project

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
if [ "${1-}" = "" ] || [ "${2-}" = "" ]; then
  usage >&2
  exit 1
fi

DEEPSEEK_API_KEY=$1
META_API_KEY=$2
shift 2
if [ "${1-}" = "--" ]; then
  shift || true
fi

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(dirname -- "$SCRIPT_DIR")
. "$REPO_ROOT/scripts/lib/zed-proxy-launch.sh"

zed_require_node
zed_proxy_traps

# PX-498: the proxy resolves the effort intent at startup, before the children.
export CLAUDE_CODE_EFFORT_LEVEL="high"
zed_proxy_start "$ZED_META_UPSTREAM" "$ZED_DEEPSEEK_UPSTREAM" "$META_API_KEY"

# The Meta key has done its only job. Drop it from the shell so no child can
# inherit it by accident; the proxy already holds it in memory.
unset META_API_KEY

export ANTHROPIC_BASE_URL="http://127.0.0.1:$ZED_PROXY_PORT"
export ANTHROPIC_AUTH_TOKEN="$DEEPSEEK_API_KEY"
export ANTHROPIC_MODEL="deepseek-flash"
export ANTHROPIC_DEFAULT_MODEL="deepseek-flash"
export ANTHROPIC_DEFAULT_OPUS_MODEL="deepseek-flash"
export ANTHROPIC_DEFAULT_SONNET_MODEL="deepseek-flash"
export ANTHROPIC_DEFAULT_HAIKU_MODEL="muse-ember-1.1"
export ANTHROPIC_DEFAULT_HAIKU_MODEL_NAME="muse-ember-1.1"
export ANTHROPIC_DEFAULT_FABLE_MODEL="deepseek-flash"
export CLAUDE_CODE_SUBAGENT_MODEL="deepseek-flash"
export CLAUDE_CODE_MAX_CONTEXT_TOKENS=1048576

echo "zed-deepseek-launch: proxy on http://127.0.0.1:$ZED_PROXY_PORT (deepseek pass-through, muse via Meta)" >&2

if ! ZED_CMD=$(zed_find_zed); then
  echo "Could not find the Zed launcher command." >&2
  echo "Install the 'zed' CLI, or edit this script to point to your Zed executable." >&2
  exit 1
fi

zed_launch_and_wait "$ZED_CMD" "$@"
zed_proxy_stop
trap - EXIT INT TERM HUP
exit 0
