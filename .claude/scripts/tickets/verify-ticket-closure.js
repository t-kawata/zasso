#!/usr/bin/env node

/**
 * verify-ticket-closure.js — Verify ticket contract closure (Gate L2)
 *
 * Usage: node verify-ticket-closure.js --tickets=<path> [--graph=<path>] [--registry=<path>]
 *
 * The graph is derived from the Tickets directory when omitted; the registry is
 * discovered at the nearest workspace ancestor when omitted.
 *
 * Verifies:
 * 1. Intra-ticket closure: all postcondition→precondition chains within tickets
 * 2. Inter-ticket closure: postcondition→precondition between dependent tickets
 *
 * Exits 0 on pass, 1 on failure. Outputs 3-line error template on stderr.
 *
 * [::TICKET::] PX-68: merge-contracts-to-tickets + Gate L2
 */

const fs = require('fs');
const path = require('path');
const { isRepairContract } = require('./lib/repair-contracts.mjs');
const {
  boundaryClauseDigest,
  projectionMatches,
} = require('../sequences-slice/lib/boundary-contract.mjs');
const { registryRowsForPackage } = require('../sequences-slice/lib/distribution-map.mjs');
const {
  deriveGraphPathFromTickets,
  findAllocateManifest,
  resolveTicketsPath,
  reportResolvedPath,
} = require('../lib/package-artifacts');
const { ticketIdentity } = require('./lib/ticket-identity.js');
const { emitDiagnostic } = require('../lib/diagnostic');
const {
  POLICY_TRANSITION,
  chainEdges,
  chainPolicyOf,
  contractIdentityMatches,
  incomingProvisionsAt,
  isRegistryProjection,
} = require('./lib/contract-chain.js');
const { readStepContractSidecar } = require('../rfc-graph/lib/step-contracts.mjs');

/**
 * Parse CLI arguments
 */
// [::TICKET::] PX-68, PX-69, PX-70, PX-71, PX-306, PX-314, PX-318, PX-334, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-68|PX-69|PX-70|PX-71|PX-306|PX-314|PX-318|PX-334|PX-484) --for-spec --no-implementation-order`.
function parseArgs(argv = process.argv.slice(2), options = {}) {
  const cwd = options.cwd || process.cwd();
  let ticketsPath, graphPath, registryPath = null, viewPath = null, stepSidecarPath = null;
  for (const a of argv) {
    if (a.startsWith('--tickets=')) ticketsPath = path.resolve(cwd, a.slice('--tickets='.length));
    if (a.startsWith('--graph=')) graphPath = path.resolve(cwd, a.slice('--graph='.length));
    if (a.startsWith('--registry=')) registryPath = path.resolve(cwd, a.slice('--registry='.length));
    if (a.startsWith('--step-sidecar=')) {
      const value = a.slice('--step-sidecar='.length);
      stepSidecarPath = value === '' ? null : path.resolve(cwd, value);
    }
    if (a.startsWith('--view=')) {
      const value = a.slice('--view='.length);
      viewPath = value === '' ? null : path.resolve(cwd, value);
    }
  }
  if (!ticketsPath) {
    ticketsPath = resolveTicketsPath({ cwd });
    reportResolvedPath('tickets', ticketsPath);
  }
  if (!graphPath) graphPath = deriveGraphPathFromTickets(ticketsPath);
  if (!graphPath) {
    emitDiagnostic({
      code: 'MISSING_GRAPH',
      problem: 'cannot derive GRAPH.json beside ' + ticketsPath,
      cause: 'ticket directory has no single *-GRAPH.json',
      why: 'contract closure reads graph edge annotations',
      remedy: 'pass --graph=<path> or keep exactly one *-GRAPH.json beside Tickets.json',
      recheck: 'same command resolves graph and runs closure proof',
    });
    process.exit(1);
  }
  if (registryPath === null) registryPath = findAllocateManifest(path.dirname(ticketsPath));
  if (viewPath === null) {
    const derivedViewPath = path.join(path.dirname(ticketsPath), 'SEQUENCES.json');
    viewPath = fs.existsSync(derivedViewPath) ? derivedViewPath : null;
  }
  if (stepSidecarPath === null) {
    const derivedStepSidecar = path.join(path.dirname(graphPath), 'RFC-STEP-CONTRACTS.json');
    stepSidecarPath = fs.existsSync(derivedStepSidecar) ? derivedStepSidecar : null;
  }
  return { ticketsPath, graphPath, registryPath, viewPath, stepSidecarPath };
}

