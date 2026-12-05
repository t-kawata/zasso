import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBundle } from '../okf-core/index.mjs';

const SKILL = fileURLToPath(new URL('../', import.meta.url));

test('every concept is machine-confirmed and stable', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  for (const concept of bundle.concepts) {
    assert.equal(concept.trustTier, 'machine-confirmed', concept.id);
    assert.equal(concept.status, 'stable', concept.id);
  }
});

test('no concept is stale at build time', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  const now = new Date('2026-12-04T00:00:00Z');
  assert.deepEqual(bundle.concepts.filter((concept) => concept.isStale(now)).map((concept) => concept.id), []);
});

test('every concept carries a source object with resource and id', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  for (const concept of bundle.concepts) {
    assert.ok(concept.sources.length > 0, concept.id);
    for (const source of concept.sources) {
      assert.ok(source.resource, concept.id);
      assert.ok(source.id, concept.id);
    }
  }
});
