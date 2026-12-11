---
type: "Page"
title: "2. Control Modes, Process Lifecycle & CI Harness Rules"
description: "Top-level: `log <level>` · `exit` · `call` · `im` · `acc` · `audio` · `stat` · `sleep <MS>` · `network` · `shutdown` · `restart` · `ip_change` · `toggle_sdp_offer | o`"
sources: 
  - resource: "sources/pjsua-ops.md"
    id: "pjsua-ops-3"
    title: "2. Control Modes, Process Lifecycle & CI Harness Rules"
generated: 
  by: "build-okf-skill"
  at: "2026-12-11"
verified: 
  - by: "machine"
    at: "2026-12-11"
status: "stable"
stale_after: "2027-12-11"
x-content-sha256: "16c447e88d9088eeffbf753d51e2223bee25ee82c441099f63ce47ac98b2e447"
x-requires: [pages/pjsua-ops/1-environment-build-specs-permissions-macos-traps]
x-source-alias: "sources/pjsua-ops.md"
x-source-span: "78-169"
x-topic: "pjsua-ops"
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

[^pjsua-ops-3]

[^pjsua-ops-3]: 2. Control Modes, Process Lifecycle & CI Harness Rules — sources/pjsua-ops.md, lines 78-169.