/** The contract rows an allocate manifest declares, or an empty list without a manifest. */
// [::TICKET::] PX-312, PX-313 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-312|PX-313) --for-spec --no-implementation-order`.
function registryContracts(registryPath) {
  if (registryPath === null || !fs.existsSync(registryPath)) return [];
  const document = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  return (document.contract_registry || []).filter((row) => typeof row?.boundary_id === 'string');
}

/** The boundary ids an allocate manifest declares, or an empty list without a manifest. */
// [::TICKET::] PX-306, PX-312, PX-313 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-306|PX-312|PX-313) --for-spec --no-implementation-order`.
function registryBoundaryIds(registryPath) {
  return registryContracts(registryPath).map((row) => row.boundary_id);
}

/**
 * Verify closure across all tickets
 *
 * @param {Array} tickets — Array of ticket objects (flat list, all phases)
 * @param {Object} graph — Graph JSON
 * @returns {{ valid: boolean, errors: Array<{ticket: string, detail: string}> }}
 */
// [::TICKET::] PX-68, PX-69, PX-70, PX-71, PX-306 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-68|PX-69|PX-70|PX-71|PX-306) --for-spec --no-implementation-order`.
/** The contract chain predicate is shared with the graphify gate. */
// [::TICKET::] PX-344 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-344 --for-spec --no-implementation-order`.

/** The contracts an edge carries, or an empty list. */
// [::TICKET::] PX-306 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-306 --for-spec --no-implementation-order`.
function contractsOf(edge) {
  return Array.isArray(edge.contracts) ? edge.contracts : [];
}

/** The ticket key a flat ticket is reported under. */
// [::TICKET::] PX-306, PX-315 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-306|PX-315) --for-spec --no-implementation-order`.
function ticketKeyOf(ticket) {
  return ticketIdentity(ticket);
}

/** The edge label a ticket contract records, without typed annotations and with a canonical arrow. */
// [::TICKET::] PX-306, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-306|PX-534)' --for-spec --no-implementation-order`.
function edgeLabelOf(contract) {
  let label = String(contract?.sourceEdge || '').trim();
  while (/\s*\([^)]*\)\s*$/.test(label)) {
    label = label.replace(/\s*\([^)]*\)\s*$/, '').trim();
  }
  const edge = /^(N\d{4})\s*(?:->|→)\s*(N\d{4})$/.exec(label);
  return edge === null ? label : `${edge[1]}→${edge[2]}`;
}

