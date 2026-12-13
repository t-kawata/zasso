#!/usr/bin/env node

/**
 * PX-503 C011 — one repair-namespace predicate; closure, merge and boundary gates
 * accept the same `repair:` contract and still reject a near-miss prefix.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const SCRIPTS = path.resolve(__dirname, '../../scripts');

const {
  REPAIR_CONTRACT_PREFIX,
  isRepairContract,
} = require(path.join(SCRIPTS, 'tickets/lib/repair-contracts.mjs'));
const { verifyClosure } = require(path.join(SCRIPTS, 'tickets/verify-ticket-closure.js'));
const { verifyMergedBoundaryContracts } = require(path.join(SCRIPTS, 'tickets/merge-contracts-to-tickets.js'));
const { checkBoundaryContracts } = require(path.join(SCRIPTS, 'sequences-slice/lib/unit-provenance.mjs'));

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function repairContract(sourceEdge = 'repair:PX-1') {
  return { id: 'C1', sourceEdge, precondition: 'p', postcondition: 'q', invariant: 'r' };
}

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function ticketWith(contract) {
  return { id: 1, phaseId: 0, nodeIds: ['N0001'], title: 't', status: 'todo', contracts: [contract] };
}

describe('repair contract parity (PX-503 C011)', () => {
  // @verifies C011
  test('C011: isRepairContract accepts the repair namespace and rejects a near-miss prefix', () => {
    assert.strictEqual(REPAIR_CONTRACT_PREFIX, 'repair:');
    assert.strictEqual(isRepairContract({ sourceEdge: 'repair:PX-1' }), true);
    assert.strictEqual(isRepairContract({ sourceEdge: 'repairing:PX-1' }), false);
    assert.strictEqual(isRepairContract({}), false);
  });

  // @verifies C011
  test('C011: closure, merge and boundary gates all accept the repair namespace', () => {
    const ticket = ticketWith(repairContract());
    const graph = { edges: [], nodes: [] };

    const closure = verifyClosure([{ ...ticket }], graph);
    assert.strictEqual(closure.errors.some((entry) => entry.code === 'INVENTED_TICKET_CONTRACT'), false);

    const mergeFindings = verifyMergedBoundaryContracts([{ ...ticket }], graph, []);
    assert.strictEqual(mergeFindings.some((entry) => entry.code === 'INVENTED_TICKET_CONTRACT'), false);

    const boundaryFindings = checkBoundaryContracts({
      registryBoundaryIds: [],
      graph,
      tickets: { phases: [{ id: 0, tickets: [{ ...ticket }] }] },
    });
    assert.strictEqual(boundaryFindings.some((entry) => entry.code === 'INVENTED_TICKET_CONTRACT'), false);
  });

  // @verifies C011
  test('C011: a near-miss prefix is still reported as invented', () => {
    const ticket = ticketWith(repairContract('repairing:PX-1'));
    const graph = { edges: [], nodes: [] };
    const closure = verifyClosure([{ ...ticket }], graph);
    assert.strictEqual(closure.errors.some((entry) => entry.code === 'INVENTED_TICKET_CONTRACT'), true);
    const mergeFindings = verifyMergedBoundaryContracts([{ ...ticket }], graph, []);
    assert.strictEqual(mergeFindings.some((entry) => entry.code === 'INVENTED_TICKET_CONTRACT'), true);
    const boundaryFindings = checkBoundaryContracts({
      registryBoundaryIds: [],
      graph,
      tickets: { phases: [{ id: 0, tickets: [{ ...ticket }] }] },
    });
    assert.strictEqual(boundaryFindings.some((entry) => entry.code === 'INVENTED_TICKET_CONTRACT'), true);
  });
});
