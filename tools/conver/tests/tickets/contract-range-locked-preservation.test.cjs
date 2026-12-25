'use strict';

// @verifies C007 @verifies C002
/**
 * PX-533 — locked tickets stay byte-stable through range condensation and
 * identity-only alias repair never rewrites ticket data.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  normalizeContractRange,
} = require('../../.claude/scripts/tickets/lib/ticket-contract-range.js');
const {
  applyPlan,
} = require('../../.claude/scripts/tickets/condense-tickets.js');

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

/** One ticket with a contract count and status. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function ticket(id, status, contractCount, overrides = {}) {
  return {
    id,
    phaseId: 0,
    status,
    title: `ticket-${id}`,
    contracts: Array.from({ length: contractCount }, (_, index) => ({
      id: `C${String(id * 100 + index).padStart(3, '0')}`,
      sourceEdge: `N0001→N0002`,
      precondition: `pre-${id}-${index}`,
      postcondition: `post-${id}-${index}`,
      invariant: `inv-${id}-${index}`,
    })),
    testUnit: [`UT:${id}`],
    testIntegration: [],
    nodeIds: [],
    default_files: [],
    changes: [{ before: `before-${id}`, after: `after-${id}`, description: `change-${id}` }],
    notes: `Notes for P0-${id}`,
    ...overrides,
  };
}

test('C007: a locked reviewed ticket at any array position stays byte-identical during range normalization', () => {
  const reviewed = ticket(2, 'reviewed', 6);
  const before = JSON.stringify(reviewed);
  const document = {
    phases: [{ id: 0, tickets: [ticket(1, 'todo', 8), reviewed, ticket(3, 'todo', 4), ticket(4, 'todo', 4)] }],
  };

  const result = normalizeContractRange(document, {
    minContracts: 8,
    maxContracts: 16,
    mergeStatusPolicy: 'todo',
    budget: V5_BUDGET,
    components: V5_COMPONENTS,
  });

  const output = result.document.phases[0].tickets;
  assert.equal(output.length, 3);
  assert.equal(JSON.stringify(output[1]), before);
  assert.equal(output[1].splitReason, undefined);
  assert.equal(result.conservation.ok, true);
});

test('C007: normalization with only invalid aliases reports no change and leaves ticket data untouched', () => {
  const document = {
    phases: [{ id: 0, tickets: [ticket(1, 'reviewed', 6)] }],
    identity: {
      generation: 1,
      aliases: { 'P0-1@g0': 'P0-1', 'P0-2@g0': 'P0-9' },
      excludedPhases: [-1],
    },
  };
  const result = normalizeContractRange(document, {
    minContracts: 8,
    maxContracts: 16,
    mergeStatusPolicy: 'todo',
    budget: V5_BUDGET,
    components: V5_COMPONENTS,
  });

  assert.equal(result.changed, false);
  assert.deepEqual(result.document.phases, document.phases);
  assert.deepEqual(result.document.identity, document.identity);
});

test('C002: applyPlan preserves a reviewed ticket contract and history when a later todo ticket condenses', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px533-locked-'));
  try {
    const reviewed = ticket(1, 'reviewed', 1, {
      nodeIds: ['N0001', 'N0002'],
      contracts: [{ id: 'C001', sourceEdge: 'N0001→N0002', precondition: 'authored pre', postcondition: 'authored post', invariant: 'authored inv' }],
      prerequisites: [{ ticket: 'P0-2', kind: 'implementation', source: 'graph:depends_on:N0002->N0001' }],
    });
    const firstTodo = ticket(2, 'todo', 4, { nodeIds: ['N0003'] });
    const secondTodo = ticket(3, 'todo', 4, { nodeIds: ['N0004'] });
    const document = {
      title: 'fixture',
      round: 1,
      metadata: { source: 'fixture', generatedAt: '2026-12-25' },
      phases: [{
        id: 0,
        name: 'P0',
        summary: 'fixture',
        tickets: [reviewed, firstTodo, secondTodo],
      }],
    };
    fs.writeFileSync(path.join(directory, 'Tickets.json'), `${JSON.stringify(document, null, 2)}\n`);
    fs.writeFileSync(path.join(directory, 'RFC-GRAPH.json'), `${JSON.stringify({
      sourceFile: 'RFC.md',
      nodes: [
        { id: 'N0001', title: 'one' },
        { id: 'N0002', title: 'two' },
        { id: 'N0003', title: 'three' },
        { id: 'N0004', title: 'four' },
      ],
      edges: [{
        type: 'depends_on',
        from: 'N0002',
        to: 'N0001',
        contracts: [{ id: 'C001', precondition: 'graph pre', postcondition: 'graph post', invariant: 'graph inv' }],
      }],
    }, null, 2)}\n`);
    fs.writeFileSync(path.join(directory, 'RFC-Dirs-Tree.json'), `${JSON.stringify({ distribution: { units: {} } })}\n`);
    fs.writeFileSync(path.join(directory, 'SEQUENCES.json'), `${JSON.stringify({
      packageId: 'pkg-locked',
      ownedOperationUnits: [],
      ownedSequenceUnits: [],
      crossBoundarySequenceUnits: [],
      obligationUnits: [],
    })}\n`);

    const result = await applyPlan({
      ticketsPath: path.join(directory, 'Tickets.json'),
      verify: () => ({ ok: true }),
    });
    assert.equal(result.ok, true, JSON.stringify(result));

    const after = JSON.parse(fs.readFileSync(path.join(directory, 'Tickets.json'), 'utf8'));
    const afterReviewed = after.phases[0].tickets.find((ticket) => ticket.status === 'reviewed');
    const afterTodo = after.phases[0].tickets.find((ticket) => ticket.status === 'todo');
    assert.equal(after.phases[0].tickets.length, 2);
    assert.equal(afterReviewed.status, 'reviewed');
    assert.deepEqual(afterReviewed.contracts, reviewed.contracts);
    assert.equal(afterReviewed.prerequisites[0].ticket, 'P0-1');
    assert.deepEqual(afterReviewed.changes, reviewed.changes);
    assert.equal(afterReviewed.notes, 'Notes for P0-2');
    assert.equal(afterReviewed.splitReason, undefined);
    assert.equal(afterTodo.contracts.length, 8);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('C002: applyPlan repairs only invalid identity aliases without rewriting ticket data', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px533-identity-'));
  try {
    const reviewed = ticket(1, 'reviewed', 6);
    const document = {
      title: 'fixture',
      round: 1,
      metadata: { source: 'fixture', generatedAt: '2026-12-25' },
      phases: [{ id: 0, name: 'P0', summary: 'fixture', tickets: [reviewed] }],
      identity: {
        generation: 1,
        aliases: { 'P0-1@g0': 'P0-1', 'P0-9@g0': 'P0-9' },
        excludedPhases: [-1],
      },
    };
    fs.writeFileSync(path.join(directory, 'Tickets.json'), `${JSON.stringify(document, null, 2)}\n`);

    const result = await applyPlan({
      ticketsPath: path.join(directory, 'Tickets.json'),
      verify: () => ({ ok: true }),
    });
    assert.equal(result.ok, true);
    assert.equal(result.identityRepaired, true);

    const after = JSON.parse(fs.readFileSync(path.join(directory, 'Tickets.json'), 'utf8'));
    assert.deepEqual(after.phases, document.phases);
    assert.deepEqual(after.identity.aliases, { 'P0-1@g0': 'P0-1' });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
