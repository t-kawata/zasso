'use strict';

/**
 * PX-486 — deleting the last ticket of a phase removes the phase in one write.
 *
 * The phase shell is not a tombstone: the same transaction that removes the
 * ticket removes the empty phase, so the written file stays valid and every
 * other ticket key is untouched.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { validateTickets } = require('../../../scripts/lib/validate-tickets.js');

const SCRIPTS = path.resolve(__dirname, '../../../scripts/tickets');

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

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function writeDocument(directory, document) {
  const ticketsPath = path.join(directory, 'Tickets.json');
  fs.writeFileSync(ticketsPath, `${JSON.stringify(document, null, 2)}\n`);
  return ticketsPath;
}

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function readDocument(ticketsPath) {
  return JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
}

describe('delete-ticket empty-phase removal', () => {
  test('removes a phase that loses its last ticket', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-delete-'));
    const ticketsPath = writeDocument(directory, documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0), ticket(2, 0)] },
      { id: 1, name: 'P1', tickets: [ticket(1, 1)] },
    ]));

    const run = spawnSync(process.execPath, [path.join(SCRIPTS, 'delete-ticket.js'), ticketsPath, 'P1-1'], { encoding: 'utf8' });

    assert.equal(run.status, 0, run.stdout);
    const written = readDocument(ticketsPath);
    assert.deepEqual(written.phases.map((phase) => phase.id), [0]);
    assert.deepEqual(written.phases[0].tickets.map((entry) => entry.id), [1, 2]);
    assert.equal(validateTickets(written).valid, true);
  });

  test('bulk delete removes a phase that loses its last ticket', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-bulk-delete-'));
    const ticketsPath = writeDocument(directory, documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: 1, name: 'P1', tickets: [ticket(1, 1)] },
    ]));

    const run = spawnSync(process.execPath, [path.join(SCRIPTS, 'bulk-delete-tickets.js'), ticketsPath], {
      encoding: 'utf8',
      input: JSON.stringify(['P1-1']),
    });

    assert.equal(run.status, 0, run.stdout);
    const written = readDocument(ticketsPath);
    assert.deepEqual(written.phases.map((phase) => phase.id), [0]);
    assert.deepEqual(written.phases[0].tickets.map((entry) => entry.id), [1]);
    assert.equal(validateTickets(written).valid, true);
  });
});
