// Stage adapters are data, not project branches. Each adapter names the graph it
// reads; the contract runner owns the verdict and the report.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { findCyclePaths, findStronglyConnectedComponents } from './cycle-kernel.mjs';

export const TREE_MANIFEST = 'WORKSPACIFY-TREE-MANIFEST.json';
export const CYCLE_REPORT = 'CYCLE-REPORT.json';

export const STAGE_NAMES = Object.freeze([
  'explain', 'grill', 'educe', 'smooth', 'workspacify', 'graphify',
  'boundify', 'split', 'make', 'plan', 'start', 'review', 'resolve',
]);

const GRAPH_BY_STAGE = Object.freeze({
  explain: 'upstream-verdict',
  grill: 'upstream-verdict',
  educe: 'operation-sequences',
  smooth: 'operation-sequences',
  workspacify: 'package-dag',
  graphify: 'node-graph',
  boundify: 'file-graph',
  split: 'workspace-tickets',
  make: 'workspace-tickets',
  plan: 'workspace-tickets',
  start: 'workspace-tickets',
  review: 'workspace-tickets',
  resolve: 'repair',
});

export const STAGE_ADAPTERS = Object.freeze(Object.fromEntries(
  STAGE_NAMES.map((stage) => [stage, Object.freeze({ stage, graph: GRAPH_BY_STAGE[stage] })]),
));

/** Read JSON without throwing. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function readJson(path) {
  try {
    return { ok: true, value: JSON.parse(readFileSync(path, 'utf8')) };
  } catch (error) {
    return { ok: false, error };
  }
}

/** Public ticket key for a phase-local id. */
export function ticketKeyOf(phaseId, id) {
  return phaseId === -1 ? `PX-${id}` : `P${phaseId}-${id}`;
}

/** A status that records a completed implementation; `R1` is a past round. */
// [::TICKET::] PX-505, PX-506, PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505|PX-506|PX-507)' --for-spec --no-implementation-order`.
function isCompleteStatus(status) {
  return status === 'done' || status === 'reviewed' || /^R[1-9][0-9]*$/.test(String(status ?? ''));
}

/** Every ticket in one document. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function ticketsOf(document, packageId) {
  const rows = [];
  for (const phase of document?.phases ?? []) {
    for (const ticket of phase?.tickets ?? []) {
      rows.push({ packageId, key: ticketKeyOf(phase.id, ticket.id), ticket });
    }
  }
  return rows;
}

/**
 * The cross-package ticket graph from the workspace tree and package Tickets.json.
 *
 * The tree manifest is the package index; each package's ticket document supplies
 * the prerequisite entries. An entry may name a package or a ticket key.
 */
export function deriveWorkspaceTicketGraph({ workspaceRoot }) {
  const manifestPath = join(workspaceRoot, TREE_MANIFEST);
  if (!existsSync(manifestPath)) {
    return { status: 'missing', nodes: [], edges: [], ticketEdges: [], findings: [] };
  }
  const manifest = readJson(manifestPath);
  if (!manifest.ok) {
    return {
      status: 'unreadable',
      nodes: [],
      edges: [],
      ticketEdges: [],
      findings: [{
        code: 'UNREADABLE_TREE_MANIFEST',
        subject: TREE_MANIFEST,
        message: manifest.error.message,
        why: 'the workspace tree manifest is not valid JSON',
        fix: 'repair the tree manifest or re-run workspacify-tree',
      }],
    };
  }

  const packages = manifest.value?.workspace?.packages ?? [];
  const ticketByQualified = new Map();
  const ticketByKey = new Map();
  const findings = [];
  for (const pkg of packages) {
    const document = readJson(join(workspaceRoot, pkg.path ?? '.', 'Tickets.json'));
    if (!document.ok) {
      findings.push({
        code: 'UNREADABLE_PACKAGE_TICKETS',
        subject: pkg.id,
        message: document.error.message,
        why: 'the package ticket document is not valid JSON',
        fix: 'repair the package Tickets.json',
      });
      continue;
    }
    for (const entry of ticketsOf(document.value, pkg.id)) {
      const qualified = `${entry.packageId}:${entry.key}`;
      ticketByQualified.set(qualified, entry);
      const sameKey = ticketByKey.get(entry.key) ?? [];
      sameKey.push(entry);
      ticketByKey.set(entry.key, sameKey);
    }
  }

  // A completed ticket is not scheduled again. Its historical prerequisites cannot
  // gate pending work, and a cycle closed in a past round is not a live blocker.
  const isLive = (entry) => !isCompleteStatus(entry.ticket.status);
  const liveEntries = [...ticketByQualified.values()].filter(isLive);
  const nodes = liveEntries
    .map((entry) => `${entry.packageId}:${entry.key}`)
    .sort();
  const liveKeys = new Set(nodes);
  const edges = [];
  const ticketEdges = [];
  for (const entry of liveEntries) {
    for (const prerequisite of entry.ticket.prerequisites ?? []) {
      // Sequence edges are runtime-flow display. Only architectural prerequisites
      // (graph, build, boundary, reference) can make implementation order impossible.
      if (prerequisite.ordering === 'display' || String(prerequisite.source ?? '').startsWith('sequence:')) continue;
      const provider = resolveProvider(prerequisite, entry.packageId, ticketByQualified, ticketByKey);
      if (provider === null) continue;
      if (provider.packageId === entry.packageId && provider.key === entry.key) continue;
      const from = `${provider.packageId}:${provider.key}`;
      const to = `${entry.packageId}:${entry.key}`;
      if (!liveKeys.has(from) || !liveKeys.has(to)) continue;
      edges.push({ from, to, kind: 'implementation', source: prerequisite.source ?? 'ticket' });
      ticketEdges.push({
        providerPackage: provider.packageId,
        providerTicket: provider.key,
        consumerPackage: entry.packageId,
        consumerTicket: entry.key,
        source: prerequisite.source ?? 'ticket',
      });
    }
  }
  edges.sort((left, right) => `${left.from}->${left.to}`.localeCompare(`${right.from}->${right.to}`));
  return { status: 'ok', nodes, edges, ticketEdges, findings };
}

