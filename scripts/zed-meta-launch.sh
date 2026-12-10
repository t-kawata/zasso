#!/usr/bin/env sh
# zed-meta-launch.sh — launch Zed with Claude Code routed through the local
# Meta turn-coalescing proxy.
#
# Why the proxy: muse-ember-1.1 emits commentary text and tool calls as
# separate Responses items; Meta's Anthropic-compatible endpoint flattens a
# commentary-only response into stop_reason "end_turn", so Claude Code ends
# the turn mid-work. The proxy (tools/conver/src/meta-proxy.ts, shipped as
# meta-proxy.js beside conver.js) coalesces those turns upstream and hands
# Claude Code one continuous turn. It binds loopback only, forwards the
# client's credential without storing it, and needs no npm dependencies.
#
# Lifecycle: this shell owns the proxy. Traps kill it on exit/interrupt,
# the proxy also watches this script's pid (--watch-parent) so even a
# SIGKILL cannot orphan it, and the script polls the Zed process so the
# proxy stops when Zed stops.
set -eu

usage() {
  cat <<'USAGE'
Usage:
  zed-meta-launch.sh <META_API_KEY> [-- <zed args...>]

Examples:
  ./zed-meta-launch.sh sk-xxxx
  ./zed-meta-launch.sh sk-xxxx -- ~/src/my-project

What it does:
  - starts the Meta turn-coalescing proxy (loopback, ephemeral port)
  - points Claude Code / Claude Agent at the proxy via ANTHROPIC_BASE_URL
  - launches Zed from the same environment
  - stops the proxy when Zed (or this script) stops; no orphan proxy

Notes:
  - Works in POSIX sh on macOS, Linux, and Windows Git Bash/MSYS/Cygwin/WSL.
  - On native Windows PowerShell/cmd.exe, run this via Git Bash or WSL.
  - Requires Node >= 18 (proxy has zero npm dependencies).
USAGE
}

if [ "${1-}" = "" ] || [ "${1-}" = "-h" ] || [ "${1-}" = "--help" ]; then
  usage
  exit 0
fi

META_API_KEY=$1
shift || true

if [ "${1-}" = "--" ]; then
  shift || true
fi

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(dirname -- "$SCRIPT_DIR")

print_node_guidance() {
  echo "error: Node.js >= 18 is required for the Meta proxy but was not found (or is too old)." >&2
  echo "Run these commands (complete, copy-paste ready), then re-run:" >&2
  echo "  node --version    # >= 18 required" >&2
  case "$(uname -s 2>/dev/null || echo unknown)" in
    Darwin)
      echo "  brew install node" >&2
      echo "  # or download the macOS installer from https://nodejs.org/en/download/macos" >&2
      ;;
    Linux)
      echo "  sudo apt-get update && sudo apt-get install -y nodejs" >&2
      echo "  # other distros: install Node.js >= 18 from https://nodejs.org/en/download" >&2
      ;;
    MINGW*|MSYS*|CYGWIN*)
      echo "  winget install OpenJS.NodeJS.LTS" >&2
      ;;
    *)
      echo "  # install Node.js >= 18 from https://nodejs.org/en/download" >&2
      ;;
  esac
}

if ! command -v node >/dev/null 2>&1; then
  print_node_guidance
  exit 1
fi
if ! node -e 'process.exit(parseInt(process.versions.node, 10) >= 18 ? 0 : 1)'; then
  echo "error: Node.js $(node --version) is too old for the Meta proxy (>= 18 required)." >&2
  print_node_guidance
  exit 1
fi

PROXY_JS=""
for candidate in \
  "$REPO_ROOT/tools/conver/.claude/scripts/conver/meta-proxy.js" \
  "$REPO_ROOT/tools/conver/dist/meta-proxy.js"
do
  if [ -f "$candidate" ]; then
    PROXY_JS=$candidate
    break
  fi
done

if [ -z "$PROXY_JS" ]; then
  echo "error: meta-proxy.js not found (looked in tools/conver/.claude/scripts/conver/ and tools/conver/dist/)." >&2
  echo "Run these commands (complete, copy-paste ready), then re-run:" >&2
  echo "  node --version    # >= 22 required to build conver" >&2
  echo "  cd \"$REPO_ROOT/tools/conver\" && node scripts/build-conver.mjs --outfile=dist/conver.js && cp dist/conver.js dist/meta-proxy.js .claude/scripts/conver/" >&2
  exit 1
fi

READY_FILE=$(mktemp "${TMPDIR:-/tmp}/zed-meta-proxy.ready.XXXXXX")
PROXY_LOG=$(mktemp "${TMPDIR:-/tmp}/zed-meta-proxy.log.XXXXXX")
PROXY_PID=""

cleanup_proxy() {
  if [ -n "${PROXY_PID:-}" ]; then
    kill "$PROXY_PID" 2>/dev/null || true
    PROXY_PID=""
  fi
  rm -f "$READY_FILE" "$PROXY_LOG" ${ZED_DONE:+"$ZED_DONE"}
}
trap cleanup_proxy EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

