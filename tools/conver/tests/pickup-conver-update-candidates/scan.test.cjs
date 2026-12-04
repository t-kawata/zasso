// [::TICKET::] PX-458 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-458 --for-spec --no-implementation-order`.
'use strict';

/**
 * Unit tests for the scoped git scan.
 *
 * Covers C002 (empty diff early exit), C003 (missing upstream fails closed),
 * tracked modifications, untracked additions, deletions, and scope isolation.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { REPO_ROOT, initRepoWithoutUpstream, initRepoWithUpstream } = require('./fixtures.cjs');
const { spawnSync } = require('node:child_process');

const CLI_PATH = path.join(REPO_ROOT, '.claude', 'scripts', 'pickup-conver-update-candidates', 'cli.js');

const scan = require(path.join(
  __dirname,
  '..',
  '..',
  '.claude',
  'scripts',
  'pickup-conver-update-candidates',
  'scan.js'
));

// [::TICKET::] PX-457 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-457 --for-spec --no-implementation-order`.
// [::TICKET::] PX-485 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-485 --for-spec --no-implementation-order`.
function claudeDirOf(workspace) {
  return path.join(workspace, '.claude');
}

test('C002 an empty diff with no untracked file returns skipped:no-changes', () => {
  const { workspace } = initRepoWithUpstream();
  const result = scan.scanClaudeDir({ workspace, claudeDir: claudeDirOf(workspace) });
  assert.deepEqual(result, { ok: true, status: 'skipped:no-changes' });
  assert.equal(fs.existsSync(path.join(workspace, 'CONVER-UPDATE-CANDIDATES.json')), false);
  assert.equal(fs.existsSync(path.join(workspace, 'CONVER-UPDATE-CANDIDATES.md')), false);
});

test('C003 a missing upstream branch fails closed and writes nothing', () => {
  const workspace = initRepoWithoutUpstream();
  const result = scan.scanClaudeDir({ workspace, claudeDir: claudeDirOf(workspace) });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'ERROR:upstream-not-configured');
  assert.equal(fs.existsSync(path.join(workspace, 'CONVER-UPDATE-CANDIDATES.json')), false);
});

test('a modified file under .claude is returned with its hunk header and diff', () => {
  const { workspace } = initRepoWithUpstream();
  fs.writeFileSync(path.join(workspace, '.claude', 'scripts', 'sample.js'), 'module.exports = 2;\n');
  const result = scan.scanClaudeDir({ workspace, claudeDir: claudeDirOf(workspace) });
  assert.equal(result.ok, true);
  assert.equal(result.status, 'changes');
  const entry = result.files.find((file) => file.file === '.claude/scripts/sample.js');
  assert.ok(entry);
  assert.equal(entry.changeType, 'modified');
  assert.ok(entry.hunkHeader.startsWith('@@'));
  assert.equal(entry.lineStart, 1);
  assert.ok(entry.diff.includes('+module.exports = 2;'));
});

test('an untracked file under .claude is returned as an added change', () => {
  const { workspace } = initRepoWithUpstream();
  fs.writeFileSync(path.join(workspace, '.claude', 'scripts', 'new.js'), 'module.exports = 1;\n');
  const result = scan.scanClaudeDir({ workspace, claudeDir: claudeDirOf(workspace) });
  assert.equal(result.ok, true);
  const entry = result.files.find((file) => file.file === '.claude/scripts/new.js');
  assert.ok(entry);
  assert.equal(entry.changeType, 'added');
  assert.ok(entry.diff.includes('+module.exports = 1;'));
});

test('a deletion under .claude is returned as a deleted change', () => {
  const { workspace } = initRepoWithUpstream();
  fs.unlinkSync(path.join(workspace, '.claude', 'scripts', 'sample.js'));
  const result = scan.scanClaudeDir({ workspace, claudeDir: claudeDirOf(workspace) });
  assert.equal(result.ok, true);
  const entry = result.files.find((file) => file.file === '.claude/scripts/sample.js');
  assert.ok(entry);
  assert.equal(entry.changeType, 'deleted');
});

test('a change outside .claude is never listed', () => {
  const { workspace } = initRepoWithUpstream();
  fs.writeFileSync(path.join(workspace, 'README.md'), '# changed outside\n');
  const result = scan.scanClaudeDir({ workspace, claudeDir: claudeDirOf(workspace) });
  assert.equal(result.ok, true);
  assert.equal(result.status, 'skipped:no-changes');
});

test('scan human output includes each file diff inside a collision-safe fence', () => {
  const { workspace } = initRepoWithUpstream();
  fs.writeFileSync(path.join(workspace, '.claude', 'scripts', 'sample.js'), 'const tick = "```";\n');
  const run = spawnSync(
    process.execPath,
    [CLI_PATH, 'scan', '--workspace', workspace, '--claude-dir', path.join(workspace, '.claude')],
    { cwd: workspace, encoding: 'utf8' }
  );
  assert.equal(run.status, 0);
  assert.ok(run.stdout.includes('````diff'));
  assert.ok(run.stdout.includes('+const tick = "```";'));
});

// A single-file diff above the Node default buffer must be read, not abort the scan.
// @verifies C001
test('C001: a tracked diff larger than 1 MiB is returned instead of aborting', () => {
  const { workspace } = initRepoWithUpstream();
  fs.writeFileSync(path.join(workspace, '.claude', 'scripts', 'sample.js'), 'x'.repeat(1200 * 1024) + '\n');

  const result = scan.scanClaudeDir({ workspace, claudeDir: claudeDirOf(workspace) });

  assert.equal(result.ok, true);
  assert.equal(result.status, 'changes');
  const entry = result.files.find((file) => file.file === '.claude/scripts/sample.js');
  assert.ok(entry);
  assert.ok(entry.diff.length > 1024 * 1024);
});

// A git failure on the per-file diff keeps the named error instead of escaping.
// @verifies C001
test('C001: a per-file git failure returns ERROR:git-failed', () => {
  const { workspace } = initRepoWithUpstream();
  const injectedGit = (args) => {
    if (args[0] === 'diff' && args[1] === '--stat') return ' 1 file changed\n';
    if (args[0] === 'ls-files') return '';
    if (args[0] === 'diff' && args[1] === '--name-status') return 'M\t.claude/scripts/sample.js\n';
    throw new Error('fatal: cannot read the per-file diff');
  };

  const result = scan.scanClaudeDir({ workspace, claudeDir: claudeDirOf(workspace), git: injectedGit });

  assert.equal(result.ok, false);
  assert.equal(result.code, 'ERROR:git-failed');
  assert.match(result.cause, /per-file diff/);
});

// The CLI path reads and renders a diff above 1 MiB, proving the buffer reaches it.
// @verifies C001
test('C001: the CLI scan renders a 1.2 MiB diff inside a collision-safe fence', () => {
  const { workspace } = initRepoWithUpstream();
  fs.writeFileSync(path.join(workspace, '.claude', 'scripts', 'sample.js'), 'y'.repeat(1200 * 1024) + '\n');

  const run = spawnSync(
    process.execPath,
    [CLI_PATH, 'scan', '--workspace', workspace, '--claude-dir', path.join(workspace, '.claude')],
    { cwd: workspace, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
  );

  assert.equal(run.status, 0);
  assert.match(run.stdout, /```+diff/);
  assert.ok(run.stdout.length > 1024 * 1024);
});
