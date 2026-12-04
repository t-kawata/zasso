---
type: "Page"
title: "Measured environment (2026-11-20, this Mac Studio)"
description: "These are the facts observed on the verification machine; another Mac may differ."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-4"
    title: "Measured environment (2026-11-20, this Mac Studio)"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "f2186740994e4f119515a15c57b2d32f6d986b59fe444459f9f3d3a4ca916fd5"
x-requires: [pages/fiveos-readme/how-it-works]
x-source-span: "66-79"
x-topic: "fiveos-readme"
---
## Measured environment (2026-11-20, this Mac Studio)

These are the facts observed on the verification machine; another Mac may differ.

- Fusion 26.0.1, build 25689522; vmrun/vmcli available.
- Windows 11 ARM64 VM already installed in the Fusion library (the exact localized bundle path is recorded in `~/.fiveos/state/manifest.json`), 4 vCPU, 8192 MB, encrypted vTPM, NAT.
- Ubuntu 26.04 ARM64 VM created automatically at `~/FiveOS-VMs/FiveOS-Ubuntu-2604-ARM64.vmx`; its AMD64 container is `fiveos-amd64-dev`.
- `vmnet1` is absent; Fusion 26 exposes NAT as `bridge101` at 192.168.83.1. The script detects this and uses static addresses 192.168.83.10 (Windows) and .11 (Ubuntu) on the NAT network. NAT is private to the Mac.
- Windows 11 Home is accepted. The existing VM is auto-adopted; the M10 installation guide is skipped.
- Ubuntu VM creation is automated with `vmcli`; the Ubuntu ISO is remastered with the `autoinstall` kernel argument so the installer does not ask for confirmation.
- The Windows bootstrap is one elevated PowerShell command that installs OpenSSH, both users, the dispatcher, the SYSTEM broker, the key, the firewall rule, the static address, and auto-logon for the audio session.
- BlackHole 2ch is installed as the host input loopback; the Ubuntu and Windows sound cards forward it. No physical microphone exists on this Mac.
- Fusion stores the VM encryption password in the login Keychain; vmrun power operations trigger one Keychain access prompt (choose Always Allow).
- The Ubuntu VM is created headlessly; Fusion lists it after one **File → Open** (see “Fusion library”).
