import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBundle, getOutgoing, getIncoming } from '../okf-core/index.mjs';

const SKILL = fileURLToPath(new URL('../', import.meta.url));

test('outgoing and incoming agree for an asset edge', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  const pairs = [];
  for (const concept of bundle.concepts) {
    for (const edge of getOutgoing(bundle, concept.id)) {
      if (edge.state === 'resolved') pairs.push([concept.id, edge.to]);
    }
  }
  assert.ok(pairs.length > 0);
  for (const [from, to] of pairs) {
    assert.ok(getIncoming(bundle, to).some((edge) => edge.from === from), `${from} -> ${to}`);
  }
});

test('every concept is listed in its directory index', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  for (const concept of bundle.concepts) {
    const directory = concept.path.slice(0, concept.path.lastIndexOf('/'));
    const index = bundle.reserved.find((file) => file.kind === 'index' && file.directory === directory);
    assert.ok(index, concept.id);
    assert.ok(index.links.some((link) => link.concept === concept.id), concept.id);
  }
});

test('the root index reaches the pages directory', async () => {
  const { readFileSync } = await import('node:fs');
  const index = readFileSync(join(SKILL, 'okf/index.md'), 'utf8');
  assert.match(index, /\[pages\]\(\.\/pages\/index\.md\)/);
});
