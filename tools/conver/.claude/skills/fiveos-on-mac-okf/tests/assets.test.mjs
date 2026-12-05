import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBundle } from '../okf-core/index.mjs';
import { conceptBody } from '../okf-core/context/assemble.mjs';

const SKILL = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => JSON.parse(readFileSync(join(SKILL, path), 'utf8'));
const sha = (buffer) => createHash('sha256').update(buffer).digest('hex');

test('the discovery and ledger records agree on the asset set', () => {
  const discovery = read('source/asset-discovery.json');
  const inventory = read('source/asset-inventory.json');
  const coverage = read('source/asset-coverage.json');
  assert.equal(discovery.mode, 'spec-reference');
  const discovered = discovery.included.length;
  assert.ok(discovered > 0, 'the asset set must not be empty');
  assert.equal(inventory.entries.length, discovered);
  assert.equal(coverage.counts.files, discovered);
  assert.equal(coverage.counts.concepts, discovered);
  assert.equal(coverage.counts.unmappedFiles, 0);
  assert.equal(coverage.counts.unmappedLines, 0);
  for (const root of ['5os-audio-test.sh', '5os-down.sh', 'TRACEABILITY.md', 'gates.json', 'tests']) {
    assert.ok(coverage.asset_roots.includes(root), root);
  }
});

test('every asset file matches its recorded hash and byte count', () => {
  const inventory = read('source/asset-inventory.json');
  for (const entry of inventory.entries) {
    const buffer = readFileSync(join(SKILL, entry.asset));
    assert.equal(sha(buffer), entry.sha256, entry.asset);
    assert.equal(buffer.length, entry.bytes, entry.asset);
  }
});

test('every asset concept embeds the exact text, span, and governing link', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  const inventory = read('source/asset-inventory.json');
  for (const entry of inventory.entries) {
    const concept = bundle.byId.get(entry.concept);
    assert.ok(concept, entry.concept);
    const text = readFileSync(join(SKILL, entry.asset), 'utf8').replace(/\n$/, '');
    assert.ok(conceptBody(concept).includes(text), entry.asset);
    assert.equal(concept.frontmatter['x-asset-sha256'], entry.sha256, entry.asset);
    assert.equal(concept.frontmatter['x-source-span'], `1-${entry.lines}`, entry.asset);
    assert.ok((concept.frontmatter['x-requires'] ?? []).length > 0, entry.asset);
    for (const required of concept.frontmatter['x-requires']) {
      assert.ok(bundle.byId.has(required), `${entry.asset} -> ${required}`);
    }
  }
});

test('refused candidates keep their exclusion code', () => {
  const discovery = read('source/asset-discovery.json');
  assert.ok(discovery.excluded.every((entry) => entry.code && entry.reason));
  assert.ok(discovery.weakCandidates > 0);
});