/** Resolve a prerequisite entry to a provider ticket. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function resolveProvider(prerequisite, consumerPackage, ticketByQualified, ticketByKey) {
  if (typeof prerequisite?.package === 'string' && typeof prerequisite?.ticket === 'string') {
    return ticketByQualified.get(`${prerequisite.package}:${prerequisite.ticket}`)
      ?? { packageId: prerequisite.package, key: prerequisite.ticket };
  }
  if (typeof prerequisite?.ticket === 'string') {
    const candidates = ticketByKey.get(prerequisite.ticket) ?? [];
    return candidates.find((candidate) => candidate.packageId === consumerPackage)
      ?? candidates[0]
      ?? null;
  }
  return null;
}

/** Detect a cycle in the workspace ticket graph. */
export function detectWorkspaceTicketCycle({ workspaceRoot, graph = null } = {}) {
  const derived = graph ?? deriveWorkspaceTicketGraph({ workspaceRoot });
  if (derived.status === 'missing') return { ok: true, findings: [] };
  const unreadableManifest = (derived.findings ?? []).filter((finding) => finding.code === 'UNREADABLE_TREE_MANIFEST');
  if (unreadableManifest.length > 0) return { ok: false, findings: unreadableManifest };
  if (derived.nodes.length === 0) return { ok: true, findings: [] };
  const { components } = findStronglyConnectedComponents({ nodes: derived.nodes, edges: derived.edges });
  const cyclic = components.filter((component) => component.size > 1);
  if (cyclic.length === 0) return { ok: true, findings: [] };
  const keys = cyclic.flatMap((component) => component.nodes).sort();
  const message = `the ticket prerequisite graph has a cycle through ${keys.join(', ')}`;
  return {
    ok: false,
    findings: [{
      code: 'PREREQUISITE_CYCLE',
      severity: 'blocking',
      subject: null,
      message,
      why: message,
      fix: 'split the provider and consumer operations at a contiguous boundary, then re-run split and condense',
      options: [],
      evidence: findCyclePaths({ nodes: derived.nodes, edges: derived.edges }).map((cycle) => cycle.join(' -> ')),
      recheck: 'the workspace ticket graph has no non-trivial component',
    }],
  };
}

/** Build the graph one stage reads, or a named finding when no graph exists. */
export function buildStageGraph(stage, { workspaceRoot, packageId = null } = {}) {
  const adapter = STAGE_ADAPTERS[stage];
  if (adapter === undefined) {
    return {
      nodes: [],
      edges: [],
      source: 'unknown',
      finding: {
        code: 'UNKNOWN_STAGE',
        severity: 'blocking',
        subject: stage,
        why: `no adapter is registered for stage ${stage}`,
        fix: `use one of ${STAGE_NAMES.join(', ')}`,
        options: [],
        evidence: [],
        recheck: 'the stage resolves to an adapter',
      },
    };
  }

  switch (adapter.graph) {
    case 'workspace-tickets': {
      const derived = deriveWorkspaceTicketGraph({ workspaceRoot });
      if (derived.status === 'missing') {
        return noGraph(stage, 'the workspace tree manifest is missing');
      }
      if (derived.findings.length > 0) return { nodes: [], edges: [], source: 'workspace-tickets', finding: derived.findings[0] };
      return { nodes: derived.nodes, edges: derived.edges, source: 'workspace-tickets', ticketEdges: derived.ticketEdges };
    }
    case 'operation-sequences':
      return buildOperationGraph(workspaceRoot, packageId, stage);
    case 'package-dag':
      return buildPackageGraph(workspaceRoot, stage);
    case 'node-graph':
      return buildNodeGraph(workspaceRoot, stage);
    case 'file-graph':
      return buildFileGraph(workspaceRoot, stage);
    case 'upstream-verdict':
    case 'repair':
      return buildUpstreamGraph(workspaceRoot, stage);
    default:
      return noGraph(stage, `unknown graph kind ${adapter.graph}`);
  }
}

