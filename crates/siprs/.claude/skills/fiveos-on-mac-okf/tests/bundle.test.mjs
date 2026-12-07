import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBundle } from '../okf-core/index.mjs';

const SKILL = fileURLToPath(new URL('../', import.meta.url));

test('identity is the bundle-relative path without the extension', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  for (const concept of bundle.concepts) {
    assert.equal(concept.id, concept.path.replace(/\.md$/, ''));
  }
});

test('index and log are structure, not concepts', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  assert.ok(bundle.concepts.every((concept) => !/(^|\/)(index|log)$/.test(concept.id)));
  assert.ok(bundle.reserved.some((file) => file.kind === 'index'));
  assert.ok(bundle.reserved.some((file) => file.kind === 'log'));
});

test('the bundle matches the source coverage and asset inventory', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  const coverage = JSON.parse(readFileSync(join(SKILL, 'source/coverage.json'), 'utf8'));
  const inventory = JSON.parse(readFileSync(join(SKILL, 'source/concept-inventory.json'), 'utf8'));
  const sourceConcepts = bundle.concepts.filter((concept) => concept.id.startsWith('pages/') && !concept.id.startsWith('pages/assets/'));
  assert.equal(sourceConcepts.length, coverage.counts.concepts);
  assert.equal(
    bundle.concepts.filter((concept) => concept.id.startsWith('pages/assets/')).length,
    inventory.entries.filter((entry) => entry.id.startsWith('pages/assets/')).length,
  );
  assert.ok(bundle.directories.includes('pages/fiveos-readme'));
  assert.ok(bundle.directories.includes('pages/assets'));
  assert.ok(bundle.directories.includes('pages/fiveos-okf-revision-001'));
});
