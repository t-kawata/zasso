---
type: "Procedure"
title: "EXEC_ASSETS/media/fiveos-audio-bridge.sh"
description: "BlackHole/WAV injection and five-context capture."
sources: 
  - resource: "EXEC_ASSETS/media/fiveos-audio-bridge.sh"
    id: "exec-asset-media-fiveos-audio-bridge-sh"
    title: "EXEC_ASSETS/media/fiveos-audio-bridge.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/media/fiveos-audio-bridge.sh"
x-asset-sha256: "ca382109a3aeb987b8a5bb0f05a57cb97e4fe9b26eccdf9a6c9efb99df6b30ed"
x-content-sha256: "fb7e37f9ed9a38cddee0b6c8fe9654eb8f79e1312eb5e6b27bdba715b64aedd9"
x-requires: [pages/fiveos/media-oracle]
x-source-span: "1-15"
x-topic: "exec-assets"
---
## EXEC_ASSETS/media/fiveos-audio-bridge.sh

BlackHole/WAV injection and five-context capture.

- role: Procedure
- governing concept: pages/fiveos/media-oracle
- asset hash: `ca382109a3aeb987b8a5bb0f05a57cb97e4fe9b26eccdf9a6c9efb99df6b30ed`
- source span: lines 1-15

```bash
#!/usr/bin/env bash
# Bridge to the fiveos audio path: stream a WAV into BlackHole and capture the
# five contexts, or invoke the fiveos audio probe directly.
set -euo pipefail
root=${FIVEOS_SKILL:-$HOME/.claude/skills/fiveos-on-mac/fiveos}
[[ -d $root ]] || { echo 'fiveos skill not found; set FIVEOS_SKILL' >&2; exit 2; }
case ${1:-test} in
  test) shift; exec "$root/5os-audio-test.sh" "$@" ;;
  capture|stream|devices)
    action=$1; shift
    probe="$root/probes/audio/target/release/fiveos-audio-probe"
    [[ -x $probe ]] || { echo "audio probe missing: $probe" >&2; exit 2; }
    exec "$probe" "$action" "$@" ;;
  *) echo 'usage: fiveos-audio-bridge.sh test|capture|stream|devices ...' >&2; exit 2 ;;
esac
```

[^exec-asset-media-fiveos-audio-bridge-sh]

[^exec-asset-media-fiveos-audio-bridge-sh]: EXEC_ASSETS/media/fiveos-audio-bridge.sh — lines 1-15.
