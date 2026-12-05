# EVOLVE-NATENV-WITH-5OS

Edition: 2026-12-04.
Role: revision input for `/build-okf-skill update natenv-okf docs/EVOLVE-NATENV-WITH-5OS.md`.
Secondary role: design input for `/amend-rfc-up` and `/drill-rfc-down` against gaia-network, pjsip-prebuilt, doors-core.
Status: design input; not a final contract; amendment tools derive contracts.
Language: English. No CJK. No absolute host path except `~` forms. Repo-relative paths are authoritative.
Package names are source identifiers for amendment routing; generated-skill redaction applies.

## 0. Reading contract

- Every heading, table, code block, and bullet below is claim-bearing.
- `MUST` and `MUST NOT` are design-intent requirements for amendment derivation; they are not a published contract. The final contract is the output of the amendment/build tools.
- `SHOULD` marks a design preference; absence still satisfies the requirement if the acceptance clause passes.
- Requirement ids are stable: `NAT5-*`.
- Baseline skill: `natenv-okf`, edition 2026-11-17. Preserve every existing concept and asset unless an operation in section 11 says otherwise.
- This document does not itself certify runtime behavior. A statement about PJSIP ARM64 support is a source-verified design fact; an executed build remains evidence to be produced.
- Two sibling repositories are in scope: `gaia` and `doors`. Package sections are self-contained so the same document can be passed to each repository's amendment command.
- Paths under `~/shyme/doors` are sibling-repository amendment/sync targets, not natenv-okf build assets. The natenv-okf update sources are under the gaia repository.
- Non-contractual prose is prohibited. Every sentence states a fact, decision, operation, constraint, or acceptance condition.

## 0.1 Command routing and use

| Invocation | Repository | Apply sections | Reference-only sections | Output |
|---|---|---|---|---|
| `/build-okf-skill update natenv-okf docs/EVOLVE-NATENV-WITH-5OS.md` | gaia | 1-5, 9-12; Appendices A.5, B, C, F | 6-8, A.1-A.4 | evolved `natenv-okf` |
| `/amend-rfc-up /path/to/docs/EVOLVE-NATENV-WITH-5OS.md` | gaia | 8; Appendix A.1 | 6-7, 9-12, A.2-A.5 | gaia-network amendment/tickets |
| `/drill-rfc-down /path/to/docs/EVOLVE-NATENV-WITH-5OS.md` | gaia | 8; Appendix A.1 | 6-7, 9-12, A.2-A.5 | gaia-network drill/tickets |
| `/amend-rfc-up /path/to/docs/EVOLVE-NATENV-WITH-5OS.md` | doors | 6, 7; Appendices A.2, A.3 | 8, 9-12, A.1, A.4, A.5 | pjsip-prebuilt + doors-core amendment/tickets |
| `/drill-rfc-down /path/to/docs/EVOLVE-NATENV-WITH-5OS.md` | doors | 6, 7; Appendices A.2, A.3 | 8, 9-12, A.1, A.4, A.5 | pjsip-prebuilt + doors-core drill/tickets |
| `/build-okf-skill update fiveos-on-mac-okf docs/EVOLVE-FIVEOS-WITH-NAT5.md` | gaia | 9; Appendix A.4 | 1-8, 10-12 | evolved `fiveos-on-mac-okf` |
| `natenv` control skill implementation | gaia | 10; Appendix F.2 | 6-9, 11-12 | new control skill |

- If a command ingests the whole document, this routing table is the required filter. The command MUST NOT create tickets or concepts for reference-only sections.
- The `natenv-okf` build source alias is `evolve-natenv-with-5os`; source root is the gaia repository root; revision path is `docs/EVOLVE-NATENV-WITH-5OS.md`.
- The `fiveos-on-mac-okf` revision source MUST be a separate fiveos-scoped document; this document is not a substitute. The fiveos source README/DESIGN must be updated before that build.
- The `natenv` control skill is not an OKF build; it uses its own source, manifest, and tests.

## 0.2 Pre-update blockers

| Gate | Check | Failure |
|---|---|---|
| G0.1 | `~/shyme/gaia/.claude/skills/natenv-okf/dist/skill.mjs` exists and `node dist/skill.mjs list` works. | restore from the complete sibling copy or rebuild; stop update. |
| G0.2 | `pjsip-build-okf` baseline exists, or its restore source is identified. | restore before any `pjsip-build-okf` update; stop that update. |
| G0.3 | Every `natenv-okf` asset path in Appendix F.1 exists and has a SHA-256. F.2 is the `natenv` control-skill prerequisite; F.3 is the FiveOS prerequisite; neither blocks the natenv-okf update. | create the asset; stop the affected update. |
| G0.4 | No asset root resolves outside the gaia repository; no CJK in any source/asset. | fix or exclude with a recorded reason; stop update. |
| G0.5 | FiveOS source README/DESIGN updated and the fiveos revision document exists. | create the fiveos revision document; stop the fiveos OKF update. |
| G0.6 | `natenv-okf` and its sibling copy are byte-identical before the revision. | sync first; stop update. |

## 1. Goal

- Evolve `natenv-okf` from a single-PC native-OS WAN/NAT/VoIP/P2P laboratory into a distributed FiveOS laboratory.
- Add `natenv` as the control skill analogous to `fiveos-on-mac`; `natenv-okf` remains the knowledge skill analogous to `fiveos-on-mac-okf`.
- Five targets: macOS ARM64 host, Windows 11 ARM64 VM, Windows AMD64 userland on the same VM, Ubuntu 26.04 ARM64 VM, Ubuntu 26.04 AMD64 container.
- Shared global side: one Ubuntu Server VM on the Mac host. It owns WAN, NAT routers, Asterisk, Coturn, P2P bootstrap, P2P relay, observers, capture, and evidence collection.
- Client side: each FiveOS target runs a native client or native P2P node built for that target. No Linux container substitutes for Windows or macOS product validation.
- Native-client testing MUST cover at least: SIP registration, call setup, RTP media, P2P discovery, direct or relayed exchange, NAT traversal, selective fault, recovery, and packet-level evidence.
- Generic use: the evolved skill MUST support other P2P/VoIP projects through an adapter contract; gaia and doors are the first two adapters, not hard-coded assumptions.
- Retain the existing single-PC mode. The distributed FiveOS mode is additive.

## 2. Source-verified facts

