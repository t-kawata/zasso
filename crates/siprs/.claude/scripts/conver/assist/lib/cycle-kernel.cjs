'use strict';

/**
 * cycle-kernel — pure graph questions for the conver assistance layer.
 *
 * The kernel owns strongly connected components, cycle paths, ordering versus
 * display edges, stable topological order, and minimal cut candidates. It reads
 * no file and writes no file; every caller supplies nodes and edges.
 */

const EDGE_KIND = Object.freeze({
  BUILD: 'build',
  BOUNDARY: 'boundary',
  REFERENCE: 'reference',
  SEQUENCE: 'sequence',
  DATA: 'data',
});

const ORDERING_KINDS = new Set([EDGE_KIND.BUILD, EDGE_KIND.BOUNDARY, EDGE_KIND.REFERENCE]);
const DATA_KINDS = new Set([EDGE_KIND.SEQUENCE, EDGE_KIND.DATA]);
const CYCLE_LIMIT = 32;
const CUT_LIMIT = 32;
const MAX_CUT_EDGES = 2;
const SELF_LOOP_LENGTH = 2;

/** Normalize nodes to unique strings in deterministic order. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function normalizeNodes(nodes = []) {
  return [...new Set(nodes.map((node) => String(node)))].sort();
}

/** Normalize edges to valid, unique, deterministic edges while keeping the original object. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function normalizeEdges(nodes, edges = []) {
  const allowed = new Set(nodes);
  const seen = new Set();
  const normalized = [];
  for (const edge of edges) {
    if (edge === null || typeof edge !== 'object') continue;
    const from = String(edge.from);
    const to = String(edge.to);
    if (!allowed.has(from) || !allowed.has(to)) continue;
    const kind = String(edge.kind ?? EDGE_KIND.DATA);
    const identity = `${from}\u0000${to}\u0000${kind}`;
    if (seen.has(identity)) continue;
    seen.add(identity);
    normalized.push({ from, to, kind, source: edge });
  }
  return normalized.sort((left, right) => (
    left.from.localeCompare(right.from)
    || left.to.localeCompare(right.to)
    || left.kind.localeCompare(right.kind)
  ));
}

/** Adjacency and reverse adjacency for a normalized graph. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function buildAdjacency(nodes, edges) {
  const forward = new Map(nodes.map((node) => [node, []]));
  const reverse = new Map(nodes.map((node) => [node, []]));
  for (const edge of edges) {
    forward.get(edge.from).push(edge.to);
    reverse.get(edge.to).push(edge.from);
  }
  for (const neighbors of forward.values()) neighbors.sort();
  for (const neighbors of reverse.values()) neighbors.sort();
  return { forward, reverse };
}

/** Iterative post-order over a directed graph; recursion would overflow on large chains. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function postOrder(nodes, adjacency) {
  const visited = new Set();
  const order = [];
  for (const start of nodes) {
    if (visited.has(start)) continue;
    visited.add(start);
    const stack = [[start, 0]];
    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      const [node, index] = frame;
      const neighbors = adjacency.get(node) ?? [];
      if (index < neighbors.length) {
        frame[1] += 1;
        const next = neighbors[index];
        if (!visited.has(next)) {
          visited.add(next);
          stack.push([next, 0]);
        }
      } else {
        order.push(node);
        stack.pop();
      }
    }
  }
  return order;
}

/** Every strongly connected component, including singletons. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function findStronglyConnectedComponents({ nodes = [], edges = [] } = {}) {
  const graphNodes = normalizeNodes(nodes);
  const graphEdges = normalizeEdges(graphNodes, edges);
  const { forward, reverse } = buildAdjacency(graphNodes, graphEdges);
  const order = postOrder(graphNodes, forward);
  const assigned = new Set();
  const components = [];
  const byNode = new Map();

  for (let index = order.length - 1; index >= 0; index -= 1) {
    const start = order[index];
    if (assigned.has(start)) continue;
    const members = [];
    const stack = [start];
    assigned.add(start);
    while (stack.length > 0) {
      const node = stack.pop();
      members.push(node);
      for (const next of reverse.get(node) ?? []) {
        if (assigned.has(next)) continue;
        assigned.add(next);
        stack.push(next);
      }
    }
    members.sort();
    const id = `scc:${members[0]}`;
    components.push({ id, nodes: members, size: members.length });
    for (const member of members) byNode.set(member, id);
  }

  components.sort((left, right) => left.id.localeCompare(right.id));
  return { components, byNode };
}

/** A deterministic cycle path for each non-trivial component, plus self-loops. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function findCyclePaths({ nodes = [], edges = [], limit = CYCLE_LIMIT } = {}) {
  const graphNodes = normalizeNodes(nodes);
  const graphEdges = normalizeEdges(graphNodes, edges);
  const { forward } = buildAdjacency(graphNodes, graphEdges);
  const { components } = findStronglyConnectedComponents({ nodes: graphNodes, edges: graphEdges });
  const cycles = [];

  for (const component of components) {
    if (cycles.length >= limit) break;
    if (component.size === 1) {
      const node = component.nodes[0];
      if ((forward.get(node) ?? []).includes(node)) cycles.push([node, node]);
      continue;
    }
    const allowed = new Set(component.nodes);
    const start = component.nodes[0];
    const path = [start];
    const onPath = new Set([start]);
    const search = (node) => {
      for (const next of forward.get(node) ?? []) {
        if (!allowed.has(next)) continue;
        if (next === start) return [...path, start];
        if (onPath.has(next)) continue;
        onPath.add(next);
        path.push(next);
        const found = search(next);
        if (found !== null) return found;
        path.pop();
        onPath.delete(next);
      }
      return null;
    };
    const cycle = search(start);
    if (cycle !== null) cycles.push(cycle);
  }

  return cycles.slice(0, limit);
}

/** Split edges into ordering, data, and display projections. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function classifyEdges(edges = []) {
  const valid = edges.filter((edge) => edge !== null && typeof edge === 'object');
  const ordering = valid.filter((edge) => ORDERING_KINDS.has(String(edge.kind ?? EDGE_KIND.DATA)));
  const data = valid.filter((edge) => DATA_KINDS.has(String(edge.kind ?? EDGE_KIND.DATA)));
  return { ordering, data, display: [...valid] };
}

/** Stable Kahn order: one ready node at a time, authored order preserved. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function topologicalOrder({ nodes = [], edges = [] } = {}) {
  const graphNodes = normalizeNodes(nodes);
  const graphEdges = normalizeEdges(graphNodes, edges);
  const { forward } = buildAdjacency(graphNodes, graphEdges);
  const authoredIndex = new Map(graphNodes.map((node, index) => [node, index]));
  const indegree = new Map(graphNodes.map((node) => [node, 0]));
  for (const edge of graphEdges) indegree.set(edge.to, indegree.get(edge.to) + 1);

  const remaining = new Set(graphNodes);
  const order = [];
  while (remaining.size > 0) {
    const [next] = [...remaining]
      .filter((node) => indegree.get(node) === 0)
      .sort((left, right) => authoredIndex.get(left) - authoredIndex.get(right));
    if (next === undefined) {
      const error = new Error('CYCLE');
      error.code = 'CYCLE';
      throw error;
    }
    remaining.delete(next);
    order.push(next);
    for (const neighbor of forward.get(next) ?? []) {
      indegree.set(neighbor, indegree.get(neighbor) - 1);
    }
  }
  return order;
}

/** Count the components that contain a cycle (multi-node or self-loop). */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function cyclicComponentCount(nodes, edges) {
  const { components } = findStronglyConnectedComponents({ nodes, edges });
  const selfLoopNodes = new Set(
    edges.filter((edge) => edge.from === edge.to).map((edge) => String(edge.from)),
  );
  return components.filter((component) => (
    component.size > 1 || (component.size === 1 && selfLoopNodes.has(component.nodes[0]))
  )).length;
}

