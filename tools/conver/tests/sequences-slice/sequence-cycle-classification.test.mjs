// PX-506 review finding: a sequence data cycle is a workflow fact, not an
// implementation-order impossibility. Only the edges inside a non-trivial ticket
// component are demoted to display; acyclic sequence edges still gate.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  checkPlacement,
  evaluatePrerequisites,
  ticketPrerequisites,
} from '../../.claude/scripts/sequences-slice/lib/implementation-order.mjs';
import { detectTicketPrerequisiteCycle } from '../../.claude/scripts/sequences-slice/lib/implementation-order.mjs';

/** One ticket with its operation distribution. */
// [::TICKET::] PX-505, PX-506, PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505|PX-506|PX-507)' --for-spec --no-implementation-order`.
function ticket(id, operationIds) {
  return {
    id,
    phaseId: 0,
    distribution: {
      units: operationIds.map((operationId) => ({
        unitId: `op-${operationId}`,
        kind: 'operation',
        obligation: { mode: 'implement' },
      })),
    },
  };
}

/** One sequence step. */
// [::TICKET::] PX-505, PX-506, PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505|PX-506|PX-507)' --for-spec --no-implementation-order`.
function step(id, operation, order, contract) {
  return { id, stepId: id, sequence: 'S', operation, order, contract };
}

/**
 * Two packages whose coarse tickets each own operations on both sides of one
 * linear sequence. That grouping is a two-ticket cycle; the sequence edges are
 * display, while an acyclic same-package edge remains an implementation wait.
 */
// [::TICKET::] PX-505, PX-506, PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505|PX-506|PX-507)' --for-spec --no-implementation-order`.
function fixture() {
  const providerTicket = ticket(1, ['a1', 'a2', 'a3']);
  const localConsumer = ticket(2, ['a4']);
  const foreignTicket = ticket(1, ['b1']);
  const operationOwners = new Map([
    ['a1', {
      packageId: 'pkg-1',
      implementerPackageIds: ['pkg-1'],
      implementerTicketKeys: { 'pkg-1': 'P0-1' },
      ticketKey: 'P0-1',
    }],
    ['a2', {
      packageId: 'pkg-1',
      implementerPackageIds: ['pkg-1'],
      implementerTicketKeys: { 'pkg-1': 'P0-1' },
      ticketKey: 'P0-1',
    }],
    ['a3', {
      packageId: 'pkg-1',
      implementerPackageIds: ['pkg-1'],
      implementerTicketKeys: { 'pkg-1': 'P0-1' },
      ticketKey: 'P0-1',
    }],
    ['a4', {
      packageId: 'pkg-1',
      implementerPackageIds: ['pkg-1'],
      implementerTicketKeys: { 'pkg-1': 'P0-2' },
      ticketKey: 'P0-2',
    }],
    ['b1', {
      packageId: 'pkg-2',
      implementerPackageIds: ['pkg-2'],
      implementerTicketKeys: { 'pkg-2': 'P0-1' },
      ticketKey: 'P0-1',
    }],
  ]);
  const artifact = {
    sequences: [{ id: 'S', outcome: 'realized' }],
    steps: [
      step('s1', 'a1', 1, { produces: ['object:x'], consumes: [] }),
      step('s2', 'b1', 2, { produces: ['object:y'], consumes: ['object:x'] }),
      step('s3', 'a2', 3, { produces: [], consumes: ['object:y'] }),
      step('s4', 'a3', 4, { produces: ['object:q'], consumes: [] }),
      step('s5', 'a4', 5, { produces: [], consumes: ['object:q'] }),
    ],
  };
  return { providerTicket, localConsumer, foreignTicket, operationOwners, artifact };
}

test('a cross-package sequence cycle is demoted to display', () => {
  const { providerTicket, localConsumer, foreignTicket, operationOwners, artifact } = fixture();
  const first = ticketPrerequisites({
    tickets: [providerTicket, localConsumer],
    graph: { edges: [] },
    artifact,
    operationOwners,
    packageId: 'pkg-1',
  });
  const second = ticketPrerequisites({
    tickets: [foreignTicket],
    graph: { edges: [] },
    artifact,
    operationOwners,
    packageId: 'pkg-2',
  });

  const firstEntry = first.prerequisites.get('P0-1')
    .find((entry) => entry.package === 'pkg-2');
  const secondEntry = second.prerequisites.get('P0-1')
    .find((entry) => entry.package === 'pkg-1');
  assert.equal(firstEntry.ordering, 'display');
  assert.equal(secondEntry.ordering, 'display');
  assert.equal(first.crossPackageTicketEdges.length, 0);
  assert.equal(second.crossPackageTicketEdges.length, 0);
  assert.equal(detectTicketPrerequisiteCycle(first.crossPackageTicketEdges).ok, true);
  assert.equal(detectTicketPrerequisiteCycle(second.crossPackageTicketEdges).ok, true);

  const awaited = evaluatePrerequisites({
    prerequisites: first.prerequisites.get('P0-1'),
    samePackageStatuses: new Map(),
    packageStatuses: new Map([['pkg-2', [{ ticket: 'P0-1', status: 'todo', implements: true }]]]),
  });
  assert.equal(awaited.ok, true);
});

test('an acyclic sequence edge stays an implementation wait', () => {
  const { providerTicket, localConsumer, operationOwners, artifact } = fixture();
  const result = ticketPrerequisites({
    tickets: [providerTicket, localConsumer],
    graph: { edges: [] },
    artifact,
    operationOwners,
    packageId: 'pkg-1',
  });
  const entry = result.prerequisites.get('P0-2')
    .find((candidate) => candidate.ticket === 'P0-1');
  assert.equal(entry.ordering, undefined);
  const placement = checkPlacement({
    tickets: [providerTicket, localConsumer],
    packageId: 'pkg-1',
    packageOrder: { 'pkg-1': 0 },
  });
  assert.equal(placement.ok, true);
  const awaited = evaluatePrerequisites({
    prerequisites: [entry],
    samePackageStatuses: new Map([['P0-1', 'todo']]),
  });
  assert.equal(awaited.ok, false);
});
