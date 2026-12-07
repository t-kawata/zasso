import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { readGaiaManifest, writeGaiaEvidence } from '../scripts/gaia-adapter.mjs';
import { tempDir, writeFiles } from './support.mjs';

const manifest = `
[nodes.A]
bind_addr = "192.168.83.10:6882"
[nodes.B]
bind_addr = "192.168.83.12:6882"
[nodes.C]
[nodes.D]
`;

test('the gaia adapter reads the two bind addresses', () => {
  const parsed = readGaiaManifest(manifest);
  assert.deepEqual(parsed.bindAddresses, ['192.168.83.10:6882', '192.168.83.12:6882']);
});

test('the five 10.20 evidence files are written into the gaia run directory', () => {
  const runDir = tempDir('natenv-gaia-');
  writeGaiaEvidence({
    runDir,
    evidence: {
      sourceTuples: { schema: 'gaia-lab-source-tuples/v1', pre_translation_sources: ['192.168.83.10', '192.168.83.12'], tuples: [] },
      pcap: 'pcap-bytes',
      natState: { schema: 'gaia-lab-nat-state/v1', profile: 'single', flows: [] },
      conntrack: 'udp 17 29 src=192.168.83.10\n',
      nftCounters: 'flow=A.to.S verdict=accept packets=1 bytes=2\n',
    },
  });
  for (const name of ['source-tuples.json', 'pcap0.pcap', 'nat-state.json', 'conntrack.txt', 'nft-counters.txt']) {
    assert.ok(readFileSync(join(runDir, name)).length >= 0, name);
  }
});
