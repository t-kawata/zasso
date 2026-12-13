// PX-504 @verifies C001 C002 C003 C004 C005
//
// The package order is the architectural order. A sequence data relation is a
// ticket-level prerequisite, not a package edge, and it names the provider ticket.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  PREREQUISITE_CODES,
  checkPlacement,
  deriveOrderingPrecedence,
  derivePackagePrecedence,
  detectTicketPrerequisiteCycle,
  evaluatePrerequisites,
  prerequisiteKey,
  ticketPrerequisites,
} from '../../.claude/scripts/sequences-slice/lib/implementation-order.mjs';

// [::TICKET::] PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
function alternatingArtifact() {
  return {
    sequences: [{ id: 'e-s1' }],
    steps: [
      { id: 'st-a', sequence: 'e-s1', operation: 'op-a', contract: { produces: ['object:a'], consumes: [] } },
      { id: 'st-b', sequence: 'e-s1', operation: 'op-b', contract: { produces: [], consumes: ['object:a'] } },
    ],
  };
}

// [::TICKET::] PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
function alternatingOwners() {
  return new Map([
    ['op-a', { packageId: 'pkg-1', implementerPackageIds: ['pkg-1'] }],
    ['op-b', { packageId: 'pkg-2', implementerPackageIds: ['pkg-2'] }],
  ]);
}

// [::TICKET::] PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
function treeManifestWithBuildEdge() {
  return { dependencies: { dag: { canonical_edges: [{ from: 'pkg-2', to: 'pkg-1' }] } } };
}

test('C001: the ordering projection excludes sequence edges while the display set keeps them', () => {
  const input = {
    treeManifest: treeManifestWithBuildEdge(),
    registry: [],
    artifact: alternatingArtifact(),
    operationOwners: alternatingOwners(),
  };
  const display = derivePackagePrecedence(input);
  const ordering = deriveOrderingPrecedence(input);
  assert.ok(display.edges.some((edge) => edge.kind === 'sequence'));
  assert.equal(ordering.edges.some((edge) => edge.kind === 'sequence'), false);
  assert.ok(ordering.edges.some((edge) => edge.kind === 'build'));
  assert.deepEqual(display.orderingEdges, ordering.edges);
});

test('C002: a cross-package sequence edge names the provider ticket and keeps entries distinct', () => {
  const tickets = [{
    id: 1,
    phaseId: 0,
    title: 'consumer',
    status: 'todo',
    nodeIds: ['N0002'],
    distribution: { units: [{ unitId: 'op-op-b', kind: 'operation', obligation: { mode: 'implement' } }] },
  }];
  const operationOwners = new Map([
    ['op-a', { packageId: 'pkg-1', implementerPackageIds: ['pkg-1'], implementerTicketKeys: { 'pkg-1': 'P0-9' } }],
    ['op-b', { packageId: 'pkg-2', implementerPackageIds: ['pkg-2'], ticketKey: 'P0-1' }],
  ]);
  const result = ticketPrerequisites({
    tickets,
    graph: { edges: [] },
    artifact: alternatingArtifact(),
    operationOwners,
    packageId: 'pkg-2',
    treeManifest: { dependencies: { dag: { canonical_edges: [] } } },
  });
  const entries = result.prerequisites.get('P0-1');
  assert.deepEqual(entries.find((entry) => entry.source === 'sequence:e-s1:st-a->st-b'), {
    package: 'pkg-1',
    ticket: 'P0-9',
    kind: 'implementation',
    source: 'sequence:e-s1:st-a->st-b',
    ordering: 'display',
  });
  assert.deepEqual(result.crossPackageTicketEdges, []);
  assert.deepEqual(result.sequenceTicketEdges, [{
    providerPackage: 'pkg-1',
    providerTicket: 'P0-9',
    consumerPackage: 'pkg-2',
    consumerTicket: 'P0-1',
    source: 'sequence:e-s1:st-a->st-b',
  }]);
  assert.notEqual(
    prerequisiteKey({ package: 'pkg-1', ticket: 'P0-1', kind: 'implementation', source: 's' }),
    prerequisiteKey({ package: 'pkg-1', ticket: 'P0-2', kind: 'implementation', source: 's' }),
  );
});

