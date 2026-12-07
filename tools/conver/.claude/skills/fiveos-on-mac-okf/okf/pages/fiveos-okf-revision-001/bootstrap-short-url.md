---
type: "Page"
title: "Bootstrap Short URL"
description: "The one-time guest bootstrap is delivered through a short URL served by a temporary private listener. The address is derived from the recorded private interface address and the recorded listener port,"
sources: 
  - resource: "sources/fiveos-okf-revision-001.md"
    id: "fiveos-okf-revision-001-bootstrap-short-url"
    title: "Bootstrap Short URL"
generated: 
  by: "build-okf-skill"
  at: "2026-12-07"
verified: 
  - by: "machine"
    at: "2026-12-07"
status: "stable"
stale_after: "2027-12-07"
x-content-sha256: "9f654a1cc8c8834e56a9e3d50783c60f0472e32e58338b86cf81b31f23b93bf2"
x-requires: [pages/fiveos-okf-revision-001/installer-remaster-prerequisite]
x-source-alias: "sources/fiveos-okf-revision-001.md"
x-source-span: "760-763"
x-topic: "fiveos-okf-revision-001"
---
## Bootstrap Short URL

The one-time guest bootstrap is delivered through a short URL served by a temporary private listener. The address is derived from the recorded private interface address and the recorded listener port, never from a hardcoded default or a stale console transcript. The short document contains the payload base, the expected payload hash, the host subnet, the public key, the static guest address, the prefix length, the gateway, and the payload base URL. A missing address or port is an explicit repair condition. The listener binds only to the private interface and never to a public address.

