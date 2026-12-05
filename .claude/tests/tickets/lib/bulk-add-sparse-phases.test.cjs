'use strict';

/**
 * PX-486 — bulk-add allocates from the maximum phase id.
 *
 * Pruning without renumbering leaves sparse phase ids. Allocating from the array
 * length then collides with an existing phase; the allocator must ignore the
 * excluded PX id and use max(phase.id) + 1.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');

const { bulkAddTickets } = require('../../../scripts/tickets/bulk-add-tickets.js');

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

describe('bulk-add-tickets phase allocation', () => {
  test('allocates max(phase.id) + 1 for sparse ids', () => {
    const document = documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: 3, name: 'P3', tickets: [ticket(1, 3)] },
      { id: -1, name: 'PX', tickets: [] },
    ]);

    const result = bulkAddTickets(document, [
      { phaseName: 'P4', tickets: [{ title: 'New ticket' }] },
    ]);

    assert.equal(result.success, true, result.error);
    const created = document.phases.find((phase) => phase.name === 'P4');
    assert.equal(created.id, 4);
    assert.deepEqual(document.phases.map((phase) => phase.id), [0, 3, -1, 4]);
    assert.deepEqual(document.phases[0].tickets.map((entry) => entry.id), [1]);
    assert.deepEqual(document.phases[1].tickets.map((entry) => entry.id), [1]);
  });
});
