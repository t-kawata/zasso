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
