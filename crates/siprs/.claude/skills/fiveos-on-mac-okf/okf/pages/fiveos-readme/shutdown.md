---
type: "Page"
title: "Shutdown"
description: "Shutdown is graceful by default and never destroys state."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-19"
    title: "Shutdown"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "9c456b21a6b8bb09afdabcaf3fd33880a6471e5417cbdbcc2a5a819e7ee93874"
x-requires: [pages/fiveos-readme/audio]
x-source-span: "462-475"
x-topic: "fiveos-readme"
---
## Shutdown

Shutdown is graceful by default and never destroys state.

```sh
./5os-down.sh --status
./5os-down.sh
./5os-down.sh --noninteractive --graceful-stop
```

Detects managed builds/tests/audio where technically possible. Interactive:
confirmation. Noninteractive without `--graceful-stop`: exit 8, no change.
Graceful guest shutdown via vmrun soft, then SSH poweroff fallback, bounded
waits. Incomplete shutdown = exit 8 with truthful report; resources left intact.
