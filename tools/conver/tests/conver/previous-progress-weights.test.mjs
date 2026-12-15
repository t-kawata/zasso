import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  progressAt,
  progressStateAt,
  STAGE_ORDER,
} from '../../.claude/scripts/conver/progress-gif/loop.js';
import { validateTimeline } from '../../.claude/scripts/conver/progress-gif/validator.js';
import { makeModel, packageModel, stageEvent } from './models.mjs';

const PREVIOUS_STAMP = Date.parse('2026-11-05T00:00:00.000Z');
const EVENT_TIME = Date.parse('2026-11-02T00:00:00.000Z');

function buildHistoryModel({ packages, events = [] }) {
  return makeModel({
    packages,
    events,
    runs: [],
    timelineMode: 'history',
    initialT: EVENT_TIME,
  });
}

function snapshotFromModel(model, generatedAt = PREVIOUS_STAMP) {
  const state = progressStateAt(model, generatedAt);
  return {
    schema: 'conver-progress-snapshot-v1',
    generatedAt: new Date(generatedAt).toISOString(),
    overallProgress: progressAt(model, generatedAt),
    timelineHealth: { mode: 'history' },
    packages: model.packages.map((pkg, index) => ({
      id: pkg.id,
      name: pkg.name,
      path: pkg.path,
      obligations: pkg.obligations,
      stages: Object.fromEntries(STAGE_ORDER.map((stage, stageIndex) => [
        stage,
        state.pi[index][stageIndex],
      ])),
    })),
    runs: [],
  };
}

function validateAgainstPrevious(model, previousSnapshot) {
  return validateTimeline({
    model,
    timeline: { timeline: [] },
    previousSnapshot,
    artifactModel: null,
  });
}

function explainEvent(packageId, timestamp = EVENT_TIME) {
  return { ...stageEvent('explain', timestamp, packageId, 1), recordId: `explain-${packageId}` };
}

test('weight growth after the snapshot does not trigger PREVIOUS_PROGRESS_MISMATCH', () => {
  const event = explainEvent('pkg-1');
  const previousModel = buildHistoryModel({
    packages: [
      packageModel({ id: 'pkg-1', total: 10 }),
      packageModel({ id: 'pkg-2', total: 10 }),
    ],
    events: [event],
  });
  const previousSnapshot = snapshotFromModel(previousModel);
  const currentModel = buildHistoryModel({
    packages: [
      packageModel({ id: 'pkg-1', total: 20 }),
      packageModel({ id: 'pkg-2', total: 10 }),
    ],
    events: [event],
  });

  assert.ok(Math.abs(progressAt(currentModel, PREVIOUS_STAMP) - previousSnapshot.overallProgress) > 1e-6);

  const violations = validateAgainstPrevious(currentModel, previousSnapshot);

  assert.equal(violations.some((entry) => entry.code === 'PREVIOUS_PROGRESS_MISMATCH'), false);
  assert.equal(violations.some((entry) => entry.code === 'PREVIOUS_STATE_MISMATCH'), false);
});

test('a package added after the snapshot does not shift the previous overall progress', () => {
  const event = explainEvent('pkg-1');
  const previousModel = buildHistoryModel({
    packages: [
      packageModel({ id: 'pkg-1', total: 10 }),
      packageModel({ id: 'pkg-2', total: 10 }),
    ],
    events: [event],
  });
  const previousSnapshot = snapshotFromModel(previousModel);
  const currentModel = buildHistoryModel({
    packages: [
      packageModel({ id: 'pkg-1', total: 10 }),
      packageModel({ id: 'pkg-2', total: 10 }),
      packageModel({ id: 'pkg-3', total: 100 }),
    ],
    events: [event],
  });

  assert.ok(Math.abs(progressAt(currentModel, PREVIOUS_STAMP) - previousSnapshot.overallProgress) > 1e-6);

  const violations = validateAgainstPrevious(currentModel, previousSnapshot);

  assert.equal(violations.some((entry) => entry.code === 'PREVIOUS_PROGRESS_MISMATCH'), false);
});

test('snapshot weights follow package paths across manifest renumbering', () => {
  const previousModel = buildHistoryModel({
    packages: [
      packageModel({ id: 'crate-a', path: 'crates/a', total: 10 }),
      packageModel({ id: 'crate-b', path: 'crates/b', total: 10 }),
    ],
    events: [explainEvent('crate-a')],
  });
  const previousSnapshot = snapshotFromModel(previousModel);
  const currentModel = buildHistoryModel({
    packages: [
      packageModel({ id: 'pkg-0001', path: 'crates/a', total: 20 }),
      packageModel({ id: 'pkg-0002', path: 'crates/b', total: 10 }),
    ],
    events: [explainEvent('pkg-0001')],
  });

  assert.ok(Math.abs(progressAt(currentModel, PREVIOUS_STAMP) - previousSnapshot.overallProgress) > 1e-6);

  const violations = validateAgainstPrevious(currentModel, previousSnapshot);

  assert.equal(violations.some((entry) => entry.code === 'PREVIOUS_PROGRESS_MISMATCH'), false);
  assert.equal(violations.some((entry) => entry.code === 'PREVIOUS_STATE_MISMATCH'), false);
});

test('a legacy snapshot without stored obligations falls back to current package weights', () => {
  const packages = [
    packageModel({ id: 'pkg-1', total: 30 }),
    packageModel({ id: 'pkg-2', total: 10 }),
  ];
  const event = explainEvent('pkg-1');
  const model = buildHistoryModel({ packages, events: [event] });
  const previousSnapshot = snapshotFromModel(model);
  for (const pkg of previousSnapshot.packages) delete pkg.obligations;

  const violations = validateAgainstPrevious(model, previousSnapshot);

  assert.equal(violations.some((entry) => entry.code === 'PREVIOUS_PROGRESS_MISMATCH'), false);
});
