#!/bin/bash
# Audio routing and probe helpers.
#
# The technical probe is deliberately separate from a physical-microphone
# claim. BlackHole 2ch is a virtual loopback and is reported as such.

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi
if ! command -v run_with_timeout >/dev/null 2>&1; then
  . "$(dirname "${BASH_SOURCE[0]}")/timeout.sh"
fi

audio_text_has_blackhole() {
  grep -qi 'BlackHole 2ch'
}

audio_blackhole_present() {
  system_profiler SPAudioDataType -json 2>/dev/null | audio_text_has_blackhole
}

# Enumeration precedes the driver's IO thread. A bounded capture distinguishes
# an installed driver from one that still needs the host restart.
audio_blackhole_functional() {
  probe=$1
  [ -x "$probe" ] || return 1
  run_with_timeout 12 "$probe" capture --device "BlackHole 2ch" --seconds 1 --json >/dev/null 2>&1
}

audio_physical_input_present() {
  system_profiler SPAudioDataType -json 2>/dev/null |
    grep -Eqi 'coreaudio_device_input|microphone|マイク'
}

audio_probe_command() {
  probe=$1
  subcommand=$2
  device=$3
  seconds=$4
  printf '%s %s --device %s --seconds %s --json' \
    "$probe" "$subcommand" "$(quote_sh "$device")" "$seconds"
}

audio_host_capture() {
  probe=$1
  seconds=${2:-3}
  if [ -z "$probe" ] || [ ! -x "$probe" ]; then
    return 1
  fi
  "$probe" capture --seconds "$seconds" --json >/dev/null 2>&1
}

audio_guest_capture() {
  alias_name=$1
  probe=$2
  seconds=${3:-3}
  ssh_run "$alias_name" "$probe capture --seconds $seconds --json" >/dev/null 2>&1
}

# PulseAudio clients inside the container only flush on SIGINT; SIGTERM
# discards the buffer. Raw PCM makes the captured size the assertion.
audio_container_capture() {
  alias_name=$1
  container=$2
  seconds=${3:-2}
  # The first buffered block is delivered only after roughly three seconds;
  # shorter recordings legitimately contain no frames.
  [ "$seconds" -lt 4 ] && seconds=4
  ssh_run "$alias_name" \
    "docker exec $container sh -c 'timeout -s INT $seconds parec --format=s16le --rate=48000 --channels=1 > /tmp/fiveos-capture.raw 2>/dev/null; s=\$(stat -c %s /tmp/fiveos-capture.raw 2>/dev/null || echo 0); rm -f /tmp/fiveos-capture.raw; [ \"\$s\" -gt 44 ]'" \
    >/dev/null 2>&1
}

audio_windows_capture() {
  alias_name=$1
  probe_path=$2
  seconds=${3:-3}
  windows_audio_run "$alias_name" "$probe_path capture --seconds $seconds --json" >/dev/null 2>&1
}

audio_devices_json() {
  probe=$1
  [ -x "$probe" ] || return 1
  "$probe" devices --json
}

# The provided 16-bit/16 kHz/mono sample is speech with pauses. This 5-second
# window is continuous speech (its quietest 100 ms still has RMS 0.057), so a
# short capture cannot land in silence and falsely fail the path test.
FIVEOS_AUDIO_STREAM_START=${FIVEOS_AUDIO_STREAM_START:-70.4}
FIVEOS_AUDIO_STREAM_DURATION=${FIVEOS_AUDIO_STREAM_DURATION:-5}
FIVEOS_AUDIO_MIN_RMS=${FIVEOS_AUDIO_MIN_RMS:-0.002}
FIVEOS_AUDIO_STREAM_PIDFILE=${FIVEOS_AUDIO_STREAM_PIDFILE:-}

audio_sample_path() {
  if [ -n "${FIVEOS_AUDIO_SAMPLE:-}" ]; then
    printf '%s' "$FIVEOS_AUDIO_SAMPLE"
    return 0
  fi
  printf '%s/wav/sample.wav' "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
}

audio_probe_ensure() {
  probe=${FIVEOS_AUDIO_PROBE:-}
  if [ -z "$probe" ]; then
    probe="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/probes/audio/target/release/fiveos-audio-probe"
  fi
  if [ ! -x "$probe" ]; then
    manifest="$(dirname "$probe")/../../Cargo.toml"
    command -v cargo >/dev/null 2>&1 || return 1
    cargo build --release --manifest-path "$manifest" >/dev/null 2>&1 || return 1
  fi
  [ -x "$probe" ] || return 1
  printf '%s' "$probe"
}

