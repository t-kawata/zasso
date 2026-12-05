---
type: "Page"
title: "32. Source-grounded platform facts and verification scope"
description: "Distributed source facts cover FiveOS targets, the WAN VM, PJSIP ARM64, and libclang requirements."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-34"
    title: "32. Source-grounded platform facts and verification scope"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-32-source-grounded-platform-facts-and-verification-scope"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "8cf84194dfecf4a56f87394b4b8f2102747c8057de9238d32592ee0cd4d7085d"
x-requires: [pages/pre-okf-original/31-asset-map-and-edit-discipline]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "830-835"
x-topic: "pre-okf-original"
---
## 32. Source-grounded platform facts and verification scope

### Distributed FiveOS mode (primary)

Distributed source facts cover FiveOS targets, the WAN VM, PJSIP ARM64, and libclang requirements.

- Five target identities and OOB 192.168.83.0/24; WAN VM at 192.168.83.20.
- PJSIP 2.17 exposes ARM64 Visual Studio configurations and handles aarch64 and arm64 POSIX hosts.
- The five production triples are x86_64-pc-windows-msvc, aarch64-pc-windows-msvc, aarch64-apple-darwin, x86_64-unknown-linux-gnu, and aarch64-unknown-linux-gnu.
- doors-core bindgen requires libclang; the fiveos toolchains install ARM64 and AMD64 build tools.
- Runtime behavior remains a result to produce, not a source fact.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

PowerShell Direct: Hyper-V host execution inside supported Windows guest without guest networking. Tart Guest Agent: `exec` I/O/exit, user-agent RPC readiness, independent of guest IP. Tart FAQ: keychain/headless caveats, default-NAT host access versus Softnet, DHCP identifier issue. WireGuard Windows: signed MSI deployment, tunnel service CLI, hidden-key state/logging. Linux WireGuard: namespace socket-origin mechanism. NAT RFC: mapping/filtering/hairpin distinctions.

Relevant live-source identifiers: [web:124], [web:170], [web:168], [web:183], [web:33], [web:47]. Source locator metadata included in ZIP for offline resolution. No historical source documents packaged. Release verification report identifies exactly executed local static/loopback tests; excludes Hyper-V/macOS/Docker dataplane execution not performed during document generation.

[^pre-okf-original-34]

[^pre-okf-original-34]: 32. Source-grounded platform facts and verification scope — sources/pre-okf-original.md, lines 830-835.
