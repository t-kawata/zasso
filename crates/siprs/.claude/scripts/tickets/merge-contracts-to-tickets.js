#!/usr/bin/env node

/**
 * merge-contracts-to-tickets.js — Merge edge contracts into ticket contracts
 *
 * Usage: node merge-contracts-to-tickets.js <Tickets.json> [GRAPH.json] [--registry=<ALLOCATE-MANIFEST.json>]
 *
 * The graph is derived from the Tickets directory when omitted; the registry is
 * discovered at the nearest workspace ancestor when omitted.
 *
 * For each ticket, collects contracts from all edges between its nodeIds.
 * Contracts that are internally closed (source.postcondition === target.precondition
 * within the same ticket) are excluded from external exposure.
 * Performs atomic write to Tickets.json after updating all tickets.
 *
 * [::TICKET::] PX-68: merge-contracts-to-tickets + Gate L2
 */

const fs = require('fs');
const path = require('path');
const { toHomeRelativeDeep } = require('../lib/path-utils.js');
const { writeTicketsJsonAtomically } = require('./lib/atomic-write.js');
const { prepareOrderedDocument } = require('./lib/order-write.js');
const { isRepairContract } = require('./lib/repair-contracts.mjs');
const { isUnitId } = require('../rfc-graph/lib/unit-ids.mjs');
const {
  boundaryClauseDigest,
  canonicalClauseJoin,
  projectionMatches,
} = require('../sequences-slice/lib/boundary-contract.mjs');
const {
  assignStepContractIds,
  edgeContractIds,
  readStepContractSidecar,
  stepContractEntry,
} = require('../rfc-graph/lib/step-contracts.mjs');
const {
  deriveGraphPathFromTickets,
  findAllocateManifest,
  resolveTicketsPath,
  reportResolvedPath,
} = require('../lib/package-artifacts');
const { crossedBoundaryIds } = require('./lib/contract-facts');
const { emitDiagnostic } = require('../lib/diagnostic');

/**
 * Parse CLI arguments
 */
// [::TICKET::] PX-68, PX-69, PX-70, PX-71, PX-306, PX-318, PX-334 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-68|PX-69|PX-70|PX-71|PX-306|PX-318|PX-334) --for-spec --no-implementation-order`.
function parseArgs(argv = process.argv.slice(2), options = {}) {
  const cwd = options.cwd || process.cwd();
  const args = argv.filter((entry) => !entry.startsWith('--registry=') && !entry.startsWith('--step-sidecar='));
  const registryArg = argv.find((entry) => entry.startsWith('--registry='));
  const stepSidecarArg = argv.find((entry) => entry.startsWith('--step-sidecar='));
  let ticketsPath;
  if (args.length < 1) {
    ticketsPath = resolveTicketsPath({ cwd });
    reportResolvedPath('tickets', ticketsPath);
  } else {
    ticketsPath = path.resolve(cwd, args[0]);
  }
  const graphPath = args.length >= 2
    ? path.resolve(cwd, args[1])
    : deriveGraphPathFromTickets(ticketsPath);
  if (!graphPath) {
    console.error('[ERROR] Cannot derive GRAPH.json beside ' + ticketsPath);
    console.error('Action: pass GRAPH.json explicitly or keep exactly one *-GRAPH.json beside Tickets.json');
    process.exit(1);
  }
  const defaultStepSidecar = path.join(path.dirname(graphPath), 'RFC-STEP-CONTRACTS.json');
  return {
    ticketsPath,
    graphPath,
    registryPath: registryArg === undefined
      ? findAllocateManifest(path.dirname(ticketsPath))
      : path.resolve(registryArg.slice('--registry='.length)),
    stepSidecarPath: stepSidecarArg === undefined
      ? (fs.existsSync(defaultStepSidecar) ? defaultStepSidecar : null)
      : path.resolve(stepSidecarArg.slice('--step-sidecar='.length)),
  };
}

