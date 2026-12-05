// @verifies C001
// @verifies C002
// @verifies C005
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { applyOkfRevision } from '../../../.claude/scripts/amend-rfc-up/okf-revision/apply.mjs';
import { loadOkfBaseline } from '../../../.claude/scripts/amend-rfc-up/okf-revision/baseline.mjs';
import { buildDocumentMap } from '../../../.claude/scripts/amend-rfc-up/revision/document.mjs';
import { inferRevisionContext, validateRevisionContext } from '../../../.claude/scripts/amend-rfc-up/revision/context.mjs';
import { splitPreOkfOriginalV2, verifyPreOkfOriginalPair } from '../../../.claude/scripts/amend-rfc-up/revision/pre-okf-original.mjs';
import { sha256Text } from '../../../.claude/scripts/amend-rfc-up/revision/determinism.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(here, '../../..');
const okfSkillRoot = join(repositoryRoot, '.claude/skills/natenv-okf');

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function writeText(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function buildPlan({ documentMap, sourceAlias, heading, body }) {
  return {
    schema: 'revision-plan/v1',
    skill: 'natenv-okf',
    role: 'okf-reference',
    adapter: 'okf',
    revision: { sha256: documentMap.sha256 },
    operations: [
      {
        op: 'add-source',
        source_alias: sourceAlias,
        concept_prefix: 'pages',
        heading,
        body,
        evidence: { line: 5, line_sha256: documentMap.lineHashes[4] },
      },
    ],
    interpretations: [],
    coherence: {
      required: ['body', 'source', 'graph', 'index', 'log', 'freshness', 'trust', 'asset'],
      dispositions: {
        body: { op: 'add-source' },
        source: { op: 'add-source' },
        graph: { op: 'add-source' },
        index: { op: 'add-source' },
        log: { op: 'add-source' },
        freshness: { op: 'add-source' },
        trust: { unchanged: 'the reference article carries no trust-tier change' },
        asset: { unchanged: 'the reference article is not an execution asset' },
      },
    },
  };
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
async function applyRevision({ stage, baselineSkill, baselineVersion, heading, body }) {
  const { workspace, name } = stage;
  const sourceAlias = `sources/${name}.md`;
  const revisionPath = join(workspace, 'sources', `${name}.md`);
  const text = ['# Reference', '', `## ${heading}`, '', body, ''].join('\n');
  writeText(revisionPath, text);
  const documentMap = buildDocumentMap({ text, alias: sourceAlias });
  const plan = buildPlan({ documentMap, sourceAlias, heading, body });
  const baseline = loadOkfBaseline({ baselineSkill });
  const context = inferRevisionContext({
    skillName: 'natenv-okf',
    adapter: 'okf',
    documentMap,
    baseline: { ...baseline, version: baselineVersion },
    plan,
    ticket: { date: '2026-11-18' },
    env: {},
  });
  validateRevisionContext(context);
  const outDir = join(workspace, name);
  await applyOkfRevision({
    baselineSkill,
    role: context.role,
    plan,
    documentMap,
    context,
    outDir,
    sourceText: text,
    sourceAlias,
    sourceRoot: repositoryRoot,
    revisionPath,
    aliasPath: join(workspace, `${name}.path-alias.json`),
  });
  return { outDir, revisionPath, sourceAlias, text };
}

test('C001/C002: two OKF updates preserve the build original and every revision', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'okf-original-preservation-'));
  try {
    const originalText = readFileSync(join(okfSkillRoot, 'PRE-OKF-ORIGINAL.md'), 'utf8');
    // The installed baseline already carries the natenv/FiveOS revision, so the
    // expected sequence is the baseline's sections plus each update's revision.
    const baselineSections = splitPreOkfOriginalV2(originalText).sections;
    const baselineRoles = baselineSections.map((section) => section.role);

    const first = await applyRevision({
      stage: { workspace, name: 'R1' },
      baselineSkill: okfSkillRoot,
      baselineVersion: '0.1.0',
      heading: 'Session binding',
      body: 'Session tokens are bound to the tunnel endpoint for 24 hours.',
    });
    const firstSections = splitPreOkfOriginalV2(readFileSync(join(first.outDir, 'PRE-OKF-ORIGINAL.md'), 'utf8')).sections;
    assert.deepEqual(firstSections.map((section) => section.role), [...baselineRoles, 'revision']);
    assert.deepEqual(
      firstSections.slice(0, baselineSections.length).map((section) => section.sha256),
      baselineSections.map((section) => section.sha256),
      'the first update preserves every baseline section',
    );
    assert.equal(
      readFileSync(join(first.outDir, 'source/baseline/PRE-OKF-ORIGINAL.md'), 'utf8'),
      baselineSections[0].text,
      'the first update seeds source/baseline from the installed baseline payload',
    );

    const second = await applyRevision({
      stage: { workspace, name: 'R2' },
      baselineSkill: first.outDir,
      baselineVersion: '0.2.0',
      heading: 'Tunnel rotation',
      body: 'Tunnel keys rotate every 24 hours without dropping an active session.',
    });
    const secondSections = splitPreOkfOriginalV2(readFileSync(join(second.outDir, 'PRE-OKF-ORIGINAL.md'), 'utf8')).sections;
    assert.deepEqual(secondSections.map((section) => section.role), [...baselineRoles, 'revision', 'revision']);
    assert.deepEqual(
      secondSections.slice(0, baselineSections.length).map((section) => section.sha256),
      baselineSections.map((section) => section.sha256),
      'the build original survives the second update',
    );
    assert.equal(secondSections.at(-2).text, first.text.replace(/\r\n?/g, '\n'), 'R1 survives the second update');
    assert.equal(secondSections.at(-1).text, second.text.replace(/\r\n?/g, '\n'));
    assert.equal(
      readFileSync(join(second.outDir, 'source/baseline/PRE-OKF-ORIGINAL.md'), 'utf8'),
      baselineSections[0].text,
      'source/baseline is never overwritten',
    );
    assert.ok(existsSync(join(second.outDir, 'source/revisions', '2026-11-18')));

    const findings = verifyPreOkfOriginalPair({
      skillPath: second.outDir,
      sourceRoot: repositoryRoot,
      aliases: {
        'sources/pre-okf-original.md': join(second.outDir, 'source/baseline/PRE-OKF-ORIGINAL.md'),
        [first.sourceAlias]: first.revisionPath,
        [second.sourceAlias]: second.revisionPath,
      },
    });
    assert.deepEqual(findings, [], findings.join(', '));
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test('C005: the minimal OKF path writes the v2 pair and archive', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'okf-minimal-'));
  try {
    const baselineSkill = join(workspace, 'baseline');
    const originalText = '# Build input\n';
    writeText(join(baselineSkill, 'PRE-OKF-ORIGINAL.md'), originalText);
    writeText(join(baselineSkill, 'source/pre-okf-original.json'), `${JSON.stringify({
      schema: 'pre-okf-original/v1',
      source: 'sources/build.md',
      sha256: sha256Text(originalText),
      bytes: Buffer.byteLength(originalText, 'utf8'),
    }, null, 2)}\n`);
    writeText(join(baselineSkill, 'source/concept-inventory.json'), `${JSON.stringify({ schema: 'okf-concept-inventory/v1', entries: [] }, null, 2)}\n`);
    writeText(join(baselineSkill, 'source/coverage.json'), `${JSON.stringify({ counts: {} }, null, 2)}\n`);
    writeText(join(baselineSkill, 'source/okf-log.json'), `${JSON.stringify({ entries: [] }, null, 2)}\n`);
    writeText(join(baselineSkill, 'atoms.lock.json'), `${JSON.stringify({ concepts: [] }, null, 2)}\n`);
    writeText(join(baselineSkill, 'package.json'), `${JSON.stringify({ name: 'minimal-okf', version: '0.1.0' }, null, 2)}\n`);

    const revisionPath = join(workspace, 'sources', 'R1.md');
    const sourceAlias = 'sources/R1.md';
    const text = ['# Reference', '', '## Tunnel rotation', '', 'Tunnel keys rotate every 24 hours.', ''].join('\n');
    writeText(revisionPath, text);
    const documentMap = buildDocumentMap({ text, alias: sourceAlias });
    const plan = buildPlan({
      documentMap,
      sourceAlias,
      heading: 'Tunnel rotation',
      body: 'Tunnel keys rotate every 24 hours.',
    });
    const baseline = loadOkfBaseline({ baselineSkill });
    const context = inferRevisionContext({
      skillName: 'minimal-okf',
      adapter: 'okf',
      documentMap,
      baseline,
      plan,
      ticket: { date: '2026-11-18' },
      env: {},
    });
    validateRevisionContext(context);

    const outDir = join(workspace, 'staging');
    await applyOkfRevision({
      baselineSkill,
      role: context.role,
      plan,
      documentMap,
      context,
      outDir,
      sourceText: text,
      sourceAlias,
      sourceRoot: repositoryRoot,
      revisionPath,
      aliasPath: join(workspace, 'minimal.path-alias.json'),
    });

    assert.ok(existsSync(join(outDir, 'PRE-OKF-ORIGINAL.md')), 'the minimal path writes the root original');
    assert.equal(
      JSON.parse(readFileSync(join(outDir, 'source/pre-okf-original.json'), 'utf8')).schema,
      'pre-okf-original/v2',
    );
    assert.ok(existsSync(join(outDir, 'source/revisions', '2026-11-18')), 'the revision input is archived');
    assert.equal(
      readFileSync(join(outDir, 'source/baseline/PRE-OKF-ORIGINAL.md'), 'utf8'),
      originalText,
    );
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});
