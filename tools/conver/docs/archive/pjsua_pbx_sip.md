# pjsua CLI Complete Operations Manual for Rust PBX Dev & E2E Testing

Target: AI Agent (Claude Code / Zed) & Rust Test Harness (`tokio::process::Command` / `TcpStream`).
Platform: macOS (Apple Silicon arm64 / Intel x86_64), Homebrew `pjproject` (PJSIP 2.18+).
Style: Self-contained. Zero ambiguity. Zero omission. Exact CLI flags, exact stdin/Telnet contracts, exact log patterns.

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

## 2. Control Modes, Process Lifecycle & CI Harness Rules

### 2.1 Control Mode Selection: Legacy Stdin vs Structured CLI / Telnet
| Mode | Activation Flags | Best For | Mechanics |
| :--- | :--- | :--- | :--- |
| **Legacy 1-Char Menu (Default)** | (none) | One-liner shell pipes, simple E2E scripts | Reads 1-char cmds + multi-line sub-prompts from `stdin`. Supports built-in `sleep <MS>`. |
| **Structured CLI + Telnet (Recommended for Rust Harness)** | `--use-cli --cli-telnet-port=<port> --no-cli-console` | Complex multi-step Rust `tokio` E2E tests | Exposes structured command shell over TCP (`127.0.0.1:<port>`). Eliminates stdin prompt desync & EOF race conditions. |

* **Telnet Mode Details (Verified on PJSIP 2.18, local binary):**
  * `--use-cli`: Switch from legacy 1-char menu to structured CLI (`call new`, `call answer`, `call hangup`, `audio list`, `audio conf_con`, `stat dump_stat`, `shutdown`, etc.).
  * `--cli-telnet-port=<port>`: Listen for Telnet control on `<port>` (use `0` for OS-assigned ephemeral port; check log `Telnet started on ...:<port>`).
  * `--no-cli-console`: Disable stdin console so process does NOT exit on `stdin` EOF when spawned in background.
  * Send commands from Rust via `tokio::net::TcpStream` or shell via `nc 127.0.0.1 <port>`.
  * **Telnet IAC trap:** Server negotiates Telnet option bytes (`0xFF` IAC sequences) immediately after connect. Strip them before parsing; send commands terminated with `\r\n`. Banner is `<hostname>> ` prompt. Keep the connection open — closing it logs `Error on data read 70016` but does NOT quit the process.
  * **`help` does NOT exist in CLI mode:** `help`, `call help`, `show help` -> `%Error : Invalid Arguments`. Use `?` at top level, `<group> ?` for subtree, `<group> <cmd> ?` for argument completion. Aliases match legacy 1-char commands (`call hangup | g`, `call hold | H`, `call reinvite | v`, `acc add | +a`, `audio list | cl`).
  * **Stale spellings rejected (`%Error : Invalid Arguments`):** `conf list`, `conf connect`, `stat dump`, `acc list`, `call unhold`, `call dial`, `im subscribe`. Correct forms: `audio list` / `audio conf_con <src> <dst>`, `stat dump_stat`, `acc show`, `call reinvite`, `im sub_pre`.

### 2.1.1 CLI (Telnet) Command Table — Exact Syntax (PJSIP 2.18 verified)

Top-level: `log <level>` · `exit` · `call` · `im` · `acc` · `audio` · `stat` · `sleep <MS>` · `network` · `shutdown` · `restart` · `ip_change` · `toggle_sdp_offer | o`