/** The contract rows an allocate manifest declares, or an empty list without a manifest. */
// [::TICKET::] PX-306, PX-312, PX-313 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-306|PX-312|PX-313) --for-spec --no-implementation-order`.
function registryContracts(registryPath) {
  if (registryPath === null || !fs.existsSync(registryPath)) return [];
  const document = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  return (document.contract_registry || []).filter((row) => typeof row?.boundary_id === 'string');
}

/**
 * Atomic write using temp file + rename.
 *
 * The trailing newline matches the JSON files this repository checks in, so a
 * rehydration does not turn a semantic change into a whole-file end-of-file diff.
 */
// [::TICKET::] PX-68, PX-69, PX-70, PX-71, PX-314, PX-431, PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-68|PX-69|PX-70|PX-71|PX-314|PX-431|PX-521)' --for-spec --no-implementation-order`.
function atomicWrite(targetPath, serializedTickets) {
  const serializedWithNewline = serializedTickets.replace(/\n+$/, '') + '\n';
  writeTicketsJsonAtomically(targetPath, serializedWithNewline);
}

/**
 * The ticket-side projection of one graph edge contract.
 *
 * `satisfiedBy` is a durable graph link, so it is copied when present; an omitted link is
 * omitted rather than written as null. Keeping the projection in one helper is what stops
 * a later field from being silently dropped by a hand-written whitelist.
 */
// [::TICKET::] PX-344 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-344 --for-spec --no-implementation-order`.
function projectEdgeContract(contract, sourceEdge) {
  const projected = {
    id: contract.id,
    sourceEdge,
    precondition: contract.precondition || '',
    postcondition: contract.postcondition || '',
    invariant: contract.invariant || '',
  };
  if (typeof contract.satisfiedBy === 'string' && contract.satisfiedBy.length > 0) {
    projected.satisfiedBy = contract.satisfiedBy;
  }
  return projected;
}

/**
 * Merge edge contracts into each ticket's contracts field
 *
 * For each edge within a ticket's nodeIds:
 *  - If edge has contracts, assess internal closure:
 *    source.postcondition === target.precondition → internally closed (exclude from exposure)
 *    otherwise → include in external exposure
 *  - Edge nodes span tickets → include as boundary contract (sourceEdge marks origin)
 *
 * @param {Array} tickets — Array of ticket objects
 * @param {Object} graph — Graph JSON with edges[].contracts
 * @returns {Array} — Tickets with updated contracts fields
 */
// [::TICKET::] PX-68, PX-69, PX-70, PX-71, PX-312, PX-313 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-68|PX-69|PX-70|PX-71|PX-312|PX-313) --for-spec --no-implementation-order`.
/** A registry entry may be a full row or a legacy boundary id. */
function normalizeRegistryContracts(registry) {
  return (registry ?? []).map((entry) => (typeof entry === 'string'
    ? { boundary_id: entry, clauses: null }
    : entry));
}

/**
 * The boundary ids one local step contract crosses.
 *
 * A step states the crossing as `boundary:<id>` (or as a structured fact carrying
 * `boundaryId` / `boundary`). The id is the whole obligation: the step does not carry the
 * clauses, so the ticket must receive the registry row for it.
 */
// [::TICKET::] PX-331 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-331 --for-spec --no-implementation-order`.
function crossedBoundaryIdsOfStep(step) {
  return crossedBoundaryIds(step?.contract?.crosses);
}

/**
 * The boundary ids the ticket's local steps cross.
 *
 * Only the steps this ticket implements are local. A foreign step belongs to its owner,
 * which receives the same registry row through its own local step, so rendering or gating
 * the contract here would duplicate another ticket's obligation.
 */
// [::TICKET::] PX-331 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-331 --for-spec --no-implementation-order`.
function crossedBoundaryIdsOfTicket(ticket) {
  const boundaryIds = new Set();
  for (const unit of ticket?.distribution?.units ?? []) {
    for (const step of Array.isArray(unit?.obligation?.steps) ? unit.obligation.steps : []) {
      for (const boundaryId of crossedBoundaryIdsOfStep(step)) boundaryIds.add(boundaryId);
    }
  }
  return boundaryIds;
}

