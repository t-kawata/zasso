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
const REVISION_PREFIX = 'pages/fiveos-okf-revision-001/';

test('the pre-OKF original is a cumulative v2 composite', () => {
  const original = readFileSync(join(SKILL, 'PRE-OKF-ORIGINAL.md'), 'utf8');
  const ledger = JSON.parse(readFileSync(join(SKILL, 'source/pre-okf-original.json'), 'utf8'));
  const manifest = readFileSync(join(SKILL, 'source/manifest.toml'), 'utf8');
  const combined = readFileSync(join(SKILL, 'source/source.baseline.md'), 'utf8');
  assert.equal(ledger.schema, 'pre-okf-original/v2');
  assert.equal(ledger.sha256, sha(original));
  assert.equal(ledger.bytes, Buffer.byteLength(original, 'utf8'));
  assert.equal(ledger.sources[0].role, 'baseline');
  assert.equal(ledger.sources[0].alias, 'sources/fiveos-readme.md');
  assert.equal(ledger.sources.at(-1).role, 'revision');
  assert.equal(ledger.sources.at(-1).alias, 'sources/fiveos-okf-revision-001.md');
  assert.match(manifest, new RegExp(`sha256 = "${sha(combined)}"`));
});

test('every source concept body is exactly its declared line span', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  const baselineOriginal = readFileSync(join(SKILL, 'source/baseline/PRE-OKF-ORIGINAL.md'), 'utf8').split('\n');
  const combined = readFileSync(join(SKILL, 'source/source.baseline.md'), 'utf8').split('\n');
  const baselineLines = readFileSync(join(SKILL, 'source/baseline/PRE-OKF-ORIGINAL.md'), 'utf8').replace(/\n+$/, '').split('\n').length;
  const revisionStart = baselineLines + 2;
  const covered = new Map([['baseline', new Set()], ['revision', new Set()]]);
  for (const concept of bundle.concepts) {
    const isBaseline = concept.id.startsWith('pages/fiveos-readme/');
    const isRevision = concept.id.startsWith(REVISION_PREFIX);
    if (!isBaseline && !isRevision) continue;
    const source = isBaseline ? baselineOriginal : combined;
    const bucket = covered.get(isBaseline ? 'baseline' : 'revision');
    const [start, end] = String(concept.frontmatter['x-source-span']).split('-').map(Number);
    const slice = source.slice(start - 1, end).join('\n');
    const body = conceptBody(concept);
    assert.equal(body.trimEnd(), slice.trimEnd(), concept.id);
    // Build concepts hash the trimmed section; update concepts hash the body
    // exactly as the update writer wrote it. Each convention belongs to its writer.
    const expected = isBaseline ? sha(body.trimEnd()) : sha(body);
    assert.equal(concept.frontmatter['x-content-sha256'], expected, concept.id);
    for (let line = start; line <= end; line += 1) bucket.add(line);
  }
  for (const [name, source] of [['baseline', baselineOriginal], ['revision', combined]]) {
    for (let line = 1; line <= source.length; line += 1) {
      if (source[line - 1].trim() === '') continue;
      if (name === 'revision' && line < revisionStart) continue;
      assert.ok(covered.get(name).has(line), `line ${line}`);
    }
  }
});

test('the source concepts form a transitive prerequisite chain', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  for (const prefix of ['pages/fiveos-readme/', REVISION_PREFIX]) {
    const sourceConcepts = bundle.concepts.filter((entry) => entry.id.startsWith(prefix));
    const nonPreamble = sourceConcepts.filter((entry) => !entry.id.endsWith('/preamble'));
    assert.ok(sourceConcepts.length > 0, prefix);
    assert.equal(nonPreamble.length, sourceConcepts.length - 1);
    for (const concept of nonPreamble) {
      assert.ok((concept.frontmatter['x-requires'] ?? []).length > 0, concept.id);
    }
  }
});
