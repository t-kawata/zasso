---
type: "Procedure"
title: "EXEC_ASSETS/scripts/capture.sh"
description: "Start and stop the per-service packet-capture ring."
sources: 
  - resource: "EXEC_ASSETS/scripts/capture.sh"
    id: "exec-asset-scripts-capture-sh"
    title: "EXEC_ASSETS/scripts/capture.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-11-17"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/scripts/capture.sh"
x-asset-sha256: "22034030b74203d5efebef9d779f1bc09103016f22350a3fe5251691b0412566"
x-content-sha256: "47ef91d6b37545bbe2d03ff73fb08579eeefd363ab8845ce8213477160dd2c4a"
x-requires: [pages/pre-okf-original/26-packet-capture-state-observation]
x-source-span: "1-25"
x-topic: "exec-assets"
---
## EXEC_ASSETS/scripts/capture.sh

Start and stop the per-service packet-capture ring.

- role: Procedure
- governing concept: pages/pre-okf-original/26-packet-capture-state-observation
- asset hash: `22034030b74203d5efebef9d779f1bc09103016f22350a3fe5251691b0412566`
- source span: lines 1-25

```bash
#!/bin/sh
# Start/stop a ring capture. tcpdump keeps root in the WAN VM so the shell can
# signal it; Docker CAP_KILL is not part of the distributed design.
set -eu
case "${1:-}" in
  start)
    test ! -e /run/capture.pid; mkdir -p /out
    tcpdump -Z root -i any -n -s 0 -U -C 32 -W 8 -w /out/packets.pcap >/out/tcpdump.log 2>&1 &
    p=$!; echo "$p" >/run/capture.pid; sleep 1; kill -0 "$p"
    ;;
  stop)
    if [ -f /run/capture.pid ]; then
      p=$(cat /run/capture.pid)
      kill -INT "$p" 2>/dev/null || :
      i=0
      while kill -0 "$p" 2>/dev/null && [ "$i" -lt 15 ]; do sleep 1; i=$((i+1)); done
      if kill -0 "$p" 2>/dev/null; then
        echo 'capture still running; inspect before reusing PID file' >&2
        exit 1
      fi
      rm /run/capture.pid
    fi
    ;;
  *) exit 2 ;;
esac
```

[^exec-asset-scripts-capture-sh]

[^exec-asset-scripts-capture-sh]: EXEC_ASSETS/scripts/capture.sh — lines 1-25.