/**
 * The registry rows this package owes clauses for.
 *
 * A step of a multi-package sequence can legitimately span a boundary between two other
 * packages. That boundary is not this package's to owe, and the closure gate already
 * scopes to the package's own boundaries — projecting the wider set made the two
 * disagree, so the same scope is applied here.
 *
 * @param {Array<object>} rows — `contract_registry` rows
 * @param {{packageId?: string}|null} view — the package view, when one exists
 */
// [::TICKET::] PX-348 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-348 --for-spec --no-implementation-order`.
function registryForPackage(rows, view) {
  if (view === null || view === undefined || typeof view.packageId !== 'string') return rows ?? [];
  const { registryRowsForPackage } = require('../sequences-slice/lib/distribution-map.mjs');
  return registryRowsForPackage(rows ?? [], view.packageId);
}

/**
 * The package-scoped rows followed by the rows for boundaries a local step crosses.
 *
 * A boundary crossed by a local step is owed even when its provider and consumer are
 * other packages; the delivery gate demands the projection, so the merge must see the
 * row. The scoped rows stay first and the union never duplicates a boundary id, so
 * ownership does not widen.
 *
 * @param {Array<object>} rows — every `contract_registry` row
 * @param {{phases?: Array<object>}} ticketsData — the ticket document
 * @param {Array<object>} scopedRows — the package-scoped rows
 * @returns {Array<object>}
 */
// [::TICKET::] PX-491 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-491 --for-spec --no-implementation-order`.
function registryWithCrossedRows(rows, ticketsData, scopedRows) {
  const crossedIds = new Set();
  for (const phase of ticketsData?.phases ?? []) {
    for (const ticket of phase.tickets ?? []) {
      for (const boundaryId of crossedBoundaryIdsOfTicket(ticket)) crossedIds.add(boundaryId);
    }
  }
  const scopedIds = new Set((scopedRows ?? []).map((row) => row.boundary_id));
  const crossedRows = (rows ?? []).filter(
    (row) => crossedIds.has(row.boundary_id) && !scopedIds.has(row.boundary_id),
  );
  return [...(scopedRows ?? []), ...crossedRows];
}

/** The registry contracts a ticket owes for the ctr units it carries or the boundaries its steps cross. */
// [::TICKET::] PX-312, PX-313, PX-326, PX-331 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-312|PX-313|PX-326|PX-331) --for-spec --no-implementation-order`.
function registryContractsForTicket(ticket, registry) {
  const unitIds = [
    ...(ticket.nodeIds ?? []),
    ...(ticket.distribution?.units ?? []).map((unit) => unit.unitId),
  ];
  const crossedIds = crossedBoundaryIdsOfTicket(ticket);
  const contracts = [];
  for (const row of normalizeRegistryContracts(registry)) {
    const carriesCtrUnit = unitIds.includes(`ctr-${row.boundary_id}`);
    const crossesBoundary = crossedIds.has(row.boundary_id);
    if (!carriesCtrUnit && !crossesBoundary) continue;
    const registryContractId = `contract-${row.boundary_id}`;
    contracts.push({
      id: registryContractId,
      // A registry contract has no graph edge, so its provenance is the boundary it
      // projects. validate-tickets requires a non-empty sourceEdge for every contract.
      sourceEdge: `boundary:${row.boundary_id}`,
      boundaryId: row.boundary_id,
      registryContractId,
      clauseDigest: row.clauses === null ? null : boundaryClauseDigest(row),
      precondition: row.clauses === null ? '' : canonicalClauseJoin(row.clauses.preconditions),
      postcondition: row.clauses === null ? '' : canonicalClauseJoin(row.clauses.postconditions),
      invariant: row.clauses === null ? '' : canonicalClauseJoin(row.clauses.invariants),
      clauses: row.clauses,
    });
  }
  return contracts;
}

/**
 * Merge edge contracts and registry boundary contracts into each ticket.
 *
 * @param {Array<object>} tickets
 * @param {object} graph
 * @param {Array<object|string>} registryContracts
 * @returns {Array<object>}
 */
