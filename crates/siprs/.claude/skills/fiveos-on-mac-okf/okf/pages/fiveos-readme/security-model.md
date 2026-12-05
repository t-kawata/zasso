---
type: "Page"
title: "Security model"
description: "The security posture is intentional and local-only."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-26"
    title: "Security model"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "cf222ccd2530203eebb482cbde3389eef8bef2240e5dbed341db25e4458a2558"
x-requires: [pages/fiveos-readme/performance-expectations]
x-source-span: "639-658"
x-topic: "fiveos-readme"
---
## Security model

The security posture is intentional and local-only.

- FiveOS is a local development environment, not a hardened multi-tenant
  system.
- The Fusion NAT is private to the Mac; no SSH listener is exposed to the LAN,
  and there is no Docker TCP API or privileged container.
- SSH is key-only with strict host keys and `IdentitiesOnly`.
- Windows auto-logon stores the generated `fiveos-arm64` password in the
  registry so the audio agent has an interactive session. This is a deliberate
  automation tradeoff; the password is not written to the manifest or the
  report.
- The Windows administrative broker runs as SYSTEM, and its named pipe is
  restricted to SYSTEM and the two managed users.
- Ubuntu and the container grant passwordless sudo to `fiveos`.
- FiveOS does not edit the TCC database, disable UAC, disable SIP, bypass kext
  approval, or add a global SSH bypass.
- Do not expose the VM addresses to untrusted networks or treat this setup as a
  security boundary.
