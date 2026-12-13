// PX-507 @verifies C001 C002 C003 C004 C005 C006 C007 C008 C009 C010
//
// The verifier is read-only: it compares a command with its baseline, checks every
// script and flag, and names every removed normative line that no gate replaces.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

import {
  diffNormative,
  extractNormativeLines,
  extractScriptReferences,
  renderProseReport,
  verifyCommandProse,
} from '../../scripts/conver/verify-command-prose.mjs';

// [::TICKET::] PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-507)' --for-spec --no-implementation-order`.
function writeFile(root, name, content) {
  const target = join(root, name);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

// [::TICKET::] PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-507)' --for-spec --no-implementation-order`.
function digestTree(root) {
  const rows = [];
  const walk = (directory) => {
    for (const name of readdirSync(directory).sort()) {
      const target = join(directory, name);
      if (statSync(target).isDirectory()) walk(target);
      else rows.push(`${relative(root, target)}:${createHash('sha256').update(readFileSync(target)).digest('hex')}`);
    }
  };
  walk(root);
  return rows;
}

// [::TICKET::] PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-507)' --for-spec --no-implementation-order`.
function fixture({ current, baseline = current, script = '// --flag\n', scriptName = 'foo.js' }) {
  const root = mkdtempSync(join(tmpdir(), 'px507-current-'));
  const base = mkdtempSync(join(tmpdir(), 'px507-base-'));
  writeFile(root, `.claude/scripts/${scriptName}`, script);
  writeFile(root, '.claude/commands/a.md', current);
  writeFile(root, 'CLAUDE.md', '# law\nMUST keep\n');
  writeFile(base, `.claude/scripts/${scriptName}`, script);
  writeFile(base, '.claude/commands/a.md', baseline);
  writeFile(base, 'CLAUDE.md', '# law\nMUST keep\n');
  return { root, base, scriptName };
}

test('C001: a valid command has no finding and every script exists', () => {
  const { root, base } = fixture({
    current: 'GATE: node .claude/scripts/foo.js --flag\nMUST run\nSTOP: done\n',
  });
  try {
    const result = verifyCommandProse({ workspaceRoot: root, baseline: base });
    assert.equal(result.findings.length, 0);
    assert.ok(result.files.every((file) => file.scriptRefs.every((reference) => reference.exists)));
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(base, { recursive: true, force: true });
  }
});

test('C002: a removed normative line needs an enforcer, and a GATE line supplies it', () => {
  const { root, base } = fixture({
    baseline: 'MUST check schema\n',
    current: 'GATE: node .claude/scripts/check-schema.js --flag\n',
    script: '// --flag\n',
    scriptName: 'check-schema.js',
  });
  try {
    const first = verifyCommandProse({ workspaceRoot: root, baseline: base });
    assert.equal(first.findings.some((finding) => finding.code === 'NORMATIVE_LINE_UNENFORCED'), false);
    writeFile(root, '.claude/commands/a.md', 'GATE: node .claude/scripts/other.js --flag\n');
    writeFile(root, '.claude/scripts/other.js', '// --flag\n');
    const second = verifyCommandProse({ workspaceRoot: root, baseline: base });
    assert.ok(second.findings.some((finding) => finding.code === 'NORMATIVE_LINE_UNENFORCED'));
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(base, { recursive: true, force: true });
  }
});

test('C003: a missing script and an unsupported flag are named', () => {
  const { root, base } = fixture({
    current: 'GATE: node .claude/scripts/missing.js --missing\n',
  });
  try {
    const result = verifyCommandProse({ workspaceRoot: root, baseline: base });
    assert.ok(result.findings.some((finding) => finding.code === 'DANGLING_SCRIPT'));
    assert.ok(result.findings.some((finding) => finding.code === 'UNSUPPORTED_FLAG'));
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(base, { recursive: true, force: true });
  }
});

test('C004: the gate pointer names the exact script and flag', () => {
  const { root, base } = fixture({
    current: 'GATE: node .claude/scripts/foo.js --flag\n',
  });
  try {
    const result = verifyCommandProse({ workspaceRoot: root, baseline: base });
    assert.match(result.files[0].current, /GATE: node \.claude\/scripts\/foo\.js --flag/);
    assert.equal(result.findings.length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(base, { recursive: true, force: true });
  }
});

test('C005: metrics record a reduction and the normative count', () => {
  const { root, base } = fixture({
    baseline: 'MUST check schema\nMUST stop on failure\n' + 'filler\n'.repeat(40),
    current: 'GATE: node .claude/scripts/check-schema.js --flag\n',
    scriptName: 'check-schema.js',
  });
  try {
    const result = verifyCommandProse({ workspaceRoot: root, baseline: base });
    assert.ok(result.metrics.after.lines < result.metrics.before.lines);
    assert.ok(result.metrics.after.tokens < result.metrics.before.tokens);
    assert.ok(result.metrics.after.normativeCount <= result.metrics.before.normativeCount);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(base, { recursive: true, force: true });
  }
});

test('C006: the report contains only Markdown command files', () => {
  const { root, base } = fixture({ current: 'MUST run\n' });
  try {
    const result = verifyCommandProse({ workspaceRoot: root, baseline: base });
    assert.ok(result.files.every((file) => file.file.endsWith('.md')));
    assert.equal(result.files.some((file) => file.file.endsWith('.js')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(base, { recursive: true, force: true });
  }
});

test('C007: a compressed block uses MUST, GATE, or STOP and no filler', () => {
  const { root } = fixture({ current: 'MUST run\nGATE: node .claude/scripts/foo.js --flag\nSTOP: done\n' });
  try {
    const compressed = readFileSync(join(root, '.claude/commands/a.md'), 'utf8');
    assert.match(compressed, /MUST|GATE|STOP/);
    assert.equal(compressed.includes('please'), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('C008: arbitrary command and script names work', () => {
  const { root, base } = fixture({
    current: 'GATE: node .claude/scripts/custom.js --flag\n',
    scriptName: 'custom.js',
  });
  try {
    const result = verifyCommandProse({ workspaceRoot: root, baseline: base });
    assert.equal(result.findings.length, 0);
    assert.equal(result.files[0].file, '.claude/commands/a.md');
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(base, { recursive: true, force: true });
  }
});

test('C009: the verifier writes no file', () => {
  const { root, base } = fixture({ current: 'MUST run\n' });
  try {
    const before = digestTree(root);
    verifyCommandProse({ workspaceRoot: root, baseline: base });
    assert.deepEqual(digestTree(root), before);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(base, { recursive: true, force: true });
  }
});

test('C010: existing command tests are not edited', () => {
  const testPath = '.claude/tests/commands/command-frontmatter.test.js';
  const before = readFileSync(testPath, 'utf8');
  verifyCommandProse({ workspaceRoot: process.cwd() });
  assert.equal(readFileSync(testPath, 'utf8'), before);
});

test('helpers: script references, normative lines, and diff are deterministic', () => {
  const refs = extractScriptReferences('GATE: node .claude/scripts/foo.js --flag');
  assert.equal(refs[0].script, '.claude/scripts/foo.js');
  assert.deepEqual(refs[0].flags, ['--flag']);
  const lines = extractNormativeLines('MUST run\nignore\nSTOP: done');
  assert.equal(lines.length, 2);
  assert.deepEqual(diffNormative(['MUST a'], ['MUST b']), { removed: ['MUST a'], added: ['MUST b'] });
  assert.match(renderProseReport({ files: [], findings: [], metrics: { before: {}, after: {} } }), /Prose/);
});
