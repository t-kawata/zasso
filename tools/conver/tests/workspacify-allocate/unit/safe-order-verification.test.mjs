// @verifies C007
//
// Stage two derives the order from the graph and verifies every edge. It never
// re-uses the published append-only order as its own proof.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  deriveImplementationOrder,
  verifyOrderAgainstStage1,
} from '../../../.claude/scripts/workspacify-allocate/lib/implementation-order.mjs';

// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function manifestWith(order) {
  return {
    workspace: { packages: [{ id: 'A' }, { id: 'B' }, { id: 'C' }] },
    dependencies: { dag: { implementation_order: order } },
  };
}

const graph = {
  edges: [{ consumer_package: 'C', provider_package: 'B' }],
  cycles: [],
};

test('C007 precondition: the manifest, graph edges and published implementation_order are readable', () => {
  const manifest = manifestWith({ serial: ['A', 'B', 'C'], levels: [['A', 'B'], ['C']] });
  assert.equal(manifest.workspace.packages.length, 3);
  assert.equal(graph.edges.length, 1);
  assert.equal(Array.isArray(manifest.dependencies.dag.implementation_order.levels), true);
});

test('C007 the derived order is the full dependency order', () => {
  const manifest = manifestWith({ serial: ['A', 'C', 'B'], levels: [['A'], ['C'], ['B']] });
  const derived = deriveImplementationOrder({ graph, manifest });
  assert.deepEqual(derived.levels, [['A', 'B'], ['C']]);
});

test('C007 an unsafe published order is rejected', () => {
  const manifest = manifestWith({ serial: ['A', 'C', 'B'], levels: [['A'], ['C'], ['B']] });
  const derived = deriveImplementationOrder({ graph, manifest });
  const verdict = verifyOrderAgainstStage1({ derived, manifest, edges: graph.edges });
  assert.equal(verdict.ok, false);
  assert.match(verdict.reason, /implementation_order|edge/);
});

test('C007 a safe order passes the edge check', () => {
  const manifest = manifestWith({ serial: ['A', 'B', 'C'], levels: [['A', 'B'], ['C']] });
  const derived = deriveImplementationOrder({ graph, manifest });
  const verdict = verifyOrderAgainstStage1({ derived, manifest, edges: graph.edges });
  assert.equal(verdict.ok, true);
});

test('C007 derive ignores the published order entirely', () => {
  const manifest = manifestWith({ serial: ['C', 'B', 'A'], levels: [['C'], ['B'], ['A']] });
  const derived = deriveImplementationOrder({ graph, manifest });
  assert.deepEqual(derived.levels, [['A', 'B'], ['C']]);
});

test('C007 an append-only published order is not reused as the derivation', () => {
  const manifest = manifestWith({ serial: ['A', 'C', 'B'], levels: [['A'], ['C'], ['B']] });
  manifest.dependencies.dag.order_policy = 'append-only';
  const derived = deriveImplementationOrder({ graph, manifest });
  assert.deepEqual(derived.levels, [['A', 'B'], ['C']]);
});
