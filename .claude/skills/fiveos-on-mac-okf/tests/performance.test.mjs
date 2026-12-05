import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBundle } from '../okf-core/index.mjs';

const SKILL = fileURLToPath(new URL('../', import.meta.url));

test('the bundle loads inside the performance budget', async () => {
  const started = Date.now();
  const bundle = await loadBundle(join(SKILL, 'okf'));
  const elapsed = Date.now() - started;
  const inventory = JSON.parse(readFileSync(join(SKILL, 'source/concept-inventory.json'), 'utf8'));
  assert.equal(bundle.concepts.length, inventory.entries.length);
  assert.ok(elapsed < 2000, `${elapsed}ms`);
});
