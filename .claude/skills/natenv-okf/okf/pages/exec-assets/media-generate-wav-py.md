---
type: "Procedure"
title: "EXEC_ASSETS/media/generate-wav.py"
description: "Deterministic per-direction WAV."
sources: 
  - resource: "EXEC_ASSETS/media/generate-wav.py"
    id: "exec-asset-media-generate-wav-py"
    title: "EXEC_ASSETS/media/generate-wav.py"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/media/generate-wav.py"
x-asset-sha256: "8b90f5a870c09db026277903f8e59ce52bae78989dfc00c1825822ee7dd35c55"
x-content-sha256: "0207d6e834fa2f9b06a5e71c226645727c77d1a39c3866e22f0bae23f1462e86"
x-requires: [pages/fiveos/media-oracle]
x-source-span: "1-9"
x-topic: "exec-assets"
---
## EXEC_ASSETS/media/generate-wav.py

Deterministic per-direction WAV.

- role: Procedure
- governing concept: pages/fiveos/media-oracle
- asset hash: `8b90f5a870c09db026277903f8e59ce52bae78989dfc00c1825822ee7dd35c55`
- source span: lines 1-9

```python
#!/usr/bin/env python3
# Generate deterministic PCM16 mono WAV stimulus via the existing media oracle.
import os
import runpy
import sys
here = os.path.dirname(os.path.abspath(__file__))
script = os.path.normpath(os.path.join(here, '..', 'scripts', 'media.py'))
sys.argv = [script, 'generate'] + sys.argv[1:]
runpy.run_path(script, run_name='__main__')
```

[^exec-asset-media-generate-wav-py]

[^exec-asset-media-generate-wav-py]: EXEC_ASSETS/media/generate-wav.py — lines 1-9.
