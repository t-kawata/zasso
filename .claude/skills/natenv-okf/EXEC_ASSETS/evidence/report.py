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
