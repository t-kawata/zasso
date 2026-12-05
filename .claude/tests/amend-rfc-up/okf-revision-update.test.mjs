import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { applyOkfRevision } from '../../scripts/amend-rfc-up/okf-revision/apply.mjs';
import { validateRevisionPlan } from '../../scripts/amend-rfc-up/revision/plan.mjs';
import { buildDocumentMap } from '../../scripts/amend-rfc-up/revision/document.mjs';
import { recomputeRequires } from '../../scripts/amend-rfc-up/okf-revision/graph.mjs';
import { loadBundle } from '../../scripts/amend-rfc-up/okf-core/index.mjs';
import { conceptBody } from '../../scripts/amend-rfc-up/okf-core/context/assemble.mjs';

const DATE = '2026-12-04';
const REVISION_ALIAS = 'sources/revision.md';

function sha256(text) {
  return createHash('sha256').update(String(text), 'utf8').digest('hex');
}

function conceptText({ type = 'Page', title, description, requires = [], span, body, sources = [] }) {
  const sourceLines = sources.length > 0
    ? sources.map((source) => `  - resource: ${JSON.stringify(source.resource)}\n    id: ${JSON.stringify(source.id)}\n    title: ${JSON.stringify(source.title)}`)
    : ['  - resource: "sources/baseline.md"', '    id: "baseline"', '    title: "Baseline"'];
  return [
    '---',
    `type: ${type}`,
    `title: ${JSON.stringify(title)}`,
    `description: ${JSON.stringify(description)}`,
    'sources:',
    ...sourceLines,
    `generated: { by: "build-okf-skill", at: "2026-11-17" }`,
    `verified: [{ by: "machine", at: "2026-11-17" }]`,
    'status: "stable"',
    'stale_after: "2027-11-17"',
    `x-requires: [${requires.join(', ')}]`,
    `x-source-span: ${JSON.stringify(span)}`,
    `x-topic: "one"`,
    '---',
    body,
    '',
  ].join('\n');
}

