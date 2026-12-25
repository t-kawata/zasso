'use strict';

/**
 * PX-534 C003 — fallback repartition preserves zero-contract tickets and allocates
 * nodes and distribution units from one shared decision.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { normalizeContractRange } = require('../../.claude/scripts/tickets/lib/ticket-contract-range.js');

const V5_BUDGET = Object.freeze({
  operations: 8,
  sequenceSteps: 8,
  ownedContracts: 4,
  files: 15,
  testUnit: 384,
  testIntegration: 6,
  modules: 4,
  contractCount: 64,
});
const V5_COMPONENTS = Object.freeze([
  'operations', 'sequenceSteps', 'ownedContracts', 'files',
  'testUnit', 'testIntegration', 'modules', 'contractCount',
]);

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function contracts(count, prefix = 'C', overrides = {}) {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}${String(index + 1).padStart(3, '0')}`,
    sourceEdge: 'N0001->N0002',
    precondition: 'p',
    postcondition: 'q',
    invariant: 'r',
    ...overrides,
  }));
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function sourceTicket() {
  const list = contracts(67);
  list[0] = { ...list[0], boundaryId: 'boundary-001', registryContractId: 'contract-boundary-001' };
  return {
    id: 1,
    phaseId: 0,
    status: 'todo',
    title: 'Oversized source',
    nodeIds: ['N0001', 'ctr-boundary-001'],
    default_files: ['src/a.rs'],
    contracts: list,
    distribution: {
      sourceMapDigest: 'map-digest',
      sourceViewDigest: 'view-digest',
      units: [{
        unitId: 'ctr-boundary-001',
        kind: 'contract',
        role: null,
        placement: { nodeIds: ['N0001'], paths: ['src/a.rs'] },
        obligation: { mode: 'obligation', relation: 'carries', subject: 'boundary-001', direction: 'consumes', counterpart: 'pkg-0002' },
        obligationDigest: 'old',
        specRefs: [{ path: 'RFC.md', line: 1, quote: 'boundary-001' }],
      }],
      digest: null,
    },
    testUnit: ['UT: C001'],
    testIntegration: ['IT: C001'],
    testExceptions: [],
    acceptanceCriteria: ['AC'],
  };
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function zeroTicket() {
  return {
    id: 2,
    phaseId: 0,
    status: 'todo',
    title: 'Zero contract record',
    nodeIds: [],
    default_files: [],
    contracts: [],
    testUnit: ['UT: record'],
    testIntegration: [],
    testExceptions: [],
    acceptanceCriteria: ['AC record'],
  };
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function graphWithBoundary() {
  return {
    nodes: [
      { id: 'N0001', unitIds: ['ctr-boundary-001'] },
      { id: 'N0002', unitIds: [] },
    ],
    edges: [],
  };
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function runNormalize(tickets, graph) {
  return normalizeContractRange(
    { phases: [{ id: 0, name: 'P0', nodeIds: [], tickets }] },
    {
      minContracts: 32,
      maxContracts: 64,
      mergeStatusPolicy: 'todo',
      budget: V5_BUDGET,
      components: V5_COMPONENTS,
      context: { graph },
    },
  );
}

test('C003: repartition preserves zero-contract tickets, every contract, node and boundary unit', () => {
  const result = runNormalize([sourceTicket(), zeroTicket()], graphWithBoundary());
  const tickets = result.document.phases[0].tickets;
  assert.ok(tickets.some((ticket) => ticket.title === 'Zero contract record' && ticket.contracts.length === 0));
  assert.equal(new Set(tickets.flatMap((ticket) => ticket.contracts.map((contract) => contract.id))).size, 67);
  assert.equal(tickets.flatMap((ticket) => ticket.contracts).length, 67);
  const carrier = tickets.find((ticket) => (ticket.nodeIds ?? []).includes('N0001'));
  assert.ok(carrier);
  assert.ok((carrier.distribution?.units ?? []).some((unit) => unit.unitId === 'ctr-boundary-001'));
  assert.equal(tickets.some((ticket) => (ticket.nodeIds ?? []).includes('ctr-boundary-001') && ticket !== carrier), false);
  const splitSources = new Set(tickets.flatMap((ticket) => ticket.splitFrom?.sources ?? []));
  assert.ok(splitSources.has('P0-1'));
  for (const ticket of tickets.filter((entry) => entry.splitFrom)) {
    assert.equal(ticket.splitFrom.sourceKey, 'P0-1');
    assert.equal(ticket.splitFrom.sourceId, 1);
    assert.ok(Array.isArray(ticket.splitFrom.sources) && ticket.splitFrom.sources.length > 0);
  }
  assert.equal(result.conservation.ok, true, JSON.stringify(result.conservation.findings));
  assert.equal(result.referenceAudit.ok, true, JSON.stringify(result.referenceAudit.findings));
});

test('C003 error: conflicting duplicate contract ids across sliced sources fail named', () => {
  const first = {
    id: 1,
    phaseId: 0,
    status: 'todo',
    title: 'First',
    nodeIds: [],
    default_files: [],
    contracts: contracts(20, 'A', { precondition: 'p1' }),
    testUnit: ['UT 1'],
    testIntegration: [],
  };
  const second = {
    id: 2,
    phaseId: 0,
    status: 'todo',
    title: 'Second',
    nodeIds: [],
    default_files: [],
    contracts: [{ id: 'A001', sourceEdge: 'N0001->N0002', precondition: 'DIFFERENT', postcondition: 'q', invariant: 'r' }, ...contracts(19, 'B')],
    testUnit: ['UT 2'],
    testIntegration: [],
  };
  const third = {
    id: 3,
    phaseId: 0,
    status: 'todo',
    title: 'Third',
    nodeIds: [],
    default_files: [],
    contracts: contracts(20, 'C'),
    testUnit: ['UT 3'],
    testIntegration: [],
  };
  assert.throws(
    () => normalizeContractRange(
      { phases: [{ id: 0, name: 'P0', nodeIds: [], tickets: [first, second, third] }] },
      { minContracts: 32, maxContracts: 32, mergeStatusPolicy: 'todo', budget: V5_BUDGET, components: V5_COMPONENTS },
    ),
    (error) => error.code === 'DUPLICATE_CONTRACT_ID',
  );
});

test('C003 error: a graph-carried boundary unit with no existing unit record fails named', () => {
  const source = sourceTicket();
  source.distribution = { ...source.distribution, units: [], digest: null };
  assert.throws(
    () => runNormalize([source, zeroTicket()], graphWithBoundary()),
    (error) => error.code === 'CONDENSE_UNIT_RECORD_MISSING',
  );
});


test('C003: nested splitFrom sources survive a later split provenance', () => {
  const source = sourceTicket();
  source.splitFrom = {
    sourceKey: 'P0-0',
    sourceId: 5,
    contractIds: ['C001'],
    sources: ['P0-0', 'P0-7'],
  };
  const result = runNormalize([source, zeroTicket()], graphWithBoundary());
  const derived = result.document.phases[0].tickets.filter((ticket) => ticket.splitFrom);
  assert.ok(derived.length > 0);
  for (const ticket of derived) {
    assert.ok(ticket.splitFrom.sources.includes('P0-0'), JSON.stringify(ticket.splitFrom));
    assert.ok(ticket.splitFrom.sources.includes('P0-7'), JSON.stringify(ticket.splitFrom));
  }
});
