import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => JSON.parse(readFileSync(join(SKILL, path), 'utf8'));

test('the source coverage ledger reports zero loss in every class', () => {
  const coverage = read('source/coverage.json');
  assert.equal(coverage.schema, 'okf-source-coverage/v1');
  assert.equal(coverage.counts.unmappedHeadings, 0);
  assert.equal(coverage.counts.unmappedPreamble, 0);
  assert.equal(coverage.counts.unmappedLines, 0);
  assert.equal(coverage.records[0].concepts, coverage.counts.concepts);
  assert.equal(coverage.records[0].lines, coverage.counts.lines);
});

test('the inventory and the lock describe the same concept set', () => {
  const inventory = read('source/concept-inventory.json');
  const lock = read('atoms.lock.json');
  const inventoryIds = inventory.entries.map((entry) => entry.id).sort();
  const lockIds = lock.concepts.map((entry) => entry.id).sort();
  assert.deepEqual(inventoryIds, lockIds);
  assert.ok(inventoryIds.length > 0, 'the inventory must not be empty');
});

test('every inventory entry names a source', () => {
  const inventory = read('source/concept-inventory.json');
  for (const entry of inventory.entries) assert.ok(entry.source, entry.id);
});
