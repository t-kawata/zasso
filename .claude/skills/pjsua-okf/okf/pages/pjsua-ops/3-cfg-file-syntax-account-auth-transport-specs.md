---
type: "Page"
title: "3. `.cfg` File Syntax, Account, Auth & Transport Specs"
description: "3. `.cfg` File Syntax, Account, Auth & Transport Specs"
sources: 
  - resource: "sources/pjsua-ops.md"
    id: "pjsua-ops-4"
    title: "3. `.cfg` File Syntax, Account, Auth & Transport Specs"
generated: 
  by: "build-okf-skill"
  at: "2026-12-11"
verified: 
  - by: "machine"
    at: "2026-12-11"
status: "stable"
stale_after: "2027-12-11"
x-content-sha256: "965c4967a3fc97f8e386dc9d7997de175e4865fc0ad2b02b25729b53c33978bb"
x-requires: [pages/pjsua-ops/2-control-modes-process-lifecycle-ci-harness-rules]
x-source-alias: "sources/pjsua-ops.md"
x-source-span: "170-208"
x-topic: "pjsua-ops"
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

[^pjsua-ops-4]

[^pjsua-ops-4]: 3. `.cfg` File Syntax, Account, Auth & Transport Specs — sources/pjsua-ops.md, lines 170-208.

