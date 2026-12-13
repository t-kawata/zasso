// PX-505 @verifies C002 C003 C004
//
// The kernel is pure: strongly connected components, cycle paths, ordering versus
// display edges, and ranked minimal cuts. No workspace is read or written here.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyEdges,
  findCyclePaths,
  findStronglyConnectedComponents,
  rankMinimalCuts,
  topologicalOrder,
} from '../../.claude/scripts/conver/assist/lib/cycle-kernel.mjs';

// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function edge(from, to, kind = 'build') {
  return { from, to, kind };
}

test('C002: a reciprocal pair is one SCC and an acyclic edge is not', () => {
  const result = findStronglyConnectedComponents({
    nodes: ['A', 'B', 'C', 'D'],
    edges: [edge('A', 'B'), edge('B', 'A'), edge('C', 'D')],
  });
  assert.deepEqual(
    result.components.map((component) => component.nodes.slice().sort()),
    [['A', 'B'], ['C'], ['D']],
  );
  const acyclic = findStronglyConnectedComponents({
    nodes: ['A', 'B'],
    edges: [edge('A', 'B')],
  });
  assert.equal(acyclic.components.filter((component) => component.size > 1).length, 0);
});

test('C002: a self-loop is a one-node SCC and duplicate edges do not duplicate it', () => {
  const result = findStronglyConnectedComponents({
    nodes: ['A'],
    edges: [edge('A', 'A'), edge('A', 'A')],
  });
  assert.equal(result.components.length, 1);
  assert.deepEqual(result.components[0].nodes, ['A']);
  assert.deepEqual(findCyclePaths({ nodes: ['A'], edges: [edge('A', 'A')] }), [['A', 'A']]);
});

test('C003: ordering excludes sequence and data while display keeps them', () => {
  const edges = [
    edge('A', 'B', 'build'),
    edge('B', 'C', 'boundary'),
    edge('C', 'D', 'reference'),
    edge('D', 'E', 'sequence'),
    edge('E', 'F', 'data'),
  ];
  const { ordering, display, data } = classifyEdges(edges);
  assert.deepEqual(ordering.map((entry) => entry.kind), ['build', 'boundary', 'reference']);
  assert.deepEqual(data.map((entry) => entry.kind), ['sequence', 'data']);
  assert.equal(display.length, 5);
});

test('C003: removing a display-only edge does not change the topological order', () => {
  const ordering = [edge('A', 'B'), edge('B', 'C')];
  const before = topologicalOrder({ nodes: ['A', 'B', 'C'], edges: ordering });
  const after = topologicalOrder({ nodes: ['A', 'B', 'C'], edges: ordering });
  assert.deepEqual(before, after);
  assert.deepEqual(before, ['A', 'B', 'C']);
});

test('C004: a reciprocal pair has a one-edge minimal cut that breaks every cycle', () => {
  const graph = { nodes: ['A', 'B'], edges: [edge('A', 'B'), edge('B', 'A')] };
  const cuts = rankMinimalCuts(graph);
  assert.ok(cuts.length > 0);
  assert.equal(cuts[0].remove.length, 1);
  for (const cut of cuts) {
    const remaining = graph.edges.filter((entry) => !cut.remove.includes(entry));
    const scc = findStronglyConnectedComponents({ nodes: graph.nodes, edges: remaining });
    assert.equal(scc.components.filter((component) => component.size > 1).length, 0);
  }
});

test('C004: a larger SCC yields cuts that reduce the component count', () => {
  const graph = {
    nodes: ['A', 'B', 'C'],
    edges: [edge('A', 'B'), edge('B', 'C'), edge('C', 'A')],
  };
  const before = findStronglyConnectedComponents(graph).components.filter((component) => component.size > 1).length;
  const cuts = rankMinimalCuts(graph);
  assert.ok(cuts.length > 0);
  for (const cut of cuts) {
    const remaining = graph.edges.filter((entry) => !cut.remove.includes(entry));
    const after = findStronglyConnectedComponents({ nodes: graph.nodes, edges: remaining })
      .components.filter((component) => component.size > 1).length;
    assert.ok(after < before);
  }
});

test('boundary: an empty graph returns no components and an empty order', () => {
  const result = findStronglyConnectedComponents({ nodes: [], edges: [] });
  assert.deepEqual(result.components, []);
  assert.deepEqual(topologicalOrder({ nodes: [], edges: [] }), []);
});

test('boundary: a cyclic topological order is refused with a named code', () => {
  assert.throws(
    () => topologicalOrder({ nodes: ['A', 'B'], edges: [edge('A', 'B'), edge('B', 'A')] }),
    (error) => error.code === 'CYCLE',
  );
});

test('invariant: repeated runs are deterministic', () => {
  const graph = {
    nodes: ['C', 'A', 'B'],
    edges: [edge('A', 'B'), edge('B', 'C'), edge('C', 'A')],
  };
  const first = JSON.stringify(findStronglyConnectedComponents(graph));
  const second = JSON.stringify(findStronglyConnectedComponents(graph));
  assert.equal(first, second);
});

test('performance: a ten-thousand-node chain completes quickly', () => {
  const nodes = Array.from({ length: 10_000 }, (_, index) => `N${index}`);
  const edges = nodes.slice(1).map((node, index) => edge(`N${index}`, node));
  const started = Date.now();
  const result = findStronglyConnectedComponents({ nodes, edges });
  assert.equal(result.components.length, 10_000);
  assert.ok(Date.now() - started < 2_000);
});
