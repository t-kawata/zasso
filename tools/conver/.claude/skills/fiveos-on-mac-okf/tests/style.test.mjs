import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = fileURLToPath(new URL('../', import.meta.url));
const MANUAL = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');

test('the manual is English-only', () => {
  assert.doesNotMatch(MANUAL, /[぀-ヿ一-鿿]/);
});

test('the manual carries every traversal section', () => {
  for (const section of [
    '## Traversal Contract',
    '## Start Here',
    '## Directory Traversal',
    '## Concept Page',
    '## Outgoing and Incoming',
    '## Multi-Hop Reach',
    '## Required Context',
    '## Zero Results',
    '## Budget Exceeded',
    '## Trust and Freshness',
    '## Sources and Citation',
    '## Authoring and Update',
    '## Execution Assets',
    '## Failure Modes',
  ]) {
    assert.ok(MANUAL.includes(section), section);
  }
});

test('the manual teaches at least ten scenarios', () => {
  assert.ok((MANUAL.match(/^### Scenario/gm) ?? []).length >= 10);
});

test('the manual carries no placeholder debris', () => {
  assert.doesNotMatch(MANUAL, /\b(TODO|FIXME|HACK|XXX)\b/);
});
