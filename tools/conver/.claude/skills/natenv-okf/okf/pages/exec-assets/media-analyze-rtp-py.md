---
type: "Procedure"
title: "EXEC_ASSETS/media/analyze-rtp.py"
description: "RTP/RTCP sequence, timestamp, loss, jitter, SSRC."
sources: 
  - resource: "EXEC_ASSETS/media/analyze-rtp.py"
    id: "exec-asset-media-analyze-rtp-py"
    title: "EXEC_ASSETS/media/analyze-rtp.py"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/media/analyze-rtp.py"
x-asset-sha256: "c21037971423ed7cf4ce87add681497306a298661c18eecf9ae32c5e911cd3f8"
x-content-sha256: "42f1d12ff87c659298b488f5f8f21da688a43cc464c5452dd373a49c10cc5dfe"
x-requires: [pages/fiveos/media-oracle]
x-source-span: "1-103"
x-topic: "exec-assets"
---
## EXEC_ASSETS/media/analyze-rtp.py

RTP/RTCP sequence, timestamp, loss, jitter, SSRC.

- role: Procedure
- governing concept: pages/fiveos/media-oracle
- asset hash: `c21037971423ed7cf4ce87add681497306a298661c18eecf9ae32c5e911cd3f8`
- source span: lines 1-103

```python
#!/usr/bin/env python3
# Summarize RTP flows from a pcap using tshark. The output is evidence, not a
# claim of decoded-media quality; SRTP/QUIC ciphertext requires a different
# oracle.
import argparse
import collections
import json
import subprocess
import sys

FIELDS = ['rtp.ssrc', 'rtp.seq', 'rtp.timestamp', 'frame.time_epoch']


def one(layers, key):
    value = layers.get(key)
    if isinstance(value, list):
        value = value[0] if value else None
    return value


def number(value, default=None):
    try:
        return int(str(value), 0)
    except (TypeError, ValueError):
        return default


def parse_tshark(raw):
    packets = json.loads(raw)
    flows = collections.defaultdict(list)
    for packet in packets:
        layers = packet.get('_source', {}).get('layers', {})
        ssrc = one(layers, 'rtp.ssrc')
        seq = number(one(layers, 'rtp.seq'))
        timestamp = number(one(layers, 'rtp.timestamp'))
        arrival = one(layers, 'frame.time_epoch')
        if ssrc is None or seq is None or timestamp is None or arrival is None:
            continue
        flows[str(ssrc)].append({
            'seq': seq,
            'timestamp': timestamp,
            'arrival': float(arrival),
        })
    return flows


def summarize(samples, clock_rate):
    samples.sort(key=lambda item: item['arrival'])
    seqs = [item['seq'] for item in samples]
    gaps = 0
    duplicates = 0
    seen = set()
    previous = None
    transit = []
    for item in samples:
        seq = item['seq']
        if seq in seen:
            duplicates += 1
        else:
            seen.add(seq)
        if previous is not None:
            delta = (seq - previous) % 65536
            if delta == 0:
                duplicates += 1
            elif delta > 1:
                gaps += delta - 1
        previous = seq
        transit.append(item['arrival'] - item['timestamp'] / clock_rate)
    jitter = 0.0
    if len(transit) >= 2:
        jitter = sum(abs(b - a) for a, b in zip(transit, transit[1:])) / (len(transit) - 1)
    return {
        'packets': len(samples),
        'unique_sequence_numbers': len(seen),
        'sequence_gaps': gaps,
        'duplicates': duplicates,
        'first_sequence': min(seqs) if seqs else None,
        'last_sequence': max(seqs) if seqs else None,
        'jitter_seconds': jitter,
        'duration_seconds': samples[-1]['arrival'] - samples[0]['arrival'] if samples else 0.0,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--pcap', required=True)
    parser.add_argument('--clock-rate', type=int, default=8000)
    parser.add_argument('--out')
    args = parser.parse_args()
    command = ['tshark', '-r', args.pcap, '-Y', 'rtp', '-T', 'json']
    for field in FIELDS:
        command.extend(['-e', field])
    raw = subprocess.run(command, text=True, capture_output=True, check=True).stdout
    flows = parse_tshark(raw)
    result = {ssrc: summarize(samples, args.clock_rate) for ssrc, samples in flows.items()}
    text = json.dumps({'clock_rate': args.clock_rate, 'flows': result}, indent=2) + '\n'
    if args.out:
        open(args.out, 'w').write(text)
    sys.stdout.write(text)


if __name__ == '__main__':
    main()
```

[^exec-asset-media-analyze-rtp-py]

[^exec-asset-media-analyze-rtp-py]: EXEC_ASSETS/media/analyze-rtp.py — lines 1-103.
