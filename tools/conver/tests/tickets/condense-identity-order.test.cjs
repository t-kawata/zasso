'use strict';

/**
 * PX-534 C004 — identity resolution for foreign prerequisites, historical generations,
 * reused absorbed keys and coarse-ticket graph cycles.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const {
  validateIdentity,
  remapLiveReferences,
} = require('../../.claude/scripts/tickets/lib/ticket-identity-renumber.js');
const { mergeSmallPhases } = require('../../.claude/scripts/tickets/lib/phase-consolidation.js');
const { neutralizeUnresolvedReferences } = require('../../.claude/scripts/tickets/normalize-ticket-ids.js');

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function denseDocument(tickets, overrides = {}) {
  return {
    phases: [{ id: 0, name: 'P0', nodeIds: [], tickets }],
    identity: { generation: 1, aliases: {}, excludedPhases: [-1], ...overrides },
  };
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function baseTicket(id, overrides = {}) {
  return {
    id,
    phaseId: 0,
    status: 'todo',
    title: `ticket-${id}`,
    nodeIds: [],
    default_files: [],
    contracts: [],
    testUnit: [],
    testIntegration: [],
    ...overrides,
  };
}

test('C004: foreign-package prerequisite ticket keys stay untouched and never dangle', () => {
  const document = denseDocument([
    baseTicket(1, {
      prerequisites: [{ package: 'pkg-0002', ticket: 'P0-9', kind: 'implementation', source: 'boundary:b-1' }],
      notes: 'local P0-1 is live',
    }),
  ]);
  const result = validateIdentity(document, { requireDense: true });
  assert.equal(result.ok, true, JSON.stringify(result.findings));

  const findings = [];
  const rewritten = remapLiveReferences(document.phases[0].tickets[0], new Map([['P0-1', 'P0-2']]), '$.ticket', findings);
  assert.deepEqual(rewritten.prerequisites, document.phases[0].tickets[0].prerequisites);
  assert.equal(rewritten.notes, 'local P0-2 is live');
  assert.deepEqual(findings, []);
});

test('C004: old-generation historical token resolves through a legacy label when the key is live now', () => {
  const document = {
    phases: [{
      id: 1,
      name: 'P1',
      nodeIds: [],
      tickets: [
        baseTicket(1, {
          phaseId: 1,
          condensedFrom: { generation: 0, originKey: 'P1-1', tickets: [] },
          changes: [{ description: 'P1-2 remedial round' }],
        }),
        baseTicket(2, { phaseId: 1 }),
      ],
    }],
    identity: { generation: 1, aliases: { 'P1-2@g1': 'P1-2' }, excludedPhases: [-1] },
  };
  const before = validateIdentity(document, { requireDense: true });
  assert.ok(before.findings.some((finding) => finding.code === 'IDENTITY_HISTORY_UNRESOLVED' && finding.key === 'P1-2'));

  const neutralized = neutralizeUnresolvedReferences(document, { excludedPhases: [-1] });
  assert.equal(typeof neutralized.legacyReferences['P1-2@g0'], 'string');
  const repaired = {
    ...document,
    identity: { ...document.identity, legacyReferences: neutralized.legacyReferences },
  };
  const after = validateIdentity(repaired, { requireDense: true });
  assert.equal(after.ok, true, JSON.stringify(after.findings));
  assert.equal(repaired.phases[0].tickets[0].changes[0].description, 'P1-2 remedial round');
});

test('C004: absorbed key reused across generations no longer throws IDENTITY_DUPLICATE_KEY', () => {
  const phases = [{
    id: 0,
    name: 'P0',
    nodeIds: [],
    tickets: [
      baseTicket(1, {
        condensedFrom: { generation: 0, originKey: 'P0-1', tickets: [{ key: 'P0-8', id: 8, generation: 0 }] },
      }),
      baseTicket(2, {
        condensedFrom: { generation: 1, originKey: 'P0-2', tickets: [{ key: 'P0-8', id: 8, generation: 1 }] },
      }),
    ],
  }];
  const result = mergeSmallPhases(phases, { excludedPhases: [-1] });
  assert.equal(result.phases[0].tickets.length, 2);
  assert.equal(result.absorbedAliases.get('P0-8@g0'), 'P0-1');
  assert.equal(result.absorbedAliases.get('P0-8@g1'), 'P0-2');
});

test('C004: coarse-ticket hard graph-edge SCC becomes display-only without dropping nodes or contracts', async () => {
  const { ticketPrerequisites } = await import('../../.claude/scripts/sequences-slice/lib/implementation-order.mjs');
  const tickets = [
    baseTicket(1, {
      nodeIds: ['N0001'],
      distribution: { units: [{ unitId: 'op-A', kind: 'operation', obligation: { mode: 'implement' } }], digest: 'a' },
    }),
    baseTicket(2, {
      nodeIds: ['N0002'],
      distribution: { units: [{ unitId: 'op-B', kind: 'operation', obligation: { mode: 'implement' } }], digest: 'b' },
    }),
  ];
  const graph = {
    nodes: [
      { id: 'N0001', unitIds: ['op-A'] },
      { id: 'N0002', unitIds: ['op-B'] },
    ],
    edges: [
      { type: 'depends_on', from: 'N0001', to: 'N0002', contracts: [] },
      { type: 'depends_on', from: 'N0002', to: 'N0001', contracts: [] },
    ],
  };
  const result = ticketPrerequisites({ tickets, graph, packageId: 'pkg-0001' });
  const entries = [...result.prerequisites.values()].flat();
  assert.equal(entries.length >= 2, true);
  assert.ok(entries.every((entry) => entry.ordering === 'display'));
  assert.equal(result.findings.some((finding) => finding.code === 'IMPLEMENTATION_ORDER_CYCLE'), false);
  assert.deepEqual(tickets[0].nodeIds, ['N0001']);
  assert.deepEqual(tickets[1].nodeIds, ['N0002']);
});

test('C004: a backward graph edge touching a locked ticket is demoted to display', async () => {
  const { ticketPrerequisites } = await import('../../.claude/scripts/sequences-slice/lib/implementation-order.mjs');
  const tickets = [
    baseTicket(1, {
      status: 'reviewed',
      nodeIds: ['N0001'],
      distribution: { units: [{ unitId: 'op-A', kind: 'operation', obligation: { mode: 'implement' } }], digest: 'a' },
    }),
    baseTicket(2, {
      status: 'reviewed',
      nodeIds: ['N0002'],
      distribution: { units: [{ unitId: 'op-B', kind: 'operation', obligation: { mode: 'implement' } }], digest: 'b' },
    }),
  ];
  const graph = {
    nodes: [
      { id: 'N0001', unitIds: ['op-A'] },
      { id: 'N0002', unitIds: ['op-B'] },
    ],
    edges: [{ type: 'depends_on', from: 'N0001', to: 'N0002', contracts: [] }],
  };
  const result = ticketPrerequisites({ tickets, graph, packageId: 'pkg-0001' });
  const entries = result.prerequisites.get('P0-1') ?? [];
  assert.equal(entries.length, 1);
  assert.equal(entries[0].ordering, 'display');
});

test('C004 error: duplicate live keys and truly dangling local references still fail', () => {
  const duplicate = denseDocument([baseTicket(1), baseTicket(1)]);
  const duplicateResult = validateIdentity(duplicate, { requireDense: true });
  assert.ok(duplicateResult.findings.some((finding) => finding.code === 'IDENTITY_DUPLICATE_KEY'));

  const dangling = denseDocument([baseTicket(1, { notes: 'see P0-9' })]);
  const danglingResult = validateIdentity(dangling, { requireDense: true });
  assert.ok(danglingResult.findings.some((finding) => finding.code === 'IDENTITY_DANGLING_REFERENCE' && finding.key === 'P0-9'));
});
