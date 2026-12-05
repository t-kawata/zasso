## Target matrix

The distributed laboratory runs five target identities: macOS ARM64, Windows 11 ARM64, Windows AMD64 userland, Ubuntu 26.04 ARM64, and Ubuntu 26.04 AMD64 container.

### 5.1 Target matrix

| Target id | OS / arch | Runtime | Rust triple | PJSIP triple | Build lane | Emulation |
|---|---|---|---|---|---|---|
| `macos-arm64` | macOS ARM64 | host | `aarch64-apple-darwin` | `aarch64-apple-darwin` | native POSIX | none |
| `windows-arm64` | Windows 11 ARM64 | Fusion VM | `aarch64-pc-windows-msvc` | `aarch64-pc-windows-msvc` | native MSVC ARM64 | none |
| `windows-amd64` | Windows AMD64 userland | same Windows VM | `x86_64-pc-windows-msvc` | `x86_64-pc-windows-msvc` | x64 MSVC under Windows x64 emulation | Windows x64 emulation |
| `ubuntu-arm64` | Ubuntu 26.04 ARM64 | Fusion VM | `aarch64-unknown-linux-gnu` | `aarch64-unknown-linux-gnu` | native POSIX | none |
| `ubuntu-amd64` | Ubuntu 26.04 AMD64 | persistent container | `x86_64-unknown-linux-gnu` | `x86_64-unknown-linux-gnu` | x86_64 POSIX under QEMU user-mode | QEMU user-mode |

## WAN VM topology

One Ubuntu Server WAN VM owns routed NAT, network namespaces, and the shared laboratory services.

### 4.1 FiveOS out-of-band network

| Element | Address | Role |
|---|---|---|
| macOS host | `192.168.83.1` | FiveOS host, macOS ARM64 client, OOB orchestrator. |
| Windows VM | `192.168.83.10` | Windows ARM64 native client; Windows AMD64 client under x64 emulation; second alias `192.168.83.12` for independent Windows pair. |
| Ubuntu VM | `192.168.83.11` | Ubuntu ARM64 native client; Docker host for Ubuntu AMD64 container. |
| Ubuntu AMD64 container | Docker subnet, default `172.17.0.0/16` | Ubuntu AMD64 client; routed to WAN VM without source masquerade. |
| WAN VM | `192.168.83.20` | Ubuntu Server global side; netns routers; services. |

- OOB SSH and FiveOS management use `192.168.83.0/24` only.
- Experimental traffic uses `10.77.0.0/16`, `10.78.0.0/16`, `10.79.0.0/24`; it MUST NOT use `192.168.83.0/24`.
- A lab-router cut MUST NOT remove OOB SSH to any FiveOS target or the WAN VM.

### 4.2 Lab address plan

| Domain | Prefix | Assignments |
|---|---|---|
| WAN | `10.77.0.0/24` | `ra .2`; `rb .3`; `cga .4`; `re .5`; `rc .6`; Asterisk `.10`; observer `.20`; observer-b `.21`; coturn `.30`; P2P server `.50`; ingress-s `.50` in the retained single-PC mode. |
| LAN-A / client tunnel | `10.78.1.0/24` | router `ra .1`; client A `.10`. |
| LAN-B / client tunnel | `10.78.2.0/24` | router `rb .1`; client B `.10`. |
| LAN-C / client tunnel | `10.78.3.0/24` | router `rc .1`; client C `.10`. |
| LAN-D / client tunnel | `10.78.4.0/24` | router `rd .1`; client D `.10`. |
| LAN-E / client tunnel | `10.78.5.0/24` | router `re .1`; client E `.10`. |
| Transit-D | `10.77.11.0/24` | `cgd .1`; `rd .2`; double NAT. |
| Routed S | `10.79.0.0/24` | P2P server `.10`; optional routed service segment. |
| Lab management | `10.88.0.0/24` | WAN VM hosts, router management, observer management. |
| FiveOS OOB | `192.168.83.0/24` | FiveOS targets and WAN VM. |

- `rd` is the inner router of the D double NAT; its upstream is transit-D, not WAN. `cga` is the outer router with WAN `.4`.

### 4.3 WAN VM network namespaces

