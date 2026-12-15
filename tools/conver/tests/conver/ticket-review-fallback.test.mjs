import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  derivePackageState,
  packageReviewedRatioAt,
  ticketsAt,
  ticketsValue,
} from '../../.claude/scripts/conver/progress-gif/loop.js';
import { ticket } from './fixtures.mjs';

const INITIAL_TIME = Date.parse('2026-11-01T00:00:00.000Z');
const SPLIT_AT = Date.parse('2026-11-05T12:00:00.000Z');
const REVIEW_AT = Date.parse('2026-11-17T19:22:47.193Z');

function splitStatus() {
  const steps = Object.fromEntries(
    ['0-1', '0-2', '1', '2', '3', '4-1', '4-2', '5-1', '5-2', '5-3', '6']
      .map((step) => [step, 'done']),
  );
  return { steps, updatedAt: new Date(SPLIT_AT).toISOString() };
}

function derive(ticketList) {
  return derivePackageState(
    { id: 'pkg-1', name: 'pkg-1', path: 'pkg-1' },
    {
      splitStatus: splitStatus(),
      ticketsPath: '/tmp/Tickets.json',
      tickets: { phases: [{ id: 1, tickets: ticketList }] },
    },
    { initialT: INITIAL_TIME },
    [],
    [],
  );
}

test('a round-marked ticket without reviewed_at is reviewed at its recorded completedAt', () => {
  const reviewed = ticket({
    phaseId: 1,
    id: 1,
    status: 'R1',
    contracts: ['C1'],
    extra: { completedAt: new Date(REVIEW_AT).toISOString() },
  });
  const state = derive([reviewed]);
  const model = { packages: [state.packageModel] };

  assert.equal(state.packageModel.contractLog.length, 1);
  assert.equal(state.packageModel.contractLog[0].presentAt, SPLIT_AT);
  assert.equal(state.packageModel.contractLog[0].reviewedAt, REVIEW_AT);
  assert.equal(ticketsValue(ticketsAt(model, SPLIT_AT)), `0/1`);
  assert.equal(ticketsValue(ticketsAt(model, REVIEW_AT)), `1/1`);
  assert.equal(packageReviewedRatioAt({ ...state.packageModel, obligations: { total: 1 } }, REVIEW_AT), 1);
});

test('later round markers use the same completedAt review fallback', () => {
  const reviewed = ticket({
    phaseId: 1,
    id: 1,
    status: 'R12',
    contracts: ['C1'],
    extra: { completedAt: new Date(REVIEW_AT).toISOString() },
  });
  const state = derive([reviewed]);
  const model = { packages: [state.packageModel] };

  assert.equal(state.packageModel.contractLog[0].reviewedAt, REVIEW_AT);
  assert.equal(ticketsValue(ticketsAt(model, REVIEW_AT)), `1/1`);
});

test('a nominal reviewed ticket without reviewed_at stays uncredited', () => {
  const reviewed = ticket({
    phaseId: 1,
    id: 1,
    status: 'reviewed',
    contracts: ['C1'],
    extra: { completedAt: new Date(REVIEW_AT).toISOString() },
  });
  const state = derive([reviewed]);
  const model = { packages: [state.packageModel] };

  assert.equal(state.packageModel.contractLog[0].reviewedAt, null);
  assert.equal(ticketsValue(ticketsAt(model, REVIEW_AT)), `0/1`);
});

test('an uncompleted ticket with completedAt is not credited as reviewed', () => {
  const pending = ticket({
    phaseId: 1,
    id: 1,
    status: 'todo',
    contracts: ['C1'],
    extra: { completedAt: new Date(REVIEW_AT).toISOString() },
  });
  const state = derive([pending]);
  const model = { packages: [state.packageModel] };

  assert.equal(state.packageModel.contractLog[0].reviewedAt, null);
  assert.equal(ticketsValue(ticketsAt(model, REVIEW_AT)), `0/1`);
});

test('a round-marked ticket with day-only completedAt keeps the review clock unknown', () => {
  const reviewed = ticket({
    phaseId: 1,
    id: 1,
    status: 'R1',
    contracts: ['C1'],
    extra: { completedAt: '2026-11-17' },
  });
  const state = derive([reviewed]);
  const model = { packages: [state.packageModel] };

  assert.equal(state.packageModel.contractLog[0].reviewedAt, null);
  assert.equal(ticketsValue(ticketsAt(model, REVIEW_AT)), `0/1`);
});
