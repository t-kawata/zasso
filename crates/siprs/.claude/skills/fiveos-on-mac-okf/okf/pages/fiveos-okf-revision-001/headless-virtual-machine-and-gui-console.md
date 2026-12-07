---
type: "Page"
title: "Headless Virtual Machine and GUI Console"
description: "A virtual machine started without a graphical console cannot be attached to the graphical application after the fact. The library may show the machine with zero processor and zero memory, and double-c"
sources: 
  - resource: "sources/fiveos-okf-revision-001.md"
    id: "fiveos-okf-revision-001-headless-virtual-machine-and-gui-console"
    title: "Headless Virtual Machine and GUI Console"
generated: 
  by: "build-okf-skill"
  at: "2026-12-07"
verified: 
  - by: "machine"
    at: "2026-12-07"
status: "stable"
stale_after: "2027-12-07"
x-content-sha256: "419d59293468d63268c75afece02f6247be5f38b988690dc060848777d3bf222"
x-requires: [pages/fiveos-okf-revision-001/encryption-keychain-consent]
x-source-alias: "sources/fiveos-okf-revision-001.md"
x-source-span: "752-755"
x-topic: "fiveos-okf-revision-001"
---
## Headless Virtual Machine and GUI Console

A virtual machine started without a graphical console cannot be attached to the graphical application after the fact. The library may show the machine with zero processor and zero memory, and double-click may do nothing. A console-required step must start the machine with a graphical console. When the machine is already running headless, the recovery is a state-preserving suspend followed by opening the machine path in the graphical application and polling until the machine is running again. A hard power-off is never the recovery. When a graphical console cannot be obtained, the documented image fallback is offered instead.

