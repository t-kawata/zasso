import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter } from '../okf-core/parsing/frontmatter.mjs';
import { loadBundle } from '../okf-core/index.mjs';

const SKILL = fileURLToPath(new URL('../', import.meta.url));

test('a missing frontmatter block is an error', () => {
  const result = parseFrontmatter('# Heading only\n');
  assert.equal(result.errors[0].code, 'FRONTMATTER_MISSING');
});

test('an empty type is rejected', () => {
  const result = parseFrontmatter('---\ntype: ""\n---\nbody\n');
  assert.equal(result.errors[0].code, 'TYPE_EMPTY');
});

test('a duplicate key is rejected instead of silently overwriting', () => {
  const result = parseFrontmatter('---\ntype: Page\ntype: Page\n---\nbody\n');
  assert.equal(result.errors.length, 1);
});

test('every shipped concept carries a non-empty type', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  assert.ok(bundle.concepts.length > 0);
  for (const concept of bundle.concepts) {
    assert.ok(typeof concept.type === 'string' && concept.type.length > 0, concept.id);
  }
});
