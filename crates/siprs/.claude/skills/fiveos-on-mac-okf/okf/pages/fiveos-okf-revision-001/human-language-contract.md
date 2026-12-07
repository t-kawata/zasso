---
type: "Page"
title: "Human Language Contract"
description: "Human-facing gate cards, manual intervention prompts, reinstrutions, and final readiness reports render in Japanese. Machine logs, structured JSON keys, exit codes, and error identifiers remain Englis"
sources: 
  - resource: "sources/fiveos-okf-revision-001.md"
    id: "fiveos-okf-revision-001-human-language-contract"
    title: "Human Language Contract"
generated: 
  by: "build-okf-skill"
  at: "2026-12-07"
verified: 
  - by: "machine"
    at: "2026-12-07"
status: "stable"
stale_after: "2027-12-07"
x-content-sha256: "958089b0d5a0363aef948a734af5a299998ec1dcf3e1dd16706c7906ccba7bfd"
x-requires: [pages/fiveos-okf-revision-001/preamble]
x-source-alias: "sources/fiveos-okf-revision-001.md"
x-source-span: "740-743"
x-topic: "fiveos-okf-revision-001"
---
## Human Language Contract

Human-facing gate cards, manual intervention prompts, reinstrutions, and final readiness reports render in Japanese. Machine logs, structured JSON keys, exit codes, and error identifiers remain English. The runtime selects Japanese by default and allows an English fixture mode only for automated tests. A missing Japanese entry is a localization defect, not a fallback to English.