| CLI Command | Args | SIP / Action | Legacy Equivalent |
| :--- | :--- | :--- | :--- |
| `call new <uri>` | `<uri>` or `<call_id>` or `-1` (all buddies) | `INVITE` | `m` |
| `call multi <uri> <count>` | `<uri>` `<count>` | N simultaneous `INVITE`s | `M` |
| `call answer <code>` | `<code>` (e.g. `200`, `180`, `486`) | SIP response to current incoming call | `a` |
| `call hangup \| g` | (none) | `BYE` / `CANCEL` on current call | `h` |
| `call hangup_all \| hA` | (none) | Hangup ALL calls | `ha` |
| `call hold \| H` | (none) | `re-INVITE` (`a=sendonly`) | `H` |
| `call reinvite \| v` | (none) | `re-INVITE` (`a=sendrecv`) — NOT `call unhold` | `v` |
| `call update \| U` | (none) | SIP `UPDATE` | `U` |
| `call next \| ]` / `call previous \| [` | (none) | Select next/prev active call (see §4.1) | `]` / `[` |
| `call transfer \| x <uri>` | `<uri>` | `REFER` blind transfer | `x` |
| `call transfer_replaces \| X <call_id>` | `<call_id>` | `REFER` with `Replaces` (attended) | `X` |
| `call redirect \| R <uri>` | `<uri>` | Redirect current call (`3xx`) | — |
| `call d_2833 \| # <digits>` | `<digits>` | RFC 4733 RTP `telephone-event` | `#` |
| `call d_info \| * <digits>` | `<digits>` | SIP `INFO` DTMF | `*` |
| `call dump_q \| dq` | (none) | Media/RTP quality dump | `dq` |
| `call send_arb \| S` | `<method> <uri>` | Arbitrary SIP request | `S` |
| `call list` | (none) | `You have N active call(s)` + current call index | `d` (subset) |
| `acc add \| +a <id> <registrar> <realm> <user> <pass>` | 5 args | Add account | `+a` |
| `acc del \| -a` / `acc mod \| !a <id> <registrar> <realm> <user> <pass>` | — | Delete / modify account | `-a` / `!a` |
| `acc reg \| rr` / `acc unreg \| ru` | (none) | Re-`REGISTER` / `Expires: 0` | `rr` / `ru` |
| `acc next \| <` / `acc prev \| >` / `acc show \| l` | (none) | Select / list accounts | `<` / `>` / `l` |
| `audio list \| cl` | (none) | `Conference ports:` slot listing | `cl` |
| `audio conf_con \| cc <src> <dst>` / `audio conf_dis \| cd <src> <dst>` | `<src> <dst>` | Bridge connect / disconnect | `cc` / `cd` |
| `audio adjust_vol \| V <mic> <spk>` | `<mic>` `<spk>` | Slot 0 gain | `V` |
| `audio codec_prio \| Cp` | — | Arrange codec priorities | — |
| `stat dump_stat \| ds` / `stat dump_detail \| dd` / `stat dump_conf \| dc` | (none) | Status / detail / config dump | `d` / `dd` / `dc` |
| `stat write_setting \| f` | — | Write current config to file | — |
| `im add_b \| +b <uri>` / `im del_b \| -b <idx>` | — | Buddy add / delete | `+b` / `-b` |
| `im send_im \| i <uri> <text>` | `<uri>` `<text>` | SIP `MESSAGE` | `i` |
| `im sub_pre` / `im unsub_pre` / `im tog_state` / `im pre_text \| T <text>` / `im bud_list \| bl` | — | Presence subscribe/unsubscribe/toggle/text/list | `s`/`u`/`t`/`T` |

* **CLI current-call selection:** `call`-group commands act on the **current call**. `call list` prints `You have N active call(s)` and the current index/context. Errors when no call is selected: `No pending incoming call` (`call answer`), `No current call` (`call hangup`, `call hold`). Switch with `call next | ]` / `call previous | [` before hold/transfer on call #2 (see §4.1).
* **CLI `sleep`:** `sleep <MS>` suspends Telnet input processing — same role as legacy `sleep`, useful to delay until `REGISTER` completes before `call new` (§2.3 rule 3).

### 2.2 Core Process Control Flags
| Flag | Example | Spec & Role |
| :--- | :--- | :--- |
| `--config-file=<path>` | `--config-file=ext101.cfg` | Load 1-option-per-line config file. |
| `--null-audio` | `--null-audio` | Virtual master clock. Zero physical audio I/O. Mandatory for CI/multi-instance. |
| `--local-port=<port>` | `--local-port=5061` | SIP signaling port (default `5060`). Must isolate from PBX & other instances. |
| `--rtp-port=<port>` | `--rtp-port=4010` | RTP/RTCP base port (default `4000`). Increment by >=10 per instance. |
| `--max-calls=<N>` | `--max-calls=4` | Max concurrent calls (default `4`). Need >=2 for Hold/Attended-Transfer/3-way. |
| `--thread-cnt=<N>` | `--thread-cnt=1` | Worker/media threads. Set `1` for lightweight test instances. |
| `--auto-answer=<code>` | `--auto-answer=200` | Auto-respond to incoming `INVITE` (`200`, `180`, `486`, `603`, etc.). |
| `--duration=<sec>` | `--duration=10` | Auto-send `BYE` N sec after `CONFIRMED`. Does **NOT** quit process. |
| `--auto-play-hangup` | `--auto-play-hangup` | Auto-send `BYE` immediately when `--play-file` reaches EOF (omit `--auto-loop`). |
| `--auto-conf` | `--auto-conf` | Automatically bridge all incoming calls into conference room (3-way/N-way test). |
| `--snd-auto-close=<sec>` | `--snd-auto-close=1` | Auto-close sound device after N sec idle (`-1` = disable). |