test('C003: evaluatePrerequisites watches the named provider ticket only', () => {
  const packageStatuses = new Map([['pkg-1', [
    { ticket: 'P0-1', status: 'todo', carriesWork: true },
    { ticket: 'P0-2', status: 'done', carriesWork: true },
  ]]]);
  const pending = evaluatePrerequisites({
    prerequisites: [{ package: 'pkg-1', ticket: 'P0-1', kind: 'implementation', source: 'graph:x->y' }],
    packageStatuses,
  });
  assert.ok(pending.findings.some((entry) => entry.code === PREREQUISITE_CODES.PREREQUISITE_NOT_DONE && entry.subject === 'P0-1'));
  assert.equal(pending.findings.some((entry) => entry.subject === 'P0-2'), false);

  const done = evaluatePrerequisites({
    prerequisites: [{ package: 'pkg-1', ticket: 'P0-2', kind: 'implementation', source: 'graph:x->y' }],
    packageStatuses,
  });
  assert.deepEqual(done.findings, []);
});

test('C004: checkPlacement accepts a named provider ticket regardless of package level', () => {
  const consumer = {
    id: 2,
    phaseId: 0,
    title: 'consumer',
    status: 'todo',
    prerequisites: [{ package: 'pkg-1', ticket: 'P0-1', kind: 'implementation', source: 'graph:x->y' }],
  };
  const packageTickets = {
    'pkg-1': { phases: [{ id: 0, tickets: [{ id: 1, phaseId: 0, title: 'provider', status: 'done' }] }] },
  };
  const accepted = checkPlacement({
    tickets: [consumer],
    packageId: 'pkg-2',
    packageOrder: { 'pkg-2': 1, 'pkg-1': 2 },
    packageTickets,
  });
  assert.equal(accepted.findings.some((entry) => entry.code === PREREQUISITE_CODES.PREREQUISITE_PACKAGE_BEFORE), false);

  const missing = checkPlacement({
    tickets: [consumer],
    packageId: 'pkg-2',
    packageOrder: { 'pkg-2': 1, 'pkg-1': 0 },
    packageTickets: { 'pkg-1': { phases: [{ id: 0, tickets: [] }] } },
  });
  assert.ok(missing.findings.some((entry) => entry.code === PREREQUISITE_CODES.PREREQUISITE_TICKET_MISSING && entry.subject === 'P0-1'));
});

test('C005: the ticket-level cycle gate accepts alternating ownership and refuses a cycle', () => {
  const acyclic = detectTicketPrerequisiteCycle([
    { providerPackage: 'pkg-1', providerTicket: 'P0-1', consumerPackage: 'pkg-2', consumerTicket: 'P0-1', source: 'sequence:e-s1:st-a->st-b' },
    { providerPackage: 'pkg-2', providerTicket: 'P0-2', consumerPackage: 'pkg-1', consumerTicket: 'P0-2', source: 'sequence:e-s1:st-c->st-d' },
  ]);
  assert.deepEqual(acyclic.findings, []);

  const cyclic = detectTicketPrerequisiteCycle([
    { providerPackage: 'pkg-1', providerTicket: 'P0-1', consumerPackage: 'pkg-2', consumerTicket: 'P0-1', source: 's1' },
    { providerPackage: 'pkg-2', providerTicket: 'P0-1', consumerPackage: 'pkg-1', consumerTicket: 'P0-1', source: 's2' },
  ]);
  assert.ok(cyclic.findings.some((entry) => entry.code === PREREQUISITE_CODES.PREREQUISITE_CYCLE));
});
