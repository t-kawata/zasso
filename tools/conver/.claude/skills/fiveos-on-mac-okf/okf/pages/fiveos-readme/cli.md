---
type: "Page"
title: "CLI"
description: "`5os-up.sh`:"
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-10"
    title: "CLI"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "1dc000664a9d191fc2ea6a0d2584adf03242beef0a2c11781a445091bc6fb23c"
x-requires: [pages/fiveos-readme/provisioning-stages]
x-source-span: "207-226"
x-topic: "fiveos-readme"
---
## CLI

`5os-up.sh`:

```
--state-dir DIR   --vm-dir DIR   --config FILE
--noninteractive  --plan  --check  --persistence-check
--build-check
--adopt-windows PATH  --adopt-ubuntu PATH
--alias-prefix P  --upgrade  --json  --verbose
--lang en|ja  --help
```

`5os-down.sh`:

```
--state-dir DIR   --config FILE   --noninteractive
--graceful-stop   --status        --verbose
--lang en|ja      --help
```