function writeJson(path, value) {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function createSkill(root) {
  mkdirSync(join(root, 'okf/pages/one'), { recursive: true });
  const baseline = [
    '# One',
    '',
    '## A',
    '',
    'Alpha original.',
    '',
    '## B',
    '',
    'Beta original.',
    '',
  ].join('\n');
  writeFileSync(join(root, 'PRE-OKF-ORIGINAL.md'), baseline);
  writeJson(join(root, 'source/pre-okf-original.json'), {
    schema: 'pre-okf-original/v1',
    source: 'sources/baseline.md',
    sha256: sha256(baseline),
    bytes: Buffer.byteLength(baseline, 'utf8'),
  });
  writeFileSync(join(root, 'source/source.baseline.md'), baseline);
  writeJson(join(root, 'source/concept-inventory.json'), {
    schema: 'okf-concept-inventory/v1',
    entries: [
      { id: 'pages/one/preamble', path: 'pages/one/preamble.md', source: 'sources/baseline.md' },
      { id: 'pages/one/a', path: 'pages/one/a.md', source: 'sources/baseline.md' },
      { id: 'pages/one/b', path: 'pages/one/b.md', source: 'sources/baseline.md' },
    ],
  });
  writeJson(join(root, 'source/coverage.json'), {
    schema: 'okf-source-coverage/v1',
    records: [{ source: 'sources/baseline.md', lines: 9, concepts: 3, preamble: 1, unmappedHeadings: 0, unmappedPreamble: 0, unmappedLines: 0 }],
    counts: { lines: 9, concepts: 3, preamble: 1, unmappedHeadings: 0, unmappedPreamble: 0, unmappedLines: 0 },
  });
  writeJson(join(root, 'source/okf-log.json'), {
    schema: 'okf-log/v1',
    entries: [{ date: '2026-11-17', text: 'Built 3 concepts from 1 source.' }],
  });
  writeFileSync(join(root, 'source/manifest.toml'), [
    'spec_version = "okf-source-manifest/v1"',
    '',
    '[[file]]',
    'path = "sources/baseline.md"',
    `sha256 = "${sha256(baseline)}"`,
    'lines = "9"',
    `bytes = "${Buffer.byteLength(baseline, 'utf8')}"`,
    '',
  ].join('\n'));
  writeJson(join(root, 'package.json'), { name: 'fixture-okf', version: '0.1.0', type: 'module' });
  writeFileSync(join(root, 'okf/pages/one/preamble.md'), conceptText({
    title: 'One',
    description: 'Fixture preamble.',
    span: '1-2',
    body: '# One\n\nFixture preamble.',
  }));
  writeFileSync(join(root, 'okf/pages/one/a.md'), conceptText({
    title: 'A',
    description: 'Alpha original.',
    requires: ['pages/one/preamble'],
    span: '3-6',
    body: '## A\n\nAlpha original.',
  }));
  writeFileSync(join(root, 'okf/pages/one/b.md'), conceptText({
    title: 'B',
    description: 'Beta original.',
    requires: ['pages/one/a'],
    span: '7-9',
    body: '## B\n\nBeta original.',
  }));
  writeFileSync(join(root, 'okf/index.md'), '# Knowledge\n\n- [one](./pages/one/index.md)\n');
  writeFileSync(join(root, 'okf/log.md'), '# Knowledge Log\n\n## 2026-11-17\n- Built 3 concepts from 1 source.\n');
  writeFileSync(join(root, 'okf/pages/one/index.md'), '# one\n\n- [One](./preamble.md)\n- [A](./a.md)\n- [B](./b.md)\n');
  return { root, baseline };
}

function contextFor() {
  return {
    schema: 'revision-context/v1',
    skill: 'fixture-okf',
    role: 'okf-update',
    adapter: 'okf',
    baseline_path: null,
    baseline_version: '0.1.0',
    version: '0.2.0',
    date: DATE,
    stale_after: '2027-12-04',
    language: 'en',
    id_policy: 'append',
    allow_rename_rule: false,
    external_approval: null,
  };
}

function planFor(operations) {
  return {
    schema: 'revision-plan/v1',
    skill: 'fixture-okf',
    role: 'okf-update',
    adapter: 'okf',
    operations,
    interpretations: [],
    coherence: {
      required: ['body', 'source', 'graph', 'index', 'log', 'freshness', 'trust', 'asset'],
      dispositions: {
        body: { op: 'update-concept' },
        source: { op: 'update-concept' },
        graph: { op: 'update-concept' },
        index: { op: 'update-concept' },
        log: { op: 'update-concept' },
        freshness: { op: 'update-concept' },
        trust: { op: 'update-concept' },
        asset: { unchanged: 'no asset operation' },
      },
    },
  };
}

function revisionText() {
  return '# Revision\n\n## Update A\n\nSource line for evidence.\n';
}

function evidence(documentMap) {
  return { line: 3, line_sha256: documentMap.lineHashes[2] };
}

test('validateRevisionPlan accepts update-concept against a baseline concept id', () => {
  const documentMap = buildDocumentMap({ text: revisionText(), alias: REVISION_ALIAS });
  const plan = planFor([{
    op: 'update-concept',
    target: 'pages/one/a',
    body: '## A\n\nAlpha updated.',
    requires: ['pages/one/preamble'],
    evidence: evidence(documentMap),
  }]);
  assert.equal(validateRevisionPlan({
    plan,
    baseline: { rules: {}, concepts: ['pages/one/preamble', 'pages/one/a', 'pages/one/b'] },
    documentMap,
    policy: contextFor(),
  }), true);
});

test('validateRevisionPlan rejects an update-concept target absent from the baseline', () => {
  const documentMap = buildDocumentMap({ text: revisionText(), alias: REVISION_ALIAS });
  const plan = planFor([{
    op: 'update-concept',
    target: 'pages/one/ghost',
    body: '## Ghost\n\nAbsent.',
    requires: [],
    evidence: evidence(documentMap),
  }]);
  assert.throws(() => validateRevisionPlan({
    plan,
    baseline: { rules: {}, concepts: ['pages/one/preamble', 'pages/one/a', 'pages/one/b'] },
    documentMap,
    policy: contextFor(),
  }), (error) => error.code === 'REVISION_TARGET_MISSING');
});

test('applyOkfRevision replaces the target body and preserves identity and freshness', async () => {
  const root = mkdtempSync(join(tmpdir(), 'okf-update-'));
  try {
    const skill = join(root, 'skill');
    createSkill(skill);
    const outDir = join(root, 'staging');
    const aliasPath = join(root, 'fixture.path-alias.json');
    const documentMap = buildDocumentMap({ text: revisionText(), alias: REVISION_ALIAS });
    const requires = ['pages/one/preamble'];
    const body = '## A\n\nAlpha distributed body.\n\n- Native client runs on the target.';
    const plan = planFor([{
      op: 'update-concept',
      target: 'pages/one/a',
      body,
      requires,
      evidence: evidence(documentMap),
    }]);
    await applyOkfRevision({
      baselineSkill: skill,
      role: 'okf-update',
      plan,
      documentMap,
      context: contextFor(),
      outDir,
      sourceText: revisionText(),
      sourceAlias: REVISION_ALIAS,
      sourceRoot: root,
      revisionPath: join(root, 'revision.md'),
      aliasPath,
    });
    const bundle = await loadBundle(join(outDir, 'okf'));
    const updated = bundle.byId.get('pages/one/a');
    assert.ok(updated);
    assert.equal(updated.path, 'pages/one/a.md');
    assert.equal(updated.frontmatter.title, 'A');
    assert.equal(updated.frontmatter.description, 'Alpha distributed body.');
    assert.equal(updated.frontmatter['x-requires'].join(','), requires.join(','));
    assert.equal(updated.frontmatter.generated.at, DATE);
    assert.equal(updated.frontmatter.verified[0].at, DATE);
    assert.ok(updated.frontmatter.sources.some((source) => source.resource === REVISION_ALIAS));
    assert.equal(sha256(conceptBody(updated)), updated.frontmatter['x-content-sha256']);
    assert.ok(conceptBody(updated).includes('Alpha distributed body.'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('applyOkfRevision preserves concepts without an update operation', async () => {
  const root = mkdtempSync(join(tmpdir(), 'okf-update-'));
  try {
    const skill = join(root, 'skill');
    createSkill(skill);
    const outDir = join(root, 'staging');
    const documentMap = buildDocumentMap({ text: revisionText(), alias: REVISION_ALIAS });
    const plan = planFor([{
      op: 'update-concept',
      target: 'pages/one/a',
      body: '## A\n\nAlpha updated.',
      requires: ['pages/one/preamble'],
      evidence: evidence(documentMap),
    }]);
    await applyOkfRevision({
      baselineSkill: skill,
      role: 'okf-update',
      plan,
      documentMap,
      context: contextFor(),
      outDir,
      sourceText: revisionText(),
      sourceAlias: REVISION_ALIAS,
      sourceRoot: root,
      revisionPath: join(root, 'revision.md'),
      aliasPath: join(root, 'fixture.path-alias.json'),
    });
    assert.equal(
      readFileSync(join(outDir, 'okf/pages/one/b.md'), 'utf8'),
      readFileSync(join(skill, 'okf/pages/one/b.md'), 'utf8'),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('recomputeRequires honors operation.target and keeps the chain', () => {
  const concepts = [
    { id: 'pages/one/a', frontmatter: { 'x-requires': ['pages/one/preamble'] } },
    { id: 'pages/one/b', frontmatter: { 'x-requires': ['pages/one/a'] } },
    { id: 'pages/one/preamble', frontmatter: {} },
  ];
  const requires = recomputeRequires({
    concepts: concepts.slice(0, 2),
    operations: [{ op: 'update-concept', target: 'pages/one/a', requires: ['pages/one/b', 'pages/one/preamble'] }],
    known: concepts.map((concept) => concept.id),
  });
  assert.deepEqual(requires[0].frontmatter['x-requires'], ['pages/one/b', 'pages/one/preamble']);
  assert.deepEqual(requires[1].frontmatter['x-requires'], ['pages/one/a']);
});

test('applyOkfRevision fails on a missing evidence line', async () => {
  const root = mkdtempSync(join(tmpdir(), 'okf-update-'));
  try {
    const skill = join(root, 'skill');
    createSkill(skill);
    const documentMap = buildDocumentMap({ text: revisionText(), alias: REVISION_ALIAS });
    const plan = planFor([{
      op: 'update-concept',
      target: 'pages/one/a',
      body: '## A\n\nAlpha updated.',
      requires: ['pages/one/preamble'],
      evidence: { line: 999, line_sha256: '0'.repeat(64) },
    }]);
    await assert.rejects(() => applyOkfRevision({
      baselineSkill: skill,
      role: 'okf-update',
      plan,
      documentMap,
      context: contextFor(),
      outDir: join(root, 'staging'),
      sourceText: revisionText(),
      sourceAlias: REVISION_ALIAS,
      sourceRoot: root,
      revisionPath: join(root, 'revision.md'),
      aliasPath: join(root, 'fixture.path-alias.json'),
    }), (error) => error.code === 'REVISION_EVIDENCE_MISMATCH');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('add-source applies requires per concept instead of one shared list', async () => {
  const root = mkdtempSync(join(tmpdir(), 'okf-update-'));
  try {
    const skill = join(root, 'skill');
    createSkill(skill);
    const outDir = join(root, 'staging');
    const source = '## X\n\nX body.\n\n## Y\n\nY body.\n';
    const documentMap = buildDocumentMap({ text: source, alias: 'sources/two.md' });
    const plan = planFor([{
      op: 'add-source',
      source_alias: 'sources/two.md',
      concept_prefix: 'pages',
      requires_by_concept: {
        'pages/two/x': ['pages/one/preamble'],
        'pages/two/y': ['pages/two/x'],
      },
      evidence: { line: 1, line_sha256: documentMap.lineHashes[0] },
    }]);
    await applyOkfRevision({
      baselineSkill: skill,
      role: 'okf-update',
      plan,
      documentMap,
      context: contextFor(),
      outDir,
      sourceText: source,
      sourceAlias: 'sources/two.md',
      sourceRoot: root,
      revisionPath: join(root, 'revision.md'),
      aliasPath: join(root, 'fixture.path-alias.json'),
    });
    const bundle = await loadBundle(join(outDir, 'okf'));
    assert.deepEqual(bundle.byId.get('pages/two/x').frontmatter['x-requires'], ['pages/one/preamble']);
    assert.deepEqual(bundle.byId.get('pages/two/y').frontmatter['x-requires'], ['pages/two/x']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the minimal build path still writes source concepts', async () => {
  const root = mkdtempSync(join(tmpdir(), 'okf-build-'));
  try {
    const skill = join(root, 'skill');
    mkdirSync(join(skill, 'source'), { recursive: true });
    writeJson(join(skill, 'package.json'), { name: 'fixture-okf', version: '0.1.0', type: 'module' });
    writeJson(join(skill, 'source/concept-inventory.json'), { schema: 'okf-concept-inventory/v1', entries: [] });
    const source = '# Root\n\n## Section\n\nBody.\n';
    writeFileSync(join(skill, 'PRE-OKF-ORIGINAL.md'), source);
    writeJson(join(skill, 'source/pre-okf-original.json'), {
      schema: 'pre-okf-original/v1',
      source: 'sources/baseline.md',
      sha256: sha256(source),
      bytes: Buffer.byteLength(source, 'utf8'),
    });
    const documentMap = buildDocumentMap({ text: source, alias: 'sources/build.md' });
    const plan = planFor([{
      op: 'add-source',
      source_alias: 'sources/build.md',
      concept_prefix: 'pages',
      evidence: { line: 1, line_sha256: documentMap.lineHashes[0] },
    }]);
    await applyOkfRevision({
      baselineSkill: skill,
      role: 'okf-update',
      plan,
      documentMap,
      context: contextFor(),
      outDir: join(root, 'staging'),
      sourceText: source,
      sourceAlias: 'sources/build.md',
      sourceRoot: root,
      revisionPath: join(root, 'build.md'),
      aliasPath: join(root, 'fixture.path-alias.json'),
    });
    assert.ok(existsSync(join(root, 'staging/pages/build/section.md')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