// [::TICKET::] PX-312, PX-313, PX-318 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-312|PX-313|PX-318) --for-spec --no-implementation-order`.
// [::TICKET::] PX-330, PX-344, PX-431, PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-330|PX-344|PX-431|PX-533)' --for-spec --no-implementation-order`.
function mergeContracts(tickets, graph, registryContracts = [], stepSidecar = null) {
  const edges = graph.edges || [];
  // A contract id the graph derives is rebuilt from the graph. Any other existing
  // contract is authored (a per-ticket amendment clause, for instance) and must
  // survive a rehydration that otherwise rebuilds the list from the graph alone.
  const graphContractIds = edgeContractIds(graph);
  // The step ids are allocated over the whole sidecar so a row keeps the same id
  // regardless of which ticket it lands on, and a graph-claimed position yields.
  const stepRows = stepSidecar?.steps ?? [];
  const stepIds = assignStepContractIds(stepRows, graphContractIds);

  // Build nodeId → ticketId mapping for cross-ticket edge detection
  const nodeToTicket = {};
  for (const t of tickets) {
    if (t.nodeIds) {
      for (const nid of t.nodeIds) {
        nodeToTicket[nid] = t.id;
      }
    }
  }

  for (const ticket of tickets) {
    if (Array.isArray(ticket.splitFrom?.contractIds) || Array.isArray(ticket.splitFrom?.sources)) {
      continue;
    }
    const nodeIds = ticket.nodeIds || [];
    const nodeSet = new Set(nodeIds);
    const mergedContracts = [];

    for (const edge of edges) {
      const fromInTicket = nodeSet.has(edge.from);
      const toInTicket = nodeSet.has(edge.to);

      // Only consider edges where at least one end is in this ticket
      if (!fromInTicket && !toInTicket) continue;

      const edgeContracts = edge.contracts || [];

      for (const contract of edgeContracts) {

        // Determine sourceEdge label
        let sourceEdge;
        if (fromInTicket && toInTicket) {
          sourceEdge = edge.from + '→' + edge.to + ' (internal)';
        } else if (fromInTicket) {
          sourceEdge = edge.from + '→' + edge.to;
        } else {
          sourceEdge = edge.from + '→' + edge.to + ' (inbound)';
        }

        mergedContracts.push(projectEdgeContract(contract, sourceEdge));
      }
    }

    for (const contract of registryContractsForTicket(ticket, registryContracts)) {
      const existing = mergedContracts.findIndex((entry) => entry.registryContractId === contract.registryContractId);
      if (existing >= 0) mergedContracts[existing] = contract;
      else mergedContracts.push(contract);
    }

    if (stepSidecar !== null) {
      // A step contract belongs to the ticket that implements the step. The ticket's
      // sequence unit carries exactly those steps; a node id can be shared by a ticket
      // that only names the sequence, so node ownership alone would attach a foreign
      // contract to that ticket.
      const localStepIds = new Set(
        (ticket.distribution?.units ?? [])
          .flatMap((unit) => (Array.isArray(unit?.obligation?.steps) ? unit.obligation.steps : []))
          .map((step) => step?.stepId)
          .filter((stepId) => typeof stepId === 'string' && stepId.length > 0),
      );
      for (const [index, row] of stepRows.entries()) {
        if (!localStepIds.has(row.stepId)) continue;
        if (mergedContracts.some((entry) => entry.stepId === row.stepId)) continue;
        mergedContracts.push(stepContractEntry(row, index, stepIds[index]));
      }
    }

    // The graph is the source of truth for every contract id it derives: a rehydration
    // reproduces the edge projection instead of keeping a stale authored copy. A contract
    // whose id the graph does not derive is authored (a per-ticket amendment clause) and
    // survives. A registry projection keeps the object the ticket already carries.
    //
    // A step projection is rebuilt from the sidecar like an edge projection is rebuilt
    // from the graph: it is identified by its stepId, not by its id, because the id moves
    // when the graph claims the positional id. A carried step copy is discarded so a stale
    // body, a stale id, or a step the sidecar no longer holds cannot survive the rebuild.
    // The field is removed only when nothing remains, because the validator rejects [].
    const carriedContracts = Array.isArray(ticket.contracts) ? ticket.contracts : [];
    const existingById = new Map(
      carriedContracts
        .filter((contract) => contract && typeof contract.id === 'string'
          && typeof contract.stepId !== 'string')
        .map((contract) => [contract.id, contract]),
    );
    const finalContracts = [];
    for (const derived of mergedContracts) {
      if (typeof derived.stepId === 'string') {
        finalContracts.push(derived);
        continue;
      }
      const existing = existingById.get(derived.id);
      const keepExisting = existing !== undefined && !graphContractIds.has(derived.id);
      finalContracts.push(keepExisting ? existing : derived);
      existingById.delete(derived.id);
    }
    for (const remaining of existingById.values()) finalContracts.push(remaining);
    const assignedContracts = Array.isArray(ticket.splitFrom?.contractIds)
      ? new Set(ticket.splitFrom.contractIds)
      : null;
    const keptContracts = assignedContracts === null
      ? finalContracts
      : finalContracts.filter((contract) => assignedContracts.has(contract.id));
    if (keptContracts.length > 0) ticket.contracts = keptContracts;
    else delete ticket.contracts;
  }

  return tickets;
}

