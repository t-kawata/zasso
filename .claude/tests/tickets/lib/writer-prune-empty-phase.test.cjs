'use strict';

/**
 * PX-486 — every ticket writer prunes a pre-existing empty phase before writing.
 *
 * The prune is not special to condense. add-ticket, patch-ticket,
 * bulk-update-tickets and update-ticket are read-modify-write boundaries, so a
 * document that already carries a zero-ticket phase leaves clean. add-ticket is
 * the exception that keeps its target phase: filling an empty draft in the same
 * write is the sanctioned transition.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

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

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function emptyP1Fixture() {
  return documentWith([
    { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
    { id: 1, name: 'P1', tickets: [] },
  ]);
}

describe('writer prune at read-modify-write boundaries', () => {
  test('add-ticket prunes a pre-existing empty phase', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-writer-add-'));
    const ticketsPath = writeDocument(directory, emptyP1Fixture());

    const run = spawnSync(process.execPath, [path.join(SCRIPTS, 'add-ticket.js'), ticketsPath, 'P0'], {
      encoding: 'utf8',
      input: JSON.stringify({ title: 'Added' }),
    });

    assert.equal(run.status, 0, run.stdout);
    const written = readDocument(ticketsPath);
    assert.deepEqual(written.phases.map((phase) => phase.id), [0]);
    assert.deepEqual(written.phases[0].tickets.map((entry) => entry.id), [1, 2]);
  });

  test('add-ticket keeps an empty draft phase that it fills', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-writer-add-draft-'));
    const ticketsPath = writeDocument(directory, documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: 1, name: 'P1', status: 'draft', tickets: [] },
    ]));

    const run = spawnSync(process.execPath, [path.join(SCRIPTS, 'add-ticket.js'), ticketsPath, 'P1'], {
      encoding: 'utf8',
      input: JSON.stringify({ title: 'Filled' }),
    });

    assert.equal(run.status, 0, run.stdout);
    const written = readDocument(ticketsPath);
    assert.deepEqual(written.phases.map((phase) => phase.id), [0, 1]);
    assert.deepEqual(written.phases[1].tickets.map((entry) => entry.id), [1]);
    assert.equal(JSON.parse(run.stdout).ticketKey, 'P1-1');
  });

  test('patch-ticket prunes a pre-existing empty phase', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-writer-patch-'));
    const ticketsPath = writeDocument(directory, emptyP1Fixture());

    const run = spawnSync(process.execPath, [
      path.join(SCRIPTS, 'patch-ticket.js'),
      `--tickets=${ticketsPath}`,
      '--ticket-key=P0-1',
      '--field=title',
      '--value="Patched"',
    ], { encoding: 'utf8' });

    assert.equal(run.status, 0, run.stdout);
    const written = readDocument(ticketsPath);
    assert.deepEqual(written.phases.map((phase) => phase.id), [0]);
    assert.equal(written.phases[0].tickets[0].title, 'Patched');
  });

  test('bulk-update-tickets prunes a pre-existing empty phase', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-writer-bulk-'));
    const ticketsPath = writeDocument(directory, emptyP1Fixture());

    const run = spawnSync(process.execPath, [path.join(SCRIPTS, 'bulk-update-tickets.js'), ticketsPath], {
      encoding: 'utf8',
      input: JSON.stringify([{ id: 'P0-1', updates: { title: 'Bulk' } }]),
    });

    assert.equal(run.status, 0, run.stdout);
    const written = readDocument(ticketsPath);
    assert.deepEqual(written.phases.map((phase) => phase.id), [0]);
    assert.equal(written.phases[0].tickets[0].title, 'Bulk');
  });

  test('update-ticket prunes a pre-existing empty phase', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-writer-update-'));
    const ticketsPath = writeDocument(directory, emptyP1Fixture());

    const run = spawnSync(process.execPath, [path.join(SCRIPTS, 'update-ticket.js'), ticketsPath, 'P0-1'], {
      encoding: 'utf8',
      input: JSON.stringify({ title: 'Updated' }),
    });

    assert.equal(run.status, 0, run.stdout);
    const written = readDocument(ticketsPath);
    assert.deepEqual(written.phases.map((phase) => phase.id), [0]);
    assert.equal(written.phases[0].tickets[0].title, 'Updated');
  });
});
