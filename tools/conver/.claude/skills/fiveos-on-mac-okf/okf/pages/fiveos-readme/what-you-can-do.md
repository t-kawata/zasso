---
type: "Page"
title: "What you can do"
description: "FiveOS provides five addressable targets on one Mac:"
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-2"
    title: "What you can do"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "7144ff7b53036939cf69b3b63e0255e3a244b16cec61d3bdbb87f7f976728823"
x-requires: [pages/fiveos-readme/preamble]
x-source-span: "11-35"
x-topic: "fiveos-readme"
---
## What you can do

FiveOS provides five addressable targets on one Mac:

- Build and test the same code natively on macOS ARM64, Windows ARM64, and
  Ubuntu ARM64.
- Build and test the AMD64 variants on the same machines: Windows AMD64 through
  Windows' x64 emulation, and Ubuntu AMD64 through QEMU user-mode emulation in
  a persistent container.
- Run commands non-interactively over SSH on all five targets, and copy files
  with `scp` or `sftp`.
- Reach administrator privileges on every target without an extra tool: `sudo`
  on Ubuntu and in the container, the `fiveos-admin` broker on Windows, and host
  `sudo` on macOS.
- Keep the environment between sessions. VM disks, guest home directories,
  installed packages, the container writable layer, SSH keys, and aliases
  survive `5os-down.sh` followed by `5os-up.sh`.
- Capture microphone audio in all five contexts, including a supplied WAV file
  streamed into the virtual loopback.
- Provision, resume, verify, and diagnose with one script and structured
  readiness output.

It does not provide an AMD64 kernel or AMD64 hardware; both AMD64 targets are
userland environments. It does not provide a physical microphone, public SSH
exposure, or automated Windows licensing. See “Limitations”.