// [::TICKET::] PX-306, PX-312, PX-313, PX-315, PX-318, PX-322, PX-343, PX-344, PX-346, PX-503, PX-504, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-306|PX-312|PX-313|PX-315|PX-318|PX-322|PX-343|PX-344|PX-346|PX-503|PX-504|PX-534)' --for-spec --no-implementation-order`.
function verifyClosure(tickets, graph, options = {}) {
  const errors = [];
  const edges = graph.edges || [];
  const registryRows = options.registryContracts ?? [];
  let chainPolicy;
  try {
    chainPolicy = chainPolicyOf(graph);
  } catch (error) {
    return { valid: false, errors: [{ ticket: 'graph', code: error.code, detail: error.message }] };
  }
  // A registry boundary projection is an interface obligation, not a transition
  // contract; it never participates in incoming-post -> outgoing-pre closure. Under
  // an obligation policy, no edge contract is a transition either.
  const isChainContract = (contract) => chainPolicy === POLICY_TRANSITION
    && !isRegistryProjection(contract, registryRows);
  const chainInputs = chainEdges(edges, registryRows, chainPolicy);

  // Key by the ticket object, not by its numeric id: ids are numbered inside a phase, so
  // P0-1 and P1-1 would otherwise be mistaken for the same ticket and the crossing edge
  // would be skipped as intra-ticket.
  const nodeToTicket = new Map();
  for (const ticket of tickets) {
    for (const nodeId of ticket.nodeIds || []) nodeToTicket.set(nodeId, ticket);
  }

  for (const ticket of tickets) {
    const nodeSet = new Set(ticket.nodeIds || []);
    const ticketKey = ticketKeyOf(ticket);
    const inside = chainInputs.filter((edge) => nodeSet.has(edge.from) && nodeSet.has(edge.to));

    // A node inside this ticket that receives one contract and emits another must have
    // its incoming postcondition satisfy the outgoing precondition.
    for (const nodeId of nodeSet) {
      const incoming = inside.filter((edge) => edge.to === nodeId).flatMap((edge) => contractsOf(edge)
        .filter((contract) => contract.postcondition && isChainContract(contract)));
      const outgoing = inside.filter((edge) => edge.from === nodeId).flatMap((edge) => contractsOf(edge)
        .filter((contract) => contract.precondition && isChainContract(contract)));
      if (incoming.length === 0 || outgoing.length === 0) continue;
      for (const next of outgoing) {
        const satisfied = incoming.some((previous) => contractIdentityMatches(previous.postcondition, next.precondition, next.satisfiedBy, previous.id));
        if (!satisfied) {
          errors.push({
            ticket: ticketKey,
            code: 'CONTRACT_CHAIN_OPEN',
            detail: 'Intra-ticket node ' + nodeId + ': no incoming postcondition satisfies precondition "' + next.precondition + '"',
          });
        }
      }
    }
  }

  // Inter-ticket delivery: every crossing edge must be carried by both endpoint tickets.
  // The requirement is the target node's outgoing precondition; the provision is any
  // incoming postcondition at that node. A convergence node therefore closes when one
  // provision satisfies each outgoing precondition, instead of demanding that every
  // crossing source satisfy every outgoing precondition.
  const crossingEdges = chainInputs.filter((edge) => {
    if (!contractsOf(edge).some(isChainContract)) return false;
    const sourceTicket = nodeToTicket.get(edge.from);
    const targetTicket = nodeToTicket.get(edge.to);
    return sourceTicket !== undefined && targetTicket !== undefined && sourceTicket !== targetTicket;
  });

  for (const edge of crossingEdges) {
    const sourceTicket = nodeToTicket.get(edge.from);
    const targetTicket = nodeToTicket.get(edge.to);
    const label = edge.from + '→' + edge.to;
    const sourceContracts = (sourceTicket.contracts ?? [])
      .filter((contract) => edgeLabelOf(contract) === label
        && contract.postcondition && isChainContract(contract));
    const targetEdgeContracts = (targetTicket.contracts ?? [])
      .filter((contract) => edgeLabelOf(contract) === label
        && contract.precondition && isChainContract(contract));
    if (sourceContracts.length === 0 || targetEdgeContracts.length === 0) {
      errors.push({
        ticket: ticketKeyOf(targetTicket),
        code: 'INTER_TICKET_CLOSURE_OPEN',
        detail: 'Inter-ticket edge ' + label + ': one side carries no contract for the edge',
      });
    }
  }

  for (const nodeId of new Set(crossingEdges.map((edge) => edge.to))) {
    const targetTicket = nodeToTicket.get(nodeId);
    const provisions = incomingProvisionsAt(nodeId, chainInputs);
    const outgoingEdges = chainInputs.filter((candidate) => candidate.from === nodeId);
    for (const outgoing of outgoingEdges) {
      const outgoingLabel = outgoing.from + '→' + outgoing.to;
      const targetContracts = (targetTicket.contracts ?? [])
        .filter((contract) => edgeLabelOf(contract) === outgoingLabel
          && contract.precondition && isChainContract(contract));
      if (targetContracts.length === 0) {
        errors.push({
          ticket: ticketKeyOf(targetTicket),
          code: 'INTER_TICKET_CLOSURE_OPEN',
          detail: 'Inter-ticket edge ' + nodeId + ': target ticket carries no contract for outgoing edge ' + outgoingLabel,
        });
        continue;
      }
      for (const target of targetContracts) {
        const satisfied = provisions.some((source) =>
          contractIdentityMatches(source.postcondition, target.precondition, target.satisfiedBy, source.id));
        if (!satisfied) {
          errors.push({
            ticket: ticketKeyOf(targetTicket),
            code: 'INTER_TICKET_CLOSURE_OPEN',
            detail: 'Inter-ticket edge ' + nodeId + ' -> ' + outgoingLabel + ': no incoming provision satisfies precondition "' + target.precondition + '"',
          });
        }
      }
    }
  }

  // Boundary chain (PX-306 @verifies C003): registry -> ctr-B in graph and tickets.
  const registry = options.registryBoundaryIds || [];
  const unitIdsByTicket = tickets.flatMap((ticket) => (ticket.nodeIds || []).filter((entry) => String(entry).startsWith('ctr-')));
  for (const boundaryId of registry) {
    const unitId = 'ctr-' + boundaryId;
    const inGraph = (graph.nodes || []).some((node) => Array.isArray(node.unitIds) && node.unitIds.includes(unitId));
    const inTicket = unitIdsByTicket.includes(unitId)
      && tickets.some((ticket) => (ticket.nodeIds || []).includes(unitId)
        && Array.isArray(ticket.contracts) && ticket.contracts.length > 0);
    if (!inGraph || !inTicket) {
      errors.push({
        ticket: 'boundary',
        code: 'MISSING_BOUNDARY_CONTRACT',
        detail: 'Registry boundary ' + boundaryId + ' is not carried by a graph node and a ticket contract',
      });
    }
  }

  // Strict registry rows: a ticket carrying ctr-B must carry the registry projection,
  // not merely any contract. Legacy boundary ids without clauses keep the presence check.
  const strictRows = (options.registryContracts ?? []).filter((row) => row?.clauses !== null && row?.clauses !== undefined);
  for (const row of strictRows) {
    const ctrUnit = `ctr-${row.boundary_id}`;
    // Every ticket that carries the unit owes the contract. Reading only the first one
    // would let a second ticket carrying the same ctr unit pass without its projection.
    for (const ticket of tickets) {
      const carriedUnits = new Set([
        ...(ticket.nodeIds ?? []),
        ...(ticket.distribution?.units ?? []).map((unit) => unit.unitId),
      ]);
      if (!carriedUnits.has(ctrUnit)) continue;
      const contract = (ticket.contracts ?? []).find((entry) => entry.boundaryId === row.boundary_id
        || entry.registryContractId === `contract-${row.boundary_id}`
        || entry.id === `contract-${row.boundary_id}`);
      if (contract === undefined) {
        errors.push({
          ticket: ticketKeyOf(ticket),
          code: 'MISSING_BOUNDARY_CONTRACT',
          detail: `ticket carries ${ctrUnit} without the registry contract`,
        });
        continue;
      }
      if (contract.clauseDigest !== boundaryClauseDigest(row) || !projectionMatches(contract, row)) {
        errors.push({
          ticket: ticketKeyOf(ticket),
          code: 'BOUNDARY_CONTRACT_MISMATCH',
          detail: `ticket contract for ${row.boundary_id} does not match the registry projection`,
        });
      }
    }
  }

  const edgeLabels = new Set(edges.map((edge) => edge.from + '→' + edge.to));
  const graphContractIds = new Set(
    edges.flatMap((edge) => contractsOf(edge).map((contract) => contract?.id).filter(Boolean)),
  );
  const registrySet = new Set([
    ...registry,
    ...(options.registryContracts ?? []).map((row) => row.boundary_id),
  ]);
  const stepIds = new Set(options.stepIds ?? []);
  for (const ticket of tickets) {
    for (const contract of Array.isArray(ticket.contracts) ? ticket.contracts : []) {
      if (isRepairContract(contract)) continue;
      const label = edgeLabelOf(contract);
      const nonNodeSourceLabel = label.length > 0 && !/^N\d{4}→N\d{4}$/.test(label);
      const edgeResolves = edgeLabels.has(label) || (nonNodeSourceLabel && graphContractIds.has(contract.id));
      const registryResolves = registrySet.has(contract.boundaryId)
        || [...registrySet].some((boundaryId) => contract.id === 'contract-' + boundaryId || contract.id === boundaryId);
      const stepResolves = typeof contract.stepId === 'string' && stepIds.has(contract.stepId);
      if (!edgeResolves && !registryResolves && !stepResolves) {
        errors.push({
          ticket: ticketKeyOf(ticket),
          code: 'INVENTED_TICKET_CONTRACT',
          detail: 'Contract ' + (contract.id || '?') + ' names no graph edge, registry boundary or step-contract row',
        });
      }
    }
  }

  const ticketStepIds = new Set();
  for (const ticket of tickets) {
    for (const contract of Array.isArray(ticket.contracts) ? ticket.contracts : []) {
      if (typeof contract?.stepId === 'string') ticketStepIds.add(contract.stepId);
    }
  }
  for (const row of Array.isArray(options.stepRows) ? options.stepRows : []) {
    if (ticketStepIds.has(row.stepId)) continue;
    errors.push({ ticket: null, code: 'CONTRACT_CHAIN_OPEN', detail: `step-contract row ${row.stepId} reaches no ticket` });
  }

  return { valid: errors.length === 0, errors };
}

