---
type: "Page"
title: "1. Environment, Build Specs, Permissions & macOS Traps"
description: "Parse output lines: `coreaudio_dev.c .. dev_id <N>: <Device Name> (in=<X>, out=<Y>)`."
sources: 
  - resource: "sources/pjsua-ops.md"
    id: "pjsua-ops-2"
    title: "1. Environment, Build Specs, Permissions & macOS Traps"
generated: 
  by: "build-okf-skill"
  at: "2026-12-11"
verified: 
  - by: "machine"
    at: "2026-12-11"
status: "stable"
stale_after: "2027-12-11"
x-content-sha256: "69b76b93e066d2e74cc2a74c5793276315fb7f7a8d5c56dddbd64059bbe0838a"
x-requires: [pages/pjsua-ops/preamble]
x-source-alias: "sources/pjsua-ops.md"
x-source-span: "9-77"
x-topic: "pjsua-ops"
---
## 1. Environment, Build Specs, Permissions & macOS Traps

### 1.1 Installation & Capability Inspection
* Install: `brew install pjproject`
  * Enabled in Homebrew formula: CoreAudio, OpenSSL (TLS/SRTP/DTLS-SRTP/TURN-TLS), ICE/STUN/TURN, Opus/G.711/G.722/Speex/iLBC/L16.
  * Disabled in Homebrew formula: Video (SDL2/FFmpeg) -> **Audio & DTMF only**.
* Binary path: `which pjsua` -> `/opt/homebrew/bin/pjsua` (arm64) | `/usr/local/bin/pjsua` (x86_64).
* Verify version, compile-time limits, codecs, flags:
  * `pjsua --version`
  * `pjsua --help`
* **List Audio Device IDs (NOTE: `--list-devs` does NOT exist in `pjsua`):**
  ```bash
  printf "q\n" | pjsua --log-level=4 --no-color 2>&1 | grep "coreaudio_dev.c"
  ```
  Parse output lines: `coreaudio_dev.c .. dev_id <N>: <Device Name> (in=<X>, out=<Y>)`.

### 1.2 macOS TCC (Privacy), Firewall & CoreAudio VPIO Traps
* **Parent GUI App TCC Rule:** macOS TCC evaluates Microphone & Local Network permissions against the **parent GUI app** (Terminal.app, iTerm2, Ghostty, Zed), NOT child `pjsua`. Non-interactive first-time access silently fails without GUI prompt.
* **Bypass Mic TCC (Default for CI/E2E):** Always pass `--null-audio` when physical mic/speaker is unnecessary (WAV play/rec, tone gen, SIP signaling, RTP loopback). Completely bypasses CoreAudio capture & TCC.
* **Physical Mic TCC Pre-Authorization (Only if physical audio required):**
  1. Check parent app `Info.plist` has `NSMicrophoneUsageDescription` (NEVER edit `Info.plist` manually; breaks code signature):
     ```bash
     plutil -p /Applications/Zed.app/Contents/Info.plist | grep NSMicrophoneUsageDescription
     ```
  2. Check active input hardware exists (Mac mini / clamshell MacBook with 0 input channels throws `PJMEDIA_EAUD_NODEFDEV` and skips TCC prompt):
     ```bash
     system_profiler SPAudioDataType | grep -B 2 -A 5 "Input"
     ```
  3. Trigger CoreAudio capture manually inside target parent app terminal:
     ```bash
     printf "cc 0 0\nsleep 3000\nq\n" | pjsua
     ```
     (Lower speaker volume first; `cc 0 0` loops mic to speaker.)
  4. If denied/cached and missing from System Settings -> Privacy & Security -> Microphone, reset TCC & retry:
     ```bash
     tccutil reset Microphone dev.zed.Zed         # Zed
     tccutil reset Microphone com.apple.Terminal  # Terminal.app
     ```
* **CoreAudio VPIO Device-ID Ignore Trap (CRITICAL):**
  * On macOS, when hardware Echo Canceller (VoiceProcessingIO / VPIO) is active (default), `pjsua` logs `Warning: audio device id settings are ignored when using VPIO.` and **ignores `--capture-dev` and `--playback-dev`** (e.g., BlackHole 2ch).
  * **Mandatory Fix:** Always pass **`--ec-tail=0`** whenever specifying `--capture-dev` or `--playback-dev`.
* **Local Network TCC (macOS Sequoia+):** LAN PBX (`192.168.x.x`, `10.x.x.x`) requires System Settings -> Privacy & Security -> Local Network ON for parent app. Unpermitted -> `no route to host`.
* **macOS App Firewall Dialog Avoidance:** Binding `0.0.0.0` triggers GUI incoming-connection prompt. Always pass `--bound-addr=127.0.0.1` for local dev/test.

### 1.3 AI Agent Auto-Approval Config
* **Claude Code** (`.claude/settings.local.json` or `~/.claude/settings.json`):
  ```json
  { "permissions": { "allow": ["Bash(pjsua *)"] } }
  ```
  Verify via `/permissions`. If Seatbelt Bash sandbox is enabled, network sockets are blocked by default -> allow PBX host or disable sandbox.
* **Zed** (`~/.config/zed/settings.json`):
  ```json
  {
    "agent": {
      "tool_permissions": {
        "tools": {
          "terminal": {
            "default": "confirm",
            "always_allow": [{ "pattern": "^pjsua\\b" }]
          }
        }
      }
    }
  }
  ```
  If Zed sandbox is enabled, add PBX host/domain to `agent.sandbox_permissions.network_hosts`.

---

[^pjsua-ops-2]

[^pjsua-ops-2]: 1. Environment, Build Specs, Permissions & macOS Traps — sources/pjsua-ops.md, lines 9-77.

