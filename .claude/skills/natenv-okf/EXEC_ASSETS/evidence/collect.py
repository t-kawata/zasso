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