| Id | Fact | Source |
|---|---|---|
| F-01 | PJSIP 2.17 VS solution exposes `Debug|ARM64`, `Release|ARM64`, and static/dynamic ARM64 configurations. | `pjproject-vs14.sln` from PJSIP 2.17 tarball; `pjlib/build/pjlib.vcxproj`. |
| F-02 | PJSIP ARM64 VS properties set `TargetCPU=ARM64` and `PJ_M_ARM64=1`. | `build/vs/pjproject-vs14-arm64-common-defaults.props`; `build/vs/pjproject-vs14-common-config.props`. |
| F-03 | PJSIP VS library names use `$(ProjectName)-$(TargetCPU)-$(Platform)-vc14-$(Configuration)`. x64 example: `*-x86_64-x64-vc14-Release.lib`; ARM64 example: `*-ARM64-ARM64-vc14-Release.lib`. | `build/vs/pjproject-vs14-common-defaults.props`. |
| F-04 | PJSIP 2.17 `aconfigure.ac` handles `aarch64*` and `arm64*` POSIX hosts. | PJSIP 2.17 `aconfigure.ac` lines around 2695-2892. |
| F-05 | fiveos Windows toolchain already installs MSVC Build Tools with ARM64 and x86.x64 tools, Windows 11 SDK 26100, CMake, Ninja, Rust `aarch64-pc-windows-msvc`, Rust `x86_64-pc-windows-msvc`, and captures `env-arm64.env`/`env-amd64.env`. | `~/.claude/skills/fiveos-on-mac/fiveos/payload/windows/toolchain.ps1`. |
| F-06 | fiveos Windows `bootstrap.ps1` uses .NET Framework `csc.exe`; no separate .NET SDK is installed or required for that path. | `payload/windows/bootstrap.ps1`. |
| F-07 | fiveos Ubuntu bootstrap installs `build-essential`, `cmake`, `ninja`, `pkg-config`, `libasound2-dev`; it does not install `libssl-dev`, `uuid-dev`, or `libclang-dev`. | `payload/ubuntu/bootstrap.sh`; `payload/ubuntu/Dockerfile`. |
| F-08 | Iroh 1.3.0 exposes `EndpointBuilder::bind_addr`, `bind_addr_with_opts`, `BindOpts`, and `clear_ip_transports`. | `~/.cargo/registry/src/*/iroh-1.3.0/src/endpoint.rs`; `src/endpoint/bind.rs`. |
| F-09 | gaia-network `build_endpoint` currently calls `Endpoint::builder(...).bind()` without any bind address. | `crates/network/gaia-network/src/lifecycle.rs`. |
| F-10 | doors-core `TransportConfig` carries `bind_addr: String`. | `crates/doors-core/src/model/wire_generation.rs`. |
| F-11 | FiveOS network: Fusion NAT `192.168.83.0/24`; host gateway `192.168.83.1`; Windows VM `192.168.83.10`; Ubuntu VM `192.168.83.11`; AMD64 container reached through Ubuntu loopback `127.0.0.1:2222` via `ProxyJump`. | `fiveos-on-mac-okf` pages `network-and-ports`; fiveos README. |
| F-12 | FiveOS audio: BlackHole 2ch host loopback; WAV `wav/sample.wav`; five-context capture; RMS and peak-to-peak checks; physical acoustics and VoIP quality explicitly outside fiveos claims. | `fiveos-on-mac-okf` page `audio`; `5os-audio-test.sh`; `probes/audio/src/main.rs`. |
| F-13 | natenv-okf already defines product adapter contract, deterministic PCM/WAV source and decoded sink, correlation, RTP/RTCP, quality gates, capture, fault injection, NAT qualification. | natenv-okf sections 17, 21, 24, 25, 26, 28. |
| F-14 | gaia-network lab fixture already defines A/B/C/D, single NAT for A/B/C, double NAT for D, mgmt network, WAN server, observers, packet assertions. | `crates/network/gaia-network/fixtures/lab/*`; RFC sections 9.4, 10.3-10.5. |
| F-15 | pjsip-prebuilt producer matrix is exactly three triples: `x86_64-pc-windows-msvc`, `aarch64-apple-darwin`, `x86_64-unknown-linux-gnu`. | `crates/pjsip-prebuilt/RFC.md`; `src/model/triple_enum.rs`. |
| F-16 | doors-core consumer matrix is exactly three triples and fails stop outside them. | `crates/doors-core/src/security/build_validation.rs` `THREE_OS_TRIPLES`; `build.rs`; `src/build/build_gate.rs`. |
| F-17 | doors-core build script uses bindgen. bindgen requires libclang. | `crates/doors-core/build.rs`; `Cargo.toml` build-dependency `bindgen = 0.73.2`. |
| F-18 | pjsip-build-okf is referenced by pjsip-prebuilt RFC as the authoritative build guide, but no `pjsip-build-okf` directory exists in the checked-out gaia or doors skill trees. | `crates/pjsip-prebuilt/RFC.md`; skill directory search. |
| F-19 | The `natenv-okf` installed under `~/shyme/gaia/.claude/skills/natenv-okf` lacks `dist/skill.mjs`; the copy under `~/shyme/doors/.claude/skills/natenv-okf` has it. The two trees are otherwise identical. | directory comparison. |
| F-20 | FiveOS VMs are currently stopped; `/fiveos-on-mac up` has been confirmed successful by the operator. | `fiveos status`; operator statement. |

## 3. Decisions

| Id | Decision | Consequence |
|---|---|---|
| D-01 | Distributed lab uses one Ubuntu Server VM as WAN/NAT/service host; clients use static routes to that VM; NAT routers run in Linux network namespaces inside the VM. | No Docker Desktop internal-bridge anti-spoofing, no published-port relay, no WireGuard/NET_ADMIN in clients. |
| D-02 | Docker Desktop is not the NAT plane. Docker MAY run services inside the WAN VM; it MUST NOT be the source of the lab NAT semantics. | Removes the trial's host `DOCKER-USER` workaround from the design. |
| D-03 | Five target identities are distinct: native macOS ARM64, native Windows ARM64, Windows AMD64 userland, native Ubuntu ARM64, Ubuntu AMD64 container. | Emulation labels are mandatory for Windows AMD64 and Ubuntu AMD64. |
| D-04 | pjsip-prebuilt expands to five triples: add `aarch64-pc-windows-msvc` and `aarch64-unknown-linux-gnu`. | doors-core matrix gate expands to five; no emulation fallback for the two native ARM64 targets. |
| D-05 | gaia-network adds a per-node underlay bind address. | Two gaia nodes on one Windows VM can use distinct source IP aliases and independent NATs. |
| D-06 | doors-core uses the existing `TransportConfig.bind_addr` for per-node SIP source binding. | Two doors clients on one Windows VM can use distinct source IP aliases. |
| D-07 | Windows same-VM pair uses two IP aliases on the Windows VM: `192.168.83.10` and `192.168.83.12`. | Windows-to-Windows pair is simultaneous and independently NATed; no second Windows VM. |
| D-08 | Media oracle is deterministic WAV/PCM injection plus decoded WAV/PCM sink plus correlation plus RTP/RTCP analysis. | No reliance on human listening; fiveos BlackHole/WAV is the OS input path, not the quality oracle. |
| D-09 | `natenv-okf` is evolved in place; `natenv` is a new control skill. | `EVOLVE-NATENV-WITH-5OS.md` is the revision input for the knowledge skill; `natenv` is implemented as its control plane. |
| D-10 | fiveos Windows keeps its existing Build Tools and adds LLVM/libclang; fiveos Ubuntu adds `libssl-dev`, `uuid-dev`, `libclang-dev`. | doors-core bindgen and PJSIP ARM64 builds can run on the five targets. |
| D-11 | All trial defects are fixed in the evolved assets, not documented as permanent workarounds. | `dist/skill.mjs`, `policy.sh`, `capture.sh`, Docker anti-spoofing, published-port relay, and Linux-container substitution are removed. |
| D-12 | Native vs emulated results are separate in every report. | ARM64 emulation or userland emulation MUST NOT be reported as native architecture performance. |

## 4. Topology and address plan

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

## 5. Target and build matrix

### 5.1 Target matrix

| Target id | OS / arch | Runtime | Rust triple | PJSIP triple | Build lane | Emulation |
|---|---|---|---|---|---|---|
| `macos-arm64` | macOS ARM64 | host | `aarch64-apple-darwin` | `aarch64-apple-darwin` | native POSIX | none |
| `windows-arm64` | Windows 11 ARM64 | Fusion VM | `aarch64-pc-windows-msvc` | `aarch64-pc-windows-msvc` | native MSVC ARM64 | none |
| `windows-amd64` | Windows AMD64 userland | same Windows VM | `x86_64-pc-windows-msvc` | `x86_64-pc-windows-msvc` | x64 MSVC under Windows x64 emulation | Windows x64 emulation |
| `ubuntu-arm64` | Ubuntu 26.04 ARM64 | Fusion VM | `aarch64-unknown-linux-gnu` | `aarch64-unknown-linux-gnu` | native POSIX | none |
| `ubuntu-amd64` | Ubuntu 26.04 AMD64 | persistent container | `x86_64-unknown-linux-gnu` | `x86_64-unknown-linux-gnu` | x86_64 POSIX under QEMU user-mode | QEMU user-mode |

### 5.2 P2P client matrix

| Target | gaia-network node | Notes |
|---|---|---|
| `macos-arm64` | native Rust build | bind underlay source `192.168.83.1`. |
| `windows-arm64` | native Rust build | bind `192.168.83.10`. |
| `windows-amd64` | x64 Rust build | bind `192.168.83.12`; x64 emulation label. |
| `ubuntu-arm64` | native Rust build | bind `192.168.83.11`. |
| `ubuntu-amd64` | x86_64 Rust build | bind container IP; QEMU label. |

- All five targets MUST build gaia-network and gaia-network-node.
- All five targets MUST run the node behind a NAT profile and exchange with at least one other target.
- gaia-network `bind_addr` is mandatory for the two Windows identities; without it, only one Windows node can own the VM's source address.

### 5.3 VoIP client matrix

| Target | doors-core build | PJSIP artifact set | Notes |
|---|---|---|---|
| `macos-arm64` | native | `aarch64-apple-darwin` | Xcode clang/libclang. |
| `windows-arm64` | native MSVC ARM64 | `aarch64-pc-windows-msvc` | Build Tools ARM64; libclang ARM64. |
| `windows-amd64` | x64 MSVC | `x86_64-pc-windows-msvc` | x64 emulation; libclang x64. |
| `ubuntu-arm64` | native POSIX | `aarch64-unknown-linux-gnu` | `libssl-dev`, `uuid-dev`, `libasound2-dev`, `libclang-dev`. |
| `ubuntu-amd64` | x86_64 POSIX | `x86_64-unknown-linux-gnu` | QEMU user-mode; same dependencies. |

