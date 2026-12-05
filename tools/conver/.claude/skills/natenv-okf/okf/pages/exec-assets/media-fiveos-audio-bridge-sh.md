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
x-asset-sha256: "03b5a0e0c21190ef43271d74a5b0121eddb829d7d1cc39358caf879418836416"
x-content-sha256: "19706c71c839f49c5d01bec08f68eed00c8ff8da21706eafd2d3753bfce41d81"
x-requires: [pages/fiveos/media-oracle]
x-source-span: "1-16"
x-topic: "exec-assets"
---
## EXEC_ASSETS/media/fiveos-audio-bridge.sh

BlackHole/WAV injection and five-context capture.

- role: Procedure
- governing concept: pages/fiveos/media-oracle
- asset hash: `03b5a0e0c21190ef43271d74a5b0121eddb829d7d1cc39358caf879418836416`
- source span: lines 1-16

```bash
#!/usr/bin/env bash
# Bridge to the fiveos audio path: stream a WAV into BlackHole and capture the
# five contexts, or invoke the fiveos audio probe directly.
set -euo pipefail
root=${FIVEOS_SKILL:-$HOME/gaia/.claude/skills/fiveos-on-mac/fiveos}
[[ -d $root ]] || root=$HOME/shyme/gaia/.claude/skills/fiveos-on-mac/fiveos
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

[^exec-asset-media-fiveos-audio-bridge-sh]: EXEC_ASSETS/media/fiveos-audio-bridge.sh — lines 1-16.
