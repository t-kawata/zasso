import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadBundle } from '../okf-core/index.mjs';
import { conceptBody } from '../okf-core/context/assemble.mjs';

const skillFile = (relativePath) => fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const BASELINE_ALIAS = 'sources/seaorm-guide.md';
const REVISION_ALIAS = 'sources/seaorm-okf-revision.md';
const REVISION_MARKER = '\n\n# seaorm-okf Revision Input\n';

function parseManifest(text) {
  const files = [];
  let current = null;
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (line === '[[file]]') {
      current = {};
      files.push(current);
      continue;
    }
    const assignment = line.match(/^([a-z_][a-z0-9_]*)\s*=\s*"([^"]*)"$/);
    if (assignment && current) current[assignment[1]] = assignment[2];
  }
  return files;
}

function parseSpan(value) {
  const match = String(value).match(/^(\d+)-(\d+)$/);
  assert.ok(match, `span: ${value}`);
  return [Number(match[1]), Number(match[2])];
}

function sourceSections() {
  const combined = readFileSync(skillFile('source/source.baseline.md'), 'utf8').replace(/\r\n?/g, '\n');
  const index = combined.indexOf(REVISION_MARKER);
  if (index === -1) return { baseline: combined, revision: null };
  return { baseline: combined.slice(0, index) + '\n', revision: combined.slice(index + 2) };
}

function linesOf(text) {
  return text.split('\n');
}

function baselineConcepts(bundle) {
  return bundle.concepts.filter((concept) => concept.frontmatter['x-source-alias'] === BASELINE_ALIAS);
}

function revisionConcepts(bundle) {
  return bundle.concepts.filter((concept) => concept.frontmatter['x-source-alias'] === REVISION_ALIAS);
}

test('the baseline matches the manifest hash and the pre-OKF original', () => {
  const baseline = readFileSync(skillFile('source/source.baseline.md'), 'utf8');
  const manifest = parseManifest(readFileSync(skillFile('source/manifest.toml'), 'utf8'));
  assert.equal(manifest.length, 1);
  assert.equal(sha256(baseline.replace(/\r\n?/g, '\n')), manifest[0].sha256);
  assert.equal(manifest[0].path, BASELINE_ALIAS);
  const original = readFileSync(skillFile('PRE-OKF-ORIGINAL.md'), 'utf8');
  const ledger = JSON.parse(readFileSync(skillFile('source/pre-okf-original.json'), 'utf8'));
  assert.equal(sha256(original.replace(/\r\n?/g, '\n')), ledger.sha256);
  assert.equal(ledger.sources[0].alias, BASELINE_ALIAS);
  assert.equal(ledger.sources.at(-1).alias, REVISION_ALIAS);
});

test('baseline spans partition every baseline line exactly once', async () => {
  const { baseline } = sourceSections();
  const lines = linesOf(baseline);
  const bundle = await loadBundle(fileURLToPath(new URL('../okf', import.meta.url)));
  const covered = new Array(lines.length + 1).fill(0);
  for (const concept of baselineConcepts(bundle)) {
    const [start, end] = parseSpan(concept.frontmatter['x-source-span']);
    assert.ok(start >= 1 && end <= lines.length, `${concept.id} span ${start}-${end}`);
    for (let line = start; line <= end; line += 1) covered[line] += 1;
  }
  for (let line = 1; line <= lines.length; line += 1) {
    if (lines[line - 1].trim() === '') continue;
    assert.equal(covered[line], 1, `line ${line} is owned by ${covered[line]} concepts`);
  }
});

test('baseline bodies start at their source heading and spans are truthful', async () => {
  const { baseline } = sourceSections();
  const lines = linesOf(baseline);
  const bundle = await loadBundle(fileURLToPath(new URL('../okf', import.meta.url)));
  for (const concept of baselineConcepts(bundle)) {
    const [start] = parseSpan(concept.frontmatter['x-source-span']);
    const headingLine = lines[start - 1].trim();
    assert.match(headingLine, /^#{1,2}\s/, concept.id);
    assert.equal(headingLine.replace(/^#{1,2}\s+/, ''), concept.title, concept.id);
    assert.ok(conceptBody(concept).startsWith(headingLine), concept.id);
  }
});

test('revision spans land on a revision rule heading', async () => {
  const { revision } = sourceSections();
  assert.ok(revision, 'revision section');
  const lines = linesOf(revision);
  const bundle = await loadBundle(fileURLToPath(new URL('../okf', import.meta.url)));
  for (const concept of revisionConcepts(bundle)) {
    const [start, end] = parseSpan(concept.frontmatter['x-source-span']);
    assert.ok(start >= 1 && end <= lines.length, `${concept.id} span ${start}-${end}`);
    assert.match(lines[start - 1], /^##\s+R\d+\s/, concept.id);
    assert.match(conceptBody(concept), /^##\s/, concept.id);
    assert.ok(concept.frontmatter.title, concept.id);
  }
});

test('the content hash covers the emitted body', async () => {
  const bundle = await loadBundle(fileURLToPath(new URL('../okf', import.meta.url)));
  for (const concept of bundle.concepts) {
    assert.equal(sha256(conceptBody(concept)), concept.frontmatter['x-content-sha256'], concept.id);
  }
});

test('every concept cites a staged source with resolved footnotes', async () => {
  const allowed = new Set([BASELINE_ALIAS, REVISION_ALIAS]);
  const bundle = await loadBundle(fileURLToPath(new URL('../okf', import.meta.url)));
  for (const concept of bundle.concepts) {
    assert.ok(allowed.has(concept.sources[0].resource), concept.id);
    const labels = new Set(concept.sources.map((source) => source.id));
    for (const footnote of concept.footnotes) assert.ok(labels.has(footnote.label), concept.id);
  }
});
