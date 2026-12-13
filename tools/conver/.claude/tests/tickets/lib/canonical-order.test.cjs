#!/usr/bin/env node

/**
 * PX-503 C003 — the canonical ticket order is pure, PX-first, stable and cyclic-refusing.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');

const { canonicalOrder, repairTicketOrder } = require('../../../scripts/tickets/lib/canonical-order');

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function ticket(id, title, prerequisites = []) {
  return { id, phaseId: 0, title, status: 'todo', prerequisites };
}

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function documentWith(tickets, pxTickets = []) {
  return {
    schemaVersion: 1,
    phases: [
      { id: 0, name: 'P0', tickets },
      { id: -1, name: 'PX', tickets: pxTickets },
    ],
  };
}

describe('canonicalOrder (PX-503 C003)', () => {
  // @verifies C003
  test('C003: PX tickets come first and prerequisite providers precede consumers', () => {
    const document = documentWith([
      ticket(2, 'consumer', [{ ticket: 'P0-1', kind: 'implementation' }]),
      ticket(1, 'provider'),
    ], [{ id: 1, phaseId: -1, title: 'excluded', status: 'todo' }]);
    const result = canonicalOrder(document);
    assert.deepStrictEqual(result.keys, ['PX-1', 'P0-1', 'P0-2']);
    assert.strictEqual(result.findings.length, 0);
  });

  // @verifies C003
  test('C003: canonicalOrder does not mutate its input', () => {
    const document = documentWith([ticket(2, 'b'), ticket(1, 'a')]);
    const before = JSON.stringify(document);
    canonicalOrder(document);
    assert.strictEqual(JSON.stringify(document), before);
  });

  // @verifies C003
  test('C003: authored index breaks ties between independent tickets', () => {
    const document = documentWith([ticket(2, 'first-authored'), ticket(1, 'second-authored')]);
    const result = canonicalOrder(document);
    assert.deepStrictEqual(result.keys, ['P0-1', 'P0-2']);
    assert.deepStrictEqual(result.phases.find((phase) => phase.id === 0).keys, ['P0-1', 'P0-2']);
  });

  // @verifies C003
  test('C003: a prerequisite cycle is a refusal', () => {
    const document = documentWith([
      ticket(1, 'a', [{ ticket: 'P0-2', kind: 'implementation' }]),
      ticket(2, 'b', [{ ticket: 'P0-1', kind: 'implementation' }]),
    ]);
    const result = canonicalOrder(document);
    assert.ok(result.findings.some((entry) => entry.code === 'ORDER_CYCLE'));
    assert.throws(() => repairTicketOrder(document), (error) => error.code === 'ORDER_CYCLE');
  });

  // @verifies C003
  test('C003: repairTicketOrder densifies ids and remaps prerequisite keys', () => {
    const document = documentWith([
      ticket(7, 'consumer', [{ ticket: 'P0-9', kind: 'implementation' }]),
      ticket(9, 'provider'),
    ]);
    const repaired = repairTicketOrder(document);
    assert.deepStrictEqual(repaired.phases.find((phase) => phase.id === 0).tickets.map((entry) => entry.id), [1, 2]);
    assert.deepStrictEqual(repaired.phases.find((phase) => phase.id === 0).tickets[1].prerequisites, [
      { ticket: 'P0-1', kind: 'implementation' },
    ]);
  });

  // @verifies C003
  test('C003: an already canonical document is unchanged', () => {
    const document = documentWith([ticket(1, 'a'), ticket(2, 'b')]);
    const repaired = repairTicketOrder(document);
    assert.deepStrictEqual(repaired.phases.find((phase) => phase.id === 0).tickets.map((entry) => entry.id), [1, 2]);
  });
});