- Namespace `wan`: WAN services and P2P server; addresses `10.77.0.50`, `10.79.0.10`, `10.88.0.10`.
- Namespace per client: `ns-a`, `ns-b`, `ns-c`, `ns-d`, `ns-e`; each has a tunnel-side veth and an upstream veth (WAN for single NAT, transit for double NAT).
- Router `ra` = `ns-a` (WAN `.2`); `rb` = `ns-b` (`.3`); `rc` = `ns-c` (`.6`); `rd` = `ns-d` (inner D, transit `.2`); `re` = `ns-e` (`.5`); `cga` = outer D (WAN `.4`, transit `.1`).
- Double NAT for client D: `ns-d` (inner) -> `cga` namespace -> `wan`.
- WAN VM host namespace policy-routes by source:
  - `192.168.83.1` -> `ns-a` (macOS ARM64).
  - `192.168.83.10` -> `ns-b` (Windows ARM64).
  - `192.168.83.12` -> `ns-c` (Windows AMD64).
  - `192.168.83.11` -> `ns-d` (Ubuntu ARM64).
  - `172.17.0.0/16` -> `ns-e` (Ubuntu AMD64 container; actual Docker subnet detected, not assumed).
- Scenario overrides are allowed only by an explicit `source -> namespace` entry in the lab manifest; defaults above are fixed.
- Exact client-to-NAT mapping is scenario data in the lab manifest, not hard-coded in scripts.

### 4.5 WAN services

| Service | Namespace | Address | Ports |
|---|---|---|---|
| Asterisk | `wan` | `10.77.0.10` | SIP UDP/TCP 5060; RTP range declared by config. |
| Coturn | `wan` | `10.77.0.30` | STUN/TURN UDP/TCP; relay range declared by config. |
| P2P bootstrap + relay | `wan` | `10.77.0.50`; routed `.10` | P2P control/relay ports declared by server config. |
| Observer | `wan` | `10.77.0.20` | probe UDP/TCP 9000/9001; capture. |
| Observer-b | `wan` | `10.77.0.21` | injection and second observation. |
| WAN VM host | host netns | `192.168.83.20` | SSH OOB only; lab prefixes routed. |

- Reference service execution is native packages/binaries inside the `wan` namespace. Docker is opt-in for auxiliary services that do not require lab WAN addresses; lab WAN services are native. Docker bridge NAT is not used for experimental packets.
- Asterisk and coturn configs MUST be produced from the lab manifest; no hand-edited per-run addresses.
- P2P server config MUST expose bootstrap and relay roles; direct-path blocking MUST be an explicit router rule, not a client assumption.

## Client routes and aliases

Each FiveOS client reaches the WAN VM through static lab routes, and the Windows pair uses distinct source aliases.

### 4.4 Client routes

| Client | Route | Source address |
|---|---|---|
| macOS | `10.77.0.0/16`, `10.78.0.0/16`, `10.79.0.0/24` via `192.168.83.20` | `192.168.83.1` |
| Windows ARM64 | same prefixes via `192.168.83.20` | `192.168.83.10` |
| Windows AMD64 | same prefixes via `192.168.83.20` | `192.168.83.12` |
| Ubuntu ARM64 | same prefixes via `192.168.83.20` | `192.168.83.11` |
| Ubuntu AMD64 container | same prefixes via Ubuntu VM or `192.168.83.20` | actual Docker subnet detected at runtime; no Docker masquerade for `10.0.0.0/8` |

- Client route installation MUST be idempotent and reversible.
- Client route removal MUST restore the pre-run routing table exactly.
- Windows alias installation uses `netsh interface ip add address`; removal uses `netsh interface ip delete address`.
- Windows firewall rules for SIP/RTP/TURN/P2P MUST be limited to the lab prefixes and the two client aliases.
- Ubuntu VM MUST forward the container lab traffic (`net.ipv4.ip_forward=1`) and MUST NOT masquerade `10.0.0.0/8`; use a dedicated Docker network with masquerade disabled or an explicit pre-MASQUERADE RETURN. The container is never privileged; its source remains its Docker IP.

## PJSIP five-triple build

PJSIP 2.17 is built for five target triples with native ARM64 lanes and recorded artifacts.

### 5.4 PJSIP Windows ARM64 lane