### 2.3 Anti-Hang, EOF, Exit Code & Port Collision Rules (CRITICAL)
1. **Never invoke bare `pjsua` in agent shell:** Opens interactive `>>>` prompt and hangs until timeout.
2. **Legacy Stdin EOF Behavior:** When `stdin` closes (EOF), legacy `pjsua` immediately exits the input loop and terminates. To keep alive during scripted pipe, use either:
   * Built-in `sleep <MS>` inside `printf`: `printf "sleep 3000\ndq\nq\n" | pjsua ...`
   * Shell subshell sleep: `(sleep 3; echo "dq"; sleep 1; echo "q") | pjsua ...`
   * Or `--use-cli --cli-telnet-port=<port> --no-cli-console` (immune to stdin EOF).
3. **Auto-Dial on Startup:** Append positional target URI at end of CLI args or `.cfg` file (e.g., `sip:1002@127.0.0.1:5060`). Dials immediately post-init/register.
4. **Never `SIGKILL`:** Leaves stale `REGISTER` bindings and zombie dialogs in PBX. Always send `q\n` (legacy) or `shutdown\n` (CLI) -> sends `BYE` to active calls + `REGISTER (Expires: 0)` -> clean exit.
5. **Exit Code Trap:** `pjsua` returns Exit Code `0` on `q\n` **EVEN IF** SIP `REGISTER` (`401`/`403`/`408`) or `INVITE` (`404`/`486`/`503`) failed. Non-zero exit occurs ONLY on CLI parse error or socket bind failure. **Always assert via log parsing, NEVER exit code.**
6. **TCP/TLS `TIME_WAIT` Port Collision:** Rapid sequential tests on fixed ports fail bind (`Address already in use`). In Rust harness, pre-allocate ephemeral ports via `TcpListener::bind("127.0.0.1:0")` / `UdpSocket::bind("127.0.0.1:0")`, drop listener, pass port to `--local-port` / `--rtp-port`.
7. **Auto-Dial races `REGISTER` — wait before first `INVITE` (auth accounts):** Positional-URI auto-dial (rule 3) fires immediately after init, **before** `REGISTER` completes. With Digest auth (`401` challenge round-trip) the `INVITE` can reach the PBX before the binding exists and be rejected (`403`/`404`). Deterministic pattern — delay, then dial via `m`:
   ```bash
   printf "sleep 1000\nm\nsip:1002@127.0.0.1:5060\nsleep 5000\ndq\nq\n" | pjsua --config-file=ext1001.cfg
   ```
   * Telnet/CLI equivalent: send `sleep 1000\r\n` then `call new sip:1002@127.0.0.1:5060\r\n` (§2.1.1).
   * Rust harness: spawn process, await log line `SIP registration status=200 (OK)` (§8.2), only then send `call new`. Never dial on a fixed timer when a registrar is configured; fixed `sleep` is acceptable only for P2P (no `--registrar`) mode.
   * Do NOT combine positional auto-dial URI with `m`: double `INVITE`, second call leaks.

---

## 3. `.cfg` File Syntax, Account, Auth & Transport Specs

### 3.1 `.cfg` File Syntax Rules & Scoping
* One option per line (`--key=value` or `--flag`).
* Lines starting with `#` are comments.
* Whitespace splits tokens unless quoted (`"..."` or `'...'`).
* **Scoping with `--next-account`:** Global options (ports, logging, media, ICE/STUN/TURN, `--outbound`, `--nameserver`) apply process-wide. Account-specific options (`--id`, `--registrar`, `--realm`, `--username`, `--password`, `--proxy`, `--reg-timeout`, `--publish`, `--mwi`) apply to the current account block until `--next-account`.
* *Parallel E2E Best Practice:* Use **1 extension = 1 `pjsua` process** for clean log separation and port isolation.

