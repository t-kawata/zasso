---
type: "Page"
title: "NATenv control"
description: "natenv is the control skill that orchestrates modes, state, gates, and build and test runs while natenv-okf remains the knowledge skill."
sources: 
  - resource: "sources/fiveos.md"
    id: "fiveos-natenv-control"
    title: "NATenv control"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "6e0086f267eae0bc5048f7af0de0b9bed2cef8fb8c57e355b6413dab8356f2a2"
x-requires: [pages/fiveos/wan-vm-topology]
x-source-alias: "sources/fiveos.md"
x-source-span: "1072-1135"
x-topic: "fiveos"
---
## NATenv control

natenv is the control skill that orchestrates modes, state, gates, and build and test runs while natenv-okf remains the knowledge skill.

### 10.1 Position

- `natenv` is the control plane; `natenv-okf` is the knowledge plane; `fiveos-on-mac` is the five-target control plane; `fiveos-on-mac-okf` is the five-target knowledge plane.
- `natenv` MUST call `fiveos-on-mac` for target status, up/down, and `operate`; it MUST NOT duplicate fiveos provisioning.
- `natenv` owns the WAN VM, lab networks, build orchestration, test orchestration, evidence, and cleanup.

### 10.2 Modes

| Mode | Action |
|---|---|
| `status` | read-only; report FiveOS targets, WAN VM, lab networks, routes, services, last run. |
| `up` | ensure WAN VM, lab networks, services, routes, aliases; one step at a time. |
| `down` | stop lab services/WAN VM; never delete FiveOS VMs, disks, keys, or user files. |
| `test` | run the configured acceptance matrix; produce evidence. |
| `operate` | exec/copy/admin on a target or the WAN VM; lab-scoped only. |
| `build` | build PJSIP artifacts and doors-core/gaia on selected targets; collect artifacts. |
| `qualify` | run NAT qualification profiles. |

### 10.3 State and gates

- State root: `~/.natenv/`.
- State file: `~/.natenv/state/lab.json`; run log; evidence index.
- Gates: WAN VM install/boot, admin, network changes, Windows alias, Build Tools/libclang, audio permissions, lab route changes, destructive cleanup.
- Exit codes: 0 ok; 2 usage; 3 human; 4 prerequisite; 5 provisioning; 6 validation; 7 lock; 8 shutdown; 9 reduced; 10 internal.
- Non-interactive by default; a human gate is the only question surface.
- No public listener; no secret output; no host-wide firewall flush; no indiscriminate route deletion.

### 10.4 Assets

| Asset root | Content |
|---|---|
| `natenv/wan-vm/` | Ubuntu Server autoinstall/cloud-init, Docker optional, host network config. |
| `natenv/netns/` | per-client namespace/router creation, veth, nftables, conntrack, policy routing, teardown. |
| `natenv/routes/` | macOS/Windows/Ubuntu/container route and alias add/remove scripts. |
| `natenv/services/` | Asterisk, coturn, P2P server, observer, capture, TLS/test cert; native reference, Docker opt-in only for auxiliary services. |
| `natenv/build/` | PJSIP artifact copy/stage, doors-core build, gaia build, hash verification. |
| `natenv/adapters/` | generic adapter contract, gaia adapter, doors adapter. |
| `natenv/media/` | WAV generator/checker, RTP/RTCP analyzer, fiveos audio bridge. |
| `natenv/evidence/` | JSON schema, collector, run report. |
| `natenv/tests/` | acceptance matrix, NAT qualification, cross-OS, fault, media. |

- Control-plane asset root: `~/.claude/skills/natenv/natenv/`. Canonical shipped root: `~/.claude/skills/natenv-okf/EXEC_ASSETS/`. The mirror MUST be hash-verified against the canonical root. Divergent copies are prohibited.

### 10.5 Build orchestration

- Input: target id, repo revision, PJSIP artifact triple, doors-core/gaia target.
- Ensure the target toolchain gate; copy the repo or a minimal build tree; build; run link/ABI probes; copy artifacts to `vendor/prebuilt/<triple>` on the host; record hashes.
- The host repository is the collection point; no partial matrix is committed.
- Builds run natively on the target; Windows AMD64/Ubuntu AMD64 use the fiveos emulation path and are labeled.
- The build orchestrator MUST reuse fiveos `operate --copy`/`operate --admin`; no new SSH stack.

### 10.6 Test orchestration

- Generate a lab manifest with client-to-NAT mapping, source aliases, profiles, and expected paths.
- Start captures before discovery/auth/handshake.
- Run P2P and VoIP scenarios per pair/profile.
- Collect app events, pcap, NAT state, conntrack, nftables counters, RTP/RTCP, WAV/PCM, build provenance.
- Stop captures, flush, archive, then teardown.
- A missing facility is reported as `NOT_RUN`; never weaken the test into an in-process substitute.

