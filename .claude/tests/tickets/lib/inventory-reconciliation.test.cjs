#!/usr/bin/env node
// @verifies C006
'use strict';

/**
 * Regression tests for the inventory source reconciliation.
 *
 * A contract element is stated once by the graph and again by every ticket that
 * owns it. Those copies merge into one clause, so the reconciler must count an
 * element as accounted when its text produced a clause - not compare the clause
 * count against the source element count, which reports every merged copy as
 * unaccounted and blocks the v3 gate on a clean package.
 */

const { test } = require('node:test');
const assert = require('node:assert');

const { reconcileSource } = require('../../../scripts/tickets/lib/inventory');

const element = (artifact, locator, text) => ({
  contractId: 'C001',
  element: 'invariant',
  ordinal: null,
  text,
  source: { artifact, locator },
});

const clauseFor = (text) => ({
  key: 'clause|scope|C001|invariant|hash',
  contractId: 'C001',
  element: 'invariant',
  ordinal: null,
  text,
  normalizedText: text.trim().replace(/\s+/g, ' '),
});

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
test('duplicate copies of one contract element are accounted once', () => {
  const sourceElements = [
    element('RFC-GRAPH.json', 'edge/C001/invariant', 'Same text.'),
    element('Tickets.json', 'P0-7/C001/invariant', 'Same text.'),
    element('Tickets.json', 'P0-9/C001/invariant', 'Same text.'),
  ];

  const result = reconcileSource({ sourceElements, clauses: [clauseFor('Same text.')], exclusions: [] });

  assert.equal(result.sourceElements, 3);
  assert.equal(result.emitted, 1);
  assert.equal(result.unaccounted, 0);
});

test('a source element that produced no clause and no exclusion is unaccounted', () => {
  const sourceElements = [element('RFC-GRAPH.json', 'edge/C001/invariant', 'Lost text.')];

  const result = reconcileSource({ sourceElements, clauses: [], exclusions: [] });

  assert.equal(result.unaccounted, 1);
});

test('an excluded element is accounted by its source locator', () => {
  const sourceElements = [element('Tickets.json', 'P0-7/C001/invariant', '')];

  const result = reconcileSource({
    sourceElements,
    clauses: [],
    exclusions: [{ contractId: 'C001', element: 'invariant', ordinal: null, reason: 'empty-element', source: sourceElements[0].source }],
  });

  assert.equal(result.unaccounted, 0);
});
