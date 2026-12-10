#!/usr/bin/env sh
# Shared lifecycle for the Zed launchers. POSIX sh.
#
# Callers set REPO_ROOT before sourcing. ZED_PROXY_JS is a test seam that
# overrides the bundled proxy path; production callers leave it unset.

ZED_META_UPSTREAM="https://api.meta.ai"
ZED_DEEPSEEK_UPSTREAM="https://api.deepseek.com/anthropic"
ZED_PROXY_PID=""
ZED_PROXY_PORT=""
ZED_PROXY_READY_FILE=""
ZED_PROXY_LOG=""
ZED_DONE=""
ZED_BASELINE_PIDS=""

zed_print_node_guidance() {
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

zed_require_node() {
  if ! command -v node >/dev/null 2>&1; then
    zed_print_node_guidance
    exit 1
  fi
  if ! node -e 'process.exit(parseInt(process.versions.node, 10) >= 18 ? 0 : 1)'; then
    echo "error: Node.js $(node --version) is too old for the Meta proxy (>= 18 required)." >&2
    zed_print_node_guidance
    exit 1
  fi
}

zed_proxy_resolve_js() {
  if [ -n "${ZED_PROXY_JS:-}" ]; then
    printf '%s\n' "$ZED_PROXY_JS"
    return 0
  fi
  for candidate in \
    "$REPO_ROOT/tools/conver/.claude/scripts/conver/meta-proxy.js" \
    "$REPO_ROOT/tools/conver/dist/meta-proxy.js"
  do
    if [ -f "$candidate" ]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  return 1
}

zed_proxy_start() {
  zed_upstream=$1
  zed_deepseek_upstream=${2:-}
  zed_meta_key=${3:-}
  ZED_PROXY_PID=""
  ZED_PROXY_PORT=""
  ZED_PROXY_READY_FILE=$(mktemp "${TMPDIR:-/tmp}/zed-meta-proxy.ready.XXXXXX")
  ZED_PROXY_LOG=$(mktemp "${TMPDIR:-/tmp}/zed-meta-proxy.log.XXXXXX")
  ZED_PROXY_JS_RESOLVED=$(zed_proxy_resolve_js) || {
    echo "error: meta-proxy.js not found (looked in tools/conver/.claude/scripts/conver/ and tools/conver/dist/)." >&2
    echo "  cd \"$REPO_ROOT/tools/conver\" && node scripts/build-conver.mjs --outfile=dist/conver.js && cp dist/conver.js dist/meta-proxy.js .claude/scripts/conver/" >&2
    exit 1
  }

  set -- --upstream "$zed_upstream" --watch-parent "$$"
  if [ -n "$zed_deepseek_upstream" ]; then
    set -- "$@" --deepseek-upstream "$zed_deepseek_upstream"
  fi
  if [ -n "$zed_meta_key" ]; then
    # The Meta key travels on the anonymous stdin pipe, never argv or env.
    printf '%s' "$zed_meta_key" | node "$ZED_PROXY_JS_RESOLVED" "$@" --meta-api-key-fd 0 >"$ZED_PROXY_READY_FILE" 2>"$ZED_PROXY_LOG" &
  else
    node "$ZED_PROXY_JS_RESOLVED" "$@" >"$ZED_PROXY_READY_FILE" 2>"$ZED_PROXY_LOG" &
  fi
  ZED_PROXY_PID=$!

  ZED_PROXY_ATTEMPT=0
  while [ "$ZED_PROXY_ATTEMPT" -lt "${ZED_PROXY_READY_TICKS:-50}" ]; do
    if ! kill -0 "$ZED_PROXY_PID" 2>/dev/null; then
      echo "error: meta proxy exited during startup:" >&2
      cat "$ZED_PROXY_LOG" >&2 || true
      exit 1
    fi
    if [ -s "$ZED_PROXY_READY_FILE" ]; then
      ZED_PROXY_PORT=$(sed -n 's/.*"port":\([0-9][0-9]*\).*/\1/p' "$ZED_PROXY_READY_FILE" | head -n 1)
      if [ -n "$ZED_PROXY_PORT" ]; then
        break
      fi
    fi
    sleep 0.2 2>/dev/null || sleep 1
    ZED_PROXY_ATTEMPT=$((ZED_PROXY_ATTEMPT + 1))
  done

  if [ -z "$ZED_PROXY_PORT" ]; then
    echo "error: meta proxy did not become ready:" >&2
    cat "$ZED_PROXY_LOG" >&2 || true
    exit 1
  fi
  if command -v curl >/dev/null 2>&1; then
    if ! curl -fsS -m 3 "http://127.0.0.1:$ZED_PROXY_PORT/health" >/dev/null 2>&1; then
      echo "error: meta proxy health check failed:" >&2
      cat "$ZED_PROXY_LOG" >&2 || true
      exit 1
    fi
  fi
  export ZED_PROXY_PID ZED_PROXY_PORT ZED_PROXY_READY_FILE ZED_PROXY_LOG
}

zed_proxy_stop() {
  if [ -n "${ZED_PROXY_PID:-}" ]; then
    kill "$ZED_PROXY_PID" 2>/dev/null || true
    ZED_PROXY_PID=""
  fi
  rm -f "${ZED_PROXY_READY_FILE:-}" "${ZED_PROXY_LOG:-}" "${ZED_DONE:-}"
}

zed_proxy_traps() {
  trap zed_proxy_stop EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  trap 'exit 129' HUP
}

zed_find_zed() {
  if command -v zed >/dev/null 2>&1; then
    printf '%s\n' zed
    return 0
  fi
  case "$(uname -s 2>/dev/null || echo unknown)" in
    Darwin)
      if [ -x "/Applications/Zed.app/Contents/MacOS/cli" ]; then
        printf '%s\n' "/Applications/Zed.app/Contents/MacOS/cli"
        return 0
      fi
      ;;
    MINGW*|MSYS*|CYGWIN*)
      if command -v zed.exe >/dev/null 2>&1; then
        printf '%s\n' zed.exe
        return 0
      fi
      ;;
  esac
  return 1
}

zed_pids() {
  if command -v pgrep >/dev/null 2>&1; then
    { pgrep -x Zed 2>/dev/null || true; pgrep -x zed 2>/dev/null || true; } | sort -u
  fi
}

zed_has_new_app() {
  for pid in $(zed_pids); do
    case " ${ZED_BASELINE_PIDS} " in
      *" $pid "*) ;;
      *) return 0 ;;
    esac
  done
  return 1
}

zed_launch_and_wait() {
  zed_command=$1
  shift
  zed_wait_seconds=${ZED_LAUNCH_WAIT_SECONDS:-10}
  zed_wait_tick=${ZED_LAUNCH_TICK_SECONDS:-2}
  ZED_DONE=$(mktemp "${TMPDIR:-/tmp}/zed-launch.done.XXXXXX")
  rm -f "$ZED_DONE"
  ( "$zed_command" "$@"; echo done >"$ZED_DONE" ) &
  ZED_BASELINE_PIDS=$(zed_pids)
  zed_seen=0
  zed_waited=0
  while :; do
    if [ ! -f "$ZED_DONE" ]; then
      :
    elif zed_has_new_app; then
      zed_seen=1
    elif [ "$zed_seen" = 1 ]; then
      break
    elif [ "$zed_waited" -ge "$zed_wait_seconds" ]; then
      break
    fi
    sleep "$zed_wait_tick" 2>/dev/null || sleep 1
    zed_waited=$((zed_waited + zed_wait_tick))
  done
  rm -f "$ZED_DONE"
  ZED_DONE=""
}