### 3.2 Account, Auth & Routing Flags
| Flag | Example | Spec |
| :--- | :--- | :--- |
| `--id=<uri>` | `--id=sip:1001@127.0.0.1` | Local AoR (`From`/`To` in `REGISTER`). |
| `--registrar=<uri>` | `--registrar=sip:127.0.0.1:5060` | Registrar URI. Omit for P2P (no `REGISTER`) mode. |
| `--realm=<str>` | `--realm=*` | Digest auth realm (`*` = wildcard). |
| `--username=<str>` | `--username=1001` | Digest auth username. |
| `--password=<str>` | `--password=secret` | Digest auth password. |
| `--reg-timeout=<sec>` | `--reg-timeout=60` | `Expires` header in `REGISTER`. |
| `--reg-use-proxy=<0-3>` | `--reg-use-proxy=3` | Route `REGISTER` via proxy (`0`: no, `1`: outbound only, `2`: acc proxy only, `3`: all [default]). |
| `--proxy=<uri>` | `--proxy="sip:127.0.0.1:5060;lr;transport=tcp"` | Per-account outbound proxy & transport (`udp`/`tcp`/`tls`). |
| `--outbound=<uri>` | `--outbound="sip:127.0.0.1:5060;lr"` | Global outbound proxy for all accounts. |
| `--nameserver=<ip>` | `--nameserver=127.0.0.1` | Enable PJSIP async DNS resolver (SRV/NAPTR testing). |
| `--next-account` | `--next-account` | Delimit next account block in same process. |
| `--accept-redirect=<0-3>` | `--accept-redirect=2` | `3xx` redirect handling (`0`: reject, `1`: auto-follow, `2`: ask [default], `3`: auto-follow without replacing target). |
| `--no-refersub` | `--no-refersub` | Suppress implicit `SUBSCRIBE` event on `REFER` (adds `Refer-Sub: false`). |
| `--use-compact-form` | `--use-compact-form` | Send compact SIP headers (`v:`, `f:`, `t:`, `i:`, `m:`, `l:`, `c:`) to test PBX parser. |
| `--no-force-lr` | `--no-force-lr` | Disable automatic `;lr` insertion on Route headers (strict routing test). |

### 3.3 Transport, Binding, IPv6 & Custom Headers
| Flag | Example | Spec |
| :--- | :--- | :--- |
| `--ip-addr=<ip>` | `--ip-addr=127.0.0.1` | Force IP in SIP `Via`/`Contact` and SDP `c=`. Prevents VPN/multi-NIC IP leakage. |
| `--bound-addr=<ip>` | `--bound-addr=127.0.0.1` | Restrict socket bind interface (also prevents macOS firewall prompt). |
| `--no-udp` / `--no-tcp` | `--no-udp` | Disable transport to test strict transport or fallback. |
| `--ipv6` | `--ipv6` | Enable IPv6 dual-stack (`[::1]`, SDP `c=IN IP6`). |
| **Custom SIP Headers** | `sip:1002@127.0.0.1?X-Tenant=acme&Alert-Info=ext` | Append `?Header=Val&...` to target URI; `pjsua` expands into SIP request headers. |

---

## 4. Exact Legacy Interactive Stdin Command & Multi-Step Prompt Table

Write exact newline (`\n`) sequences to `stdin`. Every sub-prompt MUST be satisfied in order.

