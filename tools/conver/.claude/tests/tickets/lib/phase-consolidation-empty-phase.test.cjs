// [::TICKET::] PX-504 changes. Details: `node "20 20 12 61 79 80 81 98 701 33 100 204 250 395 398 399 400git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
// [::TICKET::] PX-503 changes. Details: `node "20 20 12 61 79 80 81 98 701 33 100 204 250 395 398 399 400git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-503 --for-spec --no-implementation-order`.
'use strict';

/**
 * PX-486 — mergeSmallPhases must drop zero-ticket phases even behind a barrier.
 *
 * Barrier protection exists to keep a reviewed ticket from being merged into a
 * phase that would rewrite its identity. An empty phase has no ticket, so there
 * is nothing to protect: it is dropped before the floor merge, the ticket-move
 * count stays zero, and a second call is a no-op.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');

const { mergeSmallPhases } = require('../../../scripts/tickets/lib/phase-consolidation.js');

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function ticket(id, phaseId, status = 'todo') {
  return { id, phaseId, status, title: `Ticket ${id}` };
}

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function phase(id, tickets) {
  return { id, name: `P${id}`, summary: '', nodeIds: [], tickets };
}

describe('mergeSmallPhases empty-phase handling', () => {
  test('drops an empty tail phase behind a reviewed barrier', () => {
    const result = mergeSmallPhases([
      phase(0, [ticket(1, 0, 'reviewed')]),
      phase(1, []),
    ]);

    assert.deepEqual(result.phases.map((entry) => entry.id), [0]);
    assert.equal(result.droppedEmptyCount, 1);
    assert.deepEqual(result.droppedEmptyPhases, [{ phaseId: 1, name: 'P1' }]);
    assert.equal(result.mergedCount, 0);
    assert.equal(result.changed, true);
    assert.equal(result.phases[0].tickets[0].status, 'reviewed');
  });

  test('drops leading and middle empty phases and records key remaps', () => {
    const result = mergeSmallPhases([
      phase(0, []),
      phase(1, [ticket(1, 1, 'reviewed')]),
      phase(2, []),
      phase(3, [ticket(1, 3, 'todo')]),
    ]);

    assert.deepEqual(result.phases.map((entry) => entry.id), [0, 1]);
    assert.deepEqual(result.phases.map((entry) => entry.tickets.length), [1, 1]);
    assert.equal(result.droppedEmptyCount, 2);
    assert.equal(result.keyMap.get('P1-1'), 'P0-1');
    assert.equal(result.keyMap.get('P3-1'), 'P1-1');
  });

  test('keeps an excluded PX phase with zero tickets', () => {
    const result = mergeSmallPhases([
      phase(0, [ticket(1, 0, 'reviewed')]),
      phase(-1, []),
    ]);

    assert.deepEqual(result.phases.map((entry) => entry.id), [0, -1]);
    assert.equal(result.phases[1].tickets.length, 0);
    assert.equal(result.droppedEmptyCount, 0);
  });

  test('does not cross the barrier for a non-empty below-floor phase', () => {
    const result = mergeSmallPhases([
      phase(0, [ticket(1, 0, 'reviewed')]),
      phase(1, [ticket(1, 1), ticket(2, 1)]),
    ]);

    assert.deepEqual(result.phases.map((entry) => entry.id), [0, 1]);
    assert.equal(result.droppedEmptyCount, 0);
    assert.equal(result.mergedCount, 0);
    assert.equal(result.changed, false);
  });

  test('is idempotent after dropping the empty phase', () => {
    const first = mergeSmallPhases([
      phase(0, [ticket(1, 0, 'reviewed')]),
      phase(1, []),
    ]);
    const second = mergeSmallPhases(first.phases);

    assert.equal(second.changed, false);
    assert.equal(second.droppedEmptyCount, 0);
    assert.deepEqual(second.phases.map((entry) => entry.id), [0]);
  });
});

const { planPhaseMerges } = require('../../../scripts/tickets/lib/phase-consolidation.js');

describe('phase ids and plan/apply parity (PX-503 C006)', () => {
  // @verifies C006
  test('C006: a phase-set-preserving merge keeps every phase id while ticket ids densify', () => {
    const result = mergeSmallPhases([
      phase(3, [ticket(3, 3), ticket(1, 3), ticket(2, 3)]),
    ], { minTicketsPerPhase: 3 });

    assert.equal(result.mergedCount, 0);
    assert.equal(result.phases[0].id, 3);
    assert.deepEqual(result.phases[0].tickets.map((entry) => entry.id), [1, 2, 3]);
  });

  // @verifies C006
  test('C006: plan and apply compute the same merge for a barrier phase', () => {
    const planned = planPhaseMerges(
      [{ id: 0, name: 'P0' }, { id: 1, name: 'P1' }],
      [1, 1],
      { barrierPhaseIds: [1], mergeStatusPolicy: 'todo' },
    );
    const applied = mergeSmallPhases([
      phase(0, [ticket(1, 0, 'todo')]),
      phase(1, [ticket(1, 1, 'reviewed')]),
    ], { mergeStatusPolicy: 'todo' });

    assert.equal(planned.mergedCount, applied.mergedCount);
    assert.equal(planned.mergedCount, 0);
  });
});