- All five targets MUST build doors-core and link the matching PJSIP artifact set.
- Windows AMD64 and Ubuntu AMD64 results MUST be labeled emulated.
- doors-core bindgen MUST pass the target triple and ARM64 defines; see section 7.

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

## 6. pjsip-prebuilt amendment input

### 6.1 Scope

- Provider: `crates/pjsip-prebuilt`.
- Add two triples; matrix becomes five; no partial matrix.
- Existing three artifact sets remain valid; do not regenerate unless the source/toolchain changes.
- New artifacts: `aarch64-pc-windows-msvc`, `aarch64-unknown-linux-gnu`.
- Contracts: `contract-boundary-001` provider side; compatibility record; link closure; native manifest.

### 6.2 Requirement ids

| Id | Requirement |
|---|---|
| NAT5-PP-01 | `Triple` includes five values: `WindowsX86_64Msvc`, `WindowsAarch64Msvc`, `MacAarch64`, `LinuxX86_64Gnu`, `LinuxAarch64Gnu`. |
| NAT5-PP-02 | `Triple::ALL` length is five; `as_str` returns the exact Rust triples. |
| NAT5-PP-03 | Collector accepts exactly five verified manifests; any missing/extra triple is `IncompleteMatrix` or a refusal. |
| NAT5-PP-04 | `archive_file_name` uses `.lib` for both Windows triples and `.a` for both POSIX triples. |
| NAT5-PP-05 | Link arguments: Windows `.lib`; POSIX `-l` with GNU group flags; ARM64 follows the same platform branch as its OS. |
| NAT5-PP-06 | Probe tool: `dumpbin` for Windows; `nm` for POSIX; ARM64 uses the same branch. |
| NAT5-PP-07 | Native manifests record triple, arch, OS, ABI, compiler, SDK/toolset, defines, features, system deps, lib hashes. |
| NAT5-PP-08 | `aarch64-pc-windows-msvc` manifest includes `PJ_M_ARM64=1`; no `PJ_M_X86_64`; system libs match the ARM64 MSVC link closure. |
| NAT5-PP-09 | `aarch64-unknown-linux-gnu` manifest includes the static OpenSSL/uuid/Opus archives and dynamic ALSA/glibc libs. |
| NAT5-PP-10 | Every artifact file has SHA-256; manifest hash covers the set; `link-closure.json` and header-tree hash are present. |
| NAT5-PP-11 | Native probe links and runs on each triple; Windows ARM64 probe reports `PJSIP_PROBE_OK`. |
| NAT5-PP-12 | `verify`/`status` matrix gate requires all five; `collect` refuses incomplete; patch-update compatibility reruns all five. |
| NAT5-PP-13 | RFC/RFC-SEED/INFO/EXPLAIN/CheckList replace "three-OS" with "five-OS" where it states the matrix. |
| NAT5-PP-14 | The build guide used by the producer is updated with ARM64 lanes; missing `pjsip-build-okf` is restored or replaced by an equivalent authoritative guide. |

### 6.3 File operations

| Path | Operation |
|---|---|
| `src/model/triple_enum.rs` | add two variants; extend `ALL`, `as_str`, platform helpers, tests. |
| `src/api/link_arguments.rs` | add ARM64 branches to `.lib`/`-l`, `-Wl,--start-group`/`--end-group`, `/LIBPATH:`/`-L`. |
| `src/api/archive_resolution.rs` | Windows ARM64 `.lib`; POSIX ARM64 `.a`. |
| `src/api/probe_suite.rs` | Windows ARM64 `dumpbin`; Linux ARM64 `nm`. |
| `src/api/collector.rs` | five-triple completeness. |
| `src/config/artifact_allowlist.rs` | archive names/order and system deps for ARM64. |
| `src/model/native_manifest.rs` | target arch/os/triple/serialization for ARM64. |
| `src/security/three_os_evidence.rs` | rename/expand to five-OS evidence; update references and tests. |
| `src/tests/p0_3_contract.rs` | all triple branches and archive names. |
| `src/tests/p1_1_contract.rs` | all triple library names and system deps. |
| `src/tests/p10_2_contract.rs` | Windows/ARM64 link arguments; POSIX/ARM64 group flags. |
| `scripts/linux/build-linux.sh` | parameterize triple/platform; no hard-coded x86_64. |
| `scripts/linux/in-container.sh` | ARM64 dependency set and target name. |
| `scripts/windows/provision.ps1` | platform/arch parameters; Opus `-A ARM64`; PJSIP `Platform=ARM64`; fiveos toolchain path; ARM64 library pattern; probe defines; stage path. |
| `scripts/reproduce-windows-lab.sh` | parameterize platform/arch and fiveos mode. |
| `vendor/prebuilt/aarch64-pc-windows-msvc/*` | new artifact set. |
| `vendor/prebuilt/aarch64-unknown-linux-gnu/*` | new artifact set. |
| `evidence/*` | add five-OS matrix evidence; preserve old three-OS evidence as historical. |
| `RFC.md` / `RFC-SEED.md` / `INFO-RFC-SEED.md` / `EXPLAIN-RFC-SEED.md` / `CheckList.md` | matrix, lanes, residual, acceptance. |

### 6.4 Acceptance

- `cargo test -p pjsip-prebuilt` passes.
- `pjsip-prebuilt verify` over `vendor/prebuilt` passes for all five.
- `pjsip-prebuilt status` reports five.
- `collect` rejects a four-triple set.
- Each new ARM64 native probe executes and reports success.
- No partial matrix is published.
- `doors-core` consumes each new set and links.

## 7. doors-core amendment input

### 7.1 Scope

- Consumer: `crates/doors-core`.
- Expand the native matrix from three to five.
- Keep `links = "pjproject"` and the build-time matrix gate.
- No application-behavior change; no new runtime dependency; no hand-written native enum values.

### 7.2 Requirement ids

| Id | Requirement |
|---|---|
| NAT5-DC-01 | `THREE_OS_TRIPLES` becomes `FIVE_OS_TRIPLES` with the two ARM64 triples. |
| NAT5-DC-02 | `ACCEPTED_TARGETS`, `select_target`, and every matrix assertion accept exactly five triples. |
| NAT5-DC-03 | `build.rs` continues to select by `TARGET`, never `HOST`; a target outside five is fail-stop. |
| NAT5-DC-04 | `bindgen_surface.rs` passes the selected triple and manifest defines; Windows ARM64 includes `PJ_M_ARM64=1`. |
| NAT5-DC-05 | `link_closure_emit.rs` emits the OS libraries from the ARM64 native manifest; no target-specific hard-coded x64 list. |
| NAT5-DC-06 | Windows ARM64 bindgen uses an ARM64 libclang; Windows AMD64 uses x64 libclang; Ubuntu uses `libclang-dev`. |
| NAT5-DC-07 | Pre-generated bindings fallback, if used, is keyed by triple and header-tree hash; no untested hand edit. |
| NAT5-DC-08 | `contract-boundary-001` precondition "target triple appears in producer three-OS matrix" becomes five-OS. |
| NAT5-DC-09 | RFC-SEED residual-000001 is resolved by the five-triple matrix; no fourth/fifth-triple fail-stop remains. |
| NAT5-DC-10 | Native lifecycle, SIP surface, and Communication checks run on all five targets; the two emulated targets are labeled. |
| NAT5-DC-11 | `cargo test -p doors-core` passes on all five; L3/L4/L5 integration material remains scoped per target. |

### 7.3 File operations

| Path | Operation |
|---|---|
| `build.rs` | docstring and target handling; no three-OS wording. |
| `src/security/build_validation.rs` | `THREE_OS_TRIPLES` -> five; tests loop; manifest validation. |
| `src/build/build_gate.rs` | `ACCEPTED_TARGETS`, `select_target`, plan, tests. |
| `src/build/boundary_001.rs` | matrix import and contract tests. |
| `src/build/link_closure_emit.rs` | ARM64 link validation; OS library emission. |
| `src/api/bindgen_surface.rs` | target clang args; ARM64 defines; pre-generated fallback. |
| `Cargo.toml` | only if target-specific dependencies or link flags are required; no new runtime crate. |
| `RFC.md` | section 3.16, section 3.20, section 4.1, matrix, acceptance. |
| `RFC-SEED.md` | section 5, section 11, section 12 residual-000001, section 13. |
| `CheckList.md`, `CONTRACT-*`, `DESIGN-AMENDMENT-QUEUE.json` | matrix and residual references. |
| `src/tests/*` | five-triple gate, bindgen, link, lifecycle, SIP surface. |

