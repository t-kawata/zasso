#!/usr/bin/env node

/**
 * PX-503 C005 — condensation canonicalizes, neutralizes history and restores bytes
 * when it refuses.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { applyPlan } = require('../../../scripts/tickets/condense-tickets.js');
const { canonicalOrder } = require('../../../scripts/tickets/lib/canonical-order.js');

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function baseDocument(tickets, extra = {}) {
  return {
    schemaVersion: 1,
    title: 'condense fixture',
    round: 1,
    metadata: { source: 'test', generatedAt: '2026-12-13' },
    phases: [{ id: 0, name: 'P0', summary: '', nodeIds: [], tickets }],
    ...extra,
  };
}

// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function writeFixture(document) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'px503-condense-'));
  const ticketsPath = path.join(directory, 'Tickets.json');
  fs.writeFileSync(ticketsPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  return { directory, ticketsPath };
}

describe('condense self-repair (PX-503 C005)', () => {
  // @verifies C005
  test('C005: a scrambled document is canonicalized before it is written', async () => {
    const { ticketsPath } = writeFixture(baseDocument([
      { id: 2, phaseId: 0, title: 'consumer', status: 'reviewed', prerequisites: [{ ticket: 'P0-1', kind: 'implementation' }] },
      { id: 1, phaseId: 0, title: 'provider', status: 'reviewed' },
    ]));
    const result = await applyPlan({ ticketsPath, verify: () => ({ ok: true }) });
    assert.strictEqual(result.ok, true, result.code || result.error);
    const written = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    assert.strictEqual(canonicalOrder(written).changed, false);
    assert.deepStrictEqual(written.phases[0].tickets.map((ticket) => ticket.title), ['provider', 'consumer']);
  });

  // @verifies C005
  test('C005: a cycle refuses and leaves the pre-condense bytes untouched', async () => {
    const document = baseDocument([
      { id: 1, phaseId: 0, title: 'a', status: 'todo', prerequisites: [{ ticket: 'P0-2', kind: 'implementation' }] },
      { id: 2, phaseId: 0, title: 'b', status: 'todo', prerequisites: [{ ticket: 'P0-1', kind: 'implementation' }] },
    ]);
    const { ticketsPath } = writeFixture(document);
    const before = fs.readFileSync(ticketsPath, 'utf8');
    const result = await applyPlan({ ticketsPath, verify: () => ({ ok: true }) });
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.code, 'ORDER_CYCLE');
    assert.strictEqual(fs.readFileSync(ticketsPath, 'utf8'), before);
  });

  // @verifies C005
  test('C005: a dangling history key is neutralized before renumber', async () => {
    const { ticketsPath } = writeFixture(baseDocument([
      { id: 1, phaseId: 0, title: 'carrier', status: 'todo', notes: 'see P9-9 for the earlier round' },
    ]));
    const result = await applyPlan({ ticketsPath, verify: () => ({ ok: true }) });
    assert.strictEqual(result.ok, true, result.code || result.error);
    const written = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
    assert.ok(!written.phases[0].tickets[0].notes.includes('P9-9'));
    assert.ok(Object.keys(written.identity?.legacyReferences ?? {}).some((key) => key.startsWith('P9-9@')));
  });
});