/**
 * Verify the boundary contracts after merging (PX-306 @verifies C003).
 *
 * A ticket that carries a `ctr-` unit must carry a contract, and every contract must name
 * an edge the graph holds or a boundary the allocate registry declares. The merge copies
 * edge contracts, so a missing one means the graph never had it; an invented one means the
 * ticket was written by hand after the merge.
 *
 * @param {Array} tickets
 * @param {Object} graph
 * @param {string[]} [registryBoundaryIds]
 * @returns {Array<{code: string, ticketId: number|null, boundaryId?: string, contractId?: string}>}
 */
// [::TICKET::] PX-306, PX-312, PX-313, PX-318, PX-322, PX-431, PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-306|PX-312|PX-313|PX-318|PX-322|PX-431|PX-503|PX-504)' --for-spec --no-implementation-order`.
function verifyMergedBoundaryContracts(tickets, graph, registryContracts = [], stepSidecar = null) {
  const findings = [];
  const edgeLabels = new Set((graph.edges || []).map((edge) => edge.from + '→' + edge.to));
  const rows = normalizeRegistryContracts(registryContracts);
  const rowById = new Map(rows.map((row) => [row.boundary_id, row]));
  const registryIds = new Set(rows.map((row) => row.boundary_id));
  // Verification resolves the same ids the merge assigned, so a step the graph pushed
  // off its positional id is still compared against its own row.
  const stepRows = stepSidecar?.steps ?? [];
  const stepIds = assignStepContractIds(stepRows, edgeContractIds(graph));
  const stepEntries = new Map(stepRows.map((row, index) => [row.stepId, stepContractEntry(row, index, stepIds[index])]));
  for (const ticket of tickets) {
    const unitIds = (ticket.nodeIds || []).filter(isUnitId);
    const contracts = Array.isArray(ticket.contracts) ? ticket.contracts : [];
    const seenContractIds = new Set();
    for (const contract of contracts) {
      if (typeof contract?.id !== 'string') continue;
      if (seenContractIds.has(contract.id)) {
        findings.push({ code: 'DUPLICATE_CONTRACT_ID', ticketId: ticket.id, contractId: contract.id });
      }
      seenContractIds.add(contract.id);
    }
    for (const unitId of unitIds.filter((entry) => entry.startsWith('ctr-'))) {
      const boundaryId = unitId.slice('ctr-'.length);
      const row = rowById.get(boundaryId);
      const contract = contracts.find((entry) => entry.boundaryId === boundaryId
        || entry.registryContractId === `contract-${boundaryId}`
        || entry.id === `contract-${boundaryId}`);
      if (row !== undefined && row.clauses !== null) {
        if (contract === undefined) {
          findings.push({ code: 'MISSING_BOUNDARY_CONTRACT', ticketId: ticket.id, boundaryId });
        } else if (contract.clauseDigest !== boundaryClauseDigest(row) || !projectionMatches(contract, row)) {
          findings.push({ code: 'BOUNDARY_CONTRACT_MISMATCH', ticketId: ticket.id, boundaryId });
        }
        continue;
      }
      // Legacy boundary ids carry no clauses; the pre-existing rule is that any merged
      // contract may stand for the boundary.
      if (contracts.length === 0) {
        findings.push({ code: 'MISSING_BOUNDARY_CONTRACT', ticketId: ticket.id, boundaryId });
      }
    }
    for (const contract of contracts) {
      const stepEntry = typeof contract.stepId === 'string' ? stepEntries.get(contract.stepId) : undefined;
      if (typeof contract.stepId === 'string') {
        if (stepEntry === undefined) {
          findings.push({ code: 'INVENTED_TICKET_CONTRACT', ticketId: ticket.id, contractId: contract.id || null });
        } else if (contract.digest !== stepEntry.digest
            || contract.precondition !== stepEntry.precondition
            || contract.postcondition !== stepEntry.postcondition
            || contract.invariant !== stepEntry.invariant) {
          findings.push({ code: 'STEP_CONTRACT_MISMATCH', ticketId: ticket.id, contractId: contract.stepId });
        }
        continue;
      }
      if (isRepairContract(contract)) continue;
      const label = String(contract.sourceEdge || '').replace(/\s*\((?:internal|inbound)\)\s*$/i, '').trim();
      const registryMatch = registryIds.has(contract.boundaryId)
        || (typeof contract.registryContractId === 'string'
          && [...registryIds].some((boundaryId) => contract.registryContractId === `contract-${boundaryId}`))
        || [...registryIds].some((boundaryId) => contract.id === `contract-${boundaryId}` || contract.id === boundaryId);
      if (!edgeLabels.has(label) && !registryMatch) {
        findings.push({ code: 'INVENTED_TICKET_CONTRACT', ticketId: ticket.id, contractId: contract.id || null });
      }
    }
  }

  // The loop above proves every ticket contract has a source. This loop proves the
  // reverse: every sidecar row reached at least one ticket. A merge that dropped a row
  // would otherwise leave the chain green.
  const ticketStepContracts = new Map();
  for (const ticket of tickets) {
    for (const contract of Array.isArray(ticket.contracts) ? ticket.contracts : []) {
      if (typeof contract?.stepId === 'string') ticketStepContracts.set(contract.stepId, contract);
    }
  }
  for (const [index, row] of stepRows.entries()) {
    const contract = ticketStepContracts.get(row.stepId);
    if (contract === undefined) {
      findings.push({ code: 'CONTRACT_CHAIN_OPEN', ticketId: null, stepId: row.stepId });
      continue;
    }
    const expected = stepContractEntry(row, index, stepIds[index]);
    if (contract.digest !== expected.digest
        || contract.precondition !== expected.precondition
        || contract.postcondition !== expected.postcondition
        || contract.invariant !== expected.invariant) {
      findings.push({ code: 'STEP_CONTRACT_MISMATCH', ticketId: null, stepId: row.stepId });
    }
  }
  return findings;
}