- Source: PJSIP 2.17 tarball, SHA-256 `065fe06c06788d97c35f563796d59f00ce52fe9558a52d7b490a042a966facce`.
- Opus: 1.4 tarball, SHA-256 `c9b32b4253be5ae63d1ff16eea06b94b5f0f2951b7a02aceef58e3a3ce49c51f`.
- Build tool: fiveos Windows Build Tools; locate `MSBuild.exe` via `C:\fiveos\vs` or `vswhere`; use `VsDevCmd -host_arch=arm64 -arch=arm64`.
- Opus CMake: `-G "Visual Studio 17 2022" -A ARM64`; config `Release`.
- PJSIP: `MSBuild pjproject-vs14.sln /p:Configuration=Release /p:Platform=ARM64 /p:BuildToolset=v143 /p:PlatformToolset=v143`.
- Library projects: same list as the x64 lane.
- Archive match: `*-ARM64-ARM64-*-Release.lib`.
- Probe defines: `PJ_M_ARM64=1`; the MSVC ARM64 compiler supplies `_WIN32`/`_M_ARM64`; PJSIP `config.h` auto-detects `PJ_WIN32`/`PJ_WIN64`. Do not define `PJ_M_X86_64`. Explicit `PJ_WIN32`/`PJ_WIN64` definitions are optional and must match the project.
- Stage path: `vendor/prebuilt/aarch64-pc-windows-msvc`.
- Evidence: compiler banner, `dumpbin /headers` machine `ARM64`, probe output, fiveos toolchain path, Windows SDK version, Build Tools version.
- The pjsip-prebuilt Windows provision script MUST be parameterized by platform/arch and MUST use the fiveos toolchain rather than installing a second Build Tools instance.
- The stage root MUST be local to the fiveos Windows VM; artifact retrieval uses `fiveos operate --copy` or an equivalent verified copy.

### 5.5 PJSIP Linux ARM64 lane

- Host: fiveos Ubuntu 26.04 ARM64 VM, native aarch64.
- Dependencies: `build-essential`, `pkg-config`, `libssl-dev`, `uuid-dev`, `libasound2-dev`, `cmake`, `ninja-build`.
- Opus: native `./configure --disable-shared --enable-static --with-pic`; `make`.
- PJSIP: native `./configure --disable-video --disable-libwebrtc --disable-upnp --disable-pjsua2 --with-opus=<prefix> --with-ssl=/usr`; `make dep`; `make`.
- Target name: `aarch64-unknown-linux-gnu`; verify from `build.mak` `TARGET_NAME`.
- Stage path: `vendor/prebuilt/aarch64-unknown-linux-gnu`.
- Static libraries: `libssl.a`, `libcrypto.a`, `libuuid.a`, `libopus.a`; ALSA remains dynamic.
- Evidence: `uname -m`, compiler version, `pkg-config` values, `nm` symbol probe, native C probe `PJSIP_PROBE_OK`.
- `scripts/linux/build-linux.sh` MUST accept `PJSIP_TRIPLE` and `PJSIP_LINUX_PLATFORM` or a platform argument; no hard-coded `x86_64-unknown-linux-gnu`/`linux/amd64`.
- The build MAY run in a `linux/arm64` container inside the fiveos Ubuntu VM or natively; native is preferred.
- The artifact copy back to the repository MUST be hash-verified.

## Bindgen libclang

doors-core bindgen runs on each target with a target-appropriate libclang or a recorded generated-binding fallback.

### 5.6 bindgen and libclang

- doors-core build time requires libclang; the native C toolchain is not sufficient.
- Windows ARM64: ARM64 `libclang.dll`; path recorded in `LIBCLANG_PATH` in `env-arm64.env`.
- Windows AMD64: x64 `libclang.dll`; path recorded in `env-amd64.env`.
- Ubuntu ARM64/AMD64: `libclang-dev`; `clang-sys` discovers the shared library.
- macOS: Xcode Command Line Tools libclang.
- `bindgen_surface.rs` MUST pass `--target=<rust-triple>` and the manifest `defines` (`PJ_M_ARM64=1` for Windows ARM64).
- Fallback if Windows ARM64 libclang is unavailable: commit per-triple generated bindings plus the header-tree hash; `build.rs` MUST verify the hash before using them. The fallback MUST NOT permit hand-written native enum values.
- Fallback layout: `crates/doors-core/src/build/generated/<triple>/bindings.rs` plus `<triple>.sha256`; `build.rs` compares the recorded header-tree hash before use; the generator command and host libclang version are recorded beside the binding.
- The fiveos Windows toolchain update MUST verify `libclang.dll` for both ARM64 and x64, not only `cl.exe`.

