'use strict';
// @verifies C002

/**
 * The reverify annotation gate resolves both sides of its comparison from the
 * base each path was written against: git paths from the repository root,
 * ticket targets from home-relative or package-relative records.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { findAnnotationGaps } = require('../../.claude/scripts/tickets/reverify-ticket.js');

const PACKAGE_PATH = 'crates/protocol/example';

// [::TICKET::] PX-525 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-525 --for-spec --no-implementation-order`.
function homeRelative(homeDir, absolutePath) {
  return '~/' + path.relative(homeDir, absolutePath).split(path.sep).join('/');
}

// [::TICKET::] PX-525 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-525 --for-spec --no-implementation-order`.
function createFixture() {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'reverify-paths-'));
  const homeDir = path.join(workspace, 'home');
  const repository = path.join(homeDir, 'repository');
  const packageDirectory = path.join(repository, PACKAGE_PATH);
  const sourceDirectory = path.join(packageDirectory, 'src');
  fs.mkdirSync(sourceDirectory, { recursive: true });
  const init = spawnSync('git', ['init', '--quiet'], { cwd: repository, encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr);
  const sourceFile = path.join(sourceDirectory, 'unannotated.rs');
  fs.writeFileSync(sourceFile, '// this source carries no ticket provenance\n');
  return { workspace, homeDir, packageDirectory, sourceFile };
}

test('flags a repository-relative changed file matched by a package-relative target', () => {
  const fixture = createFixture();
  try {
    const findings = findAnnotationGaps('P0-2', { default_files: ['src/unannotated.rs'] }, {
      changedFiles: [PACKAGE_PATH + '/src/unannotated.rs'],
      cwd: fixture.packageDirectory,
      ticketsPath: 'Tickets.json',
    });
    assert.equal(findings.length, 1, JSON.stringify(findings));
    assert.equal(findings[0].code, 'ANNOTATION_MISSING');
  } finally {
    fs.rmSync(fixture.workspace, { recursive: true, force: true });
  }
});

test('flags a repository-relative changed file matched by a home-relative target', () => {
  const fixture = createFixture();
  const previousHome = process.env.HOME;
  process.env.HOME = fixture.homeDir;
  try {
    const findings = findAnnotationGaps('P0-2', {
      targetStubs: [{ id: 'TS-1', file: homeRelative(fixture.homeDir, fixture.sourceFile), line: 1 }],
    }, {
      changedFiles: [PACKAGE_PATH + '/src/unannotated.rs'],
      cwd: fixture.packageDirectory,
      ticketsPath: 'Tickets.json',
    });
    assert.equal(findings.length, 1, JSON.stringify(findings));
    assert.equal(findings[0].code, 'ANNOTATION_MISSING');
  } finally {
    if (previousHome === undefined) delete process.env.HOME;
    else process.env.HOME = previousHome;
    fs.rmSync(fixture.workspace, { recursive: true, force: true });
  }
});

test('accepts a changed file that carries the ticket annotation and skips non-source files', () => {
  const fixture = createFixture();
  try {
    fs.appendFileSync(
      fixture.sourceFile,
      '// [::TICKET::] P0-2 changes. Details: the annotation is the provenance.\n',
    );
    assert.deepEqual(
      findAnnotationGaps('P0-2', { default_files: ['src/unannotated.rs'] }, {
        changedFiles: [PACKAGE_PATH + '/src/unannotated.rs'],
        cwd: fixture.packageDirectory,
        ticketsPath: 'Tickets.json',
      }),
      [],
    );
    assert.deepEqual(
      findAnnotationGaps('P0-2', { default_files: ['README.md'] }, {
        changedFiles: [PACKAGE_PATH + '/README.md'],
        cwd: fixture.packageDirectory,
        ticketsPath: 'Tickets.json',
      }),
      [],
    );
  } finally {
    fs.rmSync(fixture.workspace, { recursive: true, force: true });
  }
});
