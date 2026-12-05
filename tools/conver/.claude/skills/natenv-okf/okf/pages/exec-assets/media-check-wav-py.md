---
type: "Procedure"
title: "EXEC_ASSETS/media/check-wav.py"
description: "Lag-search correlation, RMS, clipping, gaps."
sources: 
  - resource: "EXEC_ASSETS/media/check-wav.py"
    id: "exec-asset-media-check-wav-py"
    title: "EXEC_ASSETS/media/check-wav.py"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/media/check-wav.py"
x-asset-sha256: "a6766752377e6f8239e9db19bf645be14af04b94f248515eb94d4477641b74e1"
x-content-sha256: "1e11d407093c6e4487833dfd2e097f3bfab6fa9821c9e88666894bd809eb0aa8"
x-requires: [pages/fiveos/media-oracle]
x-source-span: "1-9"
x-topic: "exec-assets"
---
## EXEC_ASSETS/media/check-wav.py

Lag-search correlation, RMS, clipping, gaps.

- role: Procedure
- governing concept: pages/fiveos/media-oracle
- asset hash: `a6766752377e6f8239e9db19bf645be14af04b94f248515eb94d4477641b74e1`
- source span: lines 1-9

```python
#!/usr/bin/env python3
# Compare reference and received WAV files via the existing media oracle.
import os
import runpy
import sys
here = os.path.dirname(os.path.abspath(__file__))
script = os.path.normpath(os.path.join(here, '..', 'scripts', 'media.py'))
sys.argv = [script, 'check'] + sys.argv[1:]
runpy.run_path(script, run_name='__main__')
```

[^exec-asset-media-check-wav-py]

[^exec-asset-media-check-wav-py]: EXEC_ASSETS/media/check-wav.py — lines 1-9.