### 7.4 Acceptance

- Build succeeds for each triple with the matching artifact set.
- A missing/invalid artifact set fails before rustc.
- The ARM64 Windows build links with MSVC ARM64 libs.
- The ARM64 Linux build links with static OpenSSL/uuid/Opus and dynamic ALSA.
- The bindgen layout tests pass for each triple.
- `cargo test -p doors-core` passes on native ARM64 and on the emulated targets.
- The binary records the triple and manifest hash in `OUT_DIR`.
- No "three-OS" acceptance condition remains.

## 8. gaia-network amendment input

### 8.1 Scope

- Package: `crates/network/gaia-network`.
- Add a per-node underlay UDP bind address.
- Preserve default behavior when the field is absent.
- Enables independent source NAT identities on one Windows VM.

### 8.2 Requirement ids

| Id | Requirement |
|---|---|
| NAT5-GN-01 | `NodeConfig` gains `bind_addr: Option<std::net::SocketAddr>` (or an equivalent named `udp_bind_addr`); default `None`. |
| NAT5-GN-02 | The field is accepted by TOML, rejected if malformed, and included in `KNOWN_TOP_LEVEL_KEYS`. |
| NAT5-GN-03 | `LabManifest` supports a per-node `bind_addr`; `node_config_toml` emits it. |
| NAT5-GN-04 | `build_endpoint` applies `.clear_ip_transports().bind_addr(addr)` when present; the endpoint binds only the selected IPv4 source. |
| NAT5-GN-05 | `bind_addr` does not alter `local_rest`, the logical device identity, the DHT, or relay behavior. |
| NAT5-GN-06 | Two endpoints with distinct loopback/host aliases bind successfully and report distinct source addresses. |
| NAT5-GN-07 | The config is validated before any socket bind; a bad address is a config error, not a panic. |
| NAT5-GN-08 | The RFC/config contract records the new field and the underlay-source semantics. |
| NAT5-GN-09 | Existing configs without the field behave identically. |
| NAT5-GN-10 | The five-target lab manifest assigns `bind_addr` per node; the Windows pair uses `.10` and `.12`. |

### 8.3 File operations

| Path | Operation |
|---|---|
| `src/config/configuration.rs` | field, key list, parse, validate, `Debug`, tests. |
| `src/config/lab_manifest.rs` | manifest field, derived TOML, validation. |
| `src/lifecycle.rs` | builder bind path. |
| `src/tests/identity_config.rs` | parse/validation/bind tests. |
| `src/tests/charter_surface.rs` | surface list. |
| `src/tests/p0_8_support.rs`, `src/tests/p0_12_support.rs`, `src/tests/bootstrap_stability.rs` | endpoint construction and source assertions. |
| `fixtures/lab/manifest.toml` | per-node bind addresses. |
| `fixtures/lab/compose.yaml` | only if a container node needs an address; do not fake external nodes. |
| `RFC.md` | section 5.5, section 9.5, lab manifest, acceptance. |
| `RFC-SEED.md`, contracts, docs | public config surface and tests. |

### 8.4 Acceptance

- `cargo test -p gaia-network` passes.
- Default config binds as before.
- Two nodes on distinct aliases complete a P2P exchange through their own NATs.
- The P2P server observes the NAT egress addresses, not the aliases.
- A cut of one NAT stops only that node.
- No new public dependency; no unsafe code; no behavior change when `bind_addr` is absent.

## 9. FiveOS changes

### 9.1 Windows toolchain

| Item | Change |
|---|---|
| Build Tools components | Keep `VCTools`, `VC.Tools.ARM64`, `VC.Tools.x86.x64`, `Windows11SDK.26100`. Add LLVM/libclang: primary = official LLVM Windows ARM64 and x64 releases, SHA-256 and Authenticode verified, installed under `C:\fiveos\tools\llvm-arm64` and `C:\fiveos\tools\llvm-amd64`; fallback = VS component `Microsoft.VisualStudio.Component.VC.Llvm.Clang` only if it provides ARM64 `libclang.dll`. |
| `LIBCLANG_PATH` | Record ARM64 and x64 paths in `env-arm64.env` / `env-amd64.env`. |
| Toolchain readiness | Add `libclang.dll` checks for both architectures; keep `cl.exe` checks. |
| Rust targets | Keep `aarch64-pc-windows-msvc` and `x86_64-pc-windows-msvc`. |
| CMake/Ninja | Keep per-architecture installs; use them for Opus. |
| .NET | No separate .NET SDK required for the native build; MSBuild/.NET Framework comes with Build Tools. |

- `payload/windows/toolchain.ps1` owns the install and environment capture.
- The PJSIP Windows build MUST consume `C:\fiveos\vs` or the `vswhere` path and the captured environment; it MUST NOT install a second Build Tools tree.
- The Windows VM MUST have enough free disk for source, build, artifacts, and libclang; fiveos reports the free space before the build.
- Expected libclang paths: `C:\fiveos\tools\llvm-arm64\bin\libclang.dll` and `C:\fiveos\tools\llvm-amd64\bin\libclang.dll`; `C:\fiveos\state\toolchain.json` records both and the LLVM versions.

### 9.2 Ubuntu packages

| Package | Reason |
|---|---|
| `libssl-dev` | PJSIP OpenSSL static libs and headers. |
| `uuid-dev` | PJSIP native UUID static lib. |
| `libclang-dev` | doors-core bindgen. |
| `libasound2-dev` | PJSIP ALSA headers and dynamic link. |
| `build-essential`, `pkg-config`, `cmake`, `ninja-build` | existing; keep. |

- Add to `payload/ubuntu/bootstrap.sh` and `payload/ubuntu/Dockerfile`.
- The AMD64 container build uses the same packages for x86_64.

### 9.3 FiveOS operation

| Operation | Requirement |
|---|---|
| Alias add/remove | `operate --admin` on Windows; `netsh` add/delete `192.168.83.12`; idempotent. |
| Route add/remove | per-target lab prefix routes; idempotent; reversible. |
| Firewall | Windows rules limited to lab prefixes and client aliases; Ubuntu ufw remains OOB-restricted. |
| Build check | optional gate/report for Build Tools, libclang, Rust targets, Ubuntu dev packages. |
| Readiness | normal FiveOS readiness MUST NOT depend on the PJSIP build toolchain; the build gate is separate. |
| OOB | SSH to all five targets and the WAN VM remains available during cut/restore. |

### 9.4 fiveos-on-mac-okf update

- Update the source README/DESIGN first; then regenerate the OKF bundle with `/build-okf-skill update fiveos-on-mac-okf <revision-doc>` or the fiveos asset sync/build path.
- Add or update concept coverage for: Windows Build Tools components, LLVM/libclang, Rust targets, Ubuntu PJSIP/doors packages, IP alias, lab routes, and the separate build gate.
- Do not claim PJSIP build success from the fiveos guide; the guide states prerequisites only.

### 9.5 fiveos capacity

| Resource | Constraint |
|---|---|
| Windows VM | 8-12 GiB RAM; 100 GiB disk; Build Tools + libclang + source + artifacts. |
| Ubuntu VM | 10 GiB RAM; 80 GiB disk; native ARM64 build. |
| WAN VM | 2-4 vCPU; 4 GiB RAM; 20-40 GiB disk. |
| Host | 32 GiB RAM; 12 cores; run builds one target at a time when memory is tight. |
| Strategy | Stop the Ubuntu VM during a Windows ARM64 Build Tools/build if host memory is insufficient; document the reduced mode. |

### 9.6 OKF skill update discipline

