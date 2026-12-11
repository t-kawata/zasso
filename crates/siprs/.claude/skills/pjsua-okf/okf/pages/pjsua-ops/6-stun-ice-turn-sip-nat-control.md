---
type: "Page"
title: "6. STUN / ICE / TURN & SIP NAT Control"
description: "Default state: ICE, STUN, TURN all **DISABLED** (local interface IP only in SDP)."
sources: 
  - resource: "sources/pjsua-ops.md"
    id: "pjsua-ops-7"
    title: "6. STUN / ICE / TURN & SIP NAT Control"
generated: 
  by: "build-okf-skill"
  at: "2026-12-11"
verified: 
  - by: "machine"
    at: "2026-12-11"
status: "stable"
stale_after: "2027-12-11"
x-content-sha256: "220dd49652512f8b7b1c0bc492bde1e8c661faf44993359b244377806a17e1f8"
x-requires: [pages/pjsua-ops/5-media-conference-bridge-recording-external-stream-injection]
x-source-alias: "sources/pjsua-ops.md"
x-source-span: "339-379"
x-topic: "pjsua-ops"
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

[^pjsua-ops-7]

[^pjsua-ops-7]: 6. STUN / ICE / TURN & SIP NAT Control — sources/pjsua-ops.md, lines 339-379.

