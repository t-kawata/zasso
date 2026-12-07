---
type: "Page"
title: "SSH Host Key Trust"
description: "The guest bootstrap installs an SSH server and two managed accounts. The first managed connection may occur before any host key is recorded. The marker predicate performs a bounded trust-on-first-use "
sources: 
  - resource: "sources/fiveos-okf-revision-001.md"
    id: "fiveos-okf-revision-001-ssh-host-key-trust"
    title: "SSH Host Key Trust"
generated: 
  by: "build-okf-skill"
  at: "2026-12-07"
verified: 
  - by: "machine"
    at: "2026-12-07"
status: "stable"
stale_after: "2027-12-07"
x-content-sha256: "827f4f79d1139ef1ac9b24b4a2b308302f8ce97cbc59a31f3262b9f7d65c8dd5"
x-requires: [pages/fiveos-okf-revision-001/bootstrap-short-url]
x-source-alias: "sources/fiveos-okf-revision-001.md"
x-source-span: "764-767"
x-topic: "fiveos-okf-revision-001"
---
## SSH Host Key Trust

The guest bootstrap installs an SSH server and two managed accounts. The first managed connection may occur before any host key is recorded. The marker predicate performs a bounded trust-on-first-use step for the guest address when the failure indicates an unknown host key, then retries once. Strict host key checking remains enabled. A host key failure is an infrastructure repair condition and does not consume a human retry.