- Any `*-okf` skill update MUST use `/build-okf-skill update`; direct edits to generated `okf/` concepts are prohibited.
- `natenv-okf`: restore `dist/skill.mjs` first; run `/build-okf-skill update natenv-okf docs/EVOLVE-NATENV-WITH-5OS.md`; verify dev and installed; sync both repositories.
- `fiveos-on-mac-okf`: update the fiveos source README/DESIGN first; run `/build-okf-skill update fiveos-on-mac-okf <fiveos-revision-doc>`; no direct concept edits.
- `pjsip-build-okf`: if the baseline bundle is absent, restore it from the operator's canonical copy; if no copy exists, reconstruct it from the pjsip-prebuilt RFC/PRE-OKF and the PJSIP build scripts, then run `/build-okf-skill update pjsip-build-okf <pjsip-build-revision-doc>` and add the ARM64 lanes. This is a Phase 0 blocker.
- The fiveos revision document required by `/build-okf-skill update fiveos-on-mac-okf` contains section 9 and Appendix A.4 of this document; no other content is required.
- The generated runtime (`dist/`, `okf-core/`, `scripts/`) remains byte-identical to the adopted baseline except for the intended revision; verify with the canonical verifier in dev and installed modes.
- `natenv` is a control skill, not an OKF bundle; it is updated by its own source, asset manifest, and tests. It MUST NOT absorb or fork the `natenv-okf` knowledge bundle.
- `natenv-okf/EXEC_ASSETS/` is the canonical executable asset root; the build-okf installer requires an in-skill root. `natenv/` is the control-plane mirror or reference; it MUST be hash-verified against the knowledge asset root. Divergent duplicates are prohibited. The mirror check covers shared files; control-only files are outside the knowledge asset root.

## 10. natenv control skill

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

## 11. natenv-okf revision operations

### 11.1 Baseline

- Baseline: installed `natenv-okf`, edition 2026-11-17.
- Preserve all 35 sections, all execution assets, the traversal CLI, the OKF core, and the tests.
- Repairs allowed: restore `dist/skill.mjs`; fix `policy.sh`; fix `capture.sh`; no source claim is removed.

### 11.2 Concept operations

| Baseline concept | Operation | New content |
|---|---|---|
| `pages/pre-okf-original/preamble` | update | add distributed FiveOS scope and the two roles. |
| `pages/pre-okf-original/0-execution-contract` | update | distributed mode; shared WAN; native clients; no WireGuard/NET_ADMIN. |
| `pages/pre-okf-original/1-terms-layers-fidelity` | update | native/emulated labels; driver vs client. |
| `pages/pre-okf-original/2-architecture-and-placement` | update | WAN VM, netns routers, FiveOS clients. |
| `pages/pre-okf-original/3-address-plan-single-source-of-truth` | update | `192.168.83.0/24` OOB; WAN VM `.20`; client aliases; lab prefixes. |
| `pages/pre-okf-original/4-workspaces-inputs-phase-model` | update | `~/.natenv`, FiveOS target inputs, build inputs. |
| `pages/pre-okf-original/5-control-plane-and-agent-execution` | update | fiveos operate/SSH/PowerShell/Tart OOB; natenv control. |
| `pages/pre-okf-original/6-ubuntu-infrastructure-bootstrap` | update | WAN VM and native packages. |
| `pages/pre-okf-original/7-windows-host-and-native-guests` | update | FiveOS Windows target, Build Tools/libclang, aliases. |
| `pages/pre-okf-original/8-mac-host-native-guests-oob-readiness` | update | macOS host as native client; OOB. |
| `pages/pre-okf-original/9-mac-infrastructure-and-capacity-selection` | update | WAN VM capacity; reduced profiles. |
| `pages/pre-okf-original/10-mac-underlay-host-ciphertext-relay` | update | retained for the single-PC mode; not used by the distributed mode. |
| `pages/pre-okf-original/11-generate-build-start-infrastructure` | update | lab manifest generator; WAN VM/service generation. |
| `pages/pre-okf-original/12-native-tunnels` | update | distributed mode uses routed NAT, not WireGuard; single-PC mode retained. |
| `pages/pre-okf-original/13-native-firewall-and-cooperative-routing-contract` | update | per-client routes, aliases, firewall limits. |
| `pages/pre-okf-original/14-packet-path-and-nat-semantics` | update | netns router path; source tuples; aliases. |
| `pages/pre-okf-original/15-minimum-path-acceptance` | update | FiveOS single/double NAT; native/emulated labels. |
| `pages/pre-okf-original/16-topology-switching-extra-nodes-dnat` | update | five clients; double NAT; profile switching. |
| `pages/pre-okf-original/17-product-build-native-dependencies-adapter-contract` | update | five-triple PJSIP; bindgen/libclang; generic adapter contract; project-specific adapters are reference-only. |
| `pages/pre-okf-original/18-native-bootstrap-discovery-server` | update | P2P server on WAN VM. |
| `pages/pre-okf-original/19-native-relay-server-and-path-transition` | update | relay on WAN VM; direct/relay transitions. |
| `pages/pre-okf-original/20-asterisk-reference-service-and-sip` | update | Asterisk on WAN VM; five clients. |
| `pages/pre-okf-original/21-headless-voip-identity-quality-surrogate-scope` | update | WAV/PCM source/sink; correlation; FiveOS audio path. |
| `pages/pre-okf-original/22-coturn-stun-turn-tls` | update | TURN on WAN VM; NAT traversal. |
| `pages/pre-okf-original/23-quic-iroh-custom-p2p-specifics` | update | Iroh/QUIC; bind source; relay. |
| `pages/pre-okf-original/24-nat-qualification-and-finite-fixtures` | update | single/double; EIM/APDM; per-client. |
| `pages/pre-okf-original/25-fault-injection-timeouts-recovery` | update | netns router cut; Windows aliases; OOB. |
| `pages/pre-okf-original/26-packet-capture-state-observation` | update | WAN VM native capture; five targets; RTP/RTCP. |
| `pages/pre-okf-original/27-diagnostic-decision-tree` | update | FiveOS target/NAT/build branches. |
| `pages/pre-okf-original/28-result-schemas-quality-gates-repetitions` | update | five-target/emulation fields; P2P/VoIP gates. |
| `pages/pre-okf-original/29-security-provenance-cleanup` | update | WAN VM, aliases, build provenance, cleanup. |
| `pages/pre-okf-original/30-template-sealing-and-automation-boundary` | update | natenv control vs knowledge. |
| `pages/pre-okf-original/31-asset-map-and-edit-discipline` | update | new asset roots. |
| `pages/pre-okf-original/32-source-grounded-platform-facts-and-verification-scope` | update | PJSIP ARM64 facts; fiveos toolchain. |
| `pages/pre-okf-original/33-wiki-decomposition` | update | new concepts and asset concepts. |
| `pages/exec-assets/*` | keep/update | existing assets; fix defects; add new asset concepts. |

### 11.3 New concepts

| New concept id | Content |
|---|---|
| `pages/fiveos/target-matrix` | five targets; native/emulated; client/build roles. |
| `pages/fiveos/wan-vm-topology` | WAN VM, netns routers, policy routing, services. |
| `pages/fiveos/client-routes-and-aliases` | static routes; Windows aliases; container route. |
| `pages/fiveos/pjsip-five-triple-build` | PJSIP 2.17 ARM64 lanes, artifacts, toolchains. |
| `pages/fiveos/bindgen-libclang` | per-target libclang; fallback. |
| `pages/fiveos/media-oracle` | WAV/PCM, correlation, RTP/RTCP, fiveos BlackHole. |
| `pages/fiveos/nat-qualification` | mapping/filtering/lifetime/port/hairpin; double NAT; fixtures. |
| `pages/fiveos/cross-os-acceptance` | pair matrix; single/double NAT; emulation labels. |
| `pages/fiveos/natenv-control` | modes, state, gates, build/test orchestration. |
| `pages/fiveos/evidence-schema` | run fields, hashes, provenance, status. |
| `pages/fiveos/defect-ledger` | fixed defects and residual risks. |

### 11.4 Asset operations

| Asset root | Operation |
|---|---|
| `EXEC_ASSETS/` retained assets | keep; fix `scripts/policy.sh`, `scripts/capture.sh`; no behavior weakening. |
| `EXEC_ASSETS/wan-vm/` | add Ubuntu Server provisioning and service compose. |
| `EXEC_ASSETS/netns/` | add router/namespace/nftables/policy-routing scripts. |
| `EXEC_ASSETS/routes/` | add macOS/Windows/Ubuntu/container route and alias scripts. |
| `EXEC_ASSETS/build/` | add PJSIP build and artifact copy/stage scripts; project-specific builds are control-plane assets, reference-only. |
| `EXEC_ASSETS/adapters/` | add the generic adapter contract; project-specific adapters are control-plane assets, reference-only. |
| `EXEC_ASSETS/media/` | add WAV/PCM/RTP/RTCP analyzers; keep existing media checker. |
| `EXEC_ASSETS/evidence/` | add schema and collector. |
| `EXEC_ASSETS/tests/` | add the FiveOS acceptance matrix. |
| `dist/skill.mjs` | restore from the complete sibling copy or rebuild; install must succeed. |

### 11.5 Defect fixes

