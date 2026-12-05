---
type: "Page"
title: "4. Workspaces, inputs, phase model"
description: "The distributed workspace root is ~/.natenv with target inputs, build inputs, and generated state."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-6"
    title: "4. Workspaces, inputs, phase model"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-4-workspaces-inputs-phase-model"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "3c78528c6c421c389b8489e4dbd57a584a7533c08ba252f9b841bc29c0625479"
x-requires: [pages/pre-okf-original/3-address-plan-single-source-of-truth]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "71-95"
x-topic: "pre-okf-original"
---
## 4. Workspaces, inputs, phase model

### Distributed FiveOS mode (primary)

The distributed workspace root is ~/.natenv with target inputs, build inputs, and generated state.

- Control root: ~/.natenv.
- Inputs: FiveOS target inventory, target build inputs, EXEC_ASSETS roots, and the lab manifest.
- Generated state: manifests, run directories, evidence, and logs below the workspace; never inside an asset root.
- Per-target paths: Windows target workspace, Ubuntu target workspace, and the macOS host workspace are declared in the inventory.
- Phase order: provision, toolchain, build, install, lab up, run, evidence, cleanup.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

Recommended roots: Windows C:\WanLab; Mac/Linux ~/wan-lab; infrastructure ~/wan-lab. Extract current-assets ZIP there. `lab` wrapper executes only on Linux infrastructure. Native Windows commands use PowerShell; native Mac/Linux commands use shell. File paths are local to stated execution context.

Required environment inputs:
|Input|Resolution|
|---|---|
|OS/edition/arch/resources|CLI inventory, no user question unless ambiguous|
|Windows media/base VHDX/license|owner-approved image; never unauthorized download|
|macOS image/template/license|approved prepared image or one-time IPSW preparation|
|Guest credential|secret store; initial enrollment may require approval|
|Infrastructure endpoint|actual reachable underlay IP or host outer-relay IP|
|Product source/build/config/CLI|actual repository; implement adapter contract if missing|
|Required scenarios|initial path tests then applicable product scopes|

Phases: INVENTORY -> HOST_TOOLS -> VM_TEMPLATES -> INFRA_TOOLS -> GENERATE -> BUILD -> UP -> ENDPOINTS -> PATH_ACCEPTANCE -> PRODUCT_TESTS -> EVIDENCE -> CLEANUP. Prepare Internet access allowed for downloads/builds; isolated test phase must not fetch dependencies via experiment routers. Preserve online cache/build manifests.

Bootstrap idempotency: inspect existing state; install absent dependencies; never overwrite existing VMs/configuration silently. Generator intentionally refuses existing compose.json. Reboot resumes same bootstrap command. VM/media/license/auth boundaries report exact action and resume command, not a vague request.

```json
{"status":"HUMAN_ACTION_REQUIRED","code":"FIRMWARE_VIRTUALIZATION_DISABLED","action":"Enable hardware virtualization under approved firmware policy","resume":"bootstrap/windows.ps1"}
```

Record shell/OS/tool versions, architecture, available disk/RAM, hypervisor, VM limits. Allocate a few GiB RAM per guest initially, then measure; no universal capacity guarantee. VM count/resource rejection is a topology choice, not permission to claim unexecuted simultaneous coverage.

[^pre-okf-original-6]

[^pre-okf-original-6]: 4. Workspaces, inputs, phase model — sources/pre-okf-original.md, lines 71-95.
