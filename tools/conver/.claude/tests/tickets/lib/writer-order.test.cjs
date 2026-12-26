#!/usr/bin/env node
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
/**
 * PX-503 C004 — every writer repairs ticket order, archives only real changes,
 * and refuses a status-only update over order findings.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { prepareOrderedDocument } = require('../../../scripts/tickets/lib/order-write');
const { repairTicketOrder } = require('../../../scripts/tickets/lib/canonical-order');

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function scrambledDocument() {
  return {
    schemaVersion: 1,
    title: 'writer-order fixture',
    round: 1,
    metadata: { source: 'test', generatedAt: '2026-12-13' },
    phases: [{
      id: 0,
      name: 'P0',
      tickets: [
        { id: 2, phaseId: 0, title: 'consumer', status: 'todo', prerequisites: [{ ticket: 'P0-1', kind: 'implementation' }] },
        { id: 1, phaseId: 0, title: 'provider', status: 'todo', prerequisites: [] },
      ],
    }],
  };
}

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function temporaryTarget(document) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px503-order-'));
  const targetPath = path.join(directory, 'Tickets.json');
  fs.writeFileSync(targetPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  return targetPath;
}

describe('prepareOrderedDocument (PX-503 C004)', () => {
  // @verifies C004
  test('C004: a scrambled document is repaired and the pre-change bytes are archived', () => {
    const document = scrambledDocument();
    const targetPath = temporaryTarget(document);
    const originalBytes = fs.readFileSync(targetPath, 'utf8');
    const result = prepareOrderedDocument(document, { targetPath });
    assert.strictEqual(result.changed, true);
    assert.ok(fs.existsSync(result.archivePath));
    assert.strictEqual(fs.readFileSync(result.archivePath, 'utf8'), originalBytes);
    assert.notStrictEqual(JSON.stringify(result.document), JSON.stringify(document));
  });

  // @verifies C004
  test('C004: a canonical document produces no archive', () => {
    const repaired = repairTicketOrder(scrambledDocument());
    const targetPath = temporaryTarget(repaired);
    const result = prepareOrderedDocument(repaired, { targetPath });
    assert.strictEqual(result.changed, false);
    assert.strictEqual(result.archivePath, null);
  });

  // @verifies C004
  test('C004: a canonical document accepts a status-only update without an archive', () => {
    const canonical = repairTicketOrder(scrambledDocument());
    const targetPath = temporaryTarget(canonical);
    const updated = JSON.parse(JSON.stringify(canonical));
    updated.phases[0].tickets[0].status = 'made';
    const result = prepareOrderedDocument(updated, { targetPath, statusOnly: true });
    assert.strictEqual(result.changed, false);
    assert.strictEqual(result.archivePath, null);
  });

  // @verifies C004
  test('C004: a status-only update over order findings is refused with ORDER_REPAIR_REQUIRED', () => {
    const document = scrambledDocument();
    const targetPath = temporaryTarget(document);
    assert.throws(
      () => prepareOrderedDocument(document, { targetPath, statusOnly: true }),
      (error) => error.code === 'ORDER_REPAIR_REQUIRED',
    );
    assert.strictEqual(fs.readFileSync(targetPath, 'utf8'), `${JSON.stringify(document, null, 2)}\n`);
  });
});

const { spawnSync } = require('node:child_process');
const { canonicalOrder } = require('../../../scripts/tickets/lib/canonical-order');

const WRITERS = path.resolve(__dirname, '../../../scripts/tickets');

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function writeScrambledTarget() {
  return temporaryTarget(scrambledDocument());
}

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function runWriter(script, args, stdin) {
  return spawnSync(process.execPath, [path.join(WRITERS, script), ...args], {
    input: stdin === undefined ? '' : JSON.stringify(stdin),
    encoding: 'utf8',
  });
}

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function assertCanonical(targetPath) {
  const document = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
  const order = canonicalOrder(document);
  assert.strictEqual(order.findings.length, 0);
  assert.strictEqual(order.changed, false);
}

describe('ticket writers persist canonical order (PX-503 C004)', () => {
  // @verifies C004
  test('C004: add-ticket persists a canonical document and reports the repaired key', () => {
    const targetPath = writeScrambledTarget();
    const run = runWriter('add-ticket.js', [targetPath, 'P0'], { title: 'third', status: 'todo' });
    assert.strictEqual(run.status, 0, run.stderr);
    const result = JSON.parse(run.stdout);
    // Stable topological order keeps the authored consumer before the newly appended ticket.
    assert.strictEqual(result.ticketKey, 'P0-3');
    assert.deepStrictEqual(
      JSON.parse(fs.readFileSync(targetPath, 'utf8')).phases[0].tickets.map((ticket) => ticket.title),
      ['provider', 'consumer', 'third'],
    );
    assertCanonical(targetPath);
  });

  // @verifies C004
  test('C004: delete-ticket persists a canonical document', () => {
    const targetPath = writeScrambledTarget();
    const run = runWriter('delete-ticket.js', [targetPath, 'P0-2']);
    assert.strictEqual(run.status, 0, run.stderr);
    assertCanonical(targetPath);
  });

  // @verifies C004
  test('C004: update-ticket repairs a non-status update and refuses a status-only update over order findings', () => {
    const targetPath = writeScrambledTarget();
    const refused = runWriter('update-ticket.js', [targetPath, 'P0-2'], { status: 'made' });
    assert.strictEqual(refused.status, 1);
    assert.strictEqual(JSON.parse(refused.stdout).code, 'ORDER_REPAIR_REQUIRED');
    const repaired = runWriter('update-ticket.js', [targetPath, 'P0-2'], { title: 'renamed' });
    assert.strictEqual(repaired.status, 0, repaired.stderr);
    assertCanonical(targetPath);
  });

  // @verifies C004
  test('C004: bulk-add-tickets and bulk-delete-tickets persist canonical documents', () => {
    const addedPath = writeScrambledTarget();
    const added = runWriter('bulk-add-tickets.js', [addedPath], [{ phaseId: 0, phaseName: 'P0', tickets: [{ title: 'third', status: 'todo' }] }]);
    assert.strictEqual(added.status, 0, added.stderr);
    assertCanonical(addedPath);

    const deletedPath = writeScrambledTarget();
    const deleted = runWriter('bulk-delete-tickets.js', [deletedPath], ['P0-2']);
    assert.strictEqual(deleted.status, 0, deleted.stderr);
    assertCanonical(deletedPath);
  });
});

describe('PX-first phase order and writer audit (PX-537 C001)', () => {
  // @verifies C001
  test('C001: add-ticket inserts a new PX phase at index zero', () => {
    const document = scrambledDocument();
    document.phases = [{
      id: 0,
      name: 'P0',
      tickets: [{ id: 1, phaseId: 0, title: 'existing', status: 'todo', prerequisites: [] }],
    }];
    const targetPath = temporaryTarget(document);
    const run = runWriter('add-ticket.js', [targetPath, 'PX'], { title: 'px ticket', status: 'todo' });
    assert.strictEqual(run.status, 0, run.stderr);
    const saved = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
    assert.strictEqual(saved.phases[0].id, -1);
    assert.strictEqual(saved.phases[0].tickets[0].title, 'px ticket');
  });

  // @verifies C001
  test('C001: every direct Tickets.json writer routes through prepareOrderedDocument', () => {
    const directWriters = [
      'add-ticket.js',
      'update-ticket.js',
      'delete-ticket.js',
      'bulk-add-tickets.js',
      'bulk-delete-tickets.js',
      'bulk-update-tickets.js',
      'add-tickets-for-phase.js',
      'split-evolve.js',
      'patch-ticket.js',
      'record-review.js',
      'rewrite-deferral-ticket.js',
      'add-phase.js',
      'add-px-phase.js',
      'enumerate-ticket-targets.js',
      'get-next-check-target-ticket.js',
      'merge-formulas-to-tickets.js',
      'merge-contracts-to-tickets.js',
      'condense-tickets.js',
      'consolidate-phase-tickets.js',
      'normalize-ticket-ids.js',
      'rename-phases.js',
      'ticket-mutation-gate.js',
      'rebuild-design-hashes.js',
      'create-crime-deferral-ticket.js',
      'create-deferral-ticket.js',
      'create-resolving-ticket.js',
      'restore-condensed-history.js',
    ];
    for (const fileName of directWriters) {
      const source = fs.readFileSync(path.join(WRITERS, fileName), 'utf8');
      assert.match(source, /prepareOrderedDocument\(/, `${fileName} must canonicalize before writing`);
    }
  });
});

describe('writer wiring for the two large scripts (PX-503 C004)', () => {
  // @verifies C004
  test('C004: add-tickets-for-phase and split-evolve route through prepareOrderedDocument before writing', () => {
    const addSource = fs.readFileSync(path.join(WRITERS, 'add-tickets-for-phase.js'), 'utf8');
    const addRoute = addSource.indexOf('prepareOrderedDocument(ticketsDocument');
    assert.ok(addRoute >= 0, 'add-tickets-for-phase calls prepareOrderedDocument');
    assert.ok(addRoute < addSource.indexOf('writeJsonAtomically(resolvedPath, ticketsDocument)'), 'the repair precedes the write');

    const evolveSource = fs.readFileSync(path.join(WRITERS, 'split-evolve.js'), 'utf8');
    const evolveRoute = evolveSource.indexOf('prepareOrderedDocument(evolved');
    assert.ok(evolveRoute >= 0, 'split-evolve calls prepareOrderedDocument');
    assert.ok(evolveRoute < evolveSource.indexOf('const validation = validateTickets(evolved)'), 'the repair precedes validation');
  });
});