| Defect | Fix |
|---|---|
| `dist/skill.mjs` missing | copy the identical runtime from `~/shyme/doors/.claude/skills/natenv-okf/dist/skill.mjs` or rebuild; verify byte identity where possible. |
| `policy.sh` one-line nft syntax | use multi-line heredoc; verify on nftables 1.0.9. |
| `capture.sh` CAP_KILL | add `KILL` to the generated caps or run tcpdump without privilege drop in the WAN VM; the distributed mode uses native WAN VM capture. |
| Docker Desktop anti-spoofing | remove Docker bridge NAT from the design; use WAN VM netns. |
| Published-port relay | remove from the distributed design; clients route to the WAN VM. |
| Linux-container substitution | remove; use native FiveOS clients. |
| Ring-buffer filename assumption | decode `packets.pcap0`, not `packets.pcap`. |
| Three-OS assumptions | replace with five-OS in all concepts/assets. |

### 11.6 Update and install

- Run `/build-okf-skill update natenv-okf docs/EVOLVE-NATENV-WITH-5OS.md`.
- The update O3 plan MUST map section 11.2 to concept operations and section 11.4/Appendix F to asset operations; sections 6-8 are reference-only.
- Verify `--kind update --mode dev`; every required check machine-verified.
- Install with rollback; verify `--kind update --mode installed`.
- Sync the installed `natenv-okf` to both repositories:
  - `~/shyme/gaia/.claude/skills/natenv-okf`
  - `~/shyme/doors/.claude/skills/natenv-okf`
- The two copies MUST be byte-identical after sync; record the tree hash.
- `natenv` control skill installed to both repositories; no knowledge duplication.

## 12. Acceptance and evidence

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

### 12.3 NAT qualification

- Mapping: same socket to multiple destinations; compare external mappings.
- Filtering: fresh conntrack; permitted vs out-of-band injection; same IP/other port/other IP.
- Port preservation, lifetime, hairpin: separate axes; each declared qualified or not.
- EIM/APDM finite fixtures: apply, verify, reset; no fixed-port fixture applied to arbitrary dynamic ports.
- Double NAT: qualify each stage separately; capture both translations.
- UDP classification does not prove TCP behavior; separate TCP checks.

### 12.4 Evidence schema

- Run fields: `run_id`, scenario, seed, target ids, rust triple, pjsip triple, emulation label, host/guest OS, image ids, source SHAs, lock hash, topology, `nat_profile_id`, qualification hash, link profile, resources, expected/observed path, setup/media start, RTT percentiles, loss/jitter definitions, decoded hash, correlation, lag, drift, gaps, clipping, bytes direct/relay, reconnect, resource deltas, assertions, status, exit code.
- Artifacts: app events, agent results, pcap per node/router/observer, nftables/conntrack/route state, RTP/RTCP statistics, WAV/PCM originals and hashes, build records, install logs.
- Every artifact path is per-service; capture ring suffix is read, not assumed.
- Missing evidence is `NOT_RUN`; it is never a silent pass.
- Thresholds are version-controlled before the run; nominal values are engineering policy, not external standards.

### 12.5 Quality gates

- Zero corruption.
- Zero unexpected direct traffic in relay-only.
- Nominal call setup <=5 s.
- Bidirectional media >=20 s.
- Nominal RTP loss <=0.1%.
- PCM RMS >=100/32768; clipping <1%.
- Correlation >=0.9 after codec/lag alignment.
- Baseline repeat count >=30 for a reliability claim; report success/total and confidence.
- Soak >=1 h plus 1000 call/connect cycles when claimed.
- ARM64 emulation results are separate from native results.

### 12.6 OOB and cleanup

- Cut/restore MUST not remove OOB SSH, fiveos operate, Tart exec, or PowerShell Direct.
- Teardown order: stop clients; stop services; stop captures; archive; remove routes/aliases; remove netns; stop WAN VM; preserve FiveOS VMs/disks/keys/user files.
- A failed run preserves state and evidence; no blind cleanup.
- Host firewall changes are not part of the distributed design; if any are required, they are explicit, scoped, and recorded.

## 13. Defect and risk register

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

## 14. Execution sequence

| Phase | Action | Gate |
|---|---|---|
| 0 | Restore natenv-okf `dist`; restore/update pjsip-build-okf; sync natenv-okf copies. | `node dist/skill.mjs list`; tree hash. |
| 1 | fiveos up; verify target readiness and toolchains. | `fiveos status`; S11; audio. |
| 2 | Add fiveos Ubuntu packages; add Windows LLVM/libclang. | `cl.exe`, `libclang.dll`, `libssl-dev`, `uuid-dev`. |
| 3 | Build PJSIP Linux ARM64; build PJSIP Windows ARM64; stage artifacts. | Native probes; hashes; manifests. |
| 4 | Expand pjsip-prebuilt matrix to five; update doors-core gate. | `pjsip-prebuilt verify`; `cargo test -p doors-core` on five. |
| 5 | Add gaia `bind_addr`; add doors bind config; aliases and routes. | Two-node source test; SIP bind test. |
| 6 | Build WAN VM/netns/services; adapters; media/RTP tools. | P2P-01/P2P-02; SIP-01/SIP-03. |
| 7 | Run cross-OS, Windows pair, double NAT, qualification, fault, media. | Acceptance matrix; evidence. |
| 8 | Run repeats/soak; harden; cleanup; update docs. | Quality gates; report. |

- Do not start a later phase while an earlier gate is red.
- A red gate is evidence; do not downgrade the requirement.
- Builds and tests may run one target at a time; simultaneity is not required for the first pass.

## 15. Traceability and disposition

| Source | Use |
|---|---|
| natenv-okf sections 0-33 | baseline semantics; updated per section 11. |
| natenv-okf sections 17, 21, 24, 25, 26, 28 | adapter, media, qualification, fault, capture, gates. |
| gaia-network RFC 9.4, 10.3-10.5; fixtures/lab | P2P topology, double NAT, packet assertions. |
| gaia-network config/lifecycle | bind address amendment. |
| pjsip-prebuilt RFC 3.3, 3.5, 3.8, 3.10, 3.12; scripts | five-triple build, matrix, evidence. |
| doors-core RFC 3.9, 3.11, 3.16, 3.20; RFC-SEED 5, 11-13 | matrix, audio, contracts, residual. |
| fiveos README/DESIGN; fiveos-on-mac-okf targets/network/audio/provisioning | target facts, toolchain, audio, OOB. |
| PJSIP 2.17 tarball; VS props/vcxproj | ARM64 build facts. |
| Iroh 1.3.0 endpoint API | bind address mechanism. |

- Every baseline section has a disposition in section 11.2.
- Every new asset has a governing concept in section 11.4.
- Every requirement has an acceptance row in section 12 or a gate in section 14.
- A missing source is `NOT_RUN`; it is not silently omitted.

## Appendix A. File change list

### A.1 gaia

- `crates/network/gaia-network/src/config/configuration.rs`
- `crates/network/gaia-network/src/config/lab_manifest.rs`
- `crates/network/gaia-network/src/lifecycle.rs`
- `crates/network/gaia-network/src/tests/identity_config.rs`
- `crates/network/gaia-network/src/tests/charter_surface.rs`
- `crates/network/gaia-network/src/tests/p0_8_support.rs`
- `crates/network/gaia-network/src/tests/p0_12_support.rs`
- `crates/network/gaia-network/src/tests/bootstrap_stability.rs`
- `crates/network/gaia-network/fixtures/lab/manifest.toml`
- `crates/network/gaia-network/RFC.md`
- `crates/network/gaia-network/RFC-SEED.md`

### A.2 doors: pjsip-prebuilt