### 5.7 fiveos toolchain reuse

- Windows:
  - Existing `C:\fiveos\vs` Build Tools are authoritative; do not install a second Copy under `C:\BuildTools`.
  - Existing `C:\fiveos\tools\cmake-arm64`, `cmake-amd64`, `rust`, and Rust targets are authoritative.
  - Add LLVM/libclang to the toolchain and record it in `C:\fiveos\state\toolchain.json`.
- Ubuntu:
  - Add `libssl-dev`, `uuid-dev`, `libclang-dev` to `payload/ubuntu/bootstrap.sh` and `payload/ubuntu/Dockerfile`.
  - The AMD64 container MUST receive the same packages for doors-core build/test.
- macOS:
  - No new system package; Xcode clang/libclang; record version.

## Media oracle

Deterministic WAV/PCM injection, decoded WAV/PCM capture, correlation, and RTP/RTCP analysis replace human listening as the media quality oracle.

### 12.2 VoIP acceptance

| Id | Scenario | Expected |
|---|---|---|
| SIP-01 | register | 200/registration state; expiry; source tuple. |
| SIP-02 | call/answer/hangup | correct dialog; SDP; codec; ptime. |
| SIP-03 | bidirectional RTP | >=20 s each direction; zero corruption. |
| SIP-04 | WAV identity | reference TX vs decoded RX; correlation >=0.9 after codec/lag alignment. |
| SIP-05 | loss/jitter | nominal RTP loss <=0.1%; impairment budget from profile. |
| SIP-06 | one-way detection | direction-specific RTP/PCM evidence. |
| SIP-07 | TURN | relay allocation and media through coturn. |
| SIP-08 | PBX interop | Asterisk registration/call. |
| SIP-09 | DTMF/hold/transfer | supported features; unsupported declared out. |
| SIP-10 | TLS/SRTP | per declared feature; encrypted capture labeled. |
| SIP-11 | cut/restore | call failure and recovery classified. |
| SIP-12 | emulated targets | Windows AMD64/Ubuntu AMD64 labeled; no native-performance claim. |

## NAT qualification

Single and double NAT are qualified per client across mapping, filtering, lifetime, port, and hairpin axes with finite fixtures.

### 4.6 NAT profiles

| Profile id | Topology | Use |
|---|---|---|
| `single-basic` | one Linux NAT router; conntrack; fixed egress SNAT | all targets baseline. |
| `double-basic` | two Linux NAT routers | at least one target; default D. |
| `single-port-preserve` | one NAT; source-port-preserving SNAT | NAT qualification. |
| `single-eim-apdm` | one NAT; EIM or APDM finite fixture | NAT qualification. |
| `single-symmetric` | one NAT; per-destination mapping | NAT traversal stress. |
| `fault-cut` | single-basic plus explicit forward drop | selective failure. |
| `fault-udp-block` | single-basic plus UDP drop | protocol split. |
| `impair-wan` | netem delay/loss/rate on WAN egress | media/transport impairment. |

- The most complex NAT required by the retained natenv-okf is the double NAT with qualification fixtures; the FiveOS lab MUST include at least one double NAT scenario and one qualification scenario.
- A profile change is a new run; it MUST NOT mutate a completed run in place.
- NAT mapping/filtering are separate axes; a successful path does not qualify symmetric/full-cone behavior.

### 12.3 NAT qualification

- Mapping: same socket to multiple destinations; compare external mappings.
- Filtering: fresh conntrack; permitted vs out-of-band injection; same IP/other port/other IP.
- Port preservation, lifetime, hairpin: separate axes; each declared qualified or not.
- EIM/APDM finite fixtures: apply, verify, reset; no fixed-port fixture applied to arbitrary dynamic ports.
- Double NAT: qualify each stage separately; capture both translations.
- UDP classification does not prove TCP behavior; separate TCP checks.

