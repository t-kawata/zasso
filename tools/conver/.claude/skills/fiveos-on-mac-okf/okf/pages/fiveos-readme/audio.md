---
type: "Page"
title: "Audio"
description: "Audio is a virtual loopback path on this host; it is not a physical microphone."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-18"
    title: "Audio"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "1b96c347d6613145c607832f90574de286c0aad977581068eb700adb8bd1b7fc"
x-requires: [pages/fiveos-readme/persistence]
x-source-span: "433-460"
x-topic: "fiveos-readme"
---
## Audio

Audio is a virtual loopback path on this host; it is not a physical microphone.

- Physical devices retained by macOS; Fusion virtual sound; no USB passthrough
  default.
- No physical input on this Mac Studio. `blackhole-2ch` provides a host-retained
  virtual loopback (one admin authorization and one host restart).
- Per-VM Sound Card Input Device: BlackHole 2ch or physical. Global host audio
  defaults unchanged.
- Probe: `probes/audio` Rust (`cpal`) → macOS CoreAudio, Windows WASAPI, Linux
  ALSA→Pulse. It prefers the ALSA `default` route; the Ubuntu guest maps that to
  PipeWire through `libasound2-plugins`. Reports devices, frames, min/max/RMS,
  stream errors.
- All five contexts capture in sequence: macOS host, Windows ARM64/AMD64 through
  the interactive-session agent, Ubuntu ARM64, and Ubuntu AMD64 in the
  container. G12 now injects `wav/sample.wav` into BlackHole and requires a
  non-silent waveform, not merely delivered frames.
- `./5os-audio-test.sh` runs the same path test on demand. It streams a
  continuous-speech window from the provided 16-bit/16 kHz/mono WAV and checks
  RMS and peak-to-peak amplitude in all five contexts. The stream targets
  BlackHole, so it is inaudible on the host. The sample is
  `wav/sample.wav`; if it is absent, G12 falls back to frame delivery and the
  signal test exits 1 rather than claiming success. For another file or
  window, run the probe directly:
  `probes/audio/target/release/fiveos-audio-probe stream --file <wav> --device "BlackHole 2ch" --start <s> --duration <s> --loop --seconds <n>`.
  Physical-microphone acoustics and VoIP quality remain separate, unverified
  claims.
