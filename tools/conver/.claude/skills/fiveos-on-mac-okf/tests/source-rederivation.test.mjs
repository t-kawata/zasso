import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBundle } from '../okf-core/index.mjs';
import { conceptBody } from '../okf-core/context/assemble.mjs';

const SKILL = fileURLToPath(new URL('../', import.meta.url));
const sha = (text) => createHash('sha256').update(text).digest('hex');

test('the pre-OKF original matches the manifest hash and byte count', () => {
  const original = readFileSync(join(SKILL, 'PRE-OKF-ORIGINAL.md'), 'utf8');
  const ledger = JSON.parse(readFileSync(join(SKILL, 'source/pre-okf-original.json'), 'utf8'));
  const manifest = readFileSync(join(SKILL, 'source/manifest.toml'), 'utf8');
  assert.equal(ledger.schema, 'pre-okf-original/v1');
  assert.equal(ledger.sha256, sha(original));
  assert.equal(ledger.bytes, Buffer.byteLength(original, 'utf8'));
  assert.match(manifest, new RegExp(`sha256 = "${sha(original)}"`));
});

test('every source concept body is exactly its declared line span', async () => {
  const original = readFileSync(join(SKILL, 'PRE-OKF-ORIGINAL.md'), 'utf8').split('\n');
  const bundle = await loadBundle(join(SKILL, 'okf'));
  const covered = new Set();
  for (const concept of bundle.concepts.filter((entry) => entry.id.startsWith('pages/fiveos-readme/'))) {
    const [start, end] = String(concept.frontmatter['x-source-span']).split('-').map(Number);
    const slice = original.slice(start - 1, end).join('\n');
    assert.equal(conceptBody(concept).trimEnd(), slice.trimEnd(), concept.id);
    assert.equal(concept.frontmatter['x-content-sha256'], sha(conceptBody(concept).trimEnd()), concept.id);
    for (let line = start; line <= end; line += 1) covered.add(line);
  }
  for (let line = 1; line <= original.length; line += 1) {
    if (original[line - 1].trim() !== '') assert.ok(covered.has(line), `line ${line}`);
  }
});

test('the source concepts form a transitive prerequisite chain', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  const sourceConcepts = bundle.concepts.filter((entry) => entry.id.startsWith('pages/fiveos-readme/'));
  const nonPreamble = sourceConcepts.filter((entry) => !entry.id.endsWith('/preamble'));
  assert.equal(nonPreamble.length, sourceConcepts.length - 1);
  for (const concept of nonPreamble) {
    assert.ok((concept.frontmatter['x-requires'] ?? []).length > 0, concept.id);
  }
});