# The stream targets BlackHole, not the speakers. It is inaudible on the host
# and enters every VM only through the sound card's microphone input.
audio_stream_start() {
  probe=$1
  file=$2
  device=$3
  seconds=$4
  start=${5:-$FIVEOS_AUDIO_STREAM_START}
  duration=${6:-$FIVEOS_AUDIO_STREAM_DURATION}
  pidfile=${7:-}
  [ -n "$pidfile" ] || return 1
  [ -x "$probe" ] || return 1
  [ -f "$file" ] || return 1
  mkdir -p "$(dirname "$pidfile")" 2>/dev/null || true
  "$probe" stream --file "$file" --device "$device" --seconds "$seconds" \
    --start "$start" --duration "$duration" --loop --json \
    >"${pidfile}.log" 2>&1 &
  pid=$!
  printf '%s' "$pid" > "$pidfile"
  FIVEOS_AUDIO_STREAM_PIDFILE=$pidfile
  # The audio device opens asynchronously. One second covers device startup
  # and the first buffer on every backend measured here.
  sleep 1
  if ! kill -0 "$pid" 2>/dev/null; then
    cat "${pidfile}.log" >&2 2>/dev/null || true
    rm -f "$pidfile" "${pidfile}.log"
    FIVEOS_AUDIO_STREAM_PIDFILE=""
    return 1
  fi
  return 0
}

audio_stream_stop() {
  pidfile=${1:-${FIVEOS_AUDIO_STREAM_PIDFILE:-}}
  [ -n "$pidfile" ] || return 0
  if [ ! -f "$pidfile" ]; then
    if [ "$pidfile" = "$FIVEOS_AUDIO_STREAM_PIDFILE" ]; then
      FIVEOS_AUDIO_STREAM_PIDFILE=""
    fi
    return 0
  fi
  pid=$(cat "$pidfile" 2>/dev/null || true)
  if [ -n "$pid" ]; then
    kill "$pid" 2>/dev/null || true
    attempts=0
    while kill -0 "$pid" 2>/dev/null && [ "$attempts" -lt 20 ]; do
      sleep 0.1
      attempts=$((attempts + 1))
    done
    kill -9 "$pid" 2>/dev/null || true
  fi
  rm -f "$pidfile" "${pidfile}.log"
  if [ "$pidfile" = "$FIVEOS_AUDIO_STREAM_PIDFILE" ]; then
    FIVEOS_AUDIO_STREAM_PIDFILE=""
  fi
  return 0
}

audio_json_number() {
  json=$1
  key=$2
  printf '%s' "$json" |
    sed -n "s/.*\"$key\":\([-0-9.eE+]*\).*/\1/p" |
    head -1
}

# Non-silence is not enough on its own: a stuck DC level would also have a
# non-zero mean. Requiring both RMS and peak-to-peak amplitude above the
# threshold proves that an audio waveform crossed the boundary.
audio_signal_ok() {
  json=$1
  threshold=${2:-$FIVEOS_AUDIO_MIN_RMS}
  frames=$(audio_json_number "$json" frames)
  rms=$(audio_json_number "$json" rms)
  maximum=$(audio_json_number "$json" max)
  minimum=$(audio_json_number "$json" min)
  [ -n "$frames" ] && [ -n "$rms" ] && [ -n "$maximum" ] && [ -n "$minimum" ] || return 1
  awk -v frames="$frames" -v rms="$rms" -v maximum="$maximum" -v minimum="$minimum" \
    -v threshold="$threshold" \
    'BEGIN { exit !(frames > 0 && rms >= threshold && (maximum - minimum) >= threshold) }'
}

audio_host_capture_json() {
  probe=$1
  seconds=${2:-3}
  [ -x "$probe" ] || return 1
  "$probe" capture --seconds "$seconds" --json 2>/dev/null
}

audio_guest_capture_json() {
  alias_name=$1
  probe_path=$2
  seconds=${3:-3}
  ssh_run "$alias_name" "$probe_path capture --seconds $seconds --json" 2>/dev/null |
    tr -d '\r' |
    tail -1
}

# parec flushes only on SIGINT; the raw PCM is measured in the guest so the
# container needs no probe binary of its own.
audio_container_capture_json() {
  alias_name=$1
  container=$2
  seconds=${3:-4}
  [ "$seconds" -lt 4 ] && seconds=4
  # ssh_run passes the command as an argument, so no stdin is needed. This
  # matters because run_with_timeout backgrounds the child and an async
  # command's stdin is /dev/null.
  command="docker exec $container sh -c 'timeout -s INT $seconds parec --format=s16le --rate=48000 --channels=1 2>/dev/null' | od -An -v -td2 | awk '{for(i=1;i<=NF;i++){v=\$i+0;n++;s+=v*v;if(v>mx)mx=v;if(v<mn)mn=v}} END{if(n>0)printf \"{\\\"frames\\\":%d,\\\"min\\\":%.6f,\\\"max\\\":%.6f,\\\"rms\\\":%.6f}\\n\",n,mn/32768,mx/32768,sqrt(s/n)/32768}'"
  ssh_run "$alias_name" "$command" 2>/dev/null | tr -d '\r' | tail -1
}

audio_windows_capture_json() {
  alias_name=$1
  probe_path=$2
  seconds=${3:-3}
  ssh_run "$alias_name" \
    "C:\\fiveos\\bin\\FiveOSClient.exe --pipe fiveos-audio -- $probe_path capture --seconds $seconds --json" \
    2>/dev/null |
    tr -d '\r' |
    tail -1
}
