// PX-505 @verifies C001 C005 C007 C010
//
// The CLI is read-only by default, emits concise Markdown, keeps advisory
// findings non-blocking, and discovers any conventional conver workspace.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { runAssist } from '../../.claude/scripts/conver/assist.mjs';
import {
  cleanup,
  createWorkspace,
  digestFile,
  digestTree,
  writeJson,
} from './support/workspace.mjs';

const READ_ONLY_SUBCOMMANDS = [
  ['brief'],
  ['doctor'],
  ['next'],
  ['triage', '--error=lock timeout'],
  ['evidence', '--ticket', 'P0-1'],
  ['read-plan', '--ticket', 'P0-1'],
  ['test-matrix', '--ticket', 'P0-1'],
  ['impact', '--ticket', 'P0-1'],
  ['parallel'],
  ['review-brief'],
];

// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function createFixture() {
  const root = createWorkspace({
    tickets: [{
      title: 'A ticket',
      status: 'todo',
      nodeIds: ['N1'],
      default_files: ['src/a.js'],
      referenceSection: 'RFC.md section 1',
      contracts: [{
        id: 'C001',
        precondition: 'input exists',
        postcondition: 'output exists',
        invariant: 'output matches input',
      }],
    }],
    artifacts: {
      'RFC.md': '# RFC\n\nSection 1.\n',
      'RFC-GRAPH.json': {
        nodes: [{ id: 'N1', title: 'A node', file: 'src/a.js', line: 12 }],
        edges: [],
      },
      'SMOOTH-VERDICT.json': { verdictPass: true, artifactDigest: 'a'.repeat(64) },
      'WORKSPACIFY-IMPLEMENTATION-ORDER.json': { buildOrder: [], implementationOrder: [] },
      'specs/P0-1.md': '# P0-1\n',
    },
  });
  writeJson(root, 'ASSIST-ARTIFACT-LINKS.json', {
    links: [{
      from: 'RFC.md',
      to: 'RFC-GRAPH.json',
      expectedDigest: digestFile(join(root, 'RFC-GRAPH.json')),
      fix: 'graphify-rfc',
    }],
  });
  return root;
}

test('C001: every read-only subcommand leaves every file digest unchanged', () => {
  const root = createFixture();
  try {
    const before = digestTree(root);
    for (const argv of READ_ONLY_SUBCOMMANDS) {
      const result = runAssist([...argv, '--workspace', root]);
      assert.equal(result.exitCode, 0, `${argv[0]}: ${result.stderr}`);
    }
    assert.deepEqual(digestTree(root), before);
  } finally {
    cleanup(root);
  }
});

test('C001: a write subcommand without --write and --target is refused without writing', () => {
  const root = createFixture();
  try {
    const before = digestTree(root);
    const result = runAssist(['decide', '--workspace', root]);
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /--write|--target/);
    assert.deepEqual(digestTree(root), before);
  } finally {
    cleanup(root);
  }
});

test('C001: an explicit decision write appends only to its target', () => {
  const root = createFixture();
  try {
    const target = join(root, 'assist-decisions.jsonl');
    const result = runAssist(['decide', '--workspace', root, '--write', '--target', target, '--context', 'ctx', '--chosen', 'a', '--rationale', 'test']);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.ok(existsSync(target));
  } finally {
    cleanup(root);
  }
});

