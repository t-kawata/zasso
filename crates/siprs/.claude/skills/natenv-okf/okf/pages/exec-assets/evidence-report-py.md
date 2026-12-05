---
type: "Procedure"
title: "EXEC_ASSETS/evidence/report.py"
description: "Generate report; `NOT_RUN` handling."
sources: 
  - resource: "EXEC_ASSETS/evidence/report.py"
    id: "exec-asset-evidence-report-py"
    title: "EXEC_ASSETS/evidence/report.py"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/evidence/report.py"
x-asset-sha256: "d6531e507e54fea9812a4a5dafa757b57bc6e32d3cf0870034231677b46120fa"
x-content-sha256: "eebfac2db782890d5e68b6a13e542eff05416516ae46be0789188d3e46f9d420"
x-requires: [pages/fiveos/evidence-schema]
x-source-span: "1-33"
x-topic: "exec-assets"
---
## EXEC_ASSETS/evidence/report.py

Generate report; `NOT_RUN` handling.

- role: Procedure
- governing concept: pages/fiveos/evidence-schema
- asset hash: `d6531e507e54fea9812a4a5dafa757b57bc6e32d3cf0870034231677b46120fa`
- source span: lines 1-33

```python
#!/usr/bin/env python3
# Aggregate one evidence JSON run and fail when any required assertion fails or
# is unexecuted. NOT_RUN is never a silent pass.
import argparse
import json
import sys


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--evidence', required=True)
    parser.add_argument('--out')
    args = parser.parse_args()
    with open(args.evidence) as handle:
        run = json.load(handle)
    assertions = run.get('assertions', [])
    failures = [item for item in assertions if item.get('status') != 'PASS']
    report = {
        'run_id': run.get('run_id'),
        'scenario': run.get('scenario'),
        'assertions': len(assertions),
        'failures': failures,
        'status': 'PASS' if assertions and not failures else 'FAIL',
    }
    text = json.dumps(report, indent=2) + '\n'
    if args.out:
        open(args.out, 'w').write(text)
    sys.stdout.write(text)
    return 0 if report['status'] == 'PASS' else 1


if __name__ == '__main__':
    raise SystemExit(main())
```

[^exec-asset-evidence-report-py]

[^exec-asset-evidence-report-py]: EXEC_ASSETS/evidence/report.py — lines 1-33.