- `crates/pjsip-prebuilt/src/model/triple_enum.rs`
- `crates/pjsip-prebuilt/src/api/link_arguments.rs`
- `crates/pjsip-prebuilt/src/api/archive_resolution.rs`
- `crates/pjsip-prebuilt/src/api/probe_suite.rs`
- `crates/pjsip-prebuilt/src/api/collector.rs`
- `crates/pjsip-prebuilt/src/config/artifact_allowlist.rs`
- `crates/pjsip-prebuilt/src/model/native_manifest.rs`
- `crates/pjsip-prebuilt/src/security/three_os_evidence.rs`
- `crates/pjsip-prebuilt/src/tests/p0_3_contract.rs`
- `crates/pjsip-prebuilt/src/tests/p1_1_contract.rs`
- `crates/pjsip-prebuilt/src/tests/p10_2_contract.rs`
- `crates/pjsip-prebuilt/scripts/linux/build-linux.sh`
- `crates/pjsip-prebuilt/scripts/linux/in-container.sh`
- `crates/pjsip-prebuilt/scripts/windows/provision.ps1`
- `crates/pjsip-prebuilt/scripts/reproduce-windows-lab.sh`
- `crates/pjsip-prebuilt/vendor/prebuilt/aarch64-pc-windows-msvc/`
- `crates/pjsip-prebuilt/vendor/prebuilt/aarch64-unknown-linux-gnu/`
- `crates/pjsip-prebuilt/evidence/`
- `crates/pjsip-prebuilt/RFC.md`
- `crates/pjsip-prebuilt/RFC-SEED.md`
- `crates/pjsip-prebuilt/INFO-RFC-SEED.md`
- `crates/pjsip-prebuilt/EXPLAIN-RFC-SEED.md`
- `crates/pjsip-prebuilt/CheckList.md`

### A.3 doors: doors-core

- `crates/doors-core/build.rs`
- `crates/doors-core/src/security/build_validation.rs`
- `crates/doors-core/src/build/build_gate.rs`
- `crates/doors-core/src/build/boundary_001.rs`
- `crates/doors-core/src/build/link_closure_emit.rs`
- `crates/doors-core/src/api/bindgen_surface.rs`
- `crates/doors-core/Cargo.toml`
- `crates/doors-core/RFC.md`
- `crates/doors-core/RFC-SEED.md`
- `crates/doors-core/src/tests/*`
- any crate referencing `THREE_OS_TRIPLES` or the three-OS matrix.

### A.4 fiveos

- `~/.claude/skills/fiveos-on-mac/fiveos/payload/windows/toolchain.ps1`
- `~/.claude/skills/fiveos-on-mac/fiveos/payload/windows/bootstrap.ps1` (no .NET SDK change; review only)
- `~/.claude/skills/fiveos-on-mac/fiveos/payload/ubuntu/bootstrap.sh`
- `~/.claude/skills/fiveos-on-mac/fiveos/payload/ubuntu/Dockerfile`
- `~/.claude/skills/fiveos-on-mac/fiveos/5os-up.sh`
- `~/.claude/skills/fiveos-on-mac/fiveos/gates.json`
- `~/.claude/skills/fiveos-on-mac/fiveos/README.md`
- `~/.claude/skills/fiveos-on-mac/fiveos/DESIGN.md`
- `~/.claude/skills/fiveos-on-mac/fiveos/TEST-REPORT.md`
- `~/.claude/skills/fiveos-on-mac/fiveos/TRACEABILITY.md`
- `fiveos-on-mac-okf` source/OKF revision input.

### A.5 natenv

- `~/shyme/gaia/.claude/skills/natenv-okf/dist/skill.mjs`
- `~/shyme/gaia/.claude/skills/natenv-okf/okf/pages/*`
- `~/shyme/gaia/.claude/skills/natenv-okf/EXEC_ASSETS/*`
- `~/shyme/gaia/.claude/skills/natenv-okf/source/*`
- `~/shyme/gaia/.claude/skills/natenv-okf/tests/*`
- `~/shyme/gaia/.claude/skills/natenv/*` (new control skill)
- `~/shyme/doors/.claude/skills/natenv-okf/*` (sync)
- `~/shyme/doors/.claude/skills/natenv/*` (sync)
- `docs/EVOLVE-NATENV-WITH-5OS.md` (this document)

## Appendix B. Concept and asset operation ledger

| Operation | Count | Rule |
|---|---|---|
| Update existing concept | 35 | Preserve baseline claims; add distributed/FiveOS content. |
| Add new concept | 11 | FiveOS target/topology/build/NAT/media/evidence/control. |
| Keep existing asset | retained | Fix defects only where specified. |
| Add asset root | 8 | WAN VM, netns, routes, services, build, adapters, media, evidence. |
| Remove asset behavior | 0 | No baseline capability is removed. |
| Rename concept | 0 | Baseline ids remain stable unless an update explicitly says otherwise. |

## Appendix C. Acceptance matrix

| Client | NAT profile | Peer | P2P | SIP/RTP | Packet | Media |
|---|---|---|---|---|---|---|
| macOS ARM64 | single-basic | Windows ARM64 | required | required | required | required |
| Windows ARM64 | single-basic | macOS ARM64 | required | required | required | required |
| Windows ARM64 | single-basic | Windows AMD64 | required | required | required | required |
| Windows AMD64 | single-basic | Windows ARM64 | required | required | required | required |
| Windows ARM64 | single-basic | Ubuntu ARM64 | required | required | required | required |
| Ubuntu ARM64 | single-basic | macOS ARM64 | required | required | required | required |
| Ubuntu AMD64 | single-basic | Ubuntu ARM64 | required | required | required | required |
| any client | double-basic | any peer | required | required | required | required |
| any client | qualification | observer | required | not required | required | not required |
| any client | fault-cut | any peer | required | required | required | required |

## Appendix D. Command recipes

| Parameter | Required name | Owner |
|---|---|---|
| Linux triple | `PJSIP_TRIPLE` | `build-linux.sh` |
| Linux platform | `PJSIP_LINUX_PLATFORM` | `build-linux.sh` |
| Windows platform | `-Platform` | `provision.ps1` |
| Windows arch | `-Arch` | `provision.ps1` |
| Windows stage | `-StageRoot` | `provision.ps1` |
| gaia bind field | `bind_addr` | `NodeConfig` |
| doors bind field | `bind_addr` | `TransportConfig` |
| natenv modes | `status`, `up`, `down`, `test`, `operate`, `build`, `qualify` | `natenv` |

```sh
# FiveOS readiness
node ~/.claude/skills/fiveos-on-mac/scripts/status.mjs
node ~/.claude/skills/fiveos-on-mac/scripts/up-step.mjs

# natenv-okf retrieval after runtime restore
cd ~/shyme/gaia/.claude/skills/natenv-okf
node dist/skill.mjs list

# natenv-okf update
cd ~/shyme/gaia
/build-okf-skill update natenv-okf docs/EVOLVE-NATENV-WITH-5OS.md

# PJSIP Linux ARM64 build (inside fiveos Ubuntu ARM64)
PJSIP_TRIPLE=aarch64-unknown-linux-gnu PJSIP_LINUX_PLATFORM=linux/arm64 \
  bash crates/pjsip-prebuilt/scripts/linux/build-linux.sh --stage-only

# PJSIP Windows ARM64 build (inside fiveos Windows ARM64)
powershell -NoProfile -ExecutionPolicy Bypass -File crates/pjsip-prebuilt/scripts/windows/provision.ps1 \
  -Platform ARM64 -Arch arm64 -StageRoot C:\pjsip-stage

# doors-core five-target build
cargo build -p doors-core
cargo test -p doors-core

# gaia bind-source test
cargo test -p gaia-network
```

## Appendix E. Final disposition

- The retained single-PC mode remains valid.
- The distributed FiveOS mode is the new default for native client/P2P/VoIP development.
- The shared global side runs on the WAN VM; the five clients are native on their targets.
- The two ARM64 PJSIP artifact sets and the gaia bind address are the enabling changes.
- The natenv-okf update and the natenv control skill are the delivery vehicles.
- No blocking information gap remains; the pending work is implementation and execution evidence.

## Appendix F. Asset manifest

### F.1 natenv-okf executable assets