/**
 * The boundary ids a ticket's local sequence steps cross.
 *
 * A local step that crosses a boundary owes that registry clause set even when the
 * boundary's provider and consumer are other packages, so the delivery gate demands
 * the projection. Closure must recognize the same row instead of calling it invented.
 *
 * @param {object} ticket
 * @returns {Set<string>}
 */
// [::TICKET::] PX-491 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-491 --for-spec --no-implementation-order`.
function crossedBoundaryIdsOfTicket(ticket) {
  const boundaryIds = new Set();
  for (const unit of ticket?.distribution?.units ?? []) {
    for (const step of Array.isArray(unit?.obligation?.steps) ? unit.obligation.steps : []) {
      for (const fact of Array.isArray(step?.contract?.crosses) ? step.contract.crosses : []) {
        const boundaryId = typeof fact === 'string'
          ? (fact.startsWith('boundary:') ? fact.slice('boundary:'.length).split('/')[0] : fact)
          : (fact?.boundaryId ?? fact?.boundary ?? null);
        if (typeof boundaryId === 'string' && boundaryId.length > 0) boundaryIds.add(boundaryId);
      }
    }
  }
  return boundaryIds;
}

/**
 * The registry rows closure may recognize.
 *
 * The carrier set stays package-scoped; only contract recognition widens to the rows
 * for boundaries a ticket's local steps cross. A boundary present in both sets is
 * carried once.
 *
 * @param {Array<object>} rows — every `contract_registry` row
 * @param {Array<object>} tickets — the flat ticket list
 * @param {Array<object>} scopedRows — the package-scoped rows
 * @returns {Array<object>}
 */