test('C005: the brief reports state, gates, cycles, next, and read list within the budget', () => {
  const root = createFixture();
  try {
    const result = runAssist(['brief', '--workspace', root]);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.match(result.stdout, /^# /m);
    assert.match(result.stdout, /State:/);
    assert.match(result.stdout, /Gate:/);
    assert.match(result.stdout, /Cycle:/);
    assert.match(result.stdout, /Next:/);
    assert.match(result.stdout, /Read:/);
    assert.ok(result.stdout.trim().split('\n').length <= 40);
    assert.equal(result.stdout.includes('{\n  "'), false);
  } finally {
    cleanup(root);
  }
});

test('C005: --json emits the same model in a parseable envelope', () => {
  const root = createFixture();
  try {
    const result = runAssist(['brief', '--workspace', root, '--json']);
    assert.equal(result.exitCode, 0, result.stderr);
    const parsed = JSON.parse(result.stdout);
    assert.equal(parsed.subcommand, 'brief');
    assert.ok(parsed.model);
  } finally {
    cleanup(root);
  }
});

test('C007: advisory findings exit zero and are labelled advisory', () => {
  const root = createFixture();
  try {
    const result = runAssist(['impact', '--workspace', root, '--ticket', 'P0-1']);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.match(result.stdout, /severity: advisory/);
    assert.equal(result.stdout.includes('severity: blocking'), false);
  } finally {
    cleanup(root);
  }
});

test('C010: arbitrary workspace names work and missing artifacts are not applicable', () => {
  const workspace = createWorkspace({
    tickets: [{ title: 'custom', status: 'todo', default_files: ['custom/file.js'] }],
  });
  try {
    writeJson(workspace, 'Tickets.json', {
      title: 'custom-package',
      phases: [{ id: 0, name: 'P0', tickets: [{ id: 1, phaseId: 0, title: 'custom', status: 'todo', default_files: ['custom/file.js'] }] }],
    });
    for (const argv of READ_ONLY_SUBCOMMANDS) {
      const result = runAssist([...argv, '--workspace', workspace]);
      assert.equal(result.exitCode, 0, `${argv[0]}: ${result.stderr}`);
      assert.equal(result.stdout.includes('pkg-0001'), false);
    }
    const brief = runAssist(['brief', '--workspace', workspace]);
    assert.match(brief.stdout, /not applicable/);
  } finally {
    cleanup(workspace);
  }
});

test('boundary: an unknown subcommand is a documented refusal without a stack trace', () => {
  const root = createFixture();
  try {
    const result = runAssist(['does-not-exist', '--workspace', root]);
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /unknown subcommand/i);
    assert.equal(result.stderr.includes('at '), false);
  } finally {
    cleanup(root);
  }
});

test('boundary: a malformed Tickets.json is an advisory finding, not a crash', () => {
  const root = createWorkspace({ artifacts: { 'Tickets.json': '{not json' } });
  try {
    const result = runAssist(['brief', '--workspace', root]);
    assert.equal(result.exitCode, 0);
    assert.match(result.stdout, /unreadable|advisory/i);
  } finally {
    cleanup(root);
  }
});

test('triage: a cycle is deterministic and an IO timeout is transient', () => {
  const root = createFixture();
  try {
    const deterministic = runAssist(['triage', '--workspace', root, '--error=PREREQUISITE_CYCLE']);
    assert.match(deterministic.stdout, /deterministic/);
    const transient = runAssist(['triage', '--workspace', root, '--error=lock timeout']);
    assert.match(transient.stdout, /transient/);
  } finally {
    cleanup(root);
  }
});

test('test-matrix: a ticket contract appears in the checklist', () => {
  const root = createFixture();
  try {
    const result = runAssist(['test-matrix', '--workspace', root, '--ticket', 'P0-1']);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.match(result.stdout, /C001/);
  } finally {
    cleanup(root);
  }
});

test('reference smoke: available workspaces are read-only', (t) => {
  const paths = (process.env.CONVER_REFERENCE_WORKSPACES ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (paths.length === 0) {
    t.skip('CONVER_REFERENCE_WORKSPACES is not set');
    return;
  }
  for (const workspace of paths) {
    const before = digestTree(workspace);
    for (const argv of [['brief'], ['doctor'], ['evidence']]) {
      const result = runAssist([...argv, '--workspace', workspace]);
      assert.ok([0, 2].includes(result.exitCode), `${workspace} ${argv[0]}: ${result.stderr}`);
    }
    assert.deepEqual(digestTree(workspace), before, `${workspace} was modified`);
  }
});
