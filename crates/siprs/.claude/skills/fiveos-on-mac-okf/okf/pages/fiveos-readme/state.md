---
type: "Page"
title: "State"
description: "Default root `~/.fiveos`; VM root `~/FiveOS-VMs`."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-12"
    title: "State"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "87b1ad0fe52235798acd3ead6913179fac5e5bf703da8ecc18ffe9affa7d92e8"
x-requires: [pages/fiveos-readme/exit-status]
x-source-span: "245-265"
x-topic: "fiveos-readme"
---
## State

Default root `~/.fiveos`; VM root `~/FiveOS-VMs`.

```
~/.fiveos/state/manifest.json      authoritative state (0600, atomic)
~/.fiveos/state/readiness.json     structured gates/report
~/.fiveos/state/FIVEOS_USAGE.md    last success document
~/.fiveos/keys/id_ed25519_fiveos   managed SSH key (0600)
~/.fiveos/ssh/config               Include'd from ~/.ssh/config once
~/.fiveos/ssh/known_hosts          strict host keys
~/.fiveos/logs/                    redacted logs
~/.fiveos/cache/downloads/         images/installers
~/.fiveos/run/lifecycle.lock       shlock
```

`FIVEOS_*` config: `FIVEOS_HOME`, `FIVEOS_VM_DIR`, `FIVEOS_WINDOWS_ISO`,
`FIVEOS_UBUNTU_ISO`, `FIVEOS_FUSION_DMG`, `FIVEOS_WINDOWS_CPUS/RAM_MB/DISK_GB`,
`FIVEOS_UBUNTU_CPUS/RAM_MB/DISK_GB`, `FIVEOS_TZ`, `FIVEOS_JA_LOCALE`,
`FIVEOS_ALIAS_PREFIX`, `FIVEOS_NODE_VERSION`, `FIVEOS_ENABLE_BLACKHOLE`,
`FIVEOS_BLACKHOLE_DEVICE`, `FIVEOS_ALLOW_AUTOLOGON`.
