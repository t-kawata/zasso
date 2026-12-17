'use strict';
// @verifies C001

/**
 * Changed-file paths from git resolve from their own base, and annotations from
 * another package's ticket do not belong to the local document.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SCRIPT = path.resolve(__dirname, '../../.claude/scripts/tickets/discover-changed-tickets.js');
const PACKAGE_PATH = 'crates/protocol/example';

// [::TICKET::] PX-525 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-525 --for-spec --no-implementation-order`.
function gitRun(repository, args, env = {}) {
  return spawnSync('git', ['-C', repository, ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.invalid',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.invalid',
      ...env,
    },
  });
}

// [::TICKET::] PX-525 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-525 --for-spec --no-implementation-order`.
function createFixture() {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'discover-paths-'));
  const homeDir = path.join(workspace, 'home');
  const repository = path.join(homeDir, 'repository');
  const packageDirectory = path.join(repository, PACKAGE_PATH);
  const sourceDirectory = path.join(packageDirectory, 'src');
  const rootTwinDirectory = path.join(repository, 'src');
  fs.mkdirSync(sourceDirectory, { recursive: true });
  fs.mkdirSync(rootTwinDirectory, { recursive: true });

  fs.writeFileSync(
    path.join(sourceDirectory, 'annotated.rs'),
    '// [::TICKET::] P0-1 changes. Details: the annotation is the provenance.\n',
  );
  fs.writeFileSync(path.join(sourceDirectory, 'stub.rs'), '// a target-stub file\n');
  fs.writeFileSync(
    path.join(sourceDirectory, 'foreign.rs'),
    '// [::TICKET::] PX-999 changes. Details: another package owns this ticket.\n',
  );
  fs.writeFileSync(
    path.join(rootTwinDirectory, 'annotated.rs'),
    '// [::TICKET::] PX-888 changes. Details: root twin must not win for explicit cwd files.\n',
  );
  fs.writeFileSync(
    path.join(packageDirectory, 'Tickets.json'),
    JSON.stringify({
      phases: [{
        id: 0,
        tickets: [
          { id: 1, phaseId: 0, title: 'Annotated', status: 'reviewed' },
          {
            id: 2,
            phaseId: 0,
            title: 'Target owner',
            status: 'reviewed',
            targetStubs: [{
              id: 'TS-1',
              file: '~/repository/' + PACKAGE_PATH + '/src/stub.rs',
              line: 1,
            }],
          },
        ],
      }],
    }, null, 2) + '\n',
  );

  const init = gitRun(repository, ['init', '--quiet']);
  assert.equal(init.status, 0, init.stderr);
  assert.equal(gitRun(repository, ['add', '--all']).status, 0);
  const commit = gitRun(repository, ['commit', '--quiet', '-m', 'fixture']);
  assert.equal(commit.status, 0, commit.stderr);

  fs.appendFileSync(path.join(sourceDirectory, 'annotated.rs'), '// modified after baseline\n');
  fs.appendFileSync(path.join(sourceDirectory, 'stub.rs'), '// modified after baseline\n');
  fs.appendFileSync(path.join(sourceDirectory, 'foreign.rs'), '// modified after baseline\n');

  return { workspace, homeDir, packageDirectory };
}

// [::TICKET::] PX-525 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-525 --for-spec --no-implementation-order`.
function runDiscover(fixture, extraArguments = []) {
  const run = spawnSync(
    process.execPath,
    [SCRIPT, '--tickets=Tickets.json', ...extraArguments],
    { cwd: fixture.packageDirectory, encoding: 'utf8', env: { ...process.env, HOME: fixture.homeDir } },
  );
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test('nested-package discovery resolves repository-root-relative paths and home-relative targets', () => {
  const fixture = createFixture();
  try {
    const result = runDiscover(fixture);
    assert.deepEqual(result.ticketKeys, ['P0-1', 'P0-2'], JSON.stringify(result));
    assert.equal(result.ticketKeys.includes('PX-999'), false);
    assert.deepEqual(result.byTicket['P0-1'].annotations, [PACKAGE_PATH + '/src/annotated.rs']);
    assert.deepEqual(result.byTicket['P0-2'].targets, [PACKAGE_PATH + '/src/stub.rs']);
  } finally {
    fs.rmSync(fixture.workspace, { recursive: true, force: true });
  }
});

test('explicit --files resolve from cwd even when a root twin exists', () => {
  const fixture = createFixture();
  try {
    const result = runDiscover(fixture, ['--files=src/annotated.rs']);
    assert.deepEqual(result.ticketKeys, ['P0-1'], JSON.stringify(result));
    assert.deepEqual(result.byTicket['P0-1'].annotations, ['src/annotated.rs']);
  } finally {
    fs.rmSync(fixture.workspace, { recursive: true, force: true });
  }
});