## Cross-OS acceptance

Acceptance pairs native and emulated FiveOS clients across single and double NAT and labels emulation explicitly.

### 12.1 P2P acceptance

| Id | Scenario | Expected |
|---|---|---|
| P2P-01 | A to B single NAT | direct or relayed exchange; status/hash; source tuples. |
| P2P-02 | D to B double NAT | exchange succeeds; both translation points captured. |
| P2P-03 | macOS to Windows | cross-OS success; native labels. |
| P2P-04 | Windows ARM64 to Windows AMD64 | two aliases; independent NATs; success. |
| P2P-05 | Windows to Ubuntu ARM64 | cross-OS success. |
| P2P-06 | Ubuntu ARM64 to macOS | cross-OS success. |
| P2P-07 | relay-only | relay path observed; no unexpected direct bytes. |
| P2P-08 | identity mismatch | classified failure; no substitution. |
| P2P-09 | cut one router | only that client stops; others continue; OOB alive. |
| P2P-10 | restore | client recovers; baseline rerun passes. |
| P2P-11 | packet capture | exact payload/identity; relay ciphertext only. |
| P2P-12 | stage timing | configured bounds; direct vs relay relation. |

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

## Evidence schema

Every run records target, NAT profile, artifacts, hashes, and status in one evidence schema.

### 12.4 Evidence schema

- Run fields: `run_id`, scenario, seed, target ids, rust triple, pjsip triple, emulation label, host/guest OS, image ids, source SHAs, lock hash, topology, `nat_profile_id`, qualification hash, link profile, resources, expected/observed path, setup/media start, RTT percentiles, loss/jitter definitions, decoded hash, correlation, lag, drift, gaps, clipping, bytes direct/relay, reconnect, resource deltas, assertions, status, exit code.
- Artifacts: app events, agent results, pcap per node/router/observer, nftables/conntrack/route state, RTP/RTCP statistics, WAV/PCM originals and hashes, build records, install logs.
- Every artifact path is per-service; capture ring suffix is read, not assumed.
- Missing evidence is `NOT_RUN`; it is never a silent pass.
- Thresholds are version-controlled before the run; nominal values are engineering policy, not external standards.

## Defect ledger

The defect ledger records fixed trial defects and residual risks with their verification.

| Id | Risk/Defect | Mitigation | Verification |
|---|---|---|---|
| R-01 | Windows ARM64 libclang unavailable. | Add VS LLVM component or verified LLVM ARM64; fallback generated bindings. | `bindgen` runs on Windows ARM64; layout tests pass. |
| R-02 | PJSIP ARM64 Windows build fails on toolset/SDK. | Use fiveos Build Tools; parameterized lane; inspect `dumpbin` machine. | Native probe `PJSIP_PROBE_OK`; artifact hashes. |
| R-03 | PJSIP ARM64 Linux build fails on static deps. | Install `libssl-dev`, `uuid-dev`, `libasound2-dev`; native build. | Probe and link closure pass. |
| R-04 | doors-core link/bindgen on ARM64. | Target-specific link closure and bindgen args; fallback bindings. | `cargo test -p doors-core` on all five. |
| R-05 | FiveOS build toolchain absent/stopped. | `fiveos up`; S11 verified; optional build gate. | `fiveos status`; toolchain marker; `cl.exe`/`libclang`. |
| R-06 | Resource pressure. | One build at a time; stop Ubuntu VM for Windows build if needed. | Preflight memory/disk; no OOM. |
| R-07 | pjsip-build-okf missing. | Restore/update authoritative guide. | Skill retrieval pages exist; build instructions match. |
| R-08 | natenv-okf copies diverge. | Canonical update; install to both; tree hash. | Byte-identical trees. |
| R-09 | gaia bind_addr RFC impact. | Amendment; tests; default no-op. | Two-node source test; existing tests. |
| R-10 | Windows pair independent NAT. | Two aliases; per-source policy routing. | P2P-04 passes; source tuples distinct. |
| R-11 | Docker Desktop workaround returns. | WAN VM netns only; no Docker bridge NAT. | No DOCKER-USER rule; no published-port relay. |
| R-12 | Emulation misreported. | Mandatory labels. | Report schema rejects missing label for AMD64 targets. |