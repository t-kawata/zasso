#!/usr/bin/env bash
# Validate the acceptance matrix and invoke the configured entry runner.
# The runner receives one JSON entry on stdin. No runner means NOT_RUN, not a
# silent pass.
set -euo pipefail
matrix=${1:-$(cd "$(dirname "$0")" && pwd)/matrix.json}
[[ -f $matrix ]] || { echo "matrix missing: $matrix" >&2; exit 2; }
python3 - "$matrix" <<'PYMATRIX'
import json, sys
path = sys.argv[1]
data = json.load(open(path))
if data.get('schema') != 'natenv-fiveos-matrix/v1':
    raise SystemExit('unexpected matrix schema')
entries = data.get('entries', [])
required = [entry for entry in entries if entry.get('required')]
if not required:
    raise SystemExit('matrix has no required entries')
for entry in required:
    for key in ('id', 'kind', 'clients', 'profile'):
        if key not in entry:
            raise SystemExit('entry missing {}: {}'.format(key, entry))
print(json.dumps({'entries': len(entries), 'required': len(required)}))
PYMATRIX
runner=${NATENV_RUNNER:-}
if [[ -z $runner ]]; then
  echo 'NATENV_RUNNER is not set; matrix validated, acceptance NOT_RUN' >&2
  exit 3
fi
python3 - "$matrix" "$runner" <<'PYRUN'
import json, subprocess, sys
matrix, runner = sys.argv[1], sys.argv[2]
data = json.load(open(matrix))
failed = []
for entry in data.get('entries', []):
    if not entry.get('required'):
        continue
    result = subprocess.run([runner], input=json.dumps(entry), text=True)
    if result.returncode != 0:
        failed.append(entry['id'])
if failed:
    print(json.dumps({'failed': failed}))
    raise SystemExit(1)
print(json.dumps({'status': 'PASS', 'entries': len(data.get('entries', []))}))
PYRUN
