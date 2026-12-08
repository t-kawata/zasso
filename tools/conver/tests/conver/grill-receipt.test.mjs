// PX-489 @verifies C001 @verifies C002 @verifies C003 @verifies C011 @verifies C012
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { analyzeWorkspace, run } from '../../.claude/scripts/conver/draw-progress-gif.js';
import { buildFrames, STAGE_ORDER } from '../../.claude/scripts/conver/progress-gif/loop.js';
import { writeWorkspace } from './fixtures.mjs';

const GRILL = STAGE_ORDER.indexOf('grill');
const REFERENCE_TIME = '2026-12-01T07:01:22.403Z';

/** A reference snapshot whose package stages are the supplied vector. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function referenceSnapshot(stages) {
  return {
    schema: 'conver-progress-snapshot-v1',
    generatedAt: REFERENCE_TIME,
    timelineHealth: { mode: 'history' },
    packages: [{
      id: 'pkg-1',
      path: 'pkg-1',
      stages,
      obligations: { total: 1, covered: 0, reviewed: 0 },
      tickets: { total: 0, reviewed: 0, remanded: 0 },
    }],
  };
}

/** Every stage at zero, optionally omitting one stage key. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function zeroStages(omit = null) {
  return Object.fromEntries(STAGE_ORDER.filter((stage) => stage !== omit).map((stage) => [stage, 0]));
}

/** Write the reference snapshot beside the workspace and return its path. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function writeReference(root, stages) {
  const file = path.join(root, 'reference.json');
  fs.writeFileSync(file, JSON.stringify(referenceSnapshot(stages)));
  return file;
}

/** A resolved grill design tree with the supplied instant. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function resolvedDesignTree(resolvedAt) {
  return { nodes: [{ id: 'q1', status: 'resolved', questions: [{ id: 'Q1', resolvedAt }], children: [] }] };
}

/** One valid finish record. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function finishRecord({ stage, packageId, at, command, status = 'COMPLETE' }) {
  return {
    v: 1,
    runId: `run-${stage}-${packageId ?? 'workspace'}-${at}`,
    event: 'finish',
    command,
    stage,
    packageId,
    at,
    status,
    addedTicketKeys: [],
  };
}

/** A history line that puts the workspace into history mode. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function historyModeLine() {
  return `${JSON.stringify(finishRecord({
    stage: 'educe', packageId: null, at: '2026-12-01T00:00:00.000Z', command: 'educe-sequences',
  }))}\n`;
}

/** The recursive content digest of every file under the workspace. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function hashWorkspaceEvidence(root) {
  const entries = [];
  const visit = (directory) => {
    for (const name of fs.readdirSync(directory).sort()) {
      const file = path.join(directory, name);
      const stat = fs.statSync(file);
      if (stat.isDirectory()) {
        visit(file);
      } else {
        entries.push([path.relative(root, file), crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]);
      }
    }
  };
  visit(root);
  return entries;
}

/** The options run() receives from parseArgs. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function runOptions(overrides = {}) {
  return {
    open: false,
    dryRun: false,
    sourceScan: false,
    quiet: true,
    frames: 20,
    fps: 10,
    speedMs: null,
    scale: 1,
    maxBytes: 300 * 1024 * 1024,
    snapshotDir: null,
    ...overrides,
  };
}

test('C001 a DONE completedAt fills the grill end without a history run and without writing evidence', () => {
  const completedAt = '2026-12-01T12:44:39.933Z';
  const root = writeWorkspace({
    packages: [{ id: 'pkg-1', path: 'pkg-1' }],
    files: {
      'pkg-1/Status.json': { state: 'DONE', completedAt },
      'pkg-1/DesignTree.json': resolvedDesignTree(completedAt),
      'pkg-1/.conver-history.jsonl': historyModeLine(),
    },
  });
  const reference = writeReference(root, zeroStages());
  const before = hashWorkspaceEvidence(root);

  const model = analyzeWorkspace(root, {
    sourceScan: false,
    referenceSnapshot: reference,
    now: Date.parse('2026-12-08T00:00:00Z'),
  });
  const receipt = model.events.find((event) => event.stage === 'grill'
    && event.packageId === 'pkg-1' && event.receipt === true);

  assert.ok(receipt, 'a grill completion receipt must exist');
  assert.equal(receipt.t, Date.parse(completedAt));
  assert.equal(receipt.evidence, 'status');
  assert.equal(receipt.confidence, 'exact');

  const final = buildFrames(model, { frames: 40 }).at(-1);
  assert.equal(final.pi[0][GRILL], 1);
  assert.deepEqual(hashWorkspaceEvidence(root), before);
});

test('C002 a REVIEWING grill with a resolved question uses an artifact receipt at the maximum resolvedAt', () => {
  const resolvedAt = '2026-12-01T12:44:39.933Z';
  const root = writeWorkspace({
    packages: [{ id: 'pkg-1', path: 'pkg-1' }],
    files: {
      'pkg-1/Status.json': { state: 'REVIEWING', updatedAt: resolvedAt },
      'pkg-1/DesignTree.json': resolvedDesignTree(resolvedAt),
      'pkg-1/.conver-history.jsonl': historyModeLine(),
    },
  });
  const reference = writeReference(root, zeroStages());

  const model = analyzeWorkspace(root, {
    sourceScan: false,
    referenceSnapshot: reference,
    now: Date.parse('2026-12-08T00:00:00Z'),
  });
  const receipt = model.events.find((event) => event.stage === 'grill'
    && event.packageId === 'pkg-1' && event.receipt === true);

  assert.ok(receipt, 'an artifact receipt must exist');
  assert.equal(receipt.t, Date.parse(resolvedAt));
  assert.equal(receipt.evidence, 'artifact');
  assert.equal(receipt.confidence, 'approx');

  const final = buildFrames(model, { frames: 40 }).at(-1);
  assert.ok(Math.abs(final.pi[0][GRILL] - 0.9) < 1e-9);
});

test('C003 a live COMPLETE run wins over the receipt and no duplicate event is produced', () => {
  const completedAt = '2026-12-01T12:44:39.933Z';
  const runAt = '2026-12-02T00:00:00.000Z';
  const root = writeWorkspace({
    packages: [{ id: 'pkg-1', path: 'pkg-1' }],
    files: {
      'pkg-1/Status.json': { state: 'DONE', completedAt },
      'pkg-1/DesignTree.json': resolvedDesignTree(completedAt),
      'pkg-1/.conver-history.jsonl': `${JSON.stringify(finishRecord({
        stage: 'grill', packageId: 'pkg-1', at: runAt, command: 'grill-me-for-rfc',
      }))}\n`,
    },
  });
  const reference = writeReference(root, zeroStages());

  const model = analyzeWorkspace(root, {
    sourceScan: false,
    referenceSnapshot: reference,
    now: Date.parse('2026-12-08T00:00:00Z'),
  });
  const grill = model.events.filter((event) => event.stage === 'grill' && event.packageId === 'pkg-1');

  assert.equal(grill.length, 1);
  assert.notEqual(grill[0].receipt, true);
  assert.equal(grill[0].inc, 1);
});

test('C011 --dry-run writes nothing and a real render writes only its outputs', async () => {
  const root = writeWorkspace({
    packages: [{ id: 'pkg-1', path: 'pkg-1' }],
    files: {
      'pkg-1/Status.json': { state: 'DONE', completedAt: '2026-12-01T12:44:39.933Z' },
      'pkg-1/DesignTree.json': resolvedDesignTree('2026-12-01T12:44:39.933Z'),
    },
  });
  const evidenceBefore = hashWorkspaceEvidence(root).filter(([file]) => !file.startsWith('progress-gif'));

  await run(root, runOptions({ dryRun: true }));
  assert.deepEqual(hashWorkspaceEvidence(root).filter(([file]) => !file.startsWith('progress-gif')), evidenceBefore);

  const output = await run(root, runOptions());
  assert.ok(output.output.html.endsWith('.html'));
  assert.ok(output.output.snapshot.endsWith('.json'));
  assert.deepEqual(hashWorkspaceEvidence(root).filter(([file]) => !file.startsWith('progress-gif')), evidenceBefore);
});

test('C012 missing completion evidence never fabricates a receipt and stays uncovered', () => {
  const root = writeWorkspace({
    packages: [{ id: 'pkg-1', path: 'pkg-1' }],
    files: {
      'pkg-1/Status.json': { state: 'DONE' },
      'pkg-1/DesignTree.json': { nodes: [{ id: 'q1', status: 'pending', questions: [], children: [] }] },
      'pkg-1/.conver-history.jsonl': historyModeLine(),
    },
  });
  const reference = writeReference(root, zeroStages());

  const model = analyzeWorkspace(root, {
    sourceScan: false,
    referenceSnapshot: reference,
    now: Date.parse('2026-12-08T00:00:00Z'),
  });

  assert.equal(model.events.some((event) => event.stage === 'grill' && event.receipt === true), false);
  assert.ok(model.uncovered.some((entry) => entry.stage === 'grill' && entry.packageId === 'pkg-1'));
  const final = buildFrames(model, { frames: 40 }).at(-1);
  assert.equal(final.pi[0][GRILL], 0);
});
