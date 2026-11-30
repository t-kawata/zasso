// @verifies C001
// @verifies C002
// @verifies C003
// @verifies C004
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { applyLawRevision } from '../../../.claude/scripts/amend-rfc-up/law-revision/apply.mjs';
import { buildDocumentMap } from '../../../.claude/scripts/amend-rfc-up/revision/document.mjs';
import { inferRevisionContext, validateRevisionContext } from '../../../.claude/scripts/amend-rfc-up/revision/context.mjs';
import { splitPreOkfOriginalV2, verifyPreOkfOriginalPair } from '../../../.claude/scripts/amend-rfc-up/revision/pre-okf-original.mjs';
import { sha256Text } from '../../../.claude/scripts/amend-rfc-up/revision/determinism.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(here, '../../..');
const lawSkillRoot = join(repositoryRoot, '.claude/skills/rust-interface-law');
const baselineAliasPath = join(repositoryRoot, '.claude/skills/rust-interface-law.path-alias.json');

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function writeText(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function buildPlan({ documentMap, targetRule, newRuleId, statement, addStatement }) {
  return {
    schema: 'revision-plan/v1',
    skill: 'rust-interface-law',
    role: 'law-revision',
    adapter: 'law',
    revision: { sha256: documentMap.sha256 },
    operations: [
      {
        op: 'update-rule',
        target: targetRule,
        statement,
        class: 'normative',
        weakening: false,
        evidence: { line: 3, line_sha256: documentMap.lineHashes[2] },
      },
      {
        op: 'add-rule',
        id: newRuleId,
        class: 'C',
        parent: 'REST',
        applicability: 'rest',
        statement: addStatement,
        id_rationale: 'The added obligation is independently testable and does not restate the update.',
        evidence: { line: 5, line_sha256: documentMap.lineHashes[4] },
      },
    ],
    interpretations: [],
    coherence: {
      required: ['body', 'source', 'registry', 'api', 'profile', 'conformance', 'policy', 'contract', 'test', 'template', 'index', 'asset'],
      dispositions: {
        body: { op: 'update-rule' },
        source: { op: 'update-rule' },
        registry: { op: 'add-rule' },
        index: { op: 'add-rule' },
        api: { unchanged: 'the revision changes REST behavior, not the operation API shape' },
        profile: { unchanged: 'no profile change' },
        conformance: { unchanged: 'the conformance driver already covers the added rule through the rule table' },
        policy: { unchanged: 'no implementation-policy change' },
        contract: { unchanged: 'no implementation contract change' },
        test: { unchanged: 'no generated test obligation change beyond the rule count' },
        template: { unchanged: 'no scaffold template change' },
        asset: { unchanged: 'no execution asset change' },
      },
    },
  };
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
async function applyRevision({ stage, baselineSkill, text, baselineVersion, paths }) {
  const { workspace, name } = stage;
  const { revisionPath, aliasPath } = paths;
  writeText(revisionPath, text);
  const documentAlias = `sources/${name}.md`;
  const documentMap = buildDocumentMap({ text, alias: documentAlias });
  const plan = buildPlan({
    documentMap,
    targetRule: name === 'R1' ? 'REST-08' : 'REST-09',
    newRuleId: name === 'R1' ? 'REST-22' : 'REST-23',
    statement: `REST-${name === 'R1' ? '08' : '09'} MUST accept the ${name} idempotency key and pass it in WireContext for 24 hours.`,
    addStatement: `REST-${name === 'R1' ? '22' : '23'} MUST reject a replayed ${name} key with 409 and no operation execution.`,
  });
  const context = inferRevisionContext({
    skillName: 'rust-interface-law',
    adapter: 'law',
    documentMap,
    baseline: { version: baselineVersion },
    plan,
    ticket: { date: '2026-11-18' },
    env: {},
  });
  validateRevisionContext(context);
  const outDir = join(workspace, name);
  await applyLawRevision({
    baselineSkill,
    plan,
    documentMap,
    context,
    outDir,
    documentText: text,
    documentAlias,
    sourceRoot: repositoryRoot,
    revisionPath,
    aliasPath,
    baselineAliasPath,
  });
  return { outDir, documentMap, documentAlias };
}

test('C001/C002/C003/C004: two law updates preserve the build original and every revision', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'law-original-preservation-'));
  try {
    const originalPath = join(lawSkillRoot, 'source/baseline/PRE-OKF-ORIGINAL.md');
    const originalText = readFileSync(originalPath, 'utf8');
    const originalHash = sha256Text(originalText);

    const first = await applyRevision({
      stage: { workspace, name: 'R1' },
      baselineSkill: lawSkillRoot,
      baselineVersion: '0.3.2',
      paths: {
        revisionPath: join(workspace, 'sources', 'R1.md'),
        aliasPath: join(workspace, 'R1', 'rust-interface-law.path-alias.json'),
      },
      text: [
        '# Revision 1',
        '',
        'Mutating requests accept an Idempotency-Key and pass it in WireContext with a 24 hour replay window.',
        '',
        'Replayed idempotency keys are rejected with 409 without executing the operation.',
        '',
      ].join('\n'),
    });

    const firstRoot = readFileSync(join(first.outDir, 'PRE-OKF-ORIGINAL.md'), 'utf8');
    const firstSections = splitPreOkfOriginalV2(firstRoot).sections;
    assert.deepEqual(firstSections.map((section) => section.role), ['baseline', 'revision', 'revision']);
    assert.equal(firstSections[0].sha256, originalHash);
    assert.equal(firstSections[1].alias, 'update/UPDATE001.md', 'the legacy v1 revision is migrated, not lost');
    assert.equal(firstSections[2].text, readFileSync(join(workspace, 'sources', 'R1.md'), 'utf8').replace(/\r\n?/g, '\n'));
    assert.equal(
      readFileSync(join(first.outDir, 'source/baseline/PRE-OKF-ORIGINAL.md'), 'utf8'),
      originalText,
      'the first update seeds source/baseline from the installed original',
    );

    const second = await applyRevision({
      stage: { workspace, name: 'R2' },
      baselineSkill: first.outDir,
      baselineVersion: '0.4.0',
      paths: {
        revisionPath: join(workspace, 'sources', 'R2.md'),
        aliasPath: join(workspace, 'R2', 'rust-interface-law.path-alias.json'),
      },
      text: [
        '# Revision 2',
        '',
        'Mutating requests accept a second Idempotency-Key and pass it in WireContext with a 24 hour replay window.',
        '',
        'Replayed second idempotency keys are rejected with 409 without executing the operation.',
        '',
      ].join('\n'),
    });

    const secondRoot = readFileSync(join(second.outDir, 'PRE-OKF-ORIGINAL.md'), 'utf8');
    const secondSections = splitPreOkfOriginalV2(secondRoot).sections;
    assert.deepEqual(secondSections.map((section) => section.role), ['baseline', 'revision', 'revision', 'revision']);
    assert.equal(secondSections[0].sha256, originalHash, 'the build original survives the second update');
    assert.equal(secondSections[1].alias, 'update/UPDATE001.md', 'the legacy revision survives the second update');
    assert.equal(
      secondSections[2].text,
      readFileSync(join(workspace, 'sources', 'R1.md'), 'utf8').replace(/\r\n?/g, '\n'),
      'R1 survives the second update',
    );
    assert.equal(
      secondSections[3].text,
      readFileSync(join(workspace, 'sources', 'R2.md'), 'utf8').replace(/\r\n?/g, '\n'),
    );
    assert.equal(
      readFileSync(join(second.outDir, 'source/baseline/PRE-OKF-ORIGINAL.md'), 'utf8'),
      originalText,
      'source/baseline is never overwritten',
    );
    assert.ok(existsSync(join(second.outDir, 'source/revisions', '2026-11-18')), 'revision archive exists');
    assert.ok(
      readFileSync(join(second.outDir, 'source/revisions', '2026-11-18', `${sha256Text(readFileSync(join(workspace, 'sources', 'R1.md'), 'utf8').replace(/\r\n?/g, '\n')).slice(0, 8)}-R1.md`), 'utf8').length > 0,
      'R1 is archived',
    );

    const findings = verifyPreOkfOriginalPair({
      skillPath: second.outDir,
      sourceRoot: repositoryRoot,
      aliases: {
        'sources/EXPERT-REVIEW-PACKAGE.md': join(repositoryRoot, 'docs/archive/IMPLEMENTATION-SPEC/EXPERT-REVIEW-PACKAGE.md'),
        'update/UPDATE001.md': join(repositoryRoot, 'target/law/inputs/UPDATE001.md'),
        'sources/R1.md': join(workspace, 'sources', 'R1.md'),
        'sources/R2.md': join(workspace, 'sources', 'R2.md'),
      },
    });
    assert.deepEqual(findings, [], findings.join(', '));
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});
