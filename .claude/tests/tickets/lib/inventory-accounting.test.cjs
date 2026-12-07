#!/usr/bin/env node
// @verifies C006
'use strict';

/**
 * Unit tests for source-element reconciliation in inventory.js.
 *
 * A source element is accounted for exactly once. When several artifacts copy
 * the same contract text, every copy is accounted for by the one canonical
 * clause that merges them; counting canonical clauses instead of accounted
 * source elements reports those copies as unaccounted. A genuinely dropped
 * element must still be reported.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');

const { buildInventory, reconcileSource } = require('../../../scripts/tickets/lib/inventory');

const adapter = { id: 'test', version: 1, scope: 'pkg-alpha', contractIdScope: 'global', elements: ['precondition', 'postcondition', 'invariant'] };

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
describe('reconcileSource', () => {
  test('counts every source element merged into one canonical clause as accounted', () => {
    const inventory = buildInventory({
      adapter,
      sources: [
        { kind: 'graph', artifact: 'GRAPH.json', edges: [
          { id: 'E001', contracts: [{ id: 'C1', precondition: 'p', postcondition: 'q', invariant: 'r' }] },
          { id: 'E002', contracts: [{ id: 'C1', precondition: 'p', postcondition: 'q', invariant: 'r' }] },
        ] },
      ],
    });
    assert.strictEqual(inventory.reconciliation.sourceElements, 6);
    assert.strictEqual(inventory.clauses.length, 3);
    assert.strictEqual(inventory.reconciliation.unaccounted, 0);
    assert.deepStrictEqual(inventory.findings, []);
  });

  test('still reports a source element that no clause accounts for', () => {
    const reconciliation = reconcileSource({
      sourceElements: [{ contractId: 'C1', element: 'precondition' }, { contractId: 'C1', element: 'postcondition' }],
      clauses: [{ key: 'clause|pkg-alpha|C1|precondition|abcdef0123456789', source: [{ artifact: 'A', locator: 'C1/precondition' }] }],
      exclusions: [],
    });
    assert.strictEqual(reconciliation.unaccounted, 1);
    assert.strictEqual(reconciliation.findings.length, 1);
  });
});
