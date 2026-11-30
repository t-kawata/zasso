// [::TICKET::] PX-450 regression: unattributed package-scoped runs.
// A root-level command records no package id. Crediting it to every circle
// makes the final frame disagree with the artifact model and blocks gif render.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildFrames,
  buildModel,
  reconcileProgressToReference,
  STAGE_ORDER,
} from '../../.claude/scripts/conver/progress-gif/loop.js';
import {
  buildExpectedFinalState,
  compareFinalState,
} from '../../.claude/scripts/conver/progress-gif/validator.js';
import { makeModel, packageModel } from './models.mjs';

const MAKE = STAGE_ORDER.indexOf('make');
const EDUCE = STAGE_ORDER.indexOf('educe');

function packageWithStage(id, stage, value) {
  const pkg = packageModel({ id, total: 4 });
  pkg.stages = { ...pkg.stages, [stage]: value };
  pkg.tickets = { total: 4, reviewed: 0, remanded: 0 };
  return pkg;
}

function unattributedEvent(stage, at) {
  return {
    t: Date.parse(at),
    prec: 'ms',
    stage,
    packageId: null,
    inc: 1,
    evidence: 'history',
    timeSource: 'history',
    recordId: `run-${stage}`,
    recordSource: 'history',
    role: 'pipeline',
  };
}

function finalFramesOf(packages, events) {
  const model = buildModel({
    ...makeModel({ packages }),
    events,
    runs: [],
    timelineMode: 'history',
    initialT: events[0].t,
  });
  return buildFrames(model, { frames: 10 }).at(-1);
}

test('C001: an unattributed package-scoped run credits only packages whose artifacts attest the stage', () => {
  const active = packageWithStage('pkg-1', 'make', 1);
  const idle = packageWithStage('pkg-2', 'make', 0);
  const packages = [active, idle];
  const reconciled = reconcileProgressToReference(
    [unattributedEvent('make', '2026-11-20T00:00:00.000Z')],
    packages,
    {},
  );

  const final = finalFramesOf(packages, reconciled.events);

  assert.equal(final.pi[0][MAKE], 1);
  assert.equal(final.pi[1][MAKE], 0);
});

test('C001: the final frame matches the artifact state after attribution', () => {
  const active = packageWithStage('pkg-1', 'make', 1);
  const idle = packageWithStage('pkg-2', 'make', 0);
  const packages = [active, idle];
  const reconciled = reconcileProgressToReference(
    [unattributedEvent('make', '2026-11-20T00:00:00.000Z')],
    packages,
    {},
  );
  const final = finalFramesOf(packages, reconciled.events);
  const finalPackages = packages.map((pkg, index) => ({
    id: pkg.id,
    stages: Object.fromEntries(STAGE_ORDER.map((stage, stageIndex) => [stage, final.pi[index][stageIndex]])),
  }));
  const parity = compareFinalState(
    { packages: finalPackages },
    { packages: buildExpectedFinalState({ packages }).packages },
  );

  assert.deepEqual(parity.discrepancies, []);
});

test('C002: an unattributed workspace-scoped run still advances every package', () => {
  const first = packageWithStage('pkg-1', 'educe', 1);
  const second = packageWithStage('pkg-2', 'educe', 1);
  const packages = [first, second];
  const reconciled = reconcileProgressToReference(
    [unattributedEvent('educe', '2026-11-20T00:00:00.000Z')],
    packages,
    {},
  );

  const final = finalFramesOf(packages, reconciled.events);

  assert.equal(final.pi[0][EDUCE], 1);
  assert.equal(final.pi[1][EDUCE], 1);
});
