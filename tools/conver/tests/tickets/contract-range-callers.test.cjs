'use strict';

// @verifies C004 @verifies C007
/**
 * PX-533 — caller parity and the measured lowma P1 fixture result.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  normalizeContractRange,
} = require('../../.claude/scripts/tickets/lib/ticket-contract-range.js');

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
const V5_COMPONENTS = Object.freeze([
  'operations', 'sequenceSteps', 'ownedContracts', 'files',
  'testUnit', 'testIntegration', 'modules', 'contractCount',
]);

// Measured lowma-analytics-redb P1 fixture: 5 reviewed, 1 planned, 25 todo.
const P1 = [
  ['reviewed', 6, 24, 6], ['reviewed', 7, 24, 7], ['reviewed', 6, 24, 7],
  ['reviewed', 8, 24, 7], ['reviewed', 6, 25, 7], ['planned', 4, 24, 7],
  ['todo', 5, 24, 0], ['todo', 4, 24, 0], ['todo', 5, 24, 0], ['todo', 5, 24, 0],
  ['todo', 4, 24, 0], ['todo', 4, 24, 0], ['todo', 6, 24, 0], ['todo', 8, 24, 0],
  ['todo', 4, 24, 0], ['todo', 4, 24, 0], ['todo', 3, 24, 0], ['todo', 6, 24, 0],
  ['todo', 6, 24, 0], ['todo', 8, 24, 0], ['todo', 7, 24, 0], ['todo', 8, 24, 0],
  ['todo', 6, 24, 0], ['todo', 6, 24, 0], ['todo', 7, 24, 0], ['todo', 8, 24, 0],
  ['todo', 7, 24, 0], ['todo', 8, 24, 0], ['todo', 6, 24, 0], ['todo', 8, 24, 0],
  ['todo', 1, 3, 0],
];
const DUPLICATES_BY_TICKET = new Map([
  [11, ['C059']], [12, ['C059']], [14, ['C076']], [15, ['C076', 'C079']],
  [16, ['C079']], [18, ['C091']], [19, ['C091']], [20, ['C104']],
  [21, ['C104']], [22, ['C118']], [23, ['C118', 'C123']], [24, ['C123']],
]);

// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function p1Ticket(id, entry) {
  const [status, contractCount, testUnit, testIntegration] = entry;
  const duplicated = DUPLICATES_BY_TICKET.get(id) ?? [];
  const contracts = [];
  for (let index = 0; index < contractCount; index += 1) {
    const idValue = duplicated[index] ?? `P1-${id}-C${index}`;
    contracts.push({ id: idValue, sourceEdge: 'N0001→N0002', precondition: 'p', postcondition: 'q', invariant: 'r' });
  }
  return {
    id,
    phaseId: 1,
    status,
    title: `Omission remediation: ${contractCount} contract(s)`,
    contracts,
    testUnit: Array.from({ length: testUnit }, (_, i) => `omission-test:${id}:${i}`),
    testIntegration: Array.from({ length: testIntegration }, (_, i) => `IT:${id}:${i}`),
    omissionUnits: [{ group: `pkg|C${id}`, clauses: [`clause|pkg|C${id}|invariant|${id}`] }],
    testExceptions: [],
    nodeIds: [],
    default_files: [],
  };
}

test('C004: measured lowma P1 condenses to 16 tickets with 10 todo and 6 fixed non-todo', () => {
  const tickets = P1.map((entry, index) => p1Ticket(index + 1, entry));
  const result = normalizeContractRange(
    { phases: [{ id: 1, name: 'Omissions: canonical clause coverage', tickets }] },
    { minContracts: 8, maxContracts: 16, mergeStatusPolicy: 'todo', budget: V5_BUDGET, components: V5_COMPONENTS },
  );
  const output = result.document.phases[0].tickets;
  assert.equal(output.length, 16);
  assert.equal(output.filter((ticket) => ticket.status === 'todo').length, 10);
  assert.equal(output.filter((ticket) => ticket.status !== 'todo').length, 6);
  assert.deepEqual(output.filter((ticket) => ticket.status !== 'todo').map((ticket) => ticket.contracts.length), [6, 7, 6, 8, 6, 4]);
  assert.ok(output.filter((ticket) => ticket.status === 'todo').every((ticket) => ticket.contracts.length >= 8 && ticket.contracts.length <= 16));
  assert.equal(result.conservation.ok, true);
});

test('C004: the condense and find-omissions command documents describe the shared range', () => {
  for (const name of ['condense-tickets.md', 'condense-workspace.md']) {
    const text = fs.readFileSync(path.resolve(__dirname, '../../.claude/commands', name), 'utf8');
    assert.match(text, /32\s*(?:to|~|-)\s*64/i, name);
  }
});