# PX-498: export the effort intent BEFORE spawning the proxy so the proxy
# process itself resolves CLAUDE_CODE_EFFORT_LEVEL (the same intent Claude
# Code children receive below). Exporting after spawn would leave the
# proxy without the operator intent.
export CLAUDE_CODE_EFFORT_LEVEL="high"

node "$PROXY_JS" --upstream https://api.meta.ai --watch-parent $$ >"$READY_FILE" 2>"$PROXY_LOG" &
PROXY_PID=$!

PORT=""
attempt=0
while [ "$attempt" -lt 50 ]; do
  if ! kill -0 "$PROXY_PID" 2>/dev/null; then
    echo "error: meta proxy exited during startup:" >&2
    cat "$PROXY_LOG" >&2 || true
    exit 1
  fi
  if [ -s "$READY_FILE" ]; then
    PORT=$(sed -n 's/.*"port":\([0-9][0-9]*\).*/\1/p' "$READY_FILE" | head -n 1)
    if [ -n "$PORT" ]; then
      break
    fi
  fi
  sleep 0.2 2>/dev/null || sleep 1
  attempt=$((attempt + 1))
done

if [ -z "$PORT" ]; then
  echo "error: meta proxy did not become ready within 10s:" >&2
  cat "$PROXY_LOG" >&2 || true
  exit 1
fi

if command -v curl >/dev/null 2>&1; then
  if ! curl -fsS -m 3 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; then
    echo "error: meta proxy health check failed:" >&2
    cat "$PROXY_LOG" >&2 || true
    exit 1
  fi
fi

echo "zed-meta-launch: meta proxy on http://127.0.0.1:$PORT (upstream https://api.meta.ai)" >&2

# Claude Code is pointed at the proxy; the proxy forwards to Meta's
# Responses endpoint. The credential is passed through, never stored.
export ANTHROPIC_BASE_URL="http://127.0.0.1:$PORT"
export ANTHROPIC_AUTH_TOKEN="$META_API_KEY"

# Claude Code 内部の論理モデル → Meta 実モデルのマッピング
export ANTHROPIC_MODEL="muse-ember-1.1"
export ANTHROPIC_DEFAULT_OPUS_MODEL="muse-ember-1.1"
export ANTHROPIC_DEFAULT_SONNET_MODEL="muse-ember-1.1"
export ANTHROPIC_DEFAULT_HAIKU_MODEL="muse-ember-1.1"
export CLAUDE_CODE_SUBAGENT_MODEL="muse-ember-1.1"
export CLAUDE_CODE_MAX_CONTEXT_TOKENS=1048576

ZED_CMD=""
if command -v zed >/dev/null 2>&1; then
  ZED_CMD="zed"
else
  case "$(uname -s 2>/dev/null || echo unknown)" in
    Darwin)
      if [ -x "/Applications/Zed.app/Contents/MacOS/cli" ]; then
        ZED_CMD="/Applications/Zed.app/Contents/MacOS/cli"
      fi
      ;;
    MINGW*|MSYS*|CYGWIN*)
      if command -v zed.exe >/dev/null 2>&1; then
        ZED_CMD="zed.exe"
      fi
      ;;
  esac
fi

if [ -z "$ZED_CMD" ]; then
  echo "Could not find the Zed launcher command." >&2
  echo "Install the 'zed' CLI, or edit this script to point to your Zed executable." >&2
  exit 1
fi

# No exec: this shell must outlive the launch so it can stop the proxy when
# Zed stops. The macOS cli hands off to the Zed app and exits immediately,
# so liveness = launched process still running OR a Zed app process alive.
# A done-file (not kill -0) detects launch exit: an unwaited background
# child lingers as a zombie that kill -0 would falsely report as alive.
ZED_DONE=$(mktemp "${TMPDIR:-/tmp}/zed-meta-launch.done.XXXXXX")
rm -f "$ZED_DONE"
( "$ZED_CMD" "$@"; echo done >"$ZED_DONE" ) &
ZED_PID=$!

zed_pids() {
  if command -v pgrep >/dev/null 2>&1; then
    { pgrep -x Zed 2>/dev/null || true; pgrep -x zed 2>/dev/null || true; } | sort -u
  fi
}

# Pids of Zed processes that existed before this launch. A Zed instance the
# user opened earlier is not owned by this launcher: the proxy serves the
# instance this launch creates/focuses, and must not wait on unrelated
# long-lived Zed processes forever.
BASELINE_ZED_PIDS=$(zed_pids)

has_new_zed_app() {
  for pid in $(zed_pids); do
    case " $BASELINE_ZED_PIDS " in
      *" $pid "*) ;;
      *) return 0 ;;
    esac
  done
  return 1
}

SEEN_ZED_APP=0
WAITED_SECONDS=0
while :; do
  if [ ! -f "$ZED_DONE" ]; then
    :
  elif has_new_zed_app; then
    SEEN_ZED_APP=1
  elif [ "$SEEN_ZED_APP" = 1 ]; then
    break
  elif [ "$WAITED_SECONDS" -ge 10 ]; then
    break
  fi
  sleep 2
  WAITED_SECONDS=$((WAITED_SECONDS + 2))
done

cleanup_proxy
trap - EXIT INT TERM HUP
exit 0