| Path | Purpose | Governing concept | Acceptance |
|---|---|---|---|
| `EXEC_ASSETS/wan-vm/autoinstall.yaml` | Ubuntu Server autoinstall: hostname, user, SSH, OOB `192.168.83.20`, package set. | `pages/fiveos/wan-vm-topology` | VM boots; SSH; no lab service starts before `up`. |
| `EXEC_ASSETS/wan-vm/netplan.yaml` | OOB NIC and static address; no default route to lab prefixes. | `pages/fiveos/wan-vm-topology` | `ip -4 addr`; route table. |
| `EXEC_ASSETS/wan-vm/bootstrap.sh` | Install `nftables`, `conntrack`, `iproute2`, `tcpdump`, `tshark`, `python3`; optional Docker for services. | `pages/fiveos/wan-vm-topology` | `nft`, `conntrack`, `tcpdump`, `python3` execute. |
| `EXEC_ASSETS/wan-vm/compose.yaml` | Optional auxiliary containers; lab WAN services run natively in the `wan` namespace. | `pages/fiveos/wan-vm-topology` | Auxiliary service healthy; lab WAN services native; no Docker bridge NAT. |
| `EXEC_ASSETS/netns/create-client-router.sh` | Create `ns-<id>`, veth pair, addresses, nftables, policy route; idempotent. | `pages/fiveos/wan-vm-topology` | Namespace exists; route and NAT counters; rerun is a no-op. |
| `EXEC_ASSETS/netns/destroy-client-router.sh` | Remove namespace, veth, rules, routes; idempotent. | `pages/fiveos/wan-vm-topology` | No residual namespace/rule/route. |
| `EXEC_ASSETS/netns/policy-routing.sh` | `ip rule`/table per source; source-to-NAT mapping. | `pages/fiveos/wan-vm-topology` | Source tuple selects the expected namespace. |
| `EXEC_ASSETS/netns/nftables-base.nft` | Forward, conntrack, SNAT, source allow, invalid drop. | `pages/fiveos/wan-vm-topology` | Baseline pass; invalid drop; SNAT. |
| `EXEC_ASSETS/netns/fixtures/eim.nft` | EIM finite fixture. | `pages/fiveos/nat-qualification` | External mappings observed; reset restores. |
| `EXEC_ASSETS/netns/fixtures/apdm.nft` | APDM finite fixture. | `pages/fiveos/nat-qualification` | Per-destination mappings observed; reset restores. |
| `EXEC_ASSETS/netns/fixtures/double.nft` | Double-NAT chain. | `pages/fiveos/nat-qualification` | Both translations captured. |
| `EXEC_ASSETS/routes/macos-lab-route.sh` | Add/remove lab prefixes via `.20`. | `pages/fiveos/client-routes-and-aliases` | Route present/removed; OOB intact. |
| `EXEC_ASSETS/routes/windows-lab-route.ps1` | Add/remove lab prefixes and alias `.12`. | `pages/fiveos/client-routes-and-aliases` | `route print`; `netsh` alias; OOB intact. |
| `EXEC_ASSETS/routes/ubuntu-lab-route.sh` | Add/remove lab prefixes; container route. | `pages/fiveos/client-routes-and-aliases` | Route present/removed; container reachable. |
| `EXEC_ASSETS/routes/container-lab-route.sh` | Container route to `.20`; Ubuntu forwarding enabled; no Docker masquerade for lab prefixes. | `pages/fiveos/client-routes-and-aliases` | Container source tuple distinct. |
| `EXEC_ASSETS/build/pjsip-linux-arm64.sh` | PJSIP/Opus ARM64 build; deps; stage; hash. | `pages/fiveos/pjsip-five-triple-build` | Native probe; artifact hashes. |
| `EXEC_ASSETS/build/pjsip-windows-arm64.ps1` | PJSIP/Opus ARM64 build on fiveos Windows; stage; copy. | `pages/fiveos/pjsip-five-triple-build` | `dumpbin` ARM64; probe; hashes. |
| `EXEC_ASSETS/build/collect-artifacts.sh` | Verify and place artifacts in `vendor/prebuilt/<triple>`. | `pages/fiveos/pjsip-five-triple-build` | Five-triple set; no partial commit. |
| `EXEC_ASSETS/adapters/adapter-contract.md` | Generic product adapter fields and lifecycle. | `pages/fiveos/cross-os-acceptance` | Schema/version parse; no empty success. |
| `EXEC_ASSETS/media/generate-wav.py` | Deterministic per-direction WAV. | `pages/fiveos/media-oracle` | Seed/hash; PCM16 mono. |
| `EXEC_ASSETS/media/check-wav.py` | Lag-search correlation, RMS, clipping, gaps. | `pages/fiveos/media-oracle` | Correlation >=0.9; thresholds. |
| `EXEC_ASSETS/media/analyze-rtp.py` | RTP/RTCP sequence, timestamp, loss, jitter, SSRC. | `pages/fiveos/media-oracle` | Stats per direction; pcap input. |
| `EXEC_ASSETS/media/fiveos-audio-bridge.sh` | BlackHole/WAV injection and five-context capture. | `pages/fiveos/media-oracle` | RMS/peak; OS input path. |
| `EXEC_ASSETS/evidence/schema.json` | Run/assertion/artifact schema. | `pages/fiveos/evidence-schema` | Required fields; no missing label. |
| `EXEC_ASSETS/evidence/collect.py` | Collect pcap/state/build/media evidence. | `pages/fiveos/evidence-schema` | Per-service paths; hash manifest. |
| `EXEC_ASSETS/evidence/report.py` | Generate report; `NOT_RUN` handling. | `pages/fiveos/evidence-schema` | No silent pass. |
| `EXEC_ASSETS/tests/matrix.json` | Target/profile/peer acceptance matrix. | `pages/fiveos/cross-os-acceptance` | All required pairs. |
| `EXEC_ASSETS/tests/run-acceptance.sh` | Orchestrate the matrix. | `pages/fiveos/cross-os-acceptance` | Evidence; exit codes. |
| `EXEC_ASSETS/tests/nat-qualification.sh` | Mapping/filtering/lifetime/port/hairpin. | `pages/fiveos/nat-qualification` | Axes; reset. |
| `EXEC_ASSETS/tests/fault.sh` | Cut/UDP-block/restore/impair. | `pages/fiveos/cross-os-acceptance` | Selective failure; OOB. |
| `EXEC_ASSETS/scripts/policy.sh` | Fault policy; multi-line nft. | updated baseline | nftables 1.0.9 accepts. |
| `EXEC_ASSETS/scripts/capture.sh` | Capture lifecycle; no CAP_KILL dependency in WAN VM. | updated baseline | start/stop; pcap0 decode. |
| `dist/skill.mjs` | Traversal runtime. | baseline | `list`, `expand`, `search`. |

### F.2 natenv control skill layout

| Path | Purpose |
|---|---|
| `SKILL.md` | Modes, gates, exit codes, non-interactive protocol. |
| `scripts/preflight.mjs` | Host, FiveOS, WAN VM, resources, conflicts. |
| `scripts/mode.mjs` | Mode parse. |
| `scripts/verify.mjs` | OKF resolution, asset hashes, contract. |
| `scripts/sync-assets.mjs` | Mirror canonical `natenv-okf/EXEC_ASSETS` to `natenv/`; verify shared-file hashes. |
| `scripts/up-step.mjs` | One WAN VM/service/route/alias step. |
| `scripts/down-step.mjs` | One stop/teardown step. |
| `scripts/status.mjs` | Read-only report of five targets, WAN VM, lab. |
| `scripts/operate.mjs` | Exec/copy/admin on a target or WAN VM. |
| `scripts/build.mjs` | PJSIP/doors/gaia build orchestration. |
| `scripts/test.mjs` | Acceptance matrix. |
| `scripts/qualify.mjs` | NAT qualification. |
| `scripts/evidence.mjs` | Evidence index/report. |
| `natenv.manifest.json` | Asset hashes, modes, target aliases. |
| `tests/*` | Unit/integration for parse, gates, routes, build, evidence. |
| `natenv/build/build-gaia.sh` | Build/test gaia-network for a target triple. |
| `natenv/build/build-doors.sh` | Build/test doors-core for a target triple. |
| `natenv/adapters/gaia-adapter.sh` | P2P adapter: build/run/device-id/send/evidence. |
| `natenv/adapters/doors-adapter.sh` | VoIP adapter: build/config/register/call/answer/hangup/WAV sink/evidence. |
| `natenv/` | Control-plane asset mirror. Canonical shipped root: `natenv-okf/EXEC_ASSETS/`. Hash-verified. |

### F.3 FiveOS asset changes

| Path | Change |
|---|---|
| `fiveos/payload/windows/toolchain.ps1` | Add LLVM/libclang; record `LIBCLANG_PATH`; check `libclang.dll`; keep Build Tools/Rust. |
| `fiveos/payload/ubuntu/bootstrap.sh` | Add `libssl-dev`, `uuid-dev`, `libclang-dev`. |
| `fiveos/payload/ubuntu/Dockerfile` | Add same packages for the AMD64 container. |
| `fiveos/5os-up.sh` | Optional build-toolchain check; no blocking of normal readiness. |
| `fiveos/gates.json` | Separate build gate; no PJSIP dependency in G01-G14 normal readiness. |
| `fiveos/README.md` | Build prerequisites and exact commands. |
| `fiveos/DESIGN.md` | Toolchain, libclang, build boundaries. |
| `fiveos/TEST-REPORT.md` | Record the build prerequisites and any executed evidence. |
| `fiveos/TRACEABILITY.md` | Map the new requirements to gates/tests. |
