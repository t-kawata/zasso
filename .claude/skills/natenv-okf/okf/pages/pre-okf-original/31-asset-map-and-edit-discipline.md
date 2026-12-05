---
type: "Page"
title: "31. Asset map and edit discipline"
description: "The distributed asset map adds WAN VM, namespace, route, build, adapter, media, evidence, and test roots."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-33"
    title: "31. Asset map and edit discipline"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-31-asset-map-and-edit-discipline"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "0d37b83bc6ef0338862f238a14695ba56b809bd9c74221cc8c5614a13549c700"
x-requires: [pages/pre-okf-original/30-template-sealing-and-automation-boundary]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "805-829"
x-topic: "pre-okf-original"
---
## 31. Asset map and edit discipline

### Distributed FiveOS mode (primary)

The distributed asset map adds WAN VM, namespace, route, build, adapter, media, evidence, and test roots.

- New roots: EXEC_ASSETS/wan-vm, netns, routes, build, adapters, media, evidence, and tests.
- Retained roots: config, scripts, bootstrap, jobs, validation, vm, and the existing fixtures.
- Each included asset has one concept under pages/exec-assets and one manifest entry.
- Generated OKF pages are not edited by hand; the source and asset ledgers are the inputs.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

|Asset|Responsibility|
|---|---|
|AGENTS.md|agent execution invariants|
|Dockerfile|Ubuntu service/router/ingress image|
|generate.py|complete single/double Compose + WG key/config + plan|
|lab|base topology CLI, captures, collection|
|bootstrap/*|host/infrastructure tools, verified download, provenance|
|vm/*|native VM creation/state collection|
|scripts/node.sh|namespace routes/WG/NAT startup|
|scripts/policy.sh,link.sh|bounded fault controls|
|scripts/probe.py,observer.py|real UDP/TCP echo/data integrity|
|scripts/nat-observe.py,inject.py,fixture.py|NAT observations/injection/finite mapping|
|scripts/outer-relay.py|Mac host encrypted underlay carrier|
|scripts/linux-endpoint.sh|host-binary namespace endpoint|
|scripts/tls.sh|throwaway CA/service certificates|
|config/*|PBX/TURN/finite-flow fixture|
|compose.tls.json,compose.timeout.json|explicit overlays|
|agent-run.py,inventory.example.json,jobs/*|OOB command execution contracts|
|doctor.py|infrastructure command access check|
|validate.py|Python/shell static checks|

Before edit: inspect config+plan+actual state. After edit: static validation; resolved Compose; affected path acceptance; required protocol checks. Change topology and assertions together. Source artifact names authoritative; snippets contextual examples, not a second implementation generation.

[^pre-okf-original-33]

[^pre-okf-original-33]: 31. Asset map and edit discipline — sources/pre-okf-original.md, lines 805-829.
