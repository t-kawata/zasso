'use strict';

/**
 * PX-486 — pruneEmptyPhases and findEmptyPhases.
 *
 * A zero-ticket non-excluded phase carries no work: it has no ticket to move and
 * no prose a merge must preserve. Pruning must therefore preserve every remaining
 * phase id and ticket key, leave the excluded PX phase alone, and be idempotent.
 * A phase without a numeric id is not removed because it cannot be recorded or
 * renumbered; the rejection guard names it instead.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');

const {
  pruneEmptyPhases,
  findEmptyPhases,
} = require('../../../scripts/tickets/lib/phase-consolidation.js');

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function ticket(id, phaseId, status = 'todo') {
  return { id, phaseId, status, title: `Ticket ${id}` };
}

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function documentWith(phases) {
  return {
    title: 'fixture',
    round: 1,
    metadata: { source: 'fixture', generatedAt: '2026-12-05' },
    phases,
  };
}

describe('pruneEmptyPhases', () => {
  test('removes a zero-ticket non-excluded phase and preserves keys', () => {
    const source = documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0), ticket(2, 0)] },
      { id: 1, name: 'P1', tickets: [] },
    ]);
    const snapshot = structuredClone(source);

    const result = pruneEmptyPhases(source);

    assert.equal(result.changed, true);
    assert.deepEqual(result.removed, [{ phaseId: 1, name: 'P1' }]);
    assert.deepEqual(result.document.phases.map((phase) => phase.id), [0]);
    assert.deepEqual(result.document.phases[0].tickets.map((entry) => entry.id), [1, 2]);
    assert.deepEqual(source, snapshot, 'the input document must not be mutated');
  });

  test('keeps the excluded PX phase with zero tickets', () => {
    const result = pruneEmptyPhases(documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: -1, name: 'PX', tickets: [] },
    ]));

    assert.equal(result.changed, false);
    assert.deepEqual(result.document.phases.map((phase) => phase.id), [0, -1]);
  });

  test('keeps sparse phase ids unchanged', () => {
    const result = pruneEmptyPhases(documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: 1, name: 'P1', tickets: [] },
      { id: 3, name: 'P3', tickets: [ticket(1, 3)] },
    ]));

    assert.deepEqual(result.document.phases.map((phase) => phase.id), [0, 3]);
    assert.deepEqual(result.removed, [{ phaseId: 1, name: 'P1' }]);
  });

  test('leaves an id-less phase for the rejection guard', () => {
    const result = pruneEmptyPhases(documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { name: 'P1', tickets: [] },
    ]));

    assert.equal(result.changed, false);
    assert.equal(result.document.phases.length, 2);
  });

  test('is idempotent', () => {
    const first = pruneEmptyPhases(documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: 1, name: 'P1', tickets: [] },
    ]));
    const second = pruneEmptyPhases(first.document);

    assert.equal(second.changed, false);
    assert.deepEqual(second.removed, []);
    assert.deepEqual(second.document, first.document);
  });
});

describe('findEmptyPhases', () => {
  test('reports a non-draft zero-ticket phase with the remedy', () => {
    const findings = findEmptyPhases(documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: 1, name: 'P1', tickets: [] },
    ]));

    assert.equal(findings.length, 1);
    assert.equal(findings[0].code, 'PHASE_EMPTY');
    assert.equal(findings[0].phaseId, 1);
    assert.match(findings[0].message, /P1/);
    assert.match(findings[0].message, /remove the empty phase|keep at least one ticket/);
  });

  test('accepts a draft phase and the excluded PX phase', () => {
    assert.deepEqual(findEmptyPhases(documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: 1, name: 'P1', status: 'draft', tickets: [] },
      { id: -1, name: 'PX', tickets: [] },
    ])), []);
  });

  test('reports an id-less empty phase', () => {
    const findings = findEmptyPhases(documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { name: 'P1', tickets: [] },
    ]));

    assert.equal(findings.length, 1);
    assert.equal(findings[0].code, 'PHASE_EMPTY');
  });
});
