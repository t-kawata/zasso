---
type: "Page"
title: "First run"
description: "Provisioning is resumable; the same command both starts and resumes."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-7"
    title: "First run"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "8f792925d513000b72f1ce0a78fd512878ba7111e68099d0325e9a9632a66a4c"
x-requires: [pages/fiveos-readme/prerequisites]
x-source-span: "122-152"
x-topic: "fiveos-readme"
---
## First run

Provisioning is resumable; the same command both starts and resumes.

```sh
cd docs/fiveos
./5os-up.sh --plan        # read-only: detected facts, phases, human steps,
                          # safety limits, resources, time, resume point
./5os-up.sh               # provision or resume; prompts at stderr
```

One manual step at a time. Each step prints: ID, why, exact action/UI path,
impact, the functional check, elapsed wait, keys. `o` opens the settings pane,
`r` repeats, `q` stops safely. Enter is not approval. The script polls the real
check and advances only after it passes.

Noninteractive:

```sh
./5os-up.sh --noninteractive   # exits 3 with pending M-IDs; never hangs
```

Diagnostics:

```sh
./5os-up.sh --check            # read-only; NOT READY; no success doc
./5os-up.sh --check --json     # structured result where applicable
```

Resume: run the same command. State and evidence are durable. Nothing persistent
is deleted. Host reboot is never issued by the script; it instructs and exits 3.
