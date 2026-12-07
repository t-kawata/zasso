// @verifies C007
'use strict';

/**
 * An omission contract must project the live graph edge label.
 *
 * The canonical inventory stores each clause source as {artifact, locator}. The
 * contract the omission planner emits still needs the from→to label the closure
 * gate checks against RFC-GRAPH.json; a synthetic `scope→contract` label is
 * reported as INVENTED_TICKET_CONTRACT and blocks the whole ticket chain.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const CLAUDE_DIR = path.resolve(__dirname, '../../..');
const INVENTORY_MODULE = path.join(CLAUDE_DIR, 'scripts/tickets/lib/inventory.js');
const WORK_UNIT_MODULE = path.join(CLAUDE_DIR, 'scripts/tickets/lib/omission-work-unit.js');

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
describe('omission contract source edge', () => {
  test('the inventory indexes the live edge label of every graph contract', () => {
    const { buildInventory } = require(INVENTORY_MODULE);
    const inventory = buildInventory({
      adapter: { scope: 'pkg-alpha' },
      sources: [
        {
          kind: 'graph',
          artifact: 'RFC-GRAPH.json',
          edges: [
            {
              from: 'N0039',
              to: 'N0026',
              type: 'part_of',
              contracts: [
                {
                  id: 'C070',
                  precondition: 'The distribution map carries ctr-boundary-001.',
                  postcondition: 'The ledger row names §3.16 as its RFC location.',
                  invariant: 'A map unit has no missing graph node.',
                },
              ],
            },
          ],
        },
      ],
    });

    assert.strictEqual(inventory.edgeIndex.C070, 'N0039→N0026');
  });

  test('the projected contract carries the live edge label, not a scope fallback', () => {
    const { projectContract } = require(WORK_UNIT_MODULE);
    const contract = projectContract(
      {
        scope: 'pkg-alpha',
        edgeIndex: { C070: 'N0039→N0026' },
        clauses: [
          { contractId: 'C070', element: 'precondition', text: 'p', source: [] },
          { contractId: 'C070', element: 'postcondition', text: 'q', source: [] },
          { contractId: 'C070', element: 'invariant', text: 'r', source: [] },
        ],
      },
      'C070',
    );

    assert.strictEqual(contract.sourceEdge, 'N0039→N0026');
  });

  test('a contract with no indexed edge falls back to the clause source label', () => {
    const { projectContract } = require(WORK_UNIT_MODULE);
    const contract = projectContract(
      {
        scope: 'pkg-alpha',
        edgeIndex: {},
        clauses: [
          { contractId: 'C071', element: 'precondition', text: 'p', source: 'N0039→N0026' },
          { contractId: 'C071', element: 'postcondition', text: 'q', source: [] },
          { contractId: 'C071', element: 'invariant', text: 'r', source: [] },
        ],
      },
      'C071',
    );

    assert.strictEqual(contract.sourceEdge, 'N0039→N0026');
  });
});
