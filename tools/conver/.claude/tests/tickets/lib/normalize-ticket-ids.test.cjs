#!/usr/bin/env node
// [::TICKET::] PX-504 changes. Details: `node "20 20 12 61 79 80 81 98 701 33 100 204 250 395 398 399 400git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
// [::TICKET::] PX-503 changes. Details: `node "20 20 12 61 79 80 81 98 701 33 100 204 250 395 398 399 400git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-503 --for-spec --no-implementation-order`.

/**
 * PX-503 C009 — an unresolved key becomes a plain label, never another live key.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');

const { unresolvedReplacement } = require('../../../scripts/tickets/normalize-ticket-ids');

describe('unresolvedReplacement (PX-503 C009)', () => {
  // @verifies C009
  test('C009: a PX-n token is labelled PX.n', () => {
    assert.strictEqual(unresolvedReplacement('see PX-7', 'PX-7', new Map()), 'PX.7');
  });

  // @verifies C009
  test('C009: a whole Pn-id key is labelled legacy ticket n.id', () => {
    assert.strictEqual(unresolvedReplacement('see P0-4', 'P0-4', new Map()), 'legacy ticket 0.4');
    assert.strictEqual(unresolvedReplacement('see P-1-4', 'P-1-4', new Map()), 'legacy ticket -1.4');
  });

  // @verifies C009
  test('C009: a resolvable key stays untouched and no label matches the live-key grammar', () => {
    const owners = new Map([['src/a.js', new Set(['P0-4'])]]);
    assert.strictEqual(unresolvedReplacement('see `src/a.js` P0-4', 'P0-4', owners), 'P0-4');
    assert.ok(!/^(?:PX|P-?\d+)-\d+$/.test(unresolvedReplacement('see PX-7', 'PX-7', new Map())));
    assert.ok(!/^(?:PX|P-?\d+)-\d+$/.test(unresolvedReplacement('see P0-4', 'P0-4', new Map())));
  });
});
