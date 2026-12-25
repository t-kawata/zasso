'use strict';

// @verifies C003
/**
 * PX-533 — omission planning uses the shared 8..16 contract range with duplicate
 * contract ids and project contracts.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  planOmissionTickets,
} = require('../../.claude/scripts/tickets/apply-omission-findings.js');
const {
  verifyOmissionPlan,
} = require('../../.claude/scripts/tickets/lib/omission-plan-gate.js');
const { CALIBRATED_WORKLOAD_COMPONENTS } = require('../../.claude/scripts/tickets/lib/ticket-workload.js');

const V5_BUDGET = Object.freeze({
  operations: 8,
  sequenceSteps: 8,
  ownedContracts: 4,
  files: 15,
  testUnit: 96,
  testIntegration: 6,
  modules: 4,
  contractCount: 16,
});

// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function clauseKey(contractId, element, i) {
  return `clause|pkg-alpha|${contractId}|${element}|${String(i).padStart(16, '0')}`;
}

// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function fixture(contracts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'px533-omission-'));
  fs.writeFileSync(path.join(dir, 'OMISSION-TICKET-NOTES.json'), JSON.stringify({
    version: 1,
    notes: 'Package-specific clause.',
    contracts: [{ id: 'contract-project-1', sourceEdge: 'project', precondition: 'p', postcondition: 'q', invariant: 'r' }],
  }));
  const clauses = [];
  const remainder = [];
  for (let index = 0; index < contracts; index += 1) {
    const contractId = `C${String(index + 1).padStart(3, '0')}`;
    const keys = [];
    for (const element of ['precondition', 'postcondition', 'invariant']) {
      const key = clauseKey(contractId, element, index);
      keys.push(key);
      clauses.push({ key, contractId, element, text: `${contractId} ${element}`, owners: ['P0-1'], source: 'N0001->N0002' });
    }
    remainder.push({
      key: keys[0],
      clauses: keys,
      contractId,
      group: `pkg-alpha|${contractId}`,
      owner: 'P0-1',
      blockingClass: 'test-missing',
    });
  }
  return { dir, inventory: { scope: 'pkg-alpha', clauses }, remainder };
}

test('C003: omission planner applies project contracts and shared range policy', () => {
  const { dir, inventory, remainder } = fixture(19);
  try {
    const plan = planOmissionTickets({
      remainder,
      inventory,
      ticketsData: { phases: [] },
      phases: [],
      budget: V5_BUDGET,
      components: [...CALIBRATED_WORKLOAD_COMPONENTS],
      minContracts: 8,
      maxContracts: 16,
      context: {},
      projectDir: dir,
    });
    assert.ok(plan.created.length >= 2);
    assert.equal(plan.created.every((ticket) => ticket.contracts.some((c) => c.id === 'contract-project-1')), true);
    assert.equal(plan.created.every((ticket) => ticket.omissionUnits.length > 0 && ticket.testUnit.length > 0), true);
    const last = plan.created[plan.created.length - 1];
    for (const ticket of plan.created) {
      assert.ok(ticket.contracts.length <= 16);
      if (ticket !== last) assert.ok(ticket.contracts.length >= 8);
    }
    const addedKeys = plan.created.map((ticket) => `P${ticket.phaseId}-${ticket.id}`);
    const gate = verifyOmissionPlan({
      before: { phases: [] },
      candidate: plan.ticketsData,
      addedKeys,
      artifacts: {
        coverage: { clauses: inventory.clauses.map((clause) => ({ key: clause.key, status: 'TEST_MISSING' })) },
        budget: V5_BUDGET,
        components: [...CALIBRATED_WORKLOAD_COMPONENTS],
        minContracts: 8,
        maxContracts: 16,
        mergeStatusPolicy: 'todo',
        repairs: { records: [...plan.repairs, ...plan.unprojectable] },
        context: {},
      },
    });
    assert.equal(gate.ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
