---
type: "Page"
title: "How it works"
description: "FiveOS connects a host control plane, two Fusion VMs, and a persistent container."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-3"
    title: "How it works"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "132fac78f825825248c629866b817a1cd1fcb9c2a5dd00e8ff4037c63d5c4b1c"
x-requires: [pages/fiveos-readme/what-you-can-do]
x-source-span: "37-64"
x-topic: "fiveos-readme"
---
## How it works

FiveOS connects a host control plane, two Fusion VMs, and a persistent container.

- The control plane is `5os-up.sh`, `5os-down.sh`, and `lib/` in this
  directory. It records state under `~/.fiveos` and is safe to rerun.
- VMware Fusion runs two VMs: the existing Windows 11 ARM64 VM (adopted, not
  reinstalled) and a Ubuntu 26.04 ARM64 VM created by the script.
- Windows exposes both architectures through one VM and two SSH users. The
  username selects the PowerShell process architecture: `fiveos-arm64` runs
  ARM64 PowerShell, and `fiveos-amd64` runs AMD64 PowerShell under Windows'
  x64 emulation.
- Ubuntu runs the native ARM64 guest plus the persistent AMD64 container
  `fiveos-amd64-dev`. The container uses QEMU `binfmt` registration, so AMD64
  binaries execute without an AMD64 kernel.
- Networking uses Fusion's private NAT: gateway 192.168.83.1, Windows
  192.168.83.10, Ubuntu 192.168.83.11. The container's sshd is published only
  on the Ubuntu VM's loopback at port 2222 and is reached with SSH
  `ProxyJump`.
- Audio flows from the host's BlackHole 2ch loopback into each VM's virtual
  sound-card input. Windows captures through an interactive-session agent
  because SSH sessions have no audio endpoint; the container shares the Ubuntu
  VM's PulseAudio socket.
- The provisioner advances through stages S00–S15, stops for manual steps
  M01–M18, and evaluates functional gates G01–G14. A failed or blocked step
  stops the run; a later run resumes at the first incomplete item.
- `5os-down.sh` stops VMs and the container but never deletes disks,
  containers, keys, or state.