// [::TICKET::] PX-491 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-491 --for-spec --no-implementation-order`.
function recognitionRowsForClosure(rows, tickets, scopedRows) {
  const crossedIds = new Set();
  for (const ticket of tickets ?? []) {
    for (const boundaryId of crossedBoundaryIdsOfTicket(ticket)) crossedIds.add(boundaryId);
  }
  const scopedIds = new Set((scopedRows ?? []).map((row) => row.boundary_id));
  const crossedRows = (rows ?? []).filter(
    (row) => crossedIds.has(row.boundary_id) && !scopedIds.has(row.boundary_id),
  );
  return [...(scopedRows ?? []), ...crossedRows];
}

// [::TICKET::] PX-68, PX-69, PX-70, PX-71, PX-306, PX-312, PX-313, PX-314, PX-318, PX-322, PX-484, PX-491 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-68|PX-69|PX-70|PX-71|PX-306|PX-312|PX-313|PX-314|PX-318|PX-322|PX-484|PX-491)' --for-spec --no-implementation-order`.
function main() {
  const { ticketsPath, graphPath, registryPath, viewPath, stepSidecarPath } = parseArgs();

  if (!fs.existsSync(ticketsPath)) {
    emitDiagnostic({
      code: 'MISSING_TICKETS',
      problem: 'Tickets.json not found: ' + ticketsPath,
      cause: 'split stage has not written ticket set',
      why: 'closure proves chain over ticket set',
      remedy: 'run /split-to-tickets for this package; rerun gate',
      recheck: 'Tickets.json exists; gate reads it',
    });
    process.exit(1);
  }
  if (!fs.existsSync(graphPath)) {
    emitDiagnostic({
      code: 'MISSING_GRAPH',
      problem: 'GRAPH.json not found: ' + graphPath,
      cause: 'graph stage has not written graph',
      why: 'contract closure reads graph edge annotations',
      remedy: 'run /graphify-rfc for this package; rerun gate',
      recheck: 'RFC-GRAPH.json exists; gate reads it',
    });
    process.exit(1);
  }
  if (viewPath !== null && !fs.existsSync(viewPath)) {
    emitDiagnostic({
      code: 'MISSING_VIEW',
      problem: 'supplied package view unreadable: ' + viewPath,
      cause: '--view path names missing/unreadable SEQUENCES.json',
      why: 'gate scopes registry rows to package via view',
      remedy: 'repair --view path or run stage writing SEQUENCES.json',
      recheck: 'view parses; gate scopes its rows',
    });
    process.exit(1);
  }

  const ticketsData = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
  const graph = JSON.parse(fs.readFileSync(graphPath, 'utf8'));

  // Flatten tickets from all phases
  const allTickets = [];
  for (const phase of ticketsData.phases) {
    if (phase.tickets) {
      for (const t of phase.tickets) {
        t.phaseId = phase.id;
        allTickets.push(t);
      }
    }
  }

  const rows = registryContracts(registryPath);
  const view = viewPath !== null && fs.existsSync(viewPath)
    ? JSON.parse(fs.readFileSync(viewPath, 'utf8'))
    : null;
  const scopedRows = view === null ? rows : registryRowsForPackage(rows, view.packageId);
  // A boundary a local step crosses is an obligation even when its provider and consumer
  // are other packages. Resolve those rows for contract recognition without adding them to
  // the carrier set: crossing a boundary does not make this package its owner.
  const recognitionRows = recognitionRowsForClosure(rows, allTickets, scopedRows);
  const stepSidecar = readStepContractSidecar(stepSidecarPath);
  const result = verifyClosure(allTickets, graph, {
    registryBoundaryIds: scopedRows.map((row) => row.boundary_id),
    registryContracts: recognitionRows,
    stepIds: (stepSidecar?.steps ?? []).map((row) => row.stepId),
    stepRows: stepSidecar?.steps ?? [],
  });

  if (!result.valid) {
    for (const err of result.errors) {
      emitDiagnostic({
        code: err.code || 'CONTRACT_CHAIN_OPEN',
        problem: 'ticket ' + err.ticket + ': ' + err.detail,
        cause: 'ticket-chain postcondition reaches no matching precondition',
        why: 'contract chain must close before ticket implementation',
        remedy: 'repair named edge or ticket contract; rerun graphify and gate',
        recheck: 'gate exits 0; every ticket chain closed',
      });
    }
    process.exit(1);
  }

  process.stdout.write(`${JSON.stringify({ ok: true, ticketsChecked: allTickets.length })}\n`);
  process.exit(0);
}

if (require.main === module) main();
module.exports = { verifyClosure, parseArgs, recognitionRowsForClosure };
