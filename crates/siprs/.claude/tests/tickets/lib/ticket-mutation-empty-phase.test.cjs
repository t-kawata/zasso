'use strict';

/**
 * PX-486 — the mutation gate prunes a candidate, then rejects what survives.
 *
 * Pruning is the primary behavior: a well-formed zero-ticket phase disappears
 * before the atomic write and its id is recorded. The rejection is the last line
 * of defense: a phase the pruner cannot identify survives and is refused before
 * the file changes.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { runMutationGate } = require('../../../scripts/tickets/ticket-mutation-gate.js');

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
function gate(ticketsPath, directory, afterDocument, manifest = { added: [] }) {
  return runMutationGate({
    ticketsPath,
    manifest,
    afterDocument,
    verify: () => [],
    extraVerify: () => [],
    packageDirectory: directory,
  });
}

describe('runMutationGate empty-phase handling', () => {
  test('prunes a well-formed empty phase and records it', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-gate-prune-'));
    const before = documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: 1, name: 'P1', tickets: [] },
    ]);
    const ticketsPath = writeDocument(directory, before);

    const result = gate(ticketsPath, directory, structuredClone(before));

    assert.equal(result.ok, true);
    assert.deepEqual(result.manifest.prunedPhases, [{ phaseId: 1, name: 'P1' }]);
    const written = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    assert.deepEqual(written.phases.map((phase) => phase.id), [0]);
  });

  test('rejects a candidate whose id-less empty phase survives pruning', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-gate-reject-'));
    const ticketsPath = writeDocument(directory, documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
    ]));
    const beforeBytes = fs.readFileSync(ticketsPath);
    const beforeDigest = createHash('sha256').update(beforeBytes).digest('hex');
    const candidate = documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { name: 'P1', tickets: [] },
    ]);

    const result = gate(ticketsPath, directory, candidate);

    assert.equal(result.ok, false);
    assert.equal(result.findings[0].code, 'MUTATION_EMPTY_PHASE');
    assert.equal(result.manifest.beforeDigest, beforeDigest);
    assert.deepEqual(fs.readFileSync(ticketsPath), beforeBytes);
  });

  test('allows a candidate whose only empty phase is the excluded PX phase', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-gate-px-'));
    const candidate = documentWith([{ id: -1, name: 'PX', tickets: [] }]);
    const ticketsPath = writeDocument(directory, candidate);

    const result = gate(ticketsPath, directory, structuredClone(candidate));

    assert.equal(result.ok, true);
    const written = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    assert.deepEqual(written.phases.map((phase) => phase.id), [-1]);
  });

  test('allows a candidate that fills a previously empty phase', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px486-gate-fill-'));
    const ticketsPath = writeDocument(directory, documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: 1, name: 'P1', tickets: [] },
    ]));
    const candidate = documentWith([
      { id: 0, name: 'P0', tickets: [ticket(1, 0)] },
      { id: 1, name: 'P1', tickets: [ticket(1, 1)] },
    ]);

    const result = gate(ticketsPath, directory, candidate, { added: ['P1-1'] });

    assert.equal(result.ok, true);
    const written = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    assert.deepEqual(written.phases.map((phase) => phase.id), [0, 1]);
    assert.deepEqual(written.phases[1].tickets.map((entry) => entry.id), [1]);
  });
});
