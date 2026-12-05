---
type: "Page"
title: "Limitations"
description: "These are the boundaries of the claim, not defects to hide."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-27"
    title: "Limitations"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "1be836e14102108202b1c38f2356f92a1d184de9539e68a275b87bf5a87757c5"
x-requires: [pages/fiveos-readme/security-model]
x-source-span: "660-674"
x-topic: "fiveos-readme"
---
## Limitations

These are the boundaries of the claim, not defects to hide.

- AMD64 userland ≠ AMD64 hardware/kernel; timing/instruction equivalence not
  claimed.
- Windows OOBE/licensing and one elevated bootstrap are human steps.
- Windows auto-logon is automated by storing the generated session password in
  the Windows auto-logon registry value. This is a deliberate automation-over-
  secrecy tradeoff; the password is not written to the manifest or report.
- Fusion may require system-software approval; Reduced Security only with
  explicit consent, otherwise blocked.
- Guest audio requires TCC/privacy grants; denial is blocked, not success.
- Audio on this host is a virtual loopback, not a physical microphone.
- No public SSH exposure; no Docker TCP API; no privileged container.
