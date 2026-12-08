// PX-489 follow-up @verifies C006 @verifies C007 @verifies C009
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { analyzeWorkspace } from '../../.claude/scripts/conver/draw-progress-gif.js';
import { buildFrames, STAGE_ORDER } from '../../.claude/scripts/conver/progress-gif/loop.js';
import { writeWorkspace } from './fixtures.mjs';

const W = STAGE_ORDER.indexOf('workspacify');
const E = STAGE_ORDER.indexOf('educe');

/** A reference snapshot carrying only the supplied stage map. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function referenceSnapshot(generatedAt, stages) {
  return {
    schema: 'conver-progress-snapshot-v1',
    generatedAt,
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

/** One COMPLETE workspace finish record. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function finish(runId, command, stage, at) {
  return {
    v: 1,
    runId,
    event: 'finish',
    command,
    stage,
    packageId: null,
    at,
    status: 'COMPLETE',
    addedTicketKeys: [],
  };
}

/** Materialize a workspace with a root history and a reference snapshot. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function workspace(referenceAt, stages, records) {
  const root = writeWorkspace({
    packages: [{ id: 'pkg-1', path: 'pkg-1' }],
    files: {
      'pkg-1/Tickets.json': { phases: [] },
    },
  });
  fs.writeFileSync(
    path.join(root, '.conver-history.jsonl'),
    `${records.map((record) => JSON.stringify(record)).join('\n')}\n`,
  );
  const reference = path.join(root, 'reference.json');
  fs.writeFileSync(reference, JSON.stringify(referenceSnapshot(referenceAt, stages)));
  return { root, reference };
}

/** Every frame in which educe is credited before workspacify is complete. */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function outOfOrderFrames(frames) {
  return frames.filter((frame) => frame.pi[0][E] > 0 && frame.pi[0][W] < 1 - 1e-9);
}

/** The frame before the first educe must carry the completed workspacify bar. */
function assertWorkspacifyImmediatelyBeforeEduce(frames) {
  const educeStart = frames.findIndex((frame) => frame.pi[0][E] > 0);
  assert.ok(educeStart > 0, 'educe must not start in the first frame');
  const previous = frames[educeStart - 1];
  assert.equal(previous.pi[0][W], 1, 'workspacify must be complete in the preceding frame');
  assert.equal(previous.pi[0][E], 0, 'educe must not be credited in the preceding frame');
  assert.equal(previous.stage, 'workspacify', 'the preceding frame must display workspacify');
}

test('workspacify completes in the frame immediately before the first educe in a dense timeline', () => {
  const start = Date.parse('2026-11-20T00:00:00.000Z');
  const records = [
    finish('r-tree', 'workspacify-tree', 'educe', new Date(start).toISOString()),
    finish('r-allocate', 'workspacify-allocate', 'educe', new Date(start + 1000).toISOString()),
    finish('r-educe', 'educe-sequences', 'educe', new Date(start + 2000).toISOString()),
  ];
  for (let index = 0; index < 1000; index += 1) {
    records.push(finish(
      `r-explain-${index}`,
      'explain-rfc',
      'explain',
      new Date(start + 3000 + index).toISOString(),
    ));
  }
  // Reruns make the workspacify stage weight small, as in a real workspace with
  // many recorded attempts; the first credit must still hold its own frame.
  for (let index = 0; index < 200; index += 1) {
    records.push(finish(
      `r-workspacify-rerun-${index}`,
      'workspacify-tree',
      'educe',
      new Date(start + 4000 + index).toISOString(),
    ));
  }
  const { root, reference } = workspace(
    '2026-11-21T00:00:00.000Z',
    { educe: 1, explain: 1 },
    records,
  );

  const model = analyzeWorkspace(root, {
    sourceScan: false,
    referenceSnapshot: reference,
    now: Date.parse('2026-12-08T00:00:00Z'),
  });
  const frames = buildFrames(model, { frames: 200 });

  assert.deepEqual(outOfOrderFrames(frames), []);
  assertWorkspacifyImmediatelyBeforeEduce(frames);
});