/** Whether removing the candidate edges leaves an acyclic graph. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function isAcyclic(nodes, edges, removed) {
  const removedSet = new Set(removed.map((edge) => edge.source));
  const remaining = edges.filter((edge) => !removedSet.has(edge.source) && edge.from !== edge.to);
  return cyclicComponentCount(nodes, remaining) === 0;
}

/** Candidate edge sets, smallest first, bounded by CUT_LIMIT. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function candidateEdgeSets(edges, maxRemoved) {
  const candidates = [];
  for (const edge of edges) {
    candidates.push([edge]);
    if (candidates.length >= CUT_LIMIT) return candidates;
  }
  if (maxRemoved < 2) return candidates;
  for (let left = 0; left < edges.length; left += 1) {
    for (let right = left + 1; right < edges.length; right += 1) {
      candidates.push([edges[left], edges[right]]);
      if (candidates.length >= CUT_LIMIT) return candidates;
    }
  }
  return candidates;
}

/** Ranked minimal edge cuts that break every cycle in the graph. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function rankMinimalCuts({ nodes = [], edges = [], maxRemoved = MAX_CUT_EDGES, limit = CUT_LIMIT } = {}) {
  const graphNodes = normalizeNodes(nodes);
  const graphEdges = normalizeEdges(graphNodes, edges);
  const before = cyclicComponentCount(graphNodes, graphEdges);
  if (before === 0) return [];
  const cycles = findCyclePaths({ nodes: graphNodes, edges: graphEdges });
  const cuts = [];
  for (const candidate of candidateEdgeSets(graphEdges, maxRemoved)) {
    if (cuts.length >= limit) break;
    if (!isAcyclic(graphNodes, graphEdges, candidate)) continue;
    cuts.push({
      remove: candidate.map((edge) => edge.source),
      breaks: cycles,
      impact: { sccBefore: before, sccAfter: 0 },
    });
  }
  return cuts;
}

module.exports = {
  EDGE_KIND,
  ORDERING_KINDS,
  DATA_KINDS,
  CYCLE_LIMIT,
  CUT_LIMIT,
  MAX_CUT_EDGES,
  classifyEdges,
  findCyclePaths,
  findStronglyConnectedComponents,
  rankMinimalCuts,
  topologicalOrder,
};
