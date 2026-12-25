'use strict';

/**
 * PX-534 C001 — excluded phases stay outside the 32..64 range policy.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { condensePlan } = require('../../.claude/scripts/tickets/lib/ticket-partition.js');
const { applyPlan, gateTickets } = require('../../.claude/scripts/tickets/condense-tickets.js');

const BUDGET = Object.freeze({
  operations: 8,
  sequenceSteps: 8,
  ownedContracts: 4,
  files: 15,
  testUnit: 384,
  testIntegration: 6,
  modules: 4,
  contractCount: 64,
});
const COMPONENTS = Object.freeze([
  'operations', 'sequenceSteps', 'ownedContracts', 'files',
  'testUnit', 'testIntegration', 'modules', 'contractCount',
]);

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function contractList(owner, count) {
  return Array.from({ length: count }, (_, index) => ({
    id: `C${String(owner * 100 + index + 1).padStart(3, '0')}`,
    sourceEdge: 'N0001->N0002',
    precondition: 'p',
    postcondition: 'q',
    invariant: 'r',
  }));
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function ticket(id, count, overrides = {}) {
  const owner = overrides.phaseId === -1 ? 9 : id - 1;
  return {
    id,
    phaseId: 0,
    status: 'todo',
    title: `ticket-${id}`,
    nodeIds: [],
    default_files: [],
    contracts: contractList(owner, count),
    testUnit: [`UT ${id}`],
    testIntegration: [],
    testExceptions: [],
    acceptanceCriteria: [`AC ${id}`],
    ...overrides,
  };
}

test('C001: excluded PX phase is untouched while the non-excluded phase normalizes and gates agree', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px534-excluded-'));
  try {
    const px = ticket(1, 17, { phaseId: -1, title: 'PX retained', notes: 'authored PX' });
    const todoA = ticket(1, 20, { phaseId: 0 });
    const todoB = ticket(2, 20, { phaseId: 0 });
    const document = {
      title: 'fixture',
      round: 1,
      metadata: { source: 'fixture', generatedAt: '2026-12-25' },
      identity: { excludedPhases: [-1], generation: 0, aliases: {} },
      phases: [
        { id: -1, name: 'PX', nodeIds: [], tickets: [px] },
        { id: 0, name: 'P0', nodeIds: [], tickets: [todoA, todoB] },
      ],
    };
    const ticketsPath = path.join(directory, 'Tickets.json');
    fs.writeFileSync(ticketsPath, `${JSON.stringify(document, null, 2)}\n`);
    const beforePx = JSON.stringify(document.phases[0]);

    const excludedPlan = condensePlan(document.phases[0], {}, BUDGET, {
      minContracts: 32,
      maxContracts: 64,
      mergeStatusPolicy: 'todo',
      components: COMPONENTS,
      excludedPhases: [-1],
    });
    assert.equal(excludedPlan.excluded, true);
    assert.equal(excludedPlan.after, 1);
    assert.equal(JSON.stringify(excludedPlan.tickets), JSON.stringify(document.phases[0].tickets));

    const applied = await applyPlan({
      ticketsPath,
      budget: BUDGET,
      components: COMPONENTS,
      minContracts: 32,
      maxContracts: 64,
      mergeStatusPolicy: 'todo',
      verify: () => ({ ok: true }),
    });
    assert.equal(applied.ok, true, JSON.stringify(applied));
    assert.equal(applied.after, 2);
    const after = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    assert.equal(JSON.stringify(after.phases.find((phase) => phase.id === -1)), beforePx);
    const p0 = after.phases.find((phase) => phase.id === 0);
    assert.equal(p0.tickets.length, 1);
    assert.ok(p0.tickets[0].contracts.length >= 32 && p0.tickets[0].contracts.length <= 64);

    const gate = await gateTickets({
      ticketsPath,
      budget: BUDGET,
      components: COMPONENTS,
      minContracts: 32,
      maxContracts: 64,
      mergeStatusPolicy: 'todo',
    });
    assert.equal(gate.ok, true, JSON.stringify(gate));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('C001 boundary: an excluded PX phase with 8+8 contracts is never a range candidate', () => {
  const pxTickets = [ticket(1, 8, { phaseId: -1 }), ticket(2, 8, { phaseId: -1 })];
  const plan = condensePlan({ id: -1, name: 'PX', nodeIds: [], tickets: pxTickets }, {}, BUDGET, {
    minContracts: 32,
    maxContracts: 64,
    mergeStatusPolicy: 'todo',
    components: COMPONENTS,
    excludedPhases: [-1],
  });
  assert.equal(plan.excluded, true);
  assert.equal(plan.before, 2);
  assert.equal(plan.after, 2);
  assert.deepEqual(plan.tickets.map((entry) => entry.contracts.length), [8, 8]);
});

test('C001 error: a non-excluded phase with no feasible 32..32 partition still fails named', () => {
  const tickets = [ticket(1, 20, { phaseId: 0 }), ticket(2, 20, { phaseId: 0 })];
  assert.throws(
    () => condensePlan({ id: 0, name: 'P0', nodeIds: [], tickets }, {}, BUDGET, {
      minContracts: 32,
      maxContracts: 32,
      mergeStatusPolicy: 'todo',
      components: COMPONENTS,
      excludedPhases: [-1],
    }),
    (error) => error.code === 'CONDENSE_CONTRACT_RANGE_INFEASIBLE',
  );
});


test('C001: excluded phase prose, history and authored fields stay byte-identical through condense', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px534-excluded-bytes-'));
  try {
    const px = ticket(1, 17, {
      phaseId: -1,
      title: 'PX retained with historical prose',
      notes: 'historical reference P9-9 and PX-2 remain authored',
      changes: [{ description: 'P9-9 remediation note' }],
      prerequisites: [{ package: 'pkg-other', ticket: 'P0-9', kind: 'implementation', source: 'boundary:b' }],
    });
    const todoA = ticket(1, 20, { phaseId: 0 });
    const todoB = ticket(2, 20, { phaseId: 0 });
    const document = {
      title: 'fixture',
      round: 1,
      metadata: { source: 'fixture', generatedAt: '2026-12-25' },
      identity: { excludedPhases: [-1], generation: 0, aliases: {} },
      phases: [
        { id: -1, name: 'PX', nodeIds: [], tickets: [px] },
        { id: 0, name: 'P0', nodeIds: [], tickets: [todoA, todoB] },
      ],
    };
    const ticketsPath = path.join(directory, 'Tickets.json');
    fs.writeFileSync(ticketsPath, `${JSON.stringify(document, null, 2)}\n`);
    const beforePx = JSON.stringify(document.phases[0]);
    const applied = await applyPlan({
      ticketsPath,
      budget: BUDGET,
      components: COMPONENTS,
      minContracts: 32,
      maxContracts: 64,
      mergeStatusPolicy: 'todo',
      verify: () => ({ ok: true }),
    });
    assert.equal(applied.ok, true, JSON.stringify(applied));
    const after = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    assert.equal(JSON.stringify(after.phases.find((phase) => phase.id === -1)), beforePx);
    const second = await applyPlan({
      ticketsPath,
      budget: BUDGET,
      components: COMPONENTS,
      minContracts: 32,
      maxContracts: 64,
      mergeStatusPolicy: 'todo',
      verify: () => ({ ok: true }),
    });
    assert.equal(second.ok, true, JSON.stringify(second));
    assert.equal(second.noChange, true);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
