---
type: "Page"
title: "5. Media, Conference Bridge, Recording & External Stream Injection"
description: "`cc <tx_slot> <rec_slot>\\n` and `cc <call_slot> <rec_slot>\\n`. Bridge auto-mixes."
sources: 
  - resource: "sources/pjsua-ops.md"
    id: "pjsua-ops-6"
    title: "5. Media, Conference Bridge, Recording & External Stream Injection"
generated: 
  by: "build-okf-skill"
  at: "2026-12-11"
verified: 
  - by: "machine"
    at: "2026-12-11"
status: "stable"
stale_after: "2027-12-11"
x-content-sha256: "03543b89d3a3d0fdb627b33ca9db350fce7b7f5c94fdff71256b0c0461f00023"
x-requires: [pages/pjsua-ops/4-exact-legacy-interactive-stdin-command-multi-step-prompt-table]
x-source-alias: "sources/pjsua-ops.md"
x-source-span: "277-338"
x-topic: "pjsua-ops"
---
## 5. Media, Conference Bridge, Recording & External Stream Injection

### 5.1 Conference Bridge (`pjmedia_conf`) Architecture
* All audio endpoints = numbered slots inspected via `cl`:
  * `Port #00`: Master clock / Sound device (`--null-audio` = virtual clock; BlackHole = capture/playback).
  * `Port #01+`: Loaded `--play-file` players, `--play-tone` generators, `--rec-file` recorder, active Call streams.
* Example `cl` output:
  ```text
  Port #00[16KHz/20ms/1]     Master/sound  transmitting to:
  Port #01[16KHz/20ms/1]   announce_a.wav  transmitting to:
  Port #02[16KHz/20ms/1]     recorded.wav  transmitting to:
  Port #03[16KHz/20ms/1]  sip:1002@pbx...  transmitting to: #00
  ```

### 5.2 WAV Playback, Tone Generation & Pinpoint Channel Injection
* **WAV Format Spec:** Uncompressed 16-bit PCM, Mono (1ch), 8000Hz or 16000Hz (PJSIP resampler auto-converts to `--clock-rate`). Stereo/compressed WAV causes error or pitch/speed distortion.
* **Playback & Tone Flags:**
  * `--play-file=<path>`: Repeatable up to 32 files. Each gets its own slot.
  * `--play-tone=<f1,f2,on_ms,off_ms>`: Repeatable. Generates synthetic dual-tone (e.g. `--play-tone=440,0,1000,0` for continuous 440Hz sine wave) with zero WAV files.
  * `--auto-play` / `--auto-loop` / `--auto-play-hangup`.
* **Pinpoint Injection to Specific Call (Multi-Call):**
  1. Launch with multiple `--play-file` or `--play-tone` WITHOUT `--auto-play`.
  2. Establish calls -> send `cl` -> parse player/tone slot IDs and call slot IDs.
  3. Inject: `cc <src_slot> <call_slot>\n`.
  4. Stop: `cd <src_slot> <call_slot>\n`.

### 5.3 Mono / Stereo Recording & Critical Pitfalls
| Flag | Default | Spec |
| :--- | :--- | :--- |
| `--rec-file=<path>` | none | Output WAV path (**max 1 file per process**). |
| `--auto-rec` | off | Auto-wire `Call -> Recorder` on call establish. |
| `--clock-rate=<Hz>` | `16000` | Bridge & output WAV sample rate (`8000`/`16000`/`48000`). |
| `--stereo` | off (mono) | Run bridge & output WAV in 2ch stereo (16-bit PCM). |

* **Pitfall 1 (`--auto-rec` is RX-only):** Wires `Call -> Recorder` only; local TX is NOT recorded.
  * *Fix (Bi-directional TX+RX mix):* Wire both TX source slot and Call slot into Recorder slot:
    `cc <tx_slot> <rec_slot>\n` and `cc <call_slot> <rec_slot>\n`. Bridge auto-mixes.
* **Pitfall 2 (No L/R Split Recording):** `--stereo` copies mono-summed mix equally to L & R. L=TX / R=RX channel separation is **impossible** in `pjsua` CLI. To verify TX & RX separately, enable `--rec-file` on BOTH caller and callee instances.

### 5.4 Codecs, VAD, Echo Canceller & Jitter Buffer
| Flag | Example | Spec |
| :--- | :--- | :--- |
| `--add-codec=<id>` | `--add-codec=PCMU/8000/1` | Prioritize/enable codec. |
| `--dis-codec=<id>` | `--dis-codec=opus/48000/2` | Disable codec (force negotiation/transcoding). |
| `--no-vad` | `--no-vad` | Disable Voice Activity Detection. Guarantees continuous RTP packets during silence for stable `pkt=` assertions. |
| `--ptime=<ms>` | `--ptime=20` | RTP packetization interval (ms). |
| `--ec-tail=<ms>` | `--ec-tail=0` | **Mandatory `0` for BlackHole/virtual devices (bypasses macOS VPIO) and waveform/DTMF/FFT fidelity.** |
| `--jb-max-size=<frames>` | `--jb-max-size=10` | Max jitter buffer size in **FRAMES** (default `-1` unlimited). **NOT ms** (`10` frames @ 20ms = 200ms). |

### 5.5 External Real-Time Audio Stream Injection
* **FIFO (`mkfifo`) Incompatible:** `--play-file` validates WAV header size & seeks at startup -> fails on FIFO.
* **Method A (Real-time Streaming via BlackHole 2ch):**
  1. `brew install blackhole-2ch`.
  2. Find device ID from startup log: `printf "q\n" | pjsua --log-level=4 --no-color 2>&1 | grep "BlackHole"`.
  3. Launch: `pjsua --capture-dev=<id> --playback-dev=<id> --ec-tail=0` (NO `--null-audio`; `--ec-tail=0` mandatory to disable VPIO).
  4. Stream PCM from Rust/Python/FFmpeg to BlackHole 2ch -> arrives at `Port #00`.
  5. Route dynamically to target call: `cc 0 <call_slot>\n` / `cd 0 <call_slot>\n`.
* **Method B (Deterministic CI):** Pre-generate WAV segments in Rust -> load via multiple `--play-file` -> switch via `cc`/`cd` under `--null-audio`.
* **Method C (Rust FFI Migration Boundary):** Switch from `pjsua` CLI to Rust FFI (`libpjmedia`/`pjmedia_port`) ONLY if requiring: (1) zero-copy in-memory ring-buffer PCM injection, (2) per-call parallel WAV recording in 1 process, or (3) in-memory PCM/FFT analysis without disk I/O.

---

[^pjsua-ops-6]

[^pjsua-ops-6]: 5. Media, Conference Bridge, Recording & External Stream Injection — sources/pjsua-ops.md, lines 277-338.