| Cmd | Sub-Prompt Sequence (Exact `stdin` lines after cmd) | SIP Signaling / Action | PBX Test Target |
| :--- | :--- | :--- | :--- |
| `m` | `<target_uri>\n` | Send `INVITE` | Outbound call, dialplan, routing |
| `M` | `<count>\n<target_uri>\n` | Send N simultaneous `INVITE`s | Concurrent call / load burst |
| `a` | `<status_code>\n` (e.g. `200`, `180`, `486`, `603`) | Send SIP response to incoming call | Answer, ringing, busy-forward |
| `h` | (none) | Send `BYE` (confirmed) or `CANCEL` (early) on active call | Normal hangup / cancel |
| `ha` | (none) | Hangup ALL calls | Bulk teardown |
| `H` | (none) | Send `re-INVITE` (`a=sendonly`) | Hold, MOH (Music on Hold) |
| `v` | (none) | Send `re-INVITE` (`a=sendrecv`) | Unhold / Resume |
| `U` | (none) | Send SIP `UPDATE` | Mid-call session update |
| `x` | `<dest_uri>\n` | Send `REFER` (`Refer-To: <dest_uri>`) | Blind (unattended) transfer |
| `X` | `<dest_call_idx>\n` (e.g. `1`) | Send `REFER` with `Replaces` header | Attended transfer (requires 2 active calls) |
| `#` | `<digits>\n` (e.g. `1234#`) | Send RFC 4733 RTP `telephone-event` | IVR, in-band DTMF |
| `*` | `<digits>\n` (e.g. `1234#`) | Send SIP `INFO` (`application/dtmf-relay`) | SIP INFO DTMF |
| `[` / `]` | (none) | Select prev / next active call index | Multi-call / call waiting |
| `d` | (none) | Dump basic status (accounts, calls, buddies) | Quick state snapshot |
| `dd` | (none) | Dump detailed status | Detailed dialog/media state |
| `dc` | (none) | Dump current settings (`.cfg` format) | Verify effective config |
| `dq` | (none) | Dump media/RTP quality stats (`RX pt=`, `TX pt=`, `pkt=`, jitter, loss) | Verify bi-directional RTP media |
| `rr` / `ru` | (none) | Re-`REGISTER` / Un-`REGISTER` (`Expires: 0`) | Registration refresh / deregister |
| `+a` | `<id>\n<registrar>\n<realm>\n<user>\n<pass>\n` | Add account dynamically at runtime | Dynamic registration |
| `-a` | (none) | Delete current account | Dynamic removal |
| `!a` | `<id>\n<registrar>\n<realm>\n<user>\n<pass>\n` | Modify current account | Credential rotation |
| `l` / `<` / `>` | (none) | List / switch prev / next active account | Multi-account control |
| `i` | `<target_uri>\n<message_text>\n` | Send SIP `MESSAGE` (IM) | Text messaging (NOTE: `i`, NOT `M`) |
| `+b` / `-b` | `<buddy_uri>\n` / `<buddy_idx>\n` | Add / delete buddy | Dynamic BLF/Presence |
| `s` / `u` | (none) | Subscribe / Unsubscribe buddy presence | Presence / BLF (`SUBSCRIBE`/`NOTIFY`) |
| `t` / `T` | (none) / `<status_text>\n` | Toggle online status / Set custom status (`PUBLISH`) | Presence server |
| `cl` | (none) | List Conference Bridge slots & wiring | Discover slot IDs for `cc`/`cd` |
| `cc` | `<src_slot> <dst_slot>\n` | Connect audio `src` -> `dst` | Pinpoint audio injection / TX+RX mix |
| `cd` | `<src_slot> <dst_slot>\n` | Disconnect audio `src` -> `dst` | Stop audio injection |
| `V` | `<mic_level>\n<speaker_level>\n` (e.g. `1.0`, `0.0`, `2.0`) | Adjust **Slot 0 ONLY** (mic/speaker) gain | Mute / amplify Slot 0 |
| `n` | (none) | Run STUN NAT type detection | NAT classification |
| `sleep` | (inline arg: `sleep <MS>\n`, e.g. `sleep 2000\n`) | Pause stdin processing for `<MS>` milliseconds | Deterministic pipe timing |
| `echo` | (inline arg: `echo <0\|1\|text>\n`) | Toggle stdin echo or print marker text to log | Log synchronization markers |
| `q` | (none) | Hangup all + Unregister + Exit `0` | **Mandatory clean shutdown** |
| `Q` | (none) | Immediate quit without waiting | Emergency exit only |

### 4.1 Multi-Call Selection — Confirming & Switching the Current Call (Legacy + CLI)

Commands `H`/`v` (hold/unhold), `x` (blind transfer), `a` (answer), `h` (hangup) act on the **currently selected call only**. Guessing the selection corrupts multi-call tests (e.g. holding the wrong leg before attended transfer).

1. **Confirm selection first:**
   * Legacy `d` output: current call is marked in the call list; `dd` shows per-call state (`Call <idx> state=...`). The prompt context also shows the active call.
   * CLI: `call list` -> `You have N active call(s)` plus the current-call context line.
2. **Switch:** Legacy `[` (prev) / `]` (next); CLI `call previous | [` / `call next | ]`. Indices wrap around the active-call list; a freshly established call becomes current automatically.
3. **Attended transfer sequence (2 calls):**
   ```text
   # Legacy stdin (call 0 = callee A, call 1 = callee B)
   ]            # select call 1, verify via d -> Call 1 state=CONFIRMED
   H            # hold call 1
   [            # back to call 0
   X
   1            # REFER with Replaces -> transfer call 0 to call 1's dialog
   # CLI equivalent:
   call next | ]
   call hold | H
   call previous | [
   call transfer_replaces | X 1
   ```
