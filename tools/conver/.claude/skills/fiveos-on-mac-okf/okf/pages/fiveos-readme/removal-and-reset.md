---
type: "Page"
title: "Removal and reset"
description: "`5os-down.sh` only stops. FiveOS has no purge command, and nothing deletes persistent data automatically. Full removal is manual and destructive; perform each step only when you intend to lose that..."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-20"
    title: "Removal and reset"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "388ce9f00a942059e9328ff4197eff077b8c5624e62dbed62d85b0a97f6d5e8e"
x-requires: [pages/fiveos-readme/shutdown]
x-source-span: "477-497"
x-topic: "fiveos-readme"
---
## Removal and reset

`5os-down.sh` only stops. FiveOS has no purge command, and nothing deletes
persistent data automatically. Full removal is manual and destructive; perform
each step only when you intend to lose that state:

1. Run `./5os-down.sh --graceful-stop`.
2. Remove the container and its writable layer:
   `ssh fiveos-ubuntu-arm64 'docker rm -f fiveos-amd64-dev'`.
3. Delete the Ubuntu VM bundle from `~/FiveOS-VMs/` after it is powered off,
   and remove it from the Fusion library.
4. The Windows VM is an adopted, pre-existing VM. FiveOS does not own or delete
   it; remove it through Fusion only if you no longer need it. The bootstrap's
   users, scheduled tasks, and broker remain inside that VM.
5. Delete `~/.fiveos` (state, keys, logs, cache, and readiness output).
6. Remove the `Include ~/.fiveos/ssh/config` line from `~/.ssh/config`.
7. Optionally uninstall BlackHole using its vendor procedure and remove the
   remaining audio routing.

A reset that keeps data is just a rerun of `./5os-up.sh`; repair re-verifies
facts and reinstalls missing pieces without wiping user state.
