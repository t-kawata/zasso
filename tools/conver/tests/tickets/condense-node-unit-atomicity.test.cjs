'use strict';

/**
 * Node-unit atomicity across contract-range splitting.
 *
 * A graph node carries every boundary unit it owns. Splitting a ticket or a run
 * across contract chunks must keep a node and all units it carries in one slice.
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

/** A rule-shaped contract list with no authored prose noise. */
function plainContracts(count, prefix) {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}${index}`,
    precondition: 'p',
    postcondition: 'q',
    invariant: 'r',
  }));
}

/** Boundary unit records carried by one graph node. */
function boundaryUnits(boundaries, nodeId) {
  return boundaries.map((boundary) => ({
    unitId: `ctr-boundary-${boundary}`,
    kind: 'contract',
    role: 'consumer',
    placement: { nodeIds: [nodeId], paths: ['src/x.rs'] },
    obligation: {
      mode: 'obligation',
      relation: 'carries',
      subject: `boundary-${boundary}`,
      direction: 'consumes',
      counterpart: 'pkg-0002',
    },
    obligationDigest: 'd',
    specRefs: [{ path: 'RFC.md', line: 0, quote: `ctr-boundary-${boundary}` }],
  }));
}

/** Ticket with one node whose 31 boundary contracts straddle a 64-entry slice boundary. */
function straddlingFixture() {
  const small = {
    id: 1,
    phaseId: 0,
    status: 'todo',
    title: 'Small',
    nodeIds: [],
    default_files: ['a.rs'],
    contracts: plainContracts(20, 'A'),
    testUnit: ['UT: small'],
    testIntegration: [],
    testExceptions: [],
    acceptanceCriteria: ['AC'],
  };
  const boundaries = Array.from({ length: 31 }, (_, index) => 140 + index);
  const contracts = plainContracts(112, 'T');
  for (let index = 0; index < boundaries.length; index += 1) {
    const boundary = boundaries[index];
    contracts[78 + index] = {
      id: `contract-boundary-${boundary}`,
      boundaryId: `boundary-${boundary}`,
      registryContractId: `contract-boundary-${boundary}`,
      precondition: 'p',
      postcondition: 'q',
      invariant: 'r',
    };
  }
  const units = boundaryUnits(boundaries, 'N0014');
  const large = {
    id: 2,
    phaseId: 0,
    status: 'todo',
    title: 'Large',
    nodeIds: ['N0014', ...units.map((unit) => unit.unitId)],
    default_files: ['b.rs'],
    contracts,
    distribution: {
      sourceMapDigest: 'm',
      sourceViewDigest: 'v',
      units,
      digest: null,
    },
    testUnit: ['UT: large'],
    testIntegration: [],
    testExceptions: [],
    acceptanceCriteria: ['AC'],
  };
  const graph = {
    nodes: [{ id: 'N0014', unitIds: units.map((unit) => unit.unitId) }],
    edges: [],
  };
  return { small, large, graph, boundaries };
}

test('a node and all boundary units it carries stay in one slice across a 64-contract boundary', () => {
  const { small, large, graph, boundaries } = straddlingFixture();
  const result = normalizeContractRange(
    { phases: [{ id: 0, nodeIds: ['N0014'], tickets: [small, large] }] },
    {
      minContracts: 32,
      maxContracts: 64,
      mergeStatusPolicy: 'todo',
      budget: V5_BUDGET,
      components: V5_COMPONENTS,
      context: { graph },
    },
  );
  const tickets = result.document.phases[0].tickets;
  const carriers = tickets.filter((ticket) => (ticket.nodeIds ?? []).includes('N0014'));
  assert.ok(carriers.length >= 1);
  for (const carrier of carriers) {
    const units = new Set((carrier.distribution?.units ?? []).map((unit) => unit.unitId));
    for (const boundary of boundaries) {
      assert.equal(units.has(`ctr-boundary-${boundary}`), true, `ticket ${carrier.id} misses ctr-boundary-${boundary}`);
    }
  }
  const allContracts = tickets.flatMap((ticket) => (ticket.contracts ?? []).map((contract) => contract.id));
  assert.equal(new Set(allContracts).size, 132);
  assert.equal(allContracts.length, 132);
  assert.equal(result.conservation.ok, true, JSON.stringify(result.conservation.findings));
});

test('an atomic node unit cluster wider than the maximum fails named before any write', () => {
  const boundaries = Array.from({ length: 70 }, (_, index) => 200 + index);
  const contracts = boundaries.map((boundary) => ({
    id: `contract-boundary-${boundary}`,
    boundaryId: `boundary-${boundary}`,
    registryContractId: `contract-boundary-${boundary}`,
    precondition: 'p',
    postcondition: 'q',
    invariant: 'r',
  }));
  const units = boundaryUnits(boundaries, 'N0020');
  const ticket = {
    id: 1,
    phaseId: 0,
    status: 'todo',
    title: 'Wide node',
    nodeIds: ['N0020', ...units.map((unit) => unit.unitId)],
    default_files: ['a.rs'],
    contracts,
    distribution: { sourceMapDigest: 'm', sourceViewDigest: 'v', units, digest: null },
    testUnit: ['UT'],
    testIntegration: [],
    testExceptions: [],
    acceptanceCriteria: ['AC'],
  };
  const wideGraph = {
    nodes: [{ id: 'N0020', unitIds: units.map((unit) => unit.unitId) }],
    edges: [],
  };
  assert.throws(
    () => normalizeContractRange(
      { phases: [{ id: 0, nodeIds: ['N0020'], tickets: [ticket] }] },
      {
        minContracts: 32,
        maxContracts: 64,
        mergeStatusPolicy: 'todo',
        budget: V5_BUDGET,
        components: V5_COMPONENTS,
        context: { graph: wideGraph },
      },
    ),
    (error) => error.code === 'CONDENSE_NODE_UNITS_EXCEED_RANGE' || error.code === 'CONDENSE_NODE_UNITS_SPLIT',
  );
});