4. **Pitfall:** `X` takes the **destination call index** as its sole sub-prompt (`<dest_call_idx>\n`). `H`/`v`/`x` take none — they always target the selected call, so select-verify-act is mandatory. Never assume index `0`.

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

## 6. STUN / ICE / TURN & SIP NAT Control

Default state: ICE, STUN, TURN all **DISABLED** (local interface IP only in SDP).

### 6.1 STUN / ICE / TURN Flags
| Flag | Example | Spec |
| :--- | :--- | :--- |
| `--stun-srv=<host[:port]>` | `--stun-srv=127.0.0.1:3478` | Enable STUN (`srflx`). Repeatable up to 8 servers. |
| `--use-ice` | `--use-ice` | Enable ICE (RFC 5245/8445). Adds `a=ice-ufrag`, `a=ice-pwd`, `a=candidate`. |
| `--ice-regular` | `--ice-regular` | Regular Nomination (default: Aggressive Nomination). |
| `--ice-max-host=<N>` | `--ice-max-host=2` | Cap `host` candidates (default `-1` unlimited; prevents SDP bloat on multi-NIC). |
| `--ice-no-rtcp` | `--ice-no-rtcp` | Disable RTCP ICE component (Component ID 2); RTP only. |
| `--ice-trickle=<0\|1\|2>` | `--ice-trickle=0` | `0`: Disabled [default], `1`: Half Trickle, `2`: Full Trickle. |
| `--use-turn` | `--use-turn` | Enable TURN relay (`typ relay`). Combine with `--use-ice`. |
| `--turn-srv=<host[:port]>` | `--turn-srv=127.0.0.1:3478` | TURN server address. |
| `--turn-tcp` / `--turn-tls` | `--turn-tcp` | TURN transport (default UDP). |
| `--turn-user=<str>` | `--turn-user=pbx_test` | TURN long-term credential username. |
| `--turn-passwd=<str>` | `--turn-passwd=secret` | TURN password. |
| `--turn-realm=<str>` | `--turn-realm=example.com` | TURN realm (optional; auto-negotiated if omitted). |
| `--turn-fingerprint` | `--turn-fingerprint` | Add STUN/TURN `FINGERPRINT` attribute. |
| `--turn-tls-ca-file=<path>` | `--turn-tls-ca-file=ca.pem` | TURN-over-TLS root CA cert. |
| `--turn-tls-cert-file=<path>` | `--turn-tls-cert-file=c.pem` | TURN-over-TLS client cert. |
| `--turn-tls-privkey-file=<p>` | `--turn-tls-privkey-file=k.pem` | TURN-over-TLS client private key (`--turn-tls-privkey-pwd=<pw>`). |
| `--turn-tls-neg-timeout=<ms>` | `--turn-tls-neg-timeout=5000` | TURN-over-TLS handshake timeout (ms). |
| `--turn-tls-cipher=<name>` | `--turn-tls-cipher=...` | TURN-over-TLS cipher suite. |

### 6.2 Trickle ICE & B2BUA Critical Behaviors
* **Trickle ICE (`--ice-trickle=1|2`):** Automatically disables Aggressive Nomination; adds `a=ice-options:trickle` to SDP and `Supported: trickle-ice` to SIP; sends incremental candidates via `SIP INFO` (`Content-Type: application/trickle-ice-sdpfrag`).
* **Post-Nomination Auto `re-INVITE` / `UPDATE`:** When ICE nominates a pair differing from initial SDP `c=`/`m=`, `pjsua` **automatically sends `re-INVITE` (or `UPDATE`) immediately after `200 OK`/`ACK`** with `a=remote-candidates`. Rust B2BUA MUST answer with valid SDP `200 OK` or media fails.

### 6.3 SIP Signaling NAT Flags
| Flag | Default | Spec |
| :--- | :--- | :--- |
| `--auto-update-nat=<0\|1>` | `1` | Auto-rewrite `Contact` & re-`REGISTER` on `Via` `rport`/`received`. Set `0` for local dev. |
| `--contact-rewrite-method=<1\|2\|4>` | `2` | `1`: unreg old then reg new, `2`: reg new without unreg, `4`: update only if needed. |
| `--no-via-rewrite` | off | Disable `Via` rewrite from `rport` response. |
| `--no-sdp-nat-rewrite` | off | Disable SDP `c=` rewrite when ICE off. |
| `--no-rport` | off | Disable RFC 3581 `rport` in `Via`. |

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