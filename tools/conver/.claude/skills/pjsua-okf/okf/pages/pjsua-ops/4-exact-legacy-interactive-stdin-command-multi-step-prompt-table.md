---
type: "Page"
title: "4. Exact Legacy Interactive Stdin Command & Multi-Step Prompt Table"
description: "Write exact newline (`\\n`) sequences to `stdin`. Every sub-prompt MUST be satisfied in order."
sources: 
  - resource: "sources/pjsua-ops.md"
    id: "pjsua-ops-5"
    title: "4. Exact Legacy Interactive Stdin Command & Multi-Step Prompt Table"
generated: 
  by: "build-okf-skill"
  at: "2026-12-11"
verified: 
  - by: "machine"
    at: "2026-12-11"
status: "stable"
stale_after: "2027-12-11"
x-content-sha256: "76f2e638439b539efb6000a9c74d6e570e4225c113954178515acdccb45de13e"
x-requires: [pages/pjsua-ops/3-cfg-file-syntax-account-auth-transport-specs]
x-source-alias: "sources/pjsua-ops.md"
x-source-span: "209-276"
x-topic: "pjsua-ops"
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

[^pjsua-ops-5]

[^pjsua-ops-5]: 4. Exact Legacy Interactive Stdin Command & Multi-Step Prompt Table — sources/pjsua-ops.md, lines 209-276.

