---
type: "Page"
title: "Manual steps (MIP)"
description: "The MIP renders one manual step at a time and advances only on a functional check."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-8"
    title: "Manual steps (MIP)"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "4c495c3932456fcb7479d1b486c7df77eed68d3b6c83e4987fcbe8b7b89ab62b"
x-requires: [pages/fiveos-readme/first-run]
x-source-span: "154-180"
x-topic: "fiveos-readme"
---
## Manual steps (MIP)

The MIP renders one manual step at a time and advances only on a functional check.

| ID | Action | Verified by |
|---|---|---|
| M01 | Download Fusion DMG from Broadcom portal; save to `~/.fiveos/cache/downloads/` | DMG present / Fusion installed |
| M02 | Launch Fusion; accept license (installation automated) | app + version + `vmrun` |
| M03 | Gatekeeper "Open Anyway" if blocked | app launch / `vmrun` |
| M04 | Allow VMware system software/extension | `systemextensionsctl`/`kextstat` + `vmnet1` + `vmrun` |
| M05 | Reduced Security **only if** a kext is required; explicit consent | `vmnet1` + `vmrun` after restart |
| M06 | Fusion microphone TCC | real guest capture |
| M07 | Probe-process microphone TCC | `AVCaptureDevice` status + capture |
| M08 | Install BlackHole 2ch (automatic; sudo once if needed) | pkg receipt + CoreAudio device |
| M09 | Reboot macOS for audio driver/extension | boot time + device |
| M10 | Install Windows 11 ARM64; OOBE; VMware Tools | SSH |
| M11 | One-time elevated Windows bootstrap (single copy-paste command) | `bootstrap.json` + both SSH users |
| M12 | Windows microphone privacy (automated in bootstrap) | ConsentStore + capture |
| M13 | Windows auto-logon for audio session | automated via the generated password; security tradeoff recorded |
| M14 | Ubuntu autoinstall (VM created by vmcli; autoinstall kernel arg; CIDATA seed) | SSH + locale |
| M15 | Fusion Sound Card Input Device per VM | guest capture |
| M16 | Physical microphone alternative | host input capture |
| M17 | macOS Local Network permission | `ssh` to vmnet1 address |
| M18 | Host firewall allow for payload listener, or payload ISO fallback | fetch + SHA-256 |

Denial ≠ pending. A denied TCC/ConsentStore/permission stops as blocked (exit 3).
No TCC database edit, no UAC disable, no SIP/kext bypass, no global SSH bypass.
