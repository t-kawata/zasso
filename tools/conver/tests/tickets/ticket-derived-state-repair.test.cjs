'use strict';

/**
 * PX-534 C006 — generic derived-state repair for phase.nodeIds and distribution units.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  repairTicketDerivedState,
  reconcilePhaseNodeIds,
  relocateDistributionUnits,
} = require('../../.claude/scripts/tickets/lib/ticket-derived-repair.js');

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function boundaryUnit(overrides = {}) {
  return {
    unitId: 'ctr-boundary-001',
    kind: 'contract',
    role: null,
    placement: { nodeIds: ['N0002'], paths: ['src/boundary.rs'] },
    obligation: { mode: 'obligation', relation: 'carries', subject: 'boundary-001', direction: 'consumes', counterpart: 'pkg-0002' },
    obligationDigest: 'old',
    specRefs: [{ path: 'RFC.md', line: 1, quote: 'boundary-001' }],
    ...overrides,
  };
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function driftDocument() {
  return {
    title: 'fixture',
    metadata: { source: 'test', generatedAt: '2026-12-25' },
    phases: [
      {
        id: 0,
        name: 'P0',
        nodeIds: ['N0001', 'N0002', 'N0009'],
        tickets: [
          {
            id: 1,
            phaseId: 0,
            status: 'todo',
            title: 'misplaced unit',
            nodeIds: ['N0001'],
            distribution: { sourceMapDigest: 'map', sourceViewDigest: 'view', units: [boundaryUnit()], digest: 'stale' },
          },
          {
            id: 2,
            phaseId: 0,
            status: 'todo',
            title: 'graph carrier',
            nodeIds: ['N0002'],
          },
        ],
      },
      {
        id: 1,
        name: 'P1',
        nodeIds: ['N0009'],
        tickets: [{ id: 1, phaseId: 1, status: 'todo', title: 'other phase owner', nodeIds: ['N0009'] }],
      },
    ],
  };
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function graph() {
  return {
    nodes: [
      { id: 'N0001', unitIds: [] },
      { id: 'N0002', unitIds: ['ctr-boundary-001'] },
      { id: 'N0009', unitIds: [] },
    ],
    edges: [],
  };
}

test('C006: repair reconciles phase.nodeIds, relocates existing unit records, refreshes digests and is idempotent', () => {
  const document = driftDocument();
  const before = JSON.stringify(document);
  const preview = repairTicketDerivedState(document, { graph: graph() });
  assert.equal(preview.ok, true, JSON.stringify(preview.findings));
  assert.equal(preview.changed, true);
  assert.equal(JSON.stringify(document), before);

  const p0 = preview.document.phases[0];
  assert.deepEqual(p0.nodeIds, ['N0001', 'N0002']);
  const source = p0.tickets.find((ticket) => ticket.id === 1);
  const carrier = p0.tickets.find((ticket) => ticket.id === 2);
  assert.equal((source.distribution?.units ?? []).some((unit) => unit.unitId === 'ctr-boundary-001'), false);
  assert.ok((carrier.distribution?.units ?? []).some((unit) => unit.unitId === 'ctr-boundary-001'));
  assert.equal(carrier.distribution.units[0].obligation.mode, 'obligation');
  assert.notEqual(carrier.distribution.digest, null);
  assert.equal(preview.document.phases[1].nodeIds.includes('N0009'), true);

  const second = repairTicketDerivedState(preview.document, { graph: graph() });
  assert.equal(second.ok, true);
  assert.equal(second.changed, false);
});

test('C006 error: missing unit record and conflicting existing records fail named with zero change', () => {
  const missingDoc = driftDocument();
  delete missingDoc.phases[0].tickets[0].distribution;
  const missing = repairTicketDerivedState(missingDoc, { graph: graph() });
  assert.equal(missing.ok, false);
  assert.ok(missing.findings.some((finding) => finding.code === 'DERIVED_UNIT_RECORD_MISSING'));
  assert.deepEqual(missing.document, missingDoc);

  const conflictDoc = driftDocument();
  conflictDoc.phases[0].tickets.push({
    id: 3,
    phaseId: 0,
    status: 'todo',
    title: 'conflicting record',
    nodeIds: [],
    distribution: {
      sourceMapDigest: 'map',
      sourceViewDigest: 'view',
      units: [boundaryUnit({ obligation: { mode: 'obligation', subject: 'different' } })],
      digest: 'other',
    },
  });
  const conflict = repairTicketDerivedState(conflictDoc, { graph: graph() });
  assert.equal(conflict.ok, false);
  assert.ok(conflict.findings.some((finding) => finding.code === 'DERIVED_UNIT_RECORD_CONFLICT'));
});

test('C006 error: an unowned phase node fails the global ownership guard', () => {
  const document = driftDocument();
  document.phases[0].nodeIds.push('N0999');
  const result = reconcilePhaseNodeIds(document, { graph: graph() });
  assert.equal(result.ok, false);
  assert.ok(result.findings.some((finding) => finding.code === 'DERIVED_PHASE_NODE_UNOWNED'));
});

test('C006 invariant: reconcile and relocate are separately previewable', () => {
  const document = driftDocument();
  const reconciled = reconcilePhaseNodeIds(document, { graph: graph() });
  assert.equal(reconciled.ok, true);
  assert.deepEqual(reconciled.document.phases[0].nodeIds, ['N0001', 'N0002']);
  const relocated = relocateDistributionUnits(reconciled.document, { graph: graph() });
  assert.equal(relocated.ok, true);
  const carrier = relocated.document.phases[0].tickets.find((ticket) => ticket.id === 2);
  assert.ok((carrier.distribution?.units ?? []).some((unit) => unit.unitId === 'ctr-boundary-001'));
});


test('C006 invariant: excluded phases keep stale digests and only active carriers relocate units', () => {
  const excludedOnly = {
    phases: [
      {
        id: -1,
        name: 'PX',
        nodeIds: [],
        tickets: [{
          id: 1,
          phaseId: -1,
          status: 'todo',
          title: 'excluded record',
          nodeIds: [],
          distribution: {
            sourceMapDigest: 'map',
            sourceViewDigest: 'view',
            units: [boundaryUnit()],
            digest: 'stale-excluded-digest',
          },
        }],
      },
      { id: 0, name: 'P0', nodeIds: [], tickets: [] },
    ],
  };
  const beforeExcluded = JSON.stringify(excludedOnly);
  const unchanged = repairTicketDerivedState(excludedOnly, { graph: graph() });
  assert.equal(unchanged.ok, true, JSON.stringify(unchanged.findings));
  assert.equal(unchanged.changed, false);
  assert.equal(JSON.stringify(unchanged.document), beforeExcluded);

  const excludedCarrier = {
    phases: [
      {
        id: -1,
        name: 'PX',
        nodeIds: ['N0002'],
        tickets: [{ id: 1, phaseId: -1, status: 'todo', title: 'excluded graph carrier', nodeIds: ['N0002'] }],
      },
      {
        id: 0,
        name: 'P0',
        nodeIds: ['N0001'],
        tickets: [{
          id: 1,
          phaseId: 0,
          status: 'todo',
          title: 'active misplaced record',
          nodeIds: ['N0001'],
          distribution: {
            sourceMapDigest: 'map',
            sourceViewDigest: 'view',
            units: [boundaryUnit()],
            digest: 'active-digest',
          },
        }],
      },
    ],
  };
  const beforeActive = JSON.stringify(excludedCarrier);
  const blocked = repairTicketDerivedState(excludedCarrier, { graph: graph() });
  assert.equal(blocked.ok, false);
  assert.ok(blocked.findings.some((finding) => finding.code === 'DERIVED_UNIT_TARGET_UNRESOLVED'));
  assert.equal(JSON.stringify(blocked.document), beforeActive);
});
