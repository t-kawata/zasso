---
type: "Procedure"
title: "EXEC_ASSETS/evidence/collect.py"
description: "Collect pcap/state/build/media evidence."
sources: 
  - resource: "EXEC_ASSETS/evidence/collect.py"
    id: "exec-asset-evidence-collect-py"
    title: "EXEC_ASSETS/evidence/collect.py"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/evidence/collect.py"
x-asset-sha256: "7a8c25420acf47a3c63611b98a933c05f8aaa2844aa786ddbe99957cc92eefe7"
x-content-sha256: "2c95f03a62a8af61f7ffde42b269bd66ca0a9c071a51d72af5b3c6fe34882ce3"
x-requires: [pages/fiveos/evidence-schema]
x-source-span: "1-46"
x-topic: "exec-assets"
---
## EXEC_ASSETS/evidence/collect.py

Collect pcap/state/build/media evidence.

- role: Procedure
- governing concept: pages/fiveos/evidence-schema
- asset hash: `7a8c25420acf47a3c63611b98a933c05f8aaa2844aa786ddbe99957cc92eefe7`
- source span: lines 1-46

```python
#!/usr/bin/env python3
# Collect evidence files under a run directory and write a hash index.
import argparse
import hashlib
import json
import os
import sys


def sha256(path):
    digest = hashlib.sha256()
    with open(path, 'rb') as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', required=True)
    parser.add_argument('--out', required=True)
    args = parser.parse_args()
    if not os.path.isdir(args.root):
        sys.stderr.write('root is not a directory: {}\n'.format(args.root))
        return 2
    entries = []
    for directory, _, names in os.walk(args.root):
        for name in sorted(names):
            path = os.path.join(directory, name)
            if not os.path.isfile(path):
                continue
            entries.append({
                'path': os.path.relpath(path, args.root),
                'bytes': os.path.getsize(path),
                'sha256': sha256(path),
            })
    payload = {'root': os.path.abspath(args.root), 'files': entries}
    with open(args.out, 'w') as handle:
        json.dump(payload, handle, indent=2)
        handle.write('\n')
    print(json.dumps({'files': len(entries), 'out': args.out}))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
```

[^exec-asset-evidence-collect-py]

[^exec-asset-evidence-collect-py]: EXEC_ASSETS/evidence/collect.py — lines 1-46.
