'use strict';

/**
 * PX-486 — add-phase is the only sanctioned empty-phase creator, and only as a draft.
 *
 * The split workflow creates a phase and fills it in the same operation. A draft
 * phase is that explicit intermediate; a non-draft zero-ticket phase is the rtx-doc
 * shell shape and must be rejected. Pruning still removes an abandoned draft.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { validateTickets } = require('../../../scripts/lib/validate-tickets.js');
const { pruneEmptyPhases } = require('../../../scripts/tickets/lib/phase-consolidation.js');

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

describe('add-phase empty-phase contract', () => {
  test('writes a zero-ticket phase only with status draft', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-add-phase-'));
    const ticketsPath = writeDocument(directory, documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
    ]));

    const run = spawnSync(process.execPath, [path.join(SCRIPTS, 'add-phase.js'), ticketsPath], {
      encoding: 'utf8',
      input: JSON.stringify({ name: 'Abandoned draft' }),
    });

    assert.equal(run.status, 0, run.stdout);
    const written = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    const draft = written.phases.find((phase) => phase.name === 'Abandoned draft');
    assert.equal(draft.status, 'draft');
    assert.deepEqual(draft.tickets, []);
    assert.equal(validateTickets(written).valid, true);
  });

  test('prunes an abandoned draft phase', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-add-phase-prune-'));
    const ticketsPath = writeDocument(directory, documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
    ]));
    spawnSync(process.execPath, [path.join(SCRIPTS, 'add-phase.js'), ticketsPath], {
      encoding: 'utf8',
      input: JSON.stringify({ name: 'Abandoned draft' }),
    });

    const written = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    const pruned = pruneEmptyPhases(written);

    assert.equal(pruned.changed, true);
    assert.equal(pruned.document.phases.some((phase) => phase.name === 'Abandoned draft'), false);
  });

  test('rejects a hand-crafted non-draft empty phase', () => {
    const document = documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: 1, name: 'P1', tickets: [] },
    ]);

    const verdict = validateTickets(document);

    assert.equal(verdict.valid, false);
    assert.ok(verdict.errors.some((error) => error.includes('PHASE_EMPTY')));
  });
});
