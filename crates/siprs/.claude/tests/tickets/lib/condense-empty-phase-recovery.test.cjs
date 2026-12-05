'use strict';

/**
 * PX-486 — condense --apply recovers the rtx-doc-shaped document.
 *
 * The fixture mirrors the committed state: P0 holds seven partition-locked
 * tickets (one reviewed) and P1-P3 are empty. The read-only gate refuses it; the
 * shipped repair command removes the shells, leaves every live key and status
 * unchanged, and keeps the ticket-set digest stable.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { applyPlan, gateTickets } = require('../../../scripts/tickets/condense-tickets.js');

const SCRIPTS = path.resolve(__dirname, '../../../scripts/tickets');
const LOCKED_BUDGET = Object.freeze({
  operations: 8,
  sequenceSteps: 8,
  ownedContracts: 4,
  files: 1,
  testUnit: 1,
  testIntegration: 1,
  modules: 100,
});
const STATUSES = Object.freeze(['reviewed', 'done', 'done', 'todo', 'todo', 'todo', 'todo']);

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function ticket(id, status) {
  return {
    id,
    phaseId: 0,
    status,
    title: `Ticket ${id}`,
    nodeIds: [],
    background: `background ${id}`,
    notes: `notes ${id}`,
    scope: [`scope ${id}`],
    invariants: `invariants ${id}`,
    testUnit: [`UT: unit ${id}`],
    testIntegration: [`IT: integration ${id}`],
    testExceptions: [],
    acceptanceCriteria: [`acceptance ${id}`],
    default_files: [`src/file${id}.js`],
  };
}

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function fixtureDocument() {
  return {
    title: 'fixture',
    round: 1,
    metadata: { source: 'fixture', generatedAt: '2026-12-05' },
    phases: [
      { id: 0, name: 'P0', summary: '', nodeIds: [], tickets: STATUSES.map((status, index) => ticket(index + 1, status)) },
      { id: 1, name: 'Omissions: canonical clause coverage', summary: '', nodeIds: [], tickets: [] },
      { id: 2, name: 'Repairs', summary: '', nodeIds: [], tickets: [] },
      { id: 3, name: 'Omissions: canonical clause coverage', summary: '', nodeIds: [], tickets: [] },
    ],
  };
}

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function writeFixture(directory) {
  const ticketsPath = path.join(directory, 'Tickets.json');
  fs.writeFileSync(ticketsPath, `${JSON.stringify(fixtureDocument(), null, 2)}\n`);
  fs.writeFileSync(path.join(directory, 'RFC-GRAPH.json'), `${JSON.stringify({ nodes: [], edges: [] })}\n`);
  return ticketsPath;
}

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function writeBudget(directory) {
  const budgetPath = path.join(directory, 'budget.json');
  const budget = JSON.parse(fs.readFileSync(path.join(SCRIPTS, 'ticket-work-budget.json'), 'utf8'));
  budget.budget = { ...budget.budget, files: 1, testUnit: 1, testIntegration: 1 };
  fs.writeFileSync(budgetPath, `${JSON.stringify(budget, null, 2)}\n`);
  return budgetPath;
}

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function ticketSetDigest(document) {
  const lines = (document.phases ?? []).flatMap((phase) => (
    (phase.tickets ?? []).map((entry) => `${phase.id}:${entry.id}:${entry.status}`)
  ));
  return `sha256:${createHash('sha256').update(lines.join('\n')).digest('hex')}`;
}

// [::TICKET::] PX-486 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-486 --for-spec --no-implementation-order`.
function liveKeys(document) {
  return (document.phases ?? []).flatMap((phase) => (
    (phase.tickets ?? []).map((entry) => `P${phase.id}-${entry.id}:${entry.status}`)
  ));
}

describe('condense empty-phase recovery', () => {
  test('the read-only gate refuses the raw fixture and writes nothing', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-condense-gate-'));
    const ticketsPath = writeFixture(directory);
    const beforeBytes = fs.readFileSync(ticketsPath);

    const result = await gateTickets({ cwd: directory, budget: LOCKED_BUDGET });

    assert.equal(result.ok, false);
    assert.equal(result.code, 'PHASE_BELOW_MIN_TICKETS');
    assert.deepEqual(fs.readFileSync(ticketsPath), beforeBytes);
  });

  test('applyPlan removes the empty phases and keeps every live key and status', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-condense-apply-'));
    const ticketsPath = writeFixture(directory);
    const before = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    const beforeDigest = ticketSetDigest(before);
    const beforeKeys = liveKeys(before);

    const result = await applyPlan({ ticketsPath, budget: LOCKED_BUDGET });

    assert.equal(result.ok, true, result.error);
    const written = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    assert.deepEqual(written.phases.map((phase) => phase.id), [0]);
    assert.deepEqual(liveKeys(written), beforeKeys);
    assert.equal(ticketSetDigest(written), beforeDigest);
    assert.equal((await gateTickets({ cwd: directory, budget: LOCKED_BUDGET })).ok, true);
  });

  test('the shipped condense CLI exits zero on the same fixture', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-condense-cli-'));
    const ticketsPath = writeFixture(directory);
    const budgetPath = writeBudget(directory);
    const before = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    const beforeDigest = ticketSetDigest(before);

    const run = spawnSync(process.execPath, [
      path.join(SCRIPTS, 'condense-tickets.js'),
      '--apply',
      `--tickets=${ticketsPath}`,
      `--budget=${budgetPath}`,
    ], { encoding: 'utf8' });

    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    const written = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    assert.deepEqual(written.phases.map((phase) => phase.id), [0]);
    assert.equal(ticketSetDigest(written), beforeDigest);
  });
});