// [::TICKET::] PX-68, PX-69, PX-70, PX-71, PX-306, PX-312, PX-313, PX-314, PX-318 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-68|PX-69|PX-70|PX-71|PX-306|PX-312|PX-313|PX-314|PX-318) --for-spec --no-implementation-order`.
// [::TICKET::] PX-348, PX-378, PX-484, PX-491, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-348|PX-378|PX-484|PX-491|PX-537)' --for-spec --no-implementation-order`.
function main() {
  const { ticketsPath, graphPath, registryPath, stepSidecarPath } = parseArgs();

  if (!fs.existsSync(ticketsPath)) {
    emitDiagnostic({
      code: 'MISSING_TICKETS',
      problem: 'Tickets.json not found: ' + ticketsPath,
      cause: 'split stage has not written ticket set',
      why: 'contracts are merged into existing tickets',
      remedy: 'run /split-to-tickets through Step 5-2, then rerun this merge',
      recheck: 'Tickets.json parses and the merge writes contracts',
    });
    process.exit(1);
  }
  if (!fs.existsSync(graphPath)) {
    emitDiagnostic({
      code: 'MISSING_GRAPH',
      problem: 'GRAPH.json not found: ' + graphPath,
      cause: 'graph stage has not written graph',
      why: 'every merged contract comes from a graph edge',
      remedy: 'run /graphify-rfc, then rerun this merge',
      recheck: 'RFC-GRAPH.json parses and the merge writes contracts',
    });
    process.exit(1);
  }
  if (registryPath !== null && !fs.existsSync(registryPath)) {
    emitDiagnostic({
      code: 'MISSING_REGISTRY',
      problem: 'the allocate manifest was discovered but is not readable: ' + registryPath,
      cause: 'the workspacify allocate manifest is absent or unreadable',
      why: 'workspacify workspace must not merge empty registry',
      remedy: 'restore WORKSPACIFY-ALLOCATE-MANIFEST.json or pass --registry=<path>',
      recheck: 'the registry parses and the merge projects every boundary contract',
    });
    process.exit(1);
  }

  const ticketsData = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
  const graph = JSON.parse(fs.readFileSync(graphPath, 'utf8'));
  const viewPath = path.join(path.dirname(ticketsPath), 'SEQUENCES.json');
  const view = fs.existsSync(viewPath) ? JSON.parse(fs.readFileSync(viewPath, 'utf8')) : null;
  const registryRows = registryContracts(registryPath);
  const scopedRegistryRows = registryForPackage(registryRows, view);
  const registry = registryWithCrossedRows(registryRows, ticketsData, scopedRegistryRows);
  const stepSidecar = readStepContractSidecar(stepSidecarPath);

  // Process all phases and tickets
  const allTickets = [];
  for (const phase of ticketsData.phases) {
    if (phase.tickets) {
      mergeContracts(phase.tickets, graph, registry, stepSidecar);
      allTickets.push(...phase.tickets);
    }
  }

  // A boundary unit without its contract, or a contract with no source, is a finding.
  const findings = verifyMergedBoundaryContracts(allTickets, graph, registry, stepSidecar);
  if (findings.length > 0) {
    for (const finding of findings) {
      emitDiagnostic({
        code: finding.code,
        problem: JSON.stringify(finding),
        cause: 'boundary contract chain open between graph and tickets',
        why: 'implementing ticket owes graph boundary clauses',
        remedy: 'repair graph edge or ticket nodeIds/contracts; rerun merge',
        recheck: 'merge reports no finding; Tickets.json carries contracts',
      });
    }
    process.exit(1);
  }

  let totalContracts = 0;
  for (const phase of ticketsData.phases) {
    if (phase.tickets) {
      for (const t of phase.tickets) {
        totalContracts += (t.contracts || []).length;
      }
    }
  }
  if (process.argv.slice(2).includes('--check')) {
    process.stdout.write(`${JSON.stringify({ ok: true, ticketCount: ticketsData.phases.reduce((s, p) => s + (p.tickets ? p.tickets.length : 0), 0), totalContracts })}\n`);
    return;
  }

  // Atomic write
  const prepared = prepareOrderedDocument(ticketsData, { targetPath: ticketsPath });
  atomicWrite(ticketsPath, JSON.stringify(toHomeRelativeDeep(prepared.document), null, 2));

  process.stdout.write(`${JSON.stringify({ ok: true, ticketCount: ticketsData.phases.reduce((s, p) => s + (p.tickets ? p.tickets.length : 0), 0), totalContracts })}\n`);
}

if (require.main === module) main();
module.exports = { mergeContracts, verifyMergedBoundaryContracts, parseArgs, registryForPackage, registryWithCrossedRows, atomicWrite };
