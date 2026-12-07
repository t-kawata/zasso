---
type: "Page"
title: "Encryption Keychain Consent"
description: "Fusion stores an encrypted virtual machine password in the login Keychain. The service attribute is the canonical virtual machine path; the label is the vendor's generic encryption label. The skill re"
sources: 
  - resource: "sources/fiveos-okf-revision-001.md"
    id: "fiveos-okf-revision-001-encryption-keychain-consent"
    title: "Encryption Keychain Consent"
generated: 
  by: "build-okf-skill"
  at: "2026-12-07"
verified: 
  - by: "machine"
    at: "2026-12-07"
status: "stable"
stale_after: "2027-12-07"
x-content-sha256: "869ff30c44a958414415a507bcee0732068184285fb1e14a172014ff596b06af"
x-requires: [pages/fiveos-okf-revision-001/fusion-license-and-first-launch]
x-source-alias: "sources/fiveos-okf-revision-001.md"
x-source-span: "748-751"
x-topic: "fiveos-okf-revision-001"
---
## Encryption Keychain Consent

Fusion stores an encrypted virtual machine password in the login Keychain. The service attribute is the canonical virtual machine path; the label is the vendor's generic encryption label. The skill resolves the item by service first and falls back to label plus account. Reading the item may trigger a system consent dialog. The first read must present a human gate that instructs the human to choose Always Allow. The read is bounded by a configurable timeout, never prints the value, uses a mode-0600 temporary file, and removes the file on every exit path. A denied or timed-out read is a consent gate, not an unclassified blocker.

