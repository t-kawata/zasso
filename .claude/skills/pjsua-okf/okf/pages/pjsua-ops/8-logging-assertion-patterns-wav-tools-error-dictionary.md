---
type: "Page"
title: "8. Logging, Assertion Patterns, WAV Tools & Error Dictionary"
description: "`--log-level=4` dumps full raw SIP messages (request line, all headers, SDP body)."
sources: 
  - resource: "sources/pjsua-ops.md"
    id: "pjsua-ops-9"
    title: "8. Logging, Assertion Patterns, WAV Tools & Error Dictionary"
generated: 
  by: "build-okf-skill"
  at: "2026-12-11"
verified: 
  - by: "machine"
    at: "2026-12-11"
status: "stable"
stale_after: "2027-12-11"
x-content-sha256: "a6f42799b045bdc92b095b7afea04d0dcc487dd6de7da7a4c9f01a9acf5d6e97"
x-requires: [pages/pjsua-ops/7-protocol-extensions-tls-mtls-srtp-non-call-methods]
x-source-alias: "sources/pjsua-ops.md"
x-source-span: "414-472"
x-topic: "pjsua-ops"
---
## 8. Logging, Assertion Patterns, WAV Tools & Error Dictionary

### 8.1 Mandatory Logging Flags
```ini
--log-file=/tmp/pjsua_1001.log
--log-level=4
--app-log-level=4
--no-color
```
`--log-level=4` dumps full raw SIP messages (request line, all headers, SDP body).

### 8.2 Exact Log Assertion Patterns
| Event | Exact Log Substring |
| :--- | :--- |
| Register OK | `SIP registration status=200 (OK)` |
| Register Fail | `SIP registration failed, status=401` (or `403`, `408`) |
| Incoming Call | `Incoming call for account` / `RX ... bytes Request msg INVITE` |
| Ringing (`180`) | `Call 0 state=EARLY` |
| Answered (`200`/ACK) | `Call 0 state=CONFIRMED` |
| Hangup (`BYE`) | `Call 0 is DISCONNECTED` |
| DTMF Received | `Incoming DTMF digit` |
| RTP Media Verified (`dq`) | `RX pt=` and `TX pt=` with `pkt=` > 0 |
| STUN Resolved | `STUN mapped address found/changed` |
| TURN Alloc | `TURN allocation success` / `TURN allocation failed` |
| ICE Complete | `ICE negotiation success` / `ICE negotiation failed` |
| ICE Path Chosen | `Nominated candidate pair` (`host` / `srflx` / `relay`) |

### 8.3 Test WAV Generation & Verification One-Liners (macOS)
* **Generate 440Hz 16-bit PCM Mono 8kHz WAV (5 sec) via Python (zero dependencies):**
  ```bash
  python3 -c "import wave,struct,math; w=wave.open('/tmp/test_8k.wav','w'); w.setparams((1,2,8000,40000,'NONE','not compressed')); w.writeframes(b''.join(struct.pack('<h',int(16000*math.sin(2*math.pi*440*i/8000))) for i in range(40000))); w.close()"
  ```
* **Convert any audio to pjsua-compatible WAV via macOS native `afconvert`:**
  ```bash
  afconvert -f WAVE -d LEI16@8000 -c 1 input.m4a /tmp/out_8k_mono.wav
  ```
* **Verify recorded WAV is non-silent (RMS energy check) via Python:**
  ```bash
  python3 -c "import wave,struct,math; w=wave.open('/tmp/rec_1002.wav','r'); d=w.readframes(w.getnframes()); s=struct.unpack(f'<{len(d)//2}h',d); rms=math.sqrt(sum(x*x for x in s)/max(len(s),1)); print(f'frames={len(s)} rms={rms:.1f}'); assert rms > 100"
  ```

### 8.4 Error Dictionary (Symptom -> Root Cause -> Exact Fix)
| Error / Symptom | Root Cause | Exact Fix |
| :--- | :--- | :--- |
| `PJMEDIA_EAUD_NODEFDEV` / `Unable to find default audio device` | No physical mic/speaker attached (Mac mini / SSH / CI). | Add `--null-audio`. |
| `Warning: audio device id settings are ignored when using VPIO.` | macOS hardware AEC (VPIO) overrides `--capture-dev`/`--playback-dev`. | Add `--ec-tail=0`. |
| `Address already in use` | Port collision with PBX, another `pjsua`, or TCP `TIME_WAIT`. | Assign unique `--local-port` & `--rtp-port` (ephemeral in Rust). |
| `no route to host` (LAN IP) | macOS Sequoia Local Network TCC disabled for parent app. | Enable System Settings -> Privacy & Security -> Local Network. |
| `488 Not Acceptable Here` | Codec mismatch or SRTP requirement mismatch (`RTP/SAVP` vs `RTP/AVP`). | Align `--add-codec` or `--use-srtp` / `--srtp-secure=0`. |
| `422 Session Interval Too Small` | PBX `Session-Expires` < `pjsua` `--timer-min-se`. | Lower `--timer-min-se=90` or fix PBX `Session-Expires`. |
| `PJSIP_EINVALIDURI` | Malformed SIP URI (missing `sip:` scheme or unescaped chars). | Format strictly as `sip:user@host:port`. |
| Silent RX WAV (`rms=0`) | `--no-vad` missing, NAT/ICE one-way RTP, or `--auto-rec` expecting TX. | Add `--no-vad`, verify `dq` `RX pkt > 0`, wire `cc` for TX+RX. |

### 8.5 Tool Boundary (`pjsua` vs `SIPp`)
* **Use `pjsua`:** Stateful UAC/UAS E2E tests (Register, Call, RTP/WAV/Tone media, DTMF, Hold/Transfer, TLS/mTLS/SRTP, ICE/TURN/Trickle, 100rel, Session Timers, Presence/MWI/MESSAGE).
* **Use `SIPp` (`brew install sipp`):** Malformed SIP header injection, strict Timer B/F timeout reproduction, high-CPS load/stress testing.

---

[^pjsua-ops-9]

[^pjsua-ops-9]: 8. Logging, Assertion Patterns, WAV Tools & Error Dictionary — sources/pjsua-ops.md, lines 414-472.

