---
type: "Page"
title: "7. Protocol Extensions, TLS/mTLS, SRTP & Non-Call Methods"
description: "7. Protocol Extensions, TLS/mTLS, SRTP & Non-Call Methods"
sources: 
  - resource: "sources/pjsua-ops.md"
    id: "pjsua-ops-8"
    title: "7. Protocol Extensions, TLS/mTLS, SRTP & Non-Call Methods"
generated: 
  by: "build-okf-skill"
  at: "2026-12-11"
verified: 
  - by: "machine"
    at: "2026-12-11"
status: "stable"
stale_after: "2027-12-11"
x-content-sha256: "2e78151d6da9c104d33f94fca6682f94d37869dcea79939a4c663f76a485e0af"
x-requires: [pages/pjsua-ops/6-stun-ice-turn-sip-nat-control]
x-source-alias: "sources/pjsua-ops.md"
x-source-span: "380-413"
x-topic: "pjsua-ops"
---
## 7. Protocol Extensions, TLS/mTLS, SRTP & Non-Call Methods

### 7.1 SIP Extensions & Media Signaling
| Flag | Example | Spec / RFC |
| :--- | :--- | :--- |
| `--use-100rel` | `--use-100rel` | RFC 3262 `PRACK` (`Require: 100rel`, `RSeq` on `180`/`183`). |
| `--use-timer=<0-3>` | `--use-timer=2` | RFC 4028 Session Timers (`0`: off, `1`: optional [default], `2`: mandatory, `3`: always). |
| `--timer-se=<sec>` | `--timer-se=180` | `Session-Expires` (default `1800`, min `90`). |
| `--timer-min-se=<sec>` | `--timer-min-se=90` | `Min-SE` (default `90`; tests `422 Session Interval Too Small`). |
| `--rtcp-mux` | `--rtcp-mux` | RFC 5761 RTCP multiplexing (`a=rtcp-mux`). (NOTE: `--no-rtcp` does NOT exist.) |
| **Early Media** | (auto) | Incoming `183 Session Progress` + SDP automatically starts RTP RX playback before `200 OK`. |

### 7.2 TLS / mTLS & SRTP
| Flag | Example | Spec |
| :--- | :--- | :--- |
| `--use-tls` | `--use-tls` | Enable SIP TLS transport (default port `5061`). |
| `--tls-ca-file=<path>` | `--tls-ca-file=ca.pem` | Root CA for server cert verification. |
| `--tls-cert-file=<path>` | `--tls-cert-file=client.pem` | Client cert for mTLS. |
| `--tls-privkey-file=<path>` | `--tls-privkey-file=client.key` | Client private key (`--tls-password=<pw>` if encrypted). |
| `--tls-verify-server` | `--tls-verify-server` | Enforce server cert verification (default allows self-signed). |
| `--tls-cipher=<name>` | `--tls-cipher=ECDHE-RSA-AES256-GCM-SHA384` | Restrict OpenSSL cipher suite. |
| `--use-srtp=<0\|1\|2\|3>` | `--use-srtp=2` | `0`: off, `1`: optional (`RTP/AVP`+`a=crypto`), `2`: mandatory (`RTP/SAVP`), `3`: optional w/ duplicated media offer. |
| `--srtp-secure=<0\|1\|2>` | `--srtp-secure=0` | `0`: allow SDES over plain UDP SIP, `1`: require TLS [default], `2`: require `sips:`. |
| `--srtp-keying=<0\|1>` | `--srtp-keying=1` | Keying **priority** (`0`: SDES first then DTLS-SRTP, `1`: DTLS-SRTP first then SDES). |

* **DTLS-SRTP + RTCP-Mux Note:** Without `--rtcp-mux`, DTLS-SRTP performs **two independent DTLS handshakes** (one for RTP port, one for RTCP port). Enable `--rtcp-mux` for single handshake (WebRTC-compatible).

### 7.3 Non-Call SIP Methods
* **Presence / BLF:** `--add-buddy=sip:1002@127.0.0.1` -> auto-sends `SUBSCRIBE (Event: presence)`. Control via `s`/`u`/`t`/`T`. Add `--publish` to auto-publish own presence.
* **MWI:** `--mwi` -> sends `SUBSCRIBE (Event: message-summary)` for voicemail `NOTIFY`.
* **MESSAGE:** Legacy cmd `i` -> `<uri>\n<text>\n`. Received `MESSAGE` body logged directly to stdout/log-file.

---

[^pjsua-ops-8]

[^pjsua-ops-8]: 7. Protocol Extensions, TLS/mTLS, SRTP & Non-Call Methods — sources/pjsua-ops.md, lines 380-413.

