// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
// @verifies C008
//
// The displayed order must satisfy every declared edge, not merely name every
// package once.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  assertOrderRespectsEdges,
} from '../../../.claude/scripts/workspacify-order/lib/levels.mjs';

test('C008 precondition: the chosen levels, canonical edges, boundary registry and sequence precedence edges are readable', () => {
  const levels = [['A', 'B'], ['C']];
  const canonical = [{ from: 'C', to: 'B', source: 'build' }];
  const registry = [{ boundary_id: 'boundary-001', provider_package: 'B', consumer_package: 'C' }];
  const sequence = [{ from: 'C', to: 'B', source: 'sequence:S' }];
  assert.equal(assertOrderRespectsEdges({
    levels,
    edges: [
      ...canonical,
      ...registry.map((row) => ({ from: row.consumer_package, to: row.provider_package, source: `boundary:${row.boundary_id}` })),
      ...sequence,
    ],
  }), true);
});

test('C008 an order that respects every edge passes', () => {
  assert.equal(assertOrderRespectsEdges({
    levels: [['A', 'B'], ['C']],
    edges: [{ from: 'C', to: 'B', source: 'build:C->B' }],
  }), true);
});

test('C008 a provider after its consumer is refused with the edge named', () => {
  assert.throws(
    () => assertOrderRespectsEdges({
      levels: [['A'], ['C'], ['B']],
      edges: [{ from: 'C', to: 'B', source: 'build:C->B' }],
    }),
    /C->B/,
  );
});

test('C008 a boundary edge is checked like a build edge', () => {
  assert.throws(
    () => assertOrderRespectsEdges({
      levels: [['A'], ['C'], ['B']],
      edges: [{ from: 'C', to: 'B', source: 'boundary:boundary-001' }],
    }),
    /boundary-001/,
  );
});
