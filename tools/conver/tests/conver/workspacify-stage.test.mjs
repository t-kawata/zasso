// PX-489 @verifies C006 @verifies C007 @verifies C008 @verifies C009 @verifies C010
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

import {
  HISTORY_STAGES,
  readHistoryFile,
  validateHistoryRecord,
} from '../../.claude/scripts/conver/progress-gif/history.js';
import {
  STAGE_ORDER,
  STAGE_WEIGHT,
  buildTimeline,
  progressAtExcludingStage,
  progressStateAt,
  replayHistoryProgress,
  stageProgressOf,
} from '../../.claude/scripts/conver/progress-gif/loop.js';
import { computeLayout, groupColor, stageCaption } from '../../.claude/scripts/conver/progress-gif/layout.js';
import { validateTimeline } from '../../.claude/scripts/conver/progress-gif/validator.js';
import { recordFinish, recordStart } from '../../.claude/scripts/conver/run-history.js';
import { writeWorkspace } from './fixtures.mjs';
import { makeModel, packageModel, stageEvent } from './models.mjs';

/** Every stage at zero, optionally omitting one stage key. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function zeroStages(omit = null) {
  return Object.fromEntries(STAGE_ORDER.filter((stage) => stage !== omit).map((stage) => [stage, 0]));
}

/** The pre-PX-489 weighted progress: every weight except workspacify. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function oldWeightedProgressAt(model, timestamp) {
  const frame = progressStateAt(model, timestamp);
  const workspacify = STAGE_ORDER.indexOf('workspacify');
  const weights = STAGE_WEIGHT.map((weight, index) => (index === workspacify ? 0 : weight));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return frame.globalStage.reduce((sum, value, index) => sum + weights[index] * value, 0) / total;
}

/** One merged-history finish record. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function record({ runId, command, stage, at, packageId = null, status = 'COMPLETE' }) {
  return {
    v: 1,
    runId,
    event: 'finish',
    command,
    stage,
    packageId,
    at,
    status,
    addedTicketKeys: [],
  };
}

test('C006 workspacify is the first stage and every vocabulary agrees', () => {
  assert.equal(STAGE_ORDER[0], 'workspacify');
  assert.equal(STAGE_ORDER[1], 'educe');
  assert.equal(STAGE_ORDER.filter((stage) => stage === 'workspacify').length, 1);
  assert.deepEqual(HISTORY_STAGES, STAGE_ORDER);
  assert.equal(typeof stageCaption('workspacify', 'ja'), 'string');
  assert.equal(typeof stageCaption('workspacify', 'en'), 'string');
  assert.notEqual(groupColor('workspacify'), groupColor('educe'));

  const layout = computeLayout(makeModel({ packages: [] }), { scale: 1 });
  assert.equal(layout.ladder.rows.length, STAGE_ORDER.length);
  assert.deepEqual(layout.ladder.rows.map((row) => row.stage), STAGE_ORDER);
});

test('C007 tree and allocate are two 0.5 sub-steps of one stage and never exceed 1', () => {
  assert.equal(stageProgressOf({}, { workspacify: { tree: false, allocate: false } }).workspacify, 0);
  assert.equal(stageProgressOf({}, { workspacify: { tree: true, allocate: false } }).workspacify, 0.5);
  assert.equal(stageProgressOf({}, { workspacify: { tree: true, allocate: true } }).workspacify, 1);

  const replay = replayHistoryProgress([
    record({ runId: 'r1', command: 'workspacify-tree', stage: 'educe', at: '2026-12-01T03:35:47.259Z' }),
    record({ runId: 'r2', command: 'workspacify-allocate', stage: 'educe', at: '2026-12-01T06:48:16.901Z' }),
    record({ runId: 'r3', command: 'workspacify-allocate', stage: 'workspacify', at: '2026-12-01T06:55:05.587Z' }),
  ], [packageModel({ id: 'pkg-1' })]);
  const workspacify = replay.events.filter((event) => event.stage === 'workspacify');

  assert.ok(workspacify.length > 0);
  assert.ok(workspacify.every((event) => event.inc === 0.5));
  assert.equal(workspacify.reduce((sum, event) => sum + event.inc, 0), 1);
});

test('C008 legacy workspacify commands move to workspacify and educe-sequences stays educe', () => {
  const replay = replayHistoryProgress([
    record({ runId: 'r1', command: 'workspacify-tree', stage: 'educe', at: '2026-12-01T03:35:47.259Z' }),
    record({ runId: 'r2', command: 'educe-sequences', stage: 'educe', at: '2026-12-01T10:13:19.444Z' }),
  ], [packageModel({ id: 'pkg-1' })]);

  const workspacify = replay.events.filter((event) => event.stage === 'workspacify');
  const educe = replay.events.filter((event) => event.stage === 'educe');

  assert.equal(workspacify.length, 1);
  assert.equal(workspacify[0].inc, 0.5);
  assert.equal(educe.length, 1);
  assert.equal(educe[0].inc, 1);
});

test('C009 a reference snapshot without workspacify migrates without a fatal previous mismatch', () => {
  const referenceT = Date.parse('2026-11-01T00:00:00Z');
  const pkg = packageModel({ id: 'pkg-1' });
  pkg.stages = { ...zeroStages(), educe: 1, workspacify: 1 };
  const model = makeModel({
    packages: [pkg],
    events: [
      stageEvent('educe', referenceT - 1000, null, 1),
      stageEvent('workspacify', referenceT - 500, null, 1),
    ],
  });
  const oldOverall = oldWeightedProgressAt(model, referenceT);
  const reference = {
    schema: 'conver-progress-snapshot-v1',
    generatedAt: new Date(referenceT).toISOString(),
    overallProgress: oldOverall,
    timelineHealth: { mode: 'history' },
    packages: [{ id: 'pkg-1', path: 'pkg-1', stages: { ...zeroStages('workspacify'), educe: 1 } }],
  };

  const violations = validateTimeline({
    model,
    timeline: buildTimeline(model),
    previousSnapshot: reference,
    artifactModel: { packages: model.packages },
    finalModel: { packages: model.packages },
    uncovered: [],
  });

  assert.equal(violations.some((entry) => entry.code === 'PREVIOUS_PROGRESS_MISMATCH'), false);
  assert.equal(violations.some((entry) => entry.code === 'PREVIOUS_STATE_MISMATCH'), false);
  assert.equal(progressAtExcludingStage(model, referenceT, 'workspacify'), oldOverall);
});

test('C010 both workspacify commands record stage workspacify', () => {
  const root = writeWorkspace({ packages: [{ id: 'pkg-1', path: 'pkg-1' }] });
  const cwd = root;

  recordStart({ root, cwd, command: 'workspacify-tree', stage: 'workspacify' });
  recordFinish({ root, cwd, command: 'workspacify-tree', stage: 'workspacify', status: 'COMPLETE' });
  recordStart({ root, cwd, command: 'workspacify-allocate', stage: 'workspacify' });
  recordFinish({ root, cwd, command: 'workspacify-allocate', stage: 'workspacify', status: 'COMPLETE' });

  const records = readHistoryFile(path.join(root, '.conver-history.jsonl')).records;
  const finishes = records.filter((entry) => entry.event === 'finish');
  assert.deepEqual(finishes.map((entry) => entry.stage), ['workspacify', 'workspacify']);
  assert.equal(records.some((entry) => entry.stage === 'educe' && entry.command.startsWith('workspacify-')), false);
  assert.equal(validateHistoryRecord({
    v: 1,
    runId: 'r',
    event: 'finish',
    command: 'workspacify-tree',
    stage: 'workspacify',
    packageId: null,
    at: '2026-12-01T00:00:00.000Z',
    status: 'COMPLETE',
    addedTicketKeys: [],
  }), null);
});
