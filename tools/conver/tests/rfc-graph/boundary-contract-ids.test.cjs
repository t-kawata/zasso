'use strict';

// Contract-id allocation and boundary projection across a registry over 100 rows.
// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.

const { describe, test } = require('node:test');
const assert = require('node:assert');
const {
  contractIdFor,
  reverseContractIdFor,
  projectBoundaryContracts,
} = require('../../.claude/scripts/rfc-graph/project-boundary-contracts.js');

const ID_PATTERN = /^C[0-9]{3}$/;
const FIRST_HUNDRED = 100;
const REGISTRY_ROWS = 156;

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function localNode(id, boundaryId) {
  return {
    id,
    title: id,
    kind: 'api_contract',
    summary: id,
    slug: id.toLowerCase(),
    headingRefs: [{ refId: 'REF001', heading: 3, texts: [id] }],
    unitIds: [`ctr-${boundaryId}`],
  };
}

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function edge(from, to) {
  return {
    from,
    to,
    type: 'depends_on',
    attributes: { strength: 'hard', bidirectional: false },
    contracts: [{ id: 'C001', precondition: 'a', postcondition: 'b', invariant: 'c' }],
  };
}

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function registryRow(boundaryId) {
  return {
    boundary_id: boundaryId,
    clauses: {
      preconditions: [`pre-${boundaryId}`],
      postconditions: [`post-${boundaryId}`],
      invariants: [`inv-${boundaryId}`],
    },
  };
}

describe('boundary contract ids', () => {
  test('forward ids stay three digits and unique across the registry', () => {
    const ids = [];
    for (let index = 0; index < REGISTRY_ROWS; index += 1) ids.push(contractIdFor(index));
    for (const id of ids) assert.match(id, ID_PATTERN);
    assert.equal(new Set(ids).size, ids.length);
  });

  test('forward ids for the first hundred rows keep the established base', () => {
    for (let index = 0; index < FIRST_HUNDRED; index += 1) {
      assert.equal(contractIdFor(index), `C${900 + index}`);
    }
  });

  test('reverse ids stay three digits and disjoint from every forward id', () => {
    const forward = new Set();
    const reverse = [];
    for (let index = 0; index < REGISTRY_ROWS; index += 1) {
      forward.add(contractIdFor(index));
      reverse.push(reverseContractIdFor(index));
    }
    for (const id of reverse) assert.match(id, ID_PATTERN);
    assert.equal(new Set(reverse).size, reverse.length);
    for (const id of reverse) assert.equal(forward.has(id), false);
  });

  test('the allocator refuses a row the three-digit space cannot hold', () => {
    assert.throws(() => contractIdFor(200), /CONTRACT_ID_COLLISION/);
    assert.throws(() => reverseContractIdFor(200), /CONTRACT_ID_COLLISION/);
  });

  test('a row past index 99 still projects a three-digit id', () => {
    const registry = [];
    for (let index = 0; index < 135; index += 1) registry.push(registryRow(`foreign-${index}`));
    registry[2] = registryRow('boundary-002');
    registry[134] = registryRow('boundary-999');

    const graph = {
      nodes: [
        localNode('N0001', 'boundary-002'),
        localNode('N0002', 'boundary-999'),
        localNode('N0003', 'foreign'),
      ],
      edges: [edge('N0001', 'N0003'), edge('N0003', 'N0002')],
    };

    const projected = projectBoundaryContracts({ graph, registry });
    const ids = projected.edges
      .flatMap((candidate) => candidate.contracts)
      .map((contract) => contract.id)
      .filter((id) => id !== 'C001');

    assert.strictEqual(ids.length, 2, `both local rows project: ${ids}`);
    assert.ok(ids.includes('C902'), `the in-range row keeps C902: ${ids}`);
    for (const id of ids) assert.match(id, /^C[0-9]{3}$/);
    assert.strictEqual(new Set(ids).size, ids.length);
  });

  test('a local row at the first unallocatable index is a named refusal', () => {
    const registry = [];
    for (let index = 0; index <= 200; index += 1) registry.push(registryRow(`boundary-${index}`));

    const nodes = [{ id: 'HUB' }, localNode('B200', 'boundary-200')];
    const edges = [edge('HUB', 'B200')];

    assert.throws(
      () => projectBoundaryContracts({ graph: { nodes, edges }, registry }),
      (error) => error.code === 'CONTRACT_ID_COLLISION',
    );
  });
});