test('a late workspacify re-run is inferred complete at the reference, never after educe', () => {
  const { root, reference } = workspace(
    '2026-11-12T04:22:12.605Z',
    { educe: 1, grill: 1 },
    [
      finish('r-educe', 'educe-sequences', 'educe', '2026-11-06T12:21:52.526Z'),
      finish('r-tree', 'workspacify-tree', 'educe', '2026-11-30T05:08:52.254Z'),
      finish('r-allocate', 'workspacify-allocate', 'educe', '2026-11-30T05:09:00.336Z'),
    ],
  );

  const model = analyzeWorkspace(root, {
    sourceScan: false,
    referenceSnapshot: reference,
    now: Date.parse('2026-12-08T00:00:00Z'),
  });
  const frames = buildFrames(model, { frames: 200 });

  assert.deepEqual(outOfOrderFrames(frames), [], 'educe must not be credited before workspacify completes');
  assertWorkspacifyImmediatelyBeforeEduce(frames);
  assert.equal(frames.at(-1).pi[0][W], 1);
  assert.ok(model.events
    .filter((event) => event.stage === 'workspacify' && event.t > Date.parse('2026-11-12T04:22:12.605Z'))
    .every((event) => event.inc === 0), 'a post-reference workspacify re-run must not move the completed bar');
});

test('an educe reference checkpoint is not placed before its workspacify predecessor completes', () => {
  const { root, reference } = workspace(
    '2026-12-01T07:01:22.403Z',
    { educe: 1 },
    [
      finish('r-tree', 'workspacify-tree', 'educe', '2026-12-01T03:35:47.259Z'),
      finish('r-allocate', 'workspacify-allocate', 'educe', '2026-12-01T03:36:05.612Z'),
      finish('r-educe', 'educe-sequences', 'educe', '2026-12-01T10:13:19.444Z'),
    ],
  );

  const model = analyzeWorkspace(root, {
    sourceScan: false,
    referenceSnapshot: reference,
    now: Date.parse('2026-12-08T00:00:00Z'),
  });
  const frames = buildFrames(model, { frames: 200 });
  const educeCheckpoint = model.events.find((event) => event.stage === 'educe' && event.checkpoint === true);

  assert.ok(educeCheckpoint, 'the reference state must be revealed with an educe checkpoint');
  assert.ok(
    educeCheckpoint.t >= Date.parse('2026-12-01T03:36:05.612Z'),
    `educe checkpoint ${new Date(educeCheckpoint.t).toISOString()} precedes workspacify completion`,
  );
  assert.deepEqual(outOfOrderFrames(frames), []);
  assertWorkspacifyImmediatelyBeforeEduce(frames);
});

test('a workspacify that genuinely precedes educe keeps its two sub-step times', () => {
  const { root, reference } = workspace(
    '2026-11-12T04:23:36.837Z',
    { educe: 1 },
    [
      finish('r-tree', 'workspacify-tree', 'educe', '2026-11-05T01:37:58.300Z'),
      finish('r-allocate', 'workspacify-allocate', 'educe', '2026-11-05T01:42:40.720Z'),
      finish('r-educe', 'educe-sequences', 'educe', '2026-11-05T01:57:14.959Z'),
    ],
  );

  const model = analyzeWorkspace(root, {
    sourceScan: false,
    referenceSnapshot: reference,
    now: Date.parse('2026-12-08T00:00:00Z'),
  });
  const frames = buildFrames(model, { frames: 200 });
  const workspacify = model.events.filter((event) => event.stage === 'workspacify').sort((a, b) => a.t - b.t);

  assert.deepEqual(
    workspacify.map((event) => [new Date(event.t).toISOString(), event.inc]),
    [
      ['2026-11-05T01:37:58.300Z', 0.5],
      ['2026-11-05T01:42:40.720Z', 0.5],
    ],
  );
  assert.deepEqual(outOfOrderFrames(frames), []);
  assertWorkspacifyImmediatelyBeforeEduce(frames);
  assert.equal(frames.at(-1).pi[0][W], 1);
});
