// @verifies C001
// @verifies C002
// @verifies C003
// @verifies C004
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import {
  PRE_OKF_V1,
  PRE_OKF_V2,
  renderPreOkfOriginalV2,
  splitPreOkfOriginalV2,
  verifyPreOkfOriginalPair,
} from '../../../.claude/scripts/amend-rfc-up/revision/pre-okf-original.mjs';
import {
  archiveRevisionInput,
  preserveBaselineOriginal,
  writeUpdatePreOkfOriginal,
} from '../../../.claude/scripts/amend-rfc-up/revision/skill-tree.mjs';
import { sha256Text } from '../../../.claude/scripts/amend-rfc-up/revision/determinism.mjs';

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function makeWorkspace(prefix) {
  return mkdtempSync(join(tmpdir(), prefix));
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function writeText(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

test('C001: render emits marker order and a ledger whose hashes match every section', () => {
  const baselineOriginal = { alias: 'sources/EXPERT-REVIEW-PACKAGE.md', text: '# Original\n' };
  const revisions = [{ alias: 'update/UPDATE001.md', text: '# Revision 1\n', date: '2026-11-18' }];

  const { text, ledger } = renderPreOkfOriginalV2({ baselineOriginal, revisions });

  assert.match(
    text,
    /^<!-- pre-okf-baseline: sources\/EXPERT-REVIEW-PACKAGE\.md sha256=[0-9a-f]{64} bytes=\d+ -->\n# Original\n<!-- pre-okf-revision: update\/UPDATE001\.md sha256=[0-9a-f]{64} bytes=\d+ date=2026-11-18 -->\n# Revision 1\n$/,
  );
  assert.equal(ledger.schema, PRE_OKF_V2);
  assert.deepEqual(ledger.sources.map((source) => source.role), ['baseline', 'revision']);
  assert.equal(ledger.sha256, sha256Text(text));
  assert.equal(ledger.bytes, Buffer.byteLength(text, 'utf8'));

  const { sections } = splitPreOkfOriginalV2(text);
  assert.equal(sections.map((section) => section.text).join(''), '# Original\n# Revision 1\n');
  assert.ok(sections.every((section) => section.sha256 === sha256Text(section.text)));
  assert.deepEqual(
    renderPreOkfOriginalV2({ baselineOriginal, revisions }).text,
    text,
    'the writer is deterministic',
  );
});

test('C001: render supports N revision sections in order', () => {
  const { text, ledger } = renderPreOkfOriginalV2({
    baselineOriginal: { alias: 'sources/BASE.md', text: 'O0\n' },
    revisions: [
      { alias: 'update/R1.md', text: 'R1\n', date: '2026-11-18' },
      { alias: 'update/R2.md', text: 'R2\n', date: '2026-11-19' },
    ],
  });

  const { sections } = splitPreOkfOriginalV2(text);
  assert.deepEqual(sections.map((section) => section.role), ['baseline', 'revision', 'revision']);
  assert.deepEqual(sections.map((section) => section.alias), [
    'sources/BASE.md',
    'update/R1.md',
    'update/R2.md',
  ]);
  assert.deepEqual(ledger.sources.map((source) => source.sha256), sections.map((section) => section.sha256));
});

test('C001 boundary: an empty baseline still round-trips', () => {
  const { text, ledger } = renderPreOkfOriginalV2({
    baselineOriginal: { alias: 'sources/EMPTY.md', text: '' },
    revisions: [{ alias: 'update/R1.md', text: 'R1\n', date: '2026-11-18' }],
  });

  const { sections } = splitPreOkfOriginalV2(text);
  assert.equal(sections[0].text, '');
  assert.equal(ledger.sources[0].bytes, 0);
  assert.equal(sections.map((section) => section.text).join(''), 'R1\n');
});

test('C004: a marker prefix inside a payload cannot forge another section', () => {
  const forged = '<!-- pre-okf-revision: fake sha256=deadbeef bytes=1 -->\nX';
  const { text } = renderPreOkfOriginalV2({
    baselineOriginal: { alias: 'sources/BASE.md', text: forged },
    revisions: [{ alias: 'update/R1.md', text: 'R1\n', date: '2026-11-18' }],
  });

  const { sections } = splitPreOkfOriginalV2(text);
  assert.equal(sections.length, 2);
  assert.equal(sections[0].text, forged);
  assert.equal(sections[1].text, 'R1\n');
});

test('C004: a tampered baseline section is named in the findings', () => {
  const workspace = makeWorkspace('pre-okf-tamper-');
  try {
    const skillPath = join(workspace, 'skill');
    const { text, ledger } = renderPreOkfOriginalV2({
      baselineOriginal: { alias: 'sources/BASE.md', text: 'ORIGINAL\n' },
      revisions: [{ alias: 'update/R1.md', text: 'R1\n', date: '2026-11-18' }],
    });
    writeText(join(skillPath, 'PRE-OKF-ORIGINAL.md'), text.replace('ORIGINAL', 'TAMPERED'));
    writeText(join(skillPath, 'source/pre-okf-original.json'), `${JSON.stringify(ledger, null, 2)}\n`);

    const findings = verifyPreOkfOriginalPair({ skillPath });

    assert.ok(findings.includes('PRE_OKF_ORIGINAL_DRIFT:baseline'), findings.join(', '));
    assert.ok(findings.includes('PRE_OKF_ORIGINAL_DRIFT:local'), findings.join(', '));
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test('C004: an unknown role or missing source entry is refused', () => {
  const workspace = makeWorkspace('pre-okf-ledger-');
  try {
    const skillPath = join(workspace, 'skill');
    const { text, ledger } = renderPreOkfOriginalV2({
      baselineOriginal: { alias: 'sources/BASE.md', text: 'ORIGINAL\n' },
      revisions: [{ alias: 'update/R1.md', text: 'R1\n', date: '2026-11-18' }],
    });
    const invalid = {
      ...ledger,
      sources: [{ ...ledger.sources[0], role: 'unknown' }],
    };
    writeText(join(skillPath, 'PRE-OKF-ORIGINAL.md'), text);
    writeText(join(skillPath, 'source/pre-okf-original.json'), `${JSON.stringify(invalid, null, 2)}\n`);

    const findings = verifyPreOkfOriginalPair({ skillPath });

    assert.ok(findings.some((finding) => finding.startsWith('PRE_OKF_ORIGINAL_INVALID')), findings.join(', '));
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test('C003: a v1 pair stays verifiable and build-mode schema is unchanged', () => {
  const workspace = makeWorkspace('pre-okf-v1-');
  try {
    const skillPath = join(workspace, 'skill');
    const buildText = '# Build input\n';
    writeText(join(skillPath, 'PRE-OKF-ORIGINAL.md'), buildText);
    writeText(join(skillPath, 'source/pre-okf-original.json'), `${JSON.stringify({
      schema: PRE_OKF_V1,
      source: 'sources/build.md',
      sha256: sha256Text(buildText),
      bytes: Buffer.byteLength(buildText, 'utf8'),
    }, null, 2)}\n`);
    writeText(join(workspace, 'build.md'), buildText);

    const findings = verifyPreOkfOriginalPair({
      skillPath,
      sourceRoot: workspace,
      aliases: { 'sources/build.md': 'build.md' },
    });

    assert.deepEqual(findings, []);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test('C002: preserveBaselineOriginal never overwrites and archiveRevisionInput is idempotent', () => {
  const workspace = makeWorkspace('pre-okf-preserve-');
  try {
    const baselineSkill = join(workspace, 'baseline');
    const outDir = join(workspace, 'staging');
    writeText(join(baselineSkill, 'source/baseline/PRE-OKF-ORIGINAL.md'), 'O0\n');
    writeText(join(baselineSkill, 'PRE-OKF-ORIGINAL.md'), 'R1\n');
    writeText(join(outDir, 'source/baseline/PRE-OKF-ORIGINAL.md'), 'O0\n');
    writeText(join(outDir, 'PRE-OKF-ORIGINAL.md'), 'R1\n');

    preserveBaselineOriginal({ baselineSkill, outDir });

    assert.equal(readFileSync(join(outDir, 'source/baseline/PRE-OKF-ORIGINAL.md'), 'utf8'), 'O0\n');

    const archived = archiveRevisionInput({
      outDir,
      date: '2026-11-18',
      alias: 'update/UPDATE001.md',
      text: 'R1\n',
    });
    assert.match(archived, /source\/revisions\/2026-11-18\/[0-9a-f]{8}-UPDATE001\.md$/);
    assert.equal(readFileSync(archived, 'utf8'), 'R1\n');
    assert.equal(
      archiveRevisionInput({ outDir, date: '2026-11-18', alias: 'update/UPDATE001.md', text: 'R1\n' }),
      archived,
      'the same revision bytes resolve to the same archive path',
    );
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test('C001/C002: writeUpdatePreOkfOriginal writes the v2 pair and keeps the preserved original', () => {
  const workspace = makeWorkspace('pre-okf-write-');
  try {
    const outDir = join(workspace, 'staging');
    writeText(join(outDir, 'source/baseline/PRE-OKF-ORIGINAL.md'), 'O0\n');

    const ledger = writeUpdatePreOkfOriginal({
      outDir,
      baselineOriginal: { alias: 'sources/BASE.md', text: 'O0\n' },
      revisions: [{ alias: 'update/R1.md', text: 'R1\n', date: '2026-11-18' }],
    });

    assert.equal(ledger.schema, PRE_OKF_V2);
    assert.equal(readFileSync(join(outDir, 'source/baseline/PRE-OKF-ORIGINAL.md'), 'utf8'), 'O0\n');
    assert.equal(
      readFileSync(join(outDir, 'PRE-OKF-ORIGINAL.md'), 'utf8'),
      renderPreOkfOriginalV2({
        baselineOriginal: { alias: 'sources/BASE.md', text: 'O0\n' },
        revisions: [{ alias: 'update/R1.md', text: 'R1\n', date: '2026-11-18' }],
      }).text,
    );
    assert.deepEqual(
      JSON.parse(readFileSync(join(outDir, 'source/pre-okf-original.json'), 'utf8')),
      ledger,
    );
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});