/** A named no-graph result. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function noGraph(stage, why) {
  return {
    nodes: [],
    edges: [],
    source: 'none',
    finding: {
      code: 'NO_GRAPH',
      severity: 'blocking',
      subject: stage,
      why,
      fix: 'run the upstream stage that produces the graph, or use off mode',
      options: [],
      evidence: [],
      recheck: 'the stage finds its graph',
    },
  };
}

/** Operation edges from the sequences artifact. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function buildOperationGraph(workspaceRoot, packageId, stage) {
  const candidates = [
    join(workspaceRoot, packageId ?? '', 'SEQUENCES.json'),
    join(workspaceRoot, 'SEQUENCES.json'),
    ...findRootSequences(workspaceRoot),
  ];
  for (const path of candidates) {
    if (!existsSync(path)) continue;
    const artifact = readJson(path);
    if (!artifact.ok) return noGraph(stage, `the sequences artifact ${path} is not valid JSON`);
    const steps = artifact.value?.steps ?? [];
    if (steps.length === 0) continue;
    const producers = new Map();
    for (const step of steps) {
      for (const produced of step.contract?.produces ?? []) {
        if (!producers.has(produced)) producers.set(produced, []);
        producers.get(produced).push(step);
      }
    }
    const nodes = new Set(steps.map((step) => String(step.operation)));
    const edges = [];
    for (const step of steps) {
      for (const consumed of step.contract?.consumes ?? []) {
        for (const producer of producers.get(consumed) ?? []) {
          if (producer.operation === step.operation) continue;
          edges.push({ from: String(producer.operation), to: String(step.operation), kind: 'sequence' });
        }
      }
    }
    return { nodes: [...nodes].sort(), edges, source: 'operation-sequences' };
  }
  return noGraph(stage, 'no sequences artifact with steps was found');
}

/** Root files ending in -sequences.json. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function findRootSequences(root) {
  try {
    return readdirSync(root)
      .filter((name) => name.endsWith('-sequences.json'))
      .map((name) => join(root, name));
  } catch {
    return [];
  }
}

/** Package build DAG from the tree manifest. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function buildPackageGraph(workspaceRoot, stage) {
  const manifest = readJson(join(workspaceRoot, TREE_MANIFEST));
  if (!manifest.ok) return noGraph(stage, 'the workspace tree manifest is missing or unreadable');
  const packages = manifest.value?.workspace?.packages ?? [];
  const dagEdges = manifest.value?.dependencies?.dag?.canonical_edges
    ?? manifest.value?.dependencies?.dag?.edges
    ?? [];
  if (packages.length === 0 || dagEdges.length === 0) return noGraph(stage, 'the tree manifest carries no package DAG');
  const nodes = packages.map((pkg) => pkg.id).sort();
  const edges = dagEdges.map((edge) => ({ from: String(edge.from), to: String(edge.to), kind: 'build' }));
  return { nodes, edges, source: 'package-dag' };
}

/** Node graph from RFC-GRAPH.json. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function buildNodeGraph(workspaceRoot, stage) {
  const graph = readJson(join(workspaceRoot, 'RFC-GRAPH.json'));
  if (!graph.ok) return noGraph(stage, 'RFC-GRAPH.json is missing or unreadable');
  const nodes = (graph.value?.nodes ?? []).map((node) => String(node.id)).sort();
  const edges = (graph.value?.edges ?? []).map((edge) => ({
    from: String(edge.from),
    to: String(edge.to),
    kind: String(edge.kind ?? 'reference'),
  }));
  return { nodes, edges, source: 'node-graph' };
}

/** File graph mapped from the node graph through the node file field. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function buildFileGraph(workspaceRoot, stage) {
  const graph = readJson(join(workspaceRoot, 'RFC-GRAPH.json'));
  if (!graph.ok) return noGraph(stage, 'RFC-GRAPH.json is missing or unreadable');
  const fileOf = new Map((graph.value?.nodes ?? []).map((node) => [String(node.id), node.file ?? String(node.id)]));
  const nodes = [...new Set([...fileOf.values()])].sort();
  const edges = (graph.value?.edges ?? [])
    .map((edge) => ({ from: fileOf.get(String(edge.from)), to: fileOf.get(String(edge.to)), kind: 'reference' }))
    .filter((edge) => edge.from !== undefined && edge.to !== undefined);
  return { nodes, edges, source: 'file-graph' };
}

/** Upstream verdict from the cycle report. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function buildUpstreamGraph(workspaceRoot, stage) {
  const report = readJson(join(workspaceRoot, CYCLE_REPORT));
  if (!report.ok) return noGraph(stage, 'no upstream CYCLE-REPORT.json');
  return {
    nodes: [],
    edges: [],
    source: 'upstream-verdict',
    upstreamVerdict: report.value?.cycleVerdict ?? null,
  };
}
