---
type: "Page"
title: "Exit status"
description: "Every script exit is a stable contract for automation."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-11"
    title: "Exit status"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "d26f9d5b734ead1ad7de4ff0c26e6c63ccb597d932c56bbc46850e097eaea952"
x-requires: [pages/fiveos-readme/cli]
x-source-span: "228-243"
x-topic: "fiveos-readme"
---
## Exit status

Every script exit is a stable contract for automation.

| Code | Meaning |
|---|---|
| 0 | all mandatory work + gates passed |
| 2 | usage |
| 3 | user action required/declined/cancelled |
| 4 | prerequisite failure |
| 5 | provisioning failure |
| 6 | validation failure / not ready |
| 7 | lifecycle lock conflict |
| 8 | unsafe/incomplete shutdown |
| 9 | reduced-scope result |
| 10 | internal error |
