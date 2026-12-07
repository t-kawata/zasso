---
type: "Page"
title: "Installer Remaster Prerequisite"
description: "An unattended Linux installation requires an installer image whose boot catalog is preserved and whose answer seed is embedded. The remaster tool is a hard prerequisite, not an optional warning. When "
sources: 
  - resource: "sources/fiveos-okf-revision-001.md"
    id: "fiveos-okf-revision-001-installer-remaster-prerequisite"
    title: "Installer Remaster Prerequisite"
generated: 
  by: "build-okf-skill"
  at: "2026-12-07"
verified: 
  - by: "machine"
    at: "2026-12-07"
status: "stable"
stale_after: "2027-12-07"
x-content-sha256: "083107691f3f359cf7943a8cfb97349f384e592caf8cf3906d10a048bd31fc80"
x-requires: [pages/fiveos-okf-revision-001/headless-virtual-machine-and-gui-console]
x-source-alias: "sources/fiveos-okf-revision-001.md"
x-source-span: "756-759"
x-topic: "fiveos-okf-revision-001"
---
## Installer Remaster Prerequisite

An unattended Linux installation requires an installer image whose boot catalog is preserved and whose answer seed is embedded. The remaster tool is a hard prerequisite, not an optional warning. When the tool is absent, the stage installs it through the host package manager or presents a Japanese consent gate; it never continues with an unmodified image and waits for an interactive confirmation. A failed remaster blocks the stage. If the installer still prompts, a console gate presents the exact confirmation step and the SSH reachability predicate decides completion. A silent multi-minute wait for an installer window is a defect.

