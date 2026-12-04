#!/bin/bash
# Contracts for the WAV microphone feeder and the five-context path test.

. "$(dirname "$0")/lib.sh"

begin_test "the probe can stream a WAV file to a named output device"
text=$(cat "$PROJECT_DIR/probes/audio/src/main.rs")
assert_contains "$text" '"stream" =>' "stream subcommand"
assert_contains "$text" '"--file"' "file option"
assert_contains "$text" '"--start"' "segment start"
assert_contains "$text" '"--duration"' "segment duration"
assert_contains "$text" '"--loop"' "loop option"
assert_contains "$text" 'fn parse_wav' "WAV parser"
assert_contains "$text" 'struct StreamSource' "stream cursor"
assert_contains "$text" 'fn stream_output' "output stream"
assert_contains "$text" 'source_rate as f64 / device_rate as f64' "rate conversion"

begin_test "the WAV parser accepts only 16-bit mono PCM"
assert_contains "$text" "only PCM WAV is supported" "PCM guard"
assert_contains "$text" "only mono WAV is supported" "mono guard"
assert_contains "$text" "only 16-bit WAV is supported" "depth guard"

begin_test "the audio helper starts and stops a looped stream"
audio=$(cat "$LIB_DIR/audio.sh")
assert_contains "$audio" 'audio_stream_start()' "start helper"
assert_contains "$audio" 'audio_stream_stop()' "stop helper"
assert_contains "$audio" 'audio_signal_ok()' "signal assertion"
assert_contains "$audio" 'FIVEOS_AUDIO_STREAM_START=' "stream window start"
assert_contains "$audio" 'audio_container_capture_json()' "container capture"
assert_contains "$audio" 'audio_windows_capture_json()' "windows capture"
assert_contains "$audio" 'timeout -s INT' "Pulse flush signal"

begin_test "the live test covers all five execution contexts"
runner=$(cat "$PROJECT_DIR/5os-audio-test.sh")
assert_contains "$runner" 'macOS ARM64 host' "host context"
assert_contains "$runner" 'Windows ARM64' "windows arm64"
assert_contains "$runner" 'Windows AMD64' "windows amd64"
assert_contains "$runner" 'Ubuntu ARM64 VM' "ubuntu arm64"
assert_contains "$runner" 'Ubuntu AMD64 container' "ubuntu amd64"
assert_contains "$runner" 'audio_signal_ok' "non-silence assertion"
assert_contains "$runner" 'RESULT: PASS' "success line"

begin_test "G12 requires a non-silent waveform when the sample exists"
validate=$(cat "$LIB_DIR/validate.sh")
assert_contains "$validate" 'audio_stream_start' "injection"
assert_contains "$validate" 'audio_signal_ok' "signal assertion"
assert_contains "$validate" 'carried a non-silent waveform' "recorded evidence"

begin_test "the probe unit tests pass"
if command -v cargo >/dev/null 2>&1; then
  out=$(cd "$PROJECT_DIR/probes/audio" && cargo test --quiet 2>&1)
  status=$?
  assert_status 0 "$status" "cargo test"
  assert_contains "$out" "test result: ok" "unit test result"
else
  _fail "cargo is required for the probe unit tests"
fi

begin_test "the live five-context test is exercised when requested"
if [ "${FIVEOS_AUDIO_LIVE:-0}" = "1" ]; then
  out=$("$PROJECT_DIR/5os-audio-test.sh" 2>&1)
  status=$?
  assert_status 0 "$status" "live audio test"
  assert_contains "$out" "RESULT: PASS" "live result"
else
  printf 'SKIP live audio test (set FIVEOS_AUDIO_LIVE=1)\n' >&2
fi

finish_tests
