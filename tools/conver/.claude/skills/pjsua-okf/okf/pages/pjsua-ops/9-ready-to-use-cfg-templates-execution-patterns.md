---
type: "Page"
title: "9. Ready-to-Use `.cfg` Templates & Execution Patterns"
description: "9. Ready-to-Use `.cfg` Templates & Execution Patterns"
sources: 
  - resource: "sources/pjsua-ops.md"
    id: "pjsua-ops-10"
    title: "9. Ready-to-Use `.cfg` Templates & Execution Patterns"
generated: 
  by: "build-okf-skill"
  at: "2026-12-11"
verified: 
  - by: "machine"
    at: "2026-12-11"
status: "stable"
stale_after: "2027-12-11"
x-content-sha256: "9e8fefe95af41411d9ee545301f991704c43c9b8b252d838040fc3b6da5f383b"
x-requires: [pages/pjsua-ops/8-logging-assertion-patterns-wav-tools-error-dictionary]
x-source-alias: "sources/pjsua-ops.md"
x-source-span: "473-542"
x-topic: "pjsua-ops"
---
## 9. Ready-to-Use `.cfg` Templates & Execution Patterns

### 9.1 Callee Auto-Answer + WAV Record (`ext1002.cfg`)
```ini
--id=sip:1002@127.0.0.1
--registrar=sip:127.0.0.1:5060
--realm=*
--username=1002
--password=secret
--local-port=5062
--rtp-port=4020
--ip-addr=127.0.0.1
--bound-addr=127.0.0.1
--auto-update-nat=0
--null-audio
--no-vad
--auto-answer=200
--rec-file=/tmp/rec_1002.wav
--auto-rec
--log-file=/tmp/pjsua_1002.log
--log-level=4
--app-log-level=4
--no-color
```

### 9.2 Caller (Delayed Dial per §2.3 Rule 7) + Tone/WAV + ICE/TURN (`ext1001_ice.cfg`)
```ini
--id=sip:1001@127.0.0.1
--registrar=sip:127.0.0.1:5060
--realm=*
--username=1001
--password=secret
--local-port=5061
--rtp-port=4010
--ip-addr=127.0.0.1
--bound-addr=127.0.0.1
--auto-update-nat=0
--null-audio
--no-vad
--play-file=/tmp/test_8k.wav
--auto-play
--auto-loop
--duration=5
--use-ice
--ice-max-host=2
--stun-srv=127.0.0.1:3478
--use-turn
--turn-srv=127.0.0.1:3478
--turn-user=pbx_test
--turn-passwd=turn_secret
--log-file=/tmp/pjsua_1001.log
--log-level=4
--app-log-level=4
--no-color
# NOTE: No positional target URI here. This account uses Digest auth (--registrar),
# so auto-dial would race REGISTER (§2.3 Rule 7). Dial via sleep+m in §9.3 instead.
```

### 9.3 Non-Interactive Execution Patterns
* **Legacy Stdin Pipe — Caller with Auth Account (`ext1001_ice.cfg`, §2.3 Rule 7):** Wait for `REGISTER` (`sleep 1000`), then dial via `m`, send DTMF, dump RTP stats, clean exit. Do NOT add a positional URI to the `.cfg`:
  ```bash
  printf "sleep 1000\nm\nsip:1002@127.0.0.1:5060\nsleep 2000\n#\n1234#\nsleep 2000\ndq\nsleep 500\nq\n" \
    | pjsua --config-file=ext1001_ice.cfg
  ```
* **Background Telnet Daemon Mode (For Rust `tokio::net::TcpStream` Harness):**
  ```bash
  # Callee: pjsua --config-file=ext1002.cfg --use-cli --cli-telnet-port=2323 --no-cli-console
  # Caller: await log "SIP registration status=200 (OK)", then send "call new sip:1002@127.0.0.1:5060\r\n" over TcpStream (§2.1.1, §2.3 Rule 7)
  pjsua --config-file=ext1002.cfg --use-cli --cli-telnet-port=2323 --no-cli-console
  ```

[^pjsua-ops-10]

[^pjsua-ops-10]: 9. Ready-to-Use `.cfg` Templates & Execution Patterns — sources/pjsua-ops.md, lines 473-542.

