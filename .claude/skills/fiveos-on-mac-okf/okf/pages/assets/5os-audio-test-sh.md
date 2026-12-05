---
type: "Procedure"
title: "5os-audio-test.sh"
description: "Execution asset shipped with the FiveOS bundle: 5os-audio-test.sh."
sources: 
  - resource: "5os-audio-test.sh"
    id: "exec-asset-5os-audio-test-sh"
    title: "5os-audio-test.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-kind: "text"
x-asset-path: "5os-audio-test.sh"
x-asset-sha256: "841cfa20828504c806f086ce8f7e9e8580d7918951cef825b5b03caf146c1a32"
x-content-sha256: "c4ff791dfdf545544d2f80bab4e1e5aca50507f8ffac9c01dcbcdd4a1b9b265c"
x-requires: [pages/fiveos-readme/audio]
x-source-span: "1-159"
x-topic: "assets"
---
## 5os-audio-test.sh

Execution asset shipped with the FiveOS bundle: 5os-audio-test.sh.

- role: Procedure
- governing concept: [Audio](../fiveos-readme/audio.md) (pages/fiveos-readme/audio)
- asset hash: `841cfa20828504c806f086ce8f7e9e8580d7918951cef825b5b03caf146c1a32`
- source span: lines 1-159

```bash
#!/bin/bash
# FiveOS live microphone-path test.
#
# Streams the bundled wav/sample.wav into the host's BlackHole loopback, then
# captures in all five execution contexts. It passes only when every context
# carries a non-silent waveform. The stream is inaudible on the Mac because it
# targets BlackHole, not the speakers.

set -u

PROJECT_DIR=$(cd "$(dirname "$0")" && pwd)
export FIVEOS_PROJECT_DIR="$PROJECT_DIR"

. "$PROJECT_DIR/lib/common.sh"
. "$PROJECT_DIR/lib/timeout.sh"
. "$PROJECT_DIR/lib/state.sh"
. "$PROJECT_DIR/lib/sshcfg.sh"
. "$PROJECT_DIR/lib/audio.sh"

FIVEOS_HOME=${FIVEOS_HOME:-"$HOME/.fiveos"}
CONTAINER_NAME=${FIVEOS_CONTAINER_NAME:-fiveos-amd64-dev}
STREAM_SECONDS=${FIVEOS_AUDIO_STREAM_SECONDS:-90}
CAPTURE_SECONDS=${FIVEOS_AUDIO_CAPTURE_SECONDS:-3}

usage() {
  cat <<'USAGE'
usage: 5os-audio-test.sh [--state-dir DIR]

Streams wav/sample.wav into BlackHole 2ch and verifies non-silent microphone
input on the macOS host, both Windows identities, the Ubuntu VM, and the
Ubuntu AMD64 container. Exit 0 only when all five pass.

Environment:
  FIVEOS_AUDIO_SAMPLE            WAV path (default: wav/sample.wav)
  FIVEOS_AUDIO_MIN_RMS           non-silence threshold (default: 0.002)
  FIVEOS_AUDIO_STREAM_START      source offset in seconds (default: 70.4)
  FIVEOS_AUDIO_STREAM_DURATION   looped segment length (default: 5)
  FIVEOS_AUDIO_CAPTURE_SECONDS   capture length per context (default: 3)
USAGE
}

while [ $# -gt 0 ]; do
  case "$1" in
    --state-dir)
      [ $# -ge 2 ] || { echo "--state-dir requires a directory" >&2; exit 2; }
      FIVEOS_HOME=$2
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "unknown argument: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

alias_value() {
  state_get "$FIVEOS_HOME" ".ssh.aliases.$1" 2>/dev/null || true
}

alias_win_arm64=$(alias_value win_arm64)
alias_win_amd64=$(alias_value win_amd64)
alias_ubuntu_arm64=$(alias_value ubuntu_arm64)
[ -n "$alias_win_arm64" ] || alias_win_arm64=fiveos-win-arm64
[ -n "$alias_win_amd64" ] || alias_win_amd64=fiveos-win-amd64
[ -n "$alias_ubuntu_arm64" ] || alias_ubuntu_arm64=fiveos-ubuntu-arm64

probe=$(audio_probe_ensure) || {
  log_error "The audio probe is unavailable and cargo could not build it."
  exit 1
}
sample=$(audio_sample_path)
if [ ! -f "$sample" ]; then
  log_error "Sample WAV not found: $sample"
  exit 1
fi

tmp=$(mktemp -d "${TMPDIR:-/tmp}/fiveos-audio-test.XXXXXX") || exit 1
pidfile="$tmp/stream.pid"
cleanup() {
  audio_stream_stop "$pidfile"
  rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

for entry in \
  "win-arm64:$alias_win_arm64" \
  "win-amd64:$alias_win_amd64" \
  "ubuntu-arm64:$alias_ubuntu_arm64"; do
  label=${entry%%:*}
  alias_name=${entry#*:}
  if ! ssh_test "$alias_name"; then
    log_error "SSH alias is unavailable: $alias_name ($label)"
    exit 1
  fi
done

log_info "Streaming $sample into BlackHole 2ch for ${STREAM_SECONDS}s."
if ! audio_stream_start "$probe" "$sample" "BlackHole 2ch" "$STREAM_SECONDS" \
  "$FIVEOS_AUDIO_STREAM_START" "$FIVEOS_AUDIO_STREAM_DURATION" "$pidfile"; then
  log_error "Could not start the WAV stream into BlackHole 2ch."
  exit 1
fi

log_info "Capturing on all five contexts."
host_json=$(audio_host_capture_json "$probe" "$CAPTURE_SECONDS")
ubuntu_json=$(audio_guest_capture_json "$alias_ubuntu_arm64" \
  "/opt/fiveos/bin/fiveos-audio-probe" "$CAPTURE_SECONDS")
container_json=$(audio_container_capture_json "$alias_ubuntu_arm64" "$CONTAINER_NAME" 4)
windows_arm_json=$(audio_windows_capture_json "$alias_win_arm64" \
  'C:\fiveos\bin\fiveos-audio-probe-arm64.exe' "$CAPTURE_SECONDS")
windows_amd_json=$(audio_windows_capture_json "$alias_win_amd64" \
  'C:\fiveos\bin\fiveos-audio-probe-amd64.exe' "$CAPTURE_SECONDS")

audio_stream_stop "$pidfile"

printf '# FiveOS microphone path test\n\n'
printf -- '- Sample: `%s`\n' "$sample"
printf -- '- Source window: %ss + %ss, looped\n' \
  "$FIVEOS_AUDIO_STREAM_START" "$FIVEOS_AUDIO_STREAM_DURATION"
printf -- '- Non-silence threshold: RMS and peak-to-peak >= %s\n' "$FIVEOS_AUDIO_MIN_RMS"
printf '\n| Context | Result | RMS | Samples | Raw |\n'
printf '|---|---|---|---|---|\n'

failures=0
check() {
  label=$1
  json=$2
  rms=$(audio_json_number "$json" rms)
  frames=$(audio_json_number "$json" frames)
  [ -n "$rms" ] || rms="missing"
  [ -n "$frames" ] || frames="missing"
  if audio_signal_ok "$json"; then
    printf '| %s | PASS | %s | %s | `%s` |\n' "$label" "$rms" "$frames" "$json"
  else
    printf '| %s | FAIL | %s | %s | `%s` |\n' "$label" "$rms" "$frames" "$json"
    failures=$((failures + 1))
  fi
}

check "macOS ARM64 host" "$host_json"
check "Windows ARM64" "$windows_arm_json"
check "Windows AMD64" "$windows_amd_json"
check "Ubuntu ARM64 VM" "$ubuntu_json"
check "Ubuntu AMD64 container" "$container_json"

printf '\n'
if [ "$failures" -ne 0 ]; then
  printf 'RESULT: FAIL (%s of 5 contexts carried no signal)\n' "$failures" >&2
  exit 1
fi
printf 'RESULT: PASS (5 of 5 contexts carried a non-silent waveform)\n'
exit 0
```

[^exec-asset-5os-audio-test-sh]

[^exec-asset-5os-audio-test-sh]: 5os-audio-test.sh — lines 1-159.
