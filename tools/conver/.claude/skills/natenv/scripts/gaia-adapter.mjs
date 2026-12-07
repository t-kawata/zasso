// gaia-network §10.20 adapter.
//
// The adapter reads the two aliases from the gaia lab manifest and writes the
// five evidence files the gaia gate consumes.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureDir } from './lib/core.mjs';

export function readGaiaManifest(toml) {
  const nodes = {};
  let current = null;
  for (const line of String(toml).split('\n')) {
    const section = line.match(/^\[nodes\.([A-Za-z0-9_-]+)\]\s*$/);
    if (section) {
      current = section[1];
      nodes[current] = {};
      continue;
    }
    const assignment = line.match(/^\s*bind_addr\s*=\s*"([^"]+)"\s*$/);
    if (assignment && current) nodes[current].bind_addr = assignment[1];
  }
  const bindAddresses = Object.values(nodes).map((node) => node.bind_addr).filter(Boolean);
  return { nodes, bindAddresses };
}

export function writeGaiaEvidence({ runDir, evidence }) {
  ensureDir(runDir);
  writeFileSync(join(runDir, 'source-tuples.json'), `${JSON.stringify(evidence.sourceTuples, null, 2)}\n`);
  writeFileSync(join(runDir, 'pcap0.pcap'), evidence.pcap);
  writeFileSync(join(runDir, 'nat-state.json'), `${JSON.stringify(evidence.natState, null, 2)}\n`);
  writeFileSync(join(runDir, 'conntrack.txt'), evidence.conntrack);
  writeFileSync(join(runDir, 'nft-counters.txt'), evidence.nftCounters);
  return runDir;
}
