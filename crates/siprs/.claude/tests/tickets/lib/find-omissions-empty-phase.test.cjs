'use strict';

/**
 * PX-486 — proof migration and find-omissions prune before they write.
 *
 * writeMigratedArtifacts owns the Tickets.json write of the omission run, so it
 * prunes and marks changed.tickets. find-omissions prunes the initial read and
 * records the removed phase ids in its report and mutation manifest.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { writeMigratedArtifacts } = require('../../../scripts/tickets/lib/proof-migration.js');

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
function documentWithEmptyP1() {
  return documentWith([
    { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
    { id: 1, name: 'P1', tickets: [] },
  ]);
}

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function cleanArtifacts(ticketsData, changed = {}) {
  return {
    coverage: null,
    ledger: null,
    repairs: null,
    ticketsData,
    changed: { coverage: false, ledger: false, repairs: false, tickets: false, ...changed },
  };
}

describe('writeMigratedArtifacts empty-phase handling', () => {
  test('prunes an empty phase and sets changed.tickets', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-migrate-prune-'));

    const written = writeMigratedArtifacts({ cwd: directory, artifacts: cleanArtifacts(documentWithEmptyP1()) });

    assert.deepEqual(written, ['Tickets.json']);
    const result = JSON.parse(fs.readFileSync(path.join(directory, 'Tickets.json'), 'utf8'));
    assert.deepEqual(result.phases.map((phase) => phase.id), [0]);
  });

  test('writes a clean document byte-identically', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-migrate-clean-'));
    writeMigratedArtifacts({ cwd: directory, artifacts: cleanArtifacts(documentWithEmptyP1()) });
    const clean = JSON.parse(fs.readFileSync(path.join(directory, 'Tickets.json'), 'utf8'));
    const beforeBytes = fs.readFileSync(path.join(directory, 'Tickets.json'));

    writeMigratedArtifacts({
      cwd: directory,
      artifacts: cleanArtifacts(clean, { tickets: true }),
    });

    assert.deepEqual(fs.readFileSync(path.join(directory, 'Tickets.json')), beforeBytes);
  });

  test('refuses a document whose empty phase survives pruning', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-migrate-refuse-'));
    const document = documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { name: 'P1', tickets: [] },
    ]);

    assert.throws(
      () => writeMigratedArtifacts({ cwd: directory, artifacts: cleanArtifacts(document, { tickets: true }) }),
      (error) => error.code === 'EMPTY_PHASE_PERSISTED',
    );
  });
});

describe('find-omissions empty-phase handling', () => {
  test('writes a document without the empty phase and records removedPhases', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-find-omissions-'));
    const ticketsPath = path.join(directory, 'Tickets.json');
    fs.writeFileSync(ticketsPath, `${JSON.stringify(documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: 1, name: 'P1', tickets: [] },
      { id: 2, name: 'P2', tickets: [ticket(1, 2)] },
      { id: -1, name: 'PX', tickets: [ticket(1, -1)] },
    ]), null, 2)}\n`);

    const run = spawnSync(process.execPath, [path.join(SCRIPTS, 'find-omissions-run.js'), `--cwd=${directory}`], {
      encoding: 'utf8',
    });
    const report = JSON.parse(run.stdout);

    assert.ok(Array.isArray(report.removedPhases));
    assert.ok(report.removedPhases.some((phase) => phase.phaseId === 1));
    const written = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    assert.equal(written.phases.some((phase) => phase.id === 1), false);
    assert.deepEqual(written.phases.find((phase) => phase.id === 0).tickets.map((entry) => entry.id), [1]);
    assert.equal(written.phases.find((phase) => phase.id === 0).tickets[0].status, 'todo');
    assert.deepEqual(written.phases.find((phase) => phase.id === 2).tickets.map((entry) => entry.id), [1]);
  });
});
