'use strict';

/**
 * ticket-contract-range — shared 32..64 contract-range normalization.
 *
 * A phase is normalized as contiguous mergeable runs: oversized todo tickets are
 * split into balanced contract chunks, adjacent small tickets are merged within
 * the v5 workload budget, and non-todo barriers stay untouched. Every transform
 * carries provenance and is followed by a conservation and reference audit.
 */

const {
  CALIBRATED_WORKLOAD_COMPONENTS,
  MIN_CONTRACTS_PER_TICKET,
  MAX_CONTRACTS_PER_TICKET,
} = require('./ticket-workload.js');
const {
  minimumContiguousPartition,
  mergeTicketGroup,
  ticketKeyOf,
} = require('./ticket-partition.js');
const {
  isMergeableStatus,
} = require('./ticket-status.js');
const {
  collectKeyTokens,
} = require('./ticket-identity-renumber.js');

const DEFAULT_BUDGET = Object.freeze({
  operations: 8,
  sequenceSteps: 8,
  ownedContracts: 4,
  files: 15,
  testUnit: 384,
  testIntegration: 6,
  modules: 4,
  contractCount: 64,
});

const DERIVED_FIELDS = new Set(['id', 'phaseId', 'status', 'title', 'mergeAttempts']);
const DERIVED_PATHS = Object.freeze(['.distribution.digest', '.distribution.sourceMapDigest', '.distribution.sourceViewDigest', '.distribution.ticketDigests']);
const HISTORICAL_FIELDS = new Set(['changes', 'condensedFrom', 'splitFrom', 'identity']);
const KEY_TOKEN_PATTERN = /(^|[^A-Za-z0-9-])((?:PX|P-?\d+)-(\d+))(?![A-Za-z0-9-])/g;
const KEY_REFERENCE_TOKEN = /(^|[^A-Za-z0-9-])((?:PX|P-?\d+)-(\d+))(?![A-Za-z0-9-])/g;
const UNION_STRING_FIELDS = new Set(['unlistedFileReason', 'referenceSection', 'relatedTicketIds']);
const PIPE_DELIMITER = /\s*\|\s*/;
const WHITESPACE_DELIMITER = /\s+/;

/** Distinct non-empty contract ids carried by a ticket. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function distinctContractIds(ticket) {
  return new Set(
    (ticket?.contracts ?? [])
      .map((contract) => contract?.id)
      .filter((id) => typeof id === 'string' && id.length > 0),
  );
}

/** Whether a ticket participates in range normalization. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function isMergeableTicket(ticket, policy) {
  if (policy === 'non-completed') return ticket?.status !== 'done' && ticket?.status !== 'reviewed' && !/^R[1-9]\d*$/.test(String(ticket?.status ?? ''));
  return isMergeableStatus(ticket?.status);
}

/** Whether range normalization must leave a ticket as a locked barrier. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function isLockedTicket(ticket, policy) {
  return !isMergeableTicket(ticket, policy) || distinctContractIds(ticket).size === 0;
}

/** Split a list of contracts into balanced contiguous chunks within [min, max]. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function balancedContractChunks(contracts, minContracts, maxContracts) {
  const total = contracts.length;
  const chunkCount = Math.max(1, Math.ceil(total / maxContracts));
  const base = Math.floor(total / chunkCount);
  const remainder = total % chunkCount;
  const chunks = [];
  let cursor = 0;
  for (let index = 0; index < chunkCount; index += 1) {
    const size = base + (index < remainder ? 1 : 0);
    chunks.push(contracts.slice(cursor, cursor + size));
    cursor += size;
  }
  return chunks;
}

/** The boundary tokens a contract names, independent of which unit carries it. */
function contractBoundaryTokens(contract) {
  const tokens = new Set();
  if (typeof contract?.id === 'string' && contract.id.startsWith('contract-')) {
    tokens.add(contract.id.slice('contract-'.length));
  }
  if (typeof contract?.boundaryId === 'string' && contract.boundaryId.length > 0) {
    tokens.add(contract.boundaryId);
  }
  if (typeof contract?.registryContractId === 'string' && contract.registryContractId.startsWith('contract-')) {
    tokens.add(contract.registryContractId.slice('contract-'.length));
  }
  if (typeof contract?.id === 'string' && contract.id.startsWith('ctr-')) tokens.add(contract.id);
  return tokens;
}

/** The graph nodes that carry each boundary unit inside one source ticket. */
function buildTicketUnitIndex(ticket, graph) {
  const graphNodeUnits = new Map();
  for (const node of graph?.nodes ?? []) {
    if (typeof node?.id === 'string' && Array.isArray(node.unitIds)) graphNodeUnits.set(node.id, node.unitIds);
  }
  const ticketNodes = new Set((ticket?.nodeIds ?? []).filter((nodeId) => (
    typeof nodeId === 'string' && !nodeId.startsWith('ctr-')
  )));
  const unitToNodes = new Map();
  const knownUnits = new Set();
  const addUnit = (unitId, nodeId = null) => {
    if (typeof unitId !== 'string' || unitId.length === 0) return;
    knownUnits.add(unitId);
    if (nodeId === null) return;
    if (!unitToNodes.has(unitId)) unitToNodes.set(unitId, new Set());
    unitToNodes.get(unitId).add(nodeId);
  };
  for (const nodeId of ticketNodes) {
    for (const unitId of graphNodeUnits.get(nodeId) ?? []) addUnit(unitId, nodeId);
  }
  for (const unit of ticket?.distribution?.units ?? []) {
    if (typeof unit?.unitId !== 'string') continue;
    knownUnits.add(unit.unitId);
    for (const nodeId of unit?.placement?.nodeIds ?? []) {
      if (ticketNodes.has(nodeId) || graphNodeUnits.has(nodeId)) addUnit(unit.unitId, nodeId);
    }
  }
  return { unitToNodes, knownUnits };
}

/** The atomic contract cluster key a contract has through a node's carried units. */
function contractAtomicKey(contract, unitIndex) {
  const tokens = contractBoundaryTokens(contract);
  if (tokens.size === 0) return null;
  const nodes = new Set();
  const units = new Set();
  for (const token of tokens) {
    const unitId = token.startsWith('ctr-') ? token : `ctr-${token}`;
    if (!unitIndex.knownUnits.has(unitId) && !unitIndex.unitToNodes.has(unitId)) continue;
    units.add(unitId);
    for (const nodeId of unitIndex.unitToNodes.get(unitId) ?? []) nodes.add(nodeId);
  }
  if (nodes.size > 0) return `node:${[...nodes].sort().join(',')}`;
  if (units.size > 0) return `unit:${[...units].sort().join(',')}`;
  return null;
}

/** Merge entry intervals sharing an atomic key into contiguous atoms. */
function buildAtomicEntries(entries, keyOf) {
  const keys = entries.map((entry, index) => keyOf(entry, index) ?? `__entry:${index}`);
  const lastIndex = new Map();
  keys.forEach((key, index) => lastIndex.set(key, index));
  const atoms = [];
  let index = 0;
  while (index < entries.length) {
    const key = keys[index];
    let end = lastIndex.get(key);
    for (let cursor = index + 1; cursor <= end; cursor += 1) {
      end = Math.max(end, lastIndex.get(keys[cursor]));
    }
    const atomEntries = entries.slice(index, end + 1);
    atoms.push({
      key,
      entries: atomEntries,
      ids: new Set(atomEntries.map((entry) => entry.contract?.id).filter(Boolean)),
    });
    index = end + 1;
  }
  return atoms;
}

/** Repartition atomic contract atoms into groups within the inclusive range. */
function partitionAtomicEntries(atoms, minContracts, maxContracts, options = {}) {
  const groups = [];
  let current = [];
  let currentAtoms = [];
  let ids = new Set();
  const recount = (group) => new Set(group.entries.map((entry) => entry.contract?.id).filter(Boolean)).size;
  for (const atom of atoms) {
    if (atom.ids.size > maxContracts) {
      throw Object.assign(
        new Error(`atomic unit cluster ${atom.key} carries ${atom.ids.size} contracts, above ${maxContracts}`),
        { code: 'CONDENSE_NODE_UNITS_EXCEED_RANGE' },
      );
    }
    const nextIds = new Set([...ids, ...atom.ids]);
    if (nextIds.size > maxContracts && current.length > 0) {
      groups.push({ entries: current, atoms: currentAtoms, ids });
      current = [];
      currentAtoms = [];
      ids = new Set();
    }
    current.push(...atom.entries);
    currentAtoms.push(atom);
    for (const id of atom.ids) ids.add(id);
  }
  if (current.length > 0) groups.push({ entries: current, atoms: currentAtoms, ids });
  for (const group of groups) group.count = recount(group);

  while (groups.length > 1 && groups.at(-1).count < minContracts) {
    const last = groups.at(-1);
    const previous = groups[groups.length - 2];
    if (previous.atoms.length <= 1) break;
    const moved = previous.atoms.pop();
    previous.entries = previous.atoms.flatMap((atom) => atom.entries);
    last.atoms.unshift(moved);
    last.entries = last.atoms.flatMap((atom) => atom.entries);
    const previousCount = recount(previous);
    last.count = recount(last);
    if (previousCount < minContracts) {
      previous.atoms.push(moved);
      previous.entries = previous.atoms.flatMap((atom) => atom.entries);
      previous.count = previousCount;
      last.atoms.shift();
      last.entries = last.atoms.flatMap((atom) => atom.entries);
      last.count = recount(last);
      if (previous.count + last.count <= maxContracts) {
        previous.atoms.push(...last.atoms);
        previous.entries = previous.atoms.flatMap((atom) => atom.entries);
        previous.count = recount(previous);
        groups.pop();
      }
      break;
    }
    previous.count = previousCount;
  }

  for (let index = 0; index < groups.length; index += 1) {
    groups[index].count = recount(groups[index]);
    if (index < groups.length - 1 && groups[index].count < minContracts) {
      const error = new Error('contract slice group is below minContracts');
      error.code = options.infeasibleCode ?? 'CONDENSE_CONTRACT_RANGE_INFEASIBLE';
      throw error;
    }
    if (groups[index].count > maxContracts) {
      const error = new Error('contract slice group exceeds maxContracts');
      error.code = options.infeasibleCode ?? 'CONDENSE_CONTRACT_RANGE_INFEASIBLE';
      throw error;
    }
  }
  return groups;
}

/** Split one ticket's contracts without cutting an atomic node-unit cluster. */
function splitContractsByAtoms(contracts, ticket, graph, minContracts, maxContracts) {
  const entries = contracts.map((contract) => ({ ticket, contract }));
  if (graph === null || graph === undefined) return balancedContractChunks(contracts, minContracts, maxContracts);
  const unitIndex = buildTicketUnitIndex(ticket, graph);
  const atoms = buildAtomicEntries(entries, (entry) => contractAtomicKey(entry.contract, unitIndex));
  if (atoms.every((atom) => atom.entries.length === 1)) {
    return balancedContractChunks(contracts, minContracts, maxContracts);
  }
  for (const atom of atoms) {
    if (atom.ids.size > maxContracts) {
      throw Object.assign(
        new Error(`atomic unit cluster ${atom.key} carries ${atom.ids.size} contracts, above ${maxContracts}`),
        { code: 'CONDENSE_NODE_UNITS_EXCEED_RANGE' },
      );
    }
  }
  const total = distinctContractIds(ticket).size;
  const minimumChunks = Math.max(1, Math.ceil(total / maxContracts));
  for (let chunkCount = minimumChunks; chunkCount <= atoms.length; chunkCount += 1) {
    const best = Array.from({ length: chunkCount + 1 }, () => new Array(atoms.length + 1).fill(null));
    best[0][0] = { cost: 0, previous: -1 };
    for (let used = 1; used <= chunkCount; used += 1) {
      for (let end = 1; end <= atoms.length; end += 1) {
        for (let start = end - 1; start >= 0; start -= 1) {
          const prior = best[used - 1][start];
          if (prior === null) continue;
          const ids = new Set();
          for (let cursor = start; cursor < end; cursor += 1) {
            for (const id of atoms[cursor].ids) ids.add(id);
          }
          const count = ids.size === 0 ? end - start : ids.size;
          if (count > maxContracts || count < minContracts) continue;
          const cost = prior.cost + count * count;
          const currentBest = best[used][end];
          if (currentBest === null || cost < currentBest.cost) {
            best[used][end] = { cost, previous: start };
          }
        }
      }
    }
    if (best[chunkCount][atoms.length] === null) continue;
    const bounds = [];
    let end = atoms.length;
    for (let used = chunkCount; used > 0; used -= 1) {
      const start = best[used][end].previous;
      bounds.unshift([start, end]);
      end = start;
    }
    return bounds.map(([start, finish]) => atoms.slice(start, finish).flatMap((atom) => atom.entries.map((entry) => entry.contract)));
  }
  throw Object.assign(
    new Error('contract chunks cannot preserve atomic node-unit clusters'),
    { code: 'CONDENSE_NODE_UNITS_SPLIT' },
  );
}

/** Verify that every graph node on a ticket keeps every unit it carries. */
function assertNodeUnitCoherence(ticket, graph) {
  if (graph === null || graph === undefined) return;
  const nodeById = new Map((graph.nodes ?? []).map((node) => [node.id, node]));
  const units = new Set((ticket?.distribution?.units ?? []).map((unit) => unit?.unitId).filter(Boolean));
  for (const nodeId of ticket?.nodeIds ?? []) {
    const node = nodeById.get(nodeId);
    if (node === undefined) continue;
    for (const unitId of node.unitIds ?? []) {
      if (units.has(unitId)) continue;
      throw Object.assign(
        new Error(`ticket ${ticketKeyOf(ticket)} owns node ${nodeId} carrying ${unitId} without its unit record`),
        { code: 'CONDENSE_NODE_UNITS_SPLIT' },
      );
    }
  }
}

/** Split oversized mergeable tickets in one phase into balanced derived tickets. */
// [::TICKET::] PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-533|PX-534)' --for-spec --no-implementation-order`.
function splitOversizedTickets(phase, minContracts, maxContracts, graph = null) {
  const tickets = [];
  let nextId = Math.max(0, ...(phase.tickets ?? []).map((ticket) => Number(ticket.id) || 0)) + 1;
  for (const ticket of phase.tickets ?? []) {
    const contracts = Array.isArray(ticket.contracts) ? ticket.contracts : [];
    const distinct = distinctContractIds(ticket).size;
    if (!isMergeableTicket(ticket) || distinct <= maxContracts || contracts.length <= maxContracts) {
      tickets.push(JSON.parse(JSON.stringify(ticket)));
      continue;
    }
    const sourceKey = ticketKeyOf({ ...ticket, phaseId: phase.id });
    const chunks = splitContractsByAtoms(contracts, ticket, graph, minContracts, maxContracts);
    const chunkNodes = allocateNodeIdsAcrossGroups(ticket, chunks, graph);
    validateSliceUnitCoverage(ticket, chunkNodes, graph);
    const chunkUnitLists = assignUnitsToGroups(ticket.distribution?.units ?? [], chunks, chunkNodes, { requireBoundaryTarget: true });
    for (let index = 0; index < chunks.length; index += 1) {
      const derived = JSON.parse(JSON.stringify(ticket));
      derived.id = index === 0 ? ticket.id : nextId;
      if (index > 0) nextId += 1;
      derived.phaseId = phase.id;
      derived.contracts = chunks[index];
      const unitNodeIds = chunkNodes[index];
      derived.nodeIds = unitNodeIds;
      if (derived.distribution && Array.isArray(derived.distribution.units)) {
        const filteredUnits = chunkUnitLists[index] ?? [];
        derived.distribution = { ...derived.distribution, units: JSON.parse(JSON.stringify(filteredUnits)), digest: null };
      }
      assertNodeUnitCoherence(derived, graph);
      if (index > 0) delete derived.formulaObligations;
      derived.splitFrom = {
        sourceKey,
        sourceId: ticket.id,
        contractIds: chunks[index].map((contract) => contract.id),
        sources: [...new Set([sourceKey, ...inheritedSplitSources(ticket)])],
      };
      tickets.push(derived);
    }
  }
  return tickets;
}

/** Union prerequisites across merged members without dropping any entry. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function mergeRangePrerequisites(members) {
  const byKey = new Map();
  for (const ticket of members) {
    for (const entry of ticket.prerequisites ?? []) {
      const key = JSON.stringify(entry);
      if (!byKey.has(key)) byKey.set(key, JSON.parse(JSON.stringify(entry)));
    }
  }
  return [...byKey.values()];
}

/** Union distribution units across merged members without dropping any unit. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function mergeRangeDistribution(members) {
  const withDistribution = members.filter((ticket) => ticket.distribution !== undefined && ticket.distribution !== null);
  if (withDistribution.length === 0) return null;
  const source = withDistribution[0].distribution;
  const units = new Map();
  for (const ticket of withDistribution) {
    for (const unit of ticket.distribution.units ?? []) {
      const key = unit?.unitId ?? JSON.stringify(unit);
      if (!units.has(key)) units.set(key, JSON.parse(JSON.stringify(unit)));
    }
  }
  return {
    ...JSON.parse(JSON.stringify(source)),
    units: [...units.values()].sort((first, second) => String(first.unitId ?? '').localeCompare(String(second.unitId ?? ''))),
    digest: null,
  };
}

/** Union formula obligations across merged members without dropping any formula id. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function mergeRangeFormulaObligations(members) {
  const byId = new Map();
  for (const ticket of members) {
    for (const formula of ticket.formulaObligations ?? []) {
      const key = formula?.id ?? JSON.stringify(formula);
      if (!byId.has(key)) byId.set(key, JSON.parse(JSON.stringify(formula)));
    }
  }
  return [...byId.values()];
}

/** Source keys carried by one split-derived ticket, including merged slice ledgers. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function splitSourcesOf(ticket) {
  const keys = new Set();
  if (ticket?.splitFrom?.sourceKey) keys.add(ticket.splitFrom.sourceKey);
  for (const sourceKey of ticket?.splitFrom?.sources ?? []) {
    if (typeof sourceKey === 'string') keys.add(sourceKey);
  }
  for (const entry of ticket?.condensedFrom?.tickets ?? []) {
    const record = entry?.record;
    if (record?.splitFrom?.sourceKey) keys.add(record.splitFrom.sourceKey);
    for (const sourceKey of record?.splitFrom?.sources ?? []) {
      if (typeof sourceKey === 'string') keys.add(sourceKey);
    }
  }
  return [...keys];
}

/** The ordered source keys a split-derived ticket already carries. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function inheritedSplitSources(ticket) {
  const sources = [];
  const push = (key) => {
    if (typeof key === 'string' && key.length > 0 && !sources.includes(key)) sources.push(key);
  };
  if (ticket?.splitFrom?.sourceKey) push(ticket.splitFrom.sourceKey);
  for (const key of ticket?.splitFrom?.sources ?? []) push(key);
  return sources;
}

/** Allocate original node ids of one ticket across contract-slice groups. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function allocateNodeIdsAcrossGroups(ticket, groupContractsList, graph) {
  const nodeToUnits = new Map();
  for (const node of graph?.nodes ?? []) {
    if (typeof node?.id === 'string' && Array.isArray(node.unitIds)) nodeToUnits.set(node.id, node.unitIds);
  }
  const allocated = groupContractsList.map(() => []);
  const originalNodes = Array.isArray(ticket.nodeIds) ? ticket.nodeIds : [];
  const targetsByNode = new Map();
  const graphNodeIds = originalNodes.filter((nodeId) => /^N\d{4}$/.test(String(nodeId)));
  const assignTargets = (nodeId) => {
    const boundaryUnits = nodeId.startsWith('ctr-')
      ? [nodeId]
      : (nodeToUnits.get(nodeId) ?? []).filter((unit) => typeof unit === 'string' && unit.startsWith('ctr-'));
    let targets = [];
    if (boundaryUnits.length > 0) {
      targets = groupContractsList.map((contracts, index) => ({ contracts, index }))
        .filter(({ contracts }) => contracts.some((contract) => boundaryUnits.some((unit) => {
          const boundary = unit.slice('ctr-'.length);
          return contract.id === `contract-${boundary}` || contract.boundaryId === boundary || contract.registryContractId === `contract-${boundary}`;
        })))
        .map(({ index }) => index);
    }
    if (targets.length === 0) {
      targets = groupContractsList.map((contracts, index) => ({ contracts, index }))
        .filter(({ contracts }) => contracts.some((contract) => String(contract.sourceEdge ?? '').includes(nodeId)))
        .map(({ index }) => index);
    }
    if (targets.length === 0) targets = [0];
    if (targets.length > 1 && graph !== null && graph !== undefined && boundaryUnits.length > 0) {
      throw Object.assign(
        new Error(`node ${nodeId} carries boundary units whose contracts span ${targets.length} slices`),
        { code: 'CONDENSE_NODE_UNITS_SPLIT' },
      );
    }
    return [targets[0]];
  };
  for (const nodeId of originalNodes) {
    if (typeof nodeId !== 'string' || !/^N\d{4}$/.test(nodeId)) continue;
    const targets = assignTargets(nodeId);
    targetsByNode.set(nodeId, targets);
  }
  for (const nodeId of originalNodes) {
    if (typeof nodeId !== 'string') continue;
    let targets;
    if (/^N\d{4}$/.test(nodeId)) {
      targets = targetsByNode.get(nodeId) ?? [0];
    } else {
      const carriers = graphNodeIds.filter((graphNodeId) => (nodeToUnits.get(graphNodeId) ?? []).includes(nodeId));
      const carrierTargets = new Set();
      for (const carrier of carriers) {
        for (const target of targetsByNode.get(carrier) ?? []) carrierTargets.add(target);
      }
      if (carrierTargets.size > 1) {
        throw Object.assign(
          new Error(`boundary node ${nodeId} follows carriers assigned to ${carrierTargets.size} slices`),
          { code: 'CONDENSE_NODE_UNITS_SPLIT' },
        );
      }
      targets = carrierTargets.size > 0 ? [...carrierTargets] : assignTargets(nodeId);
    }
    for (const target of targets) {
      if (!allocated[target].includes(nodeId)) allocated[target].push(nodeId);
    }
  }
  return allocated;
}

/** The graph units carried by a set of allocated node ids. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function graphUnitsOfNodeIds(nodeIds, graph) {
  const units = new Set();
  const wanted = new Set(nodeIds);
  for (const node of graph?.nodes ?? []) {
    if (!wanted.has(node?.id)) continue;
    for (const unitId of Array.isArray(node?.unitIds) ? node.unitIds : []) {
      if (typeof unitId === 'string') units.add(unitId);
    }
  }
  return units;
}

/** Refuse a split when an allocated graph node carries a unit with no existing record. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function validateSliceUnitCoverage(ticket, nodeIdsByGroup, graph) {
  if (graph === null || graph === undefined) return;
  const records = new Set((ticket?.distribution?.units ?? []).map((unit) => unit?.unitId).filter(Boolean));
  for (const nodeIds of nodeIdsByGroup) {
    for (const unitId of graphUnitsOfNodeIds(nodeIds, graph)) {
      if (records.has(unitId)) continue;
      throw Object.assign(
        new Error(`ticket ${ticketKeyOf(ticket)} owns a graph node carrying ${unitId} without a unit record`),
        { code: 'CONDENSE_UNIT_RECORD_MISSING' },
      );
    }
  }
}

/** The deterministic target group for one distribution unit. */
// [::TICKET::] PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-533|PX-534)' --for-spec --no-implementation-order`.
function unitTargetIndex(unit, contractLists, nodeLists, options = {}) {
  const unitId = typeof unit?.unitId === 'string' ? unit.unitId : '';
  if (unitId.startsWith('ctr-')) {
    const boundary = unitId.slice('ctr-'.length);
    const match = contractLists.findIndex((contracts) => contracts.some((contract) => (
      contract.id === `contract-${boundary}` || contract.boundaryId === boundary || contract.registryContractId === `contract-${boundary}`
    )));
    if (match >= 0) return match;
  }
  const placementNodes = Array.isArray(unit?.placement?.nodeIds) ? unit.placement.nodeIds : [];
  const nodeMatch = nodeLists.findIndex((nodes) => (
    (unitId.length > 0 && nodes.includes(unitId)) || placementNodes.some((node) => nodes.includes(node))
  ));
  if (nodeMatch >= 0) return nodeMatch;
  if (unitId.startsWith('ctr-') && options.requireBoundaryTarget === true) {
    throw Object.assign(
      new Error(`boundary unit ${unitId} has no unambiguous target group`),
      { code: 'CONDENSE_BOUNDARY_UNIT_AMBIGUOUS' },
    );
  }
  return 0;
}

/** Partition one source ticket's distribution units across its output groups. */
// [::TICKET::] PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-533|PX-534)' --for-spec --no-implementation-order`.
function assignUnitsToGroups(units, contractLists, nodeLists, options = {}) {
  const groups = contractLists.map(() => []);
  for (const unit of units ?? []) {
    const target = unitTargetIndex(unit, contractLists, nodeLists, options);
    groups[target].push(unit);
  }
  return groups;
}

/** Filter distribution units to those backed by the slice node ids. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function filterDistributionForNodes(ticket, nodeIds) {
  if (!ticket.distribution || !Array.isArray(ticket.distribution.units)) return ticket.distribution;
  const allowed = new Set(nodeIds);
  const units = ticket.distribution.units.filter((unit) => {
    if (typeof unit?.unitId !== 'string' || !unit.unitId.startsWith('ctr-')) return true;
    return allowed.has(unit.unitId);
  });
  if (units.length === 0) return undefined;
  return { ...JSON.parse(JSON.stringify(ticket.distribution)), units, digest: null };
}

/** Group a mergeable run's contracts into contiguous 32..64 chunks. */
// [::TICKET::] PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-533|PX-534)' --for-spec --no-implementation-order`.
function partitionRunContracts(tickets, minContracts, maxContracts, graph = null) {
  const entries = [];
  const seenContracts = new Map();
  for (const ticket of tickets) {
    for (const contract of ticket.contracts ?? []) {
      const id = contract?.id;
      if (typeof id === 'string' && id.length > 0) {
        const serialized = JSON.stringify(contract);
        const existing = seenContracts.get(id);
        if (existing !== undefined && existing !== serialized) {
          const existingContract = JSON.parse(existing);
          const sameClauses = ['precondition', 'postcondition', 'invariant', 'boundaryId', 'registryContractId', 'clauseDigest', 'clauses', 'satisfiedBy']
            .every((field) => JSON.stringify(existingContract[field] ?? null) === JSON.stringify(contract[field] ?? null));
          if (!sameClauses) {
            throw Object.assign(
              new Error(`contract ${id} has different clauses in the contract repartition`),
              { code: 'DUPLICATE_CONTRACT_ID' },
            );
          }
        }
        if (existing === undefined) seenContracts.set(id, serialized);
      }
      entries.push({ ticket, contract });
    }
  }
  const unitIndexes = new Map();
  for (const ticket of tickets) unitIndexes.set(ticket, buildTicketUnitIndex(ticket, graph));
  const atoms = buildAtomicEntries(entries, (entry) => (
    contractAtomicKey(entry.contract, unitIndexes.get(entry.ticket) ?? { unitToNodes: new Map(), knownUnits: new Set() })
  ));
  return partitionAtomicEntries(atoms, minContracts, maxContracts);
}

/** Repartition one contract-bearing segment of a mergeable run. */
// [::TICKET::] PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-533|PX-534)' --for-spec --no-implementation-order`.
function repartitionContractSegment(tickets, minContracts, maxContracts, graph, mergeGeneration, mergeStatusPolicy, initialNextId = null) {
  const groups = partitionRunContracts(tickets, minContracts, maxContracts, graph);
  let nextUniqueId = initialNextId ?? (Math.max(0, ...tickets.map((ticket) => Number(ticket.id) || 0)) + 1);
  const splitUse = new Map();
  const memberships = new Map();
  groups.forEach((group, groupIndex) => {
    for (const entry of group.entries) {
      const sourceKey = ticketKeyOf({ ...entry.ticket, phaseId: entry.ticket.phaseId });
      if (!memberships.has(sourceKey)) memberships.set(sourceKey, { ticket: entry.ticket, groups: new Map() });
      const record = memberships.get(sourceKey);
      if (!record.groups.has(groupIndex)) record.groups.set(groupIndex, []);
      record.groups.get(groupIndex).push(entry.contract);
    }
  });
  const nodeBySource = new Map();
  const unitsBySource = new Map();
  for (const [sourceKey, record] of memberships) {
    const groupIndices = [...record.groups.keys()].sort((a, b) => a - b);
    const contractsList = groupIndices.map((groupIndex) => record.groups.get(groupIndex));
    const allocated = allocateNodeIdsAcrossGroups(record.ticket, contractsList, graph);
    validateSliceUnitCoverage(record.ticket, allocated, graph);
    nodeBySource.set(sourceKey, new Map(groupIndices.map((groupIndex, position) => [groupIndex, allocated[position]])));
    const unitGroups = assignUnitsToGroups(record.ticket.distribution?.units ?? [], contractsList, allocated, { requireBoundaryTarget: true });
    unitsBySource.set(sourceKey, new Map(groupIndices.map((groupIndex, position) => [groupIndex, unitGroups[position]])));
  }
  const output = [];
  groups.forEach((group, groupIndex) => {
    const sources = [...new Set(group.entries.map((entry) => entry.ticket))];
    const slices = sources.map((sourceTicket) => {
      const sourceKey = ticketKeyOf({ ...sourceTicket, phaseId: sourceTicket.phaseId });
      const sliceContracts = memberships.get(sourceKey)?.groups.get(groupIndex)
        ?? group.entries.filter((entry) => entry.ticket === sourceTicket).map((entry) => entry.contract);
      const slice = JSON.parse(JSON.stringify(sourceTicket));
      const used = splitUse.get(sourceKey) ?? 0;
      if (used > 0) {
        slice.id = nextUniqueId++;
        delete slice.formulaObligations;
      }
      splitUse.set(sourceKey, used + 1);
      slice.contracts = sliceContracts;
      const nodeIds = nodeBySource.get(sourceKey)?.get(groupIndex) ?? sourceTicket.nodeIds ?? [];
      slice.nodeIds = nodeIds;
      const assignedUnits = unitsBySource.get(sourceKey)?.get(groupIndex) ?? [];
      if (slice.distribution && assignedUnits.length > 0) {
        slice.distribution = { ...slice.distribution, units: JSON.parse(JSON.stringify(assignedUnits)), digest: null };
      } else if (slice.distribution) {
        delete slice.distribution;
      }
      const record = memberships.get(sourceKey);
      if (record.groups.size > 1 || sliceContracts.length !== (sourceTicket.contracts ?? []).length) {
        slice.splitFrom = {
          sourceKey,
          sourceId: sourceTicket.id,
          contractIds: sliceContracts.map((contract) => contract.id),
          sources: [...new Set([sourceKey, ...inheritedSplitSources(sourceTicket)])],
        };
      }
      assertNodeUnitCoherence(slice, graph);
      return slice;
    });
    if (slices.length === 1) {
      output.push(slices[0]);
      return;
    }
    const merged = mergeTicketGroup(slices, { start: 0, end: slices.length }, {
      mergeStatusPolicy,
      generation: mergeGeneration,
      planDigest: null,
    }).ticket;
    const prerequisites = mergeRangePrerequisites(slices);
    if (prerequisites.length > 0) merged.prerequisites = prerequisites;
    else delete merged.prerequisites;
    const distribution = mergeRangeDistribution(slices);
    if (distribution !== null) merged.distribution = distribution;
    else delete merged.distribution;
    const formulas = mergeRangeFormulaObligations(slices);
    if (formulas.length > 0) merged.formulaObligations = formulas;
    else delete merged.formulaObligations;
    const contributingSources = [];
    const addSource = (key) => {
      if (typeof key === 'string' && key.length > 0 && !contributingSources.includes(key)) contributingSources.push(key);
    };
    for (const sourceTicket of sources) {
      addSource(ticketKeyOf({ ...sourceTicket, phaseId: sourceTicket.phaseId }));
      for (const key of inheritedSplitSources(sourceTicket)) addSource(key);
    }
    if (slices.some((slice) => slice.splitFrom)) {
      merged.splitFrom = {
        sourceKey: contributingSources[0],
        sourceId: sources[0].id,
        contractIds: [...new Set(group.entries.map((entry) => entry.contract.id))],
        sources: contributingSources,
      };
    }
    assertNodeUnitCoherence(merged, graph);
    output.push(merged);
  });
  return output;
}

/** Lossless contract-level repartition preserving zero-contract tickets as locked barriers. */
// [::TICKET::] PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-533|PX-534)' --for-spec --no-implementation-order`.
function repartitionRunByContracts(tickets, minContracts, maxContracts, graph, mergeGeneration, mergeStatusPolicy, initialNextId = null) {
  const segments = [];
  let current = [];
  for (const ticket of tickets) {
    if (distinctContractIds(ticket).size === 0) {
      if (current.length > 0) {
        segments.push({ mergeable: true, tickets: current });
        current = [];
      }
      segments.push({ mergeable: false, ticket });
      continue;
    }
    current.push(ticket);
  }
  if (current.length > 0) segments.push({ mergeable: true, tickets: current });

  let nextId = initialNextId ?? (Math.max(0, ...tickets.map((ticket) => Number(ticket.id) || 0)) + 1);
  const output = [];
  for (const segment of segments) {
    if (!segment.mergeable) {
      output.push(JSON.parse(JSON.stringify(segment.ticket)));
      continue;
    }
    const part = repartitionContractSegment(
      segment.tickets,
      minContracts,
      maxContracts,
      graph,
      mergeGeneration,
      mergeStatusPolicy,
      nextId,
    );
    output.push(...part);
    nextId = Math.max(nextId, ...part.map((ticket) => Number(ticket.id) || 0)) + 1;
  }
  return output;
}

/** Expand one entry that names a split ticket into one entry per target key. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function expandPrerequisiteEntry(entry, splitAliases, keyMap) {
  if (entry === null || typeof entry !== 'object' || typeof entry.ticket !== 'string') {
    return [{ entry, ticket: undefined }];
  }
  const targets = splitAliases.get(entry.ticket);
  if (Array.isArray(targets) && targets.length > 0) {
    return targets.map((ticket) => ({ entry: { ...entry, ticket }, ticket }));
  }
  const target = keyMap.get(entry.ticket);
  return [{ entry: target === undefined ? entry : { ...entry, ticket: target }, ticket: entry.ticket }];
}

/** Rewrite one live value using single and split ticket maps. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function remapRangeValue(value, keyMap, splitAliases, path = '$', findings = []) {
  if (typeof value === 'string') {
    return value.replace(KEY_REFERENCE_TOKEN, (match, prefix, key) => {
      const targets = splitAliases.get(key);
      if (Array.isArray(targets) && targets.length > 0) return prefix + targets[0];
      const mapped = keyMap.get(key);
      if (mapped !== undefined) return prefix + mapped;
      return match;
    });
  }
  if (Array.isArray(value)) {
    return value.map((entry, index) => remapRangeValue(entry, keyMap, splitAliases, `${path}[${index}]`, findings));
  }
  if (value !== null && typeof value === 'object') {
    const remapped = {};
    for (const [field, entry] of Object.entries(value)) {
      if (HISTORICAL_FIELDS.has(field)) {
        remapped[field] = entry;
        continue;
      }
      if (field === 'relatedTicketIds' && Array.isArray(entry)) {
        const expanded = [];
        for (const item of entry) {
          if (typeof item === 'string' && splitAliases.has(item)) expanded.push(...splitAliases.get(item));
          else if (typeof item === 'string' && keyMap.has(item)) expanded.push(keyMap.get(item));
          else expanded.push(item);
        }
        remapped[field] = [...new Set(expanded)];
        continue;
      }
      if (field === 'prerequisites' && Array.isArray(entry)) {
        remapped[field] = entry.flatMap((item) => {
          if (item === null || typeof item !== 'object' || typeof item.ticket !== 'string') {
            return [remapRangeValue(item, keyMap, splitAliases, `${path}.prerequisites`, findings)];
          }
          const targets = Array.isArray(splitAliases.get(item.ticket))
            ? splitAliases.get(item.ticket)
            : [keyMap.get(item.ticket) ?? item.ticket];
          return targets.map((target) => {
            const mapped = {};
            for (const [key, value] of Object.entries(item)) {
              mapped[key] = key === 'ticket'
                ? target
                : remapRangeValue(value, keyMap, splitAliases, `${path}.prerequisites`, findings);
            }
            return mapped;
          });
        });
        continue;
      }
      remapped[field] = remapRangeValue(entry, keyMap, splitAliases, `${path}.${field}`, findings);
    }
    return remapped;
  }
  return value;
}

/** Assign dense ids and rewrite live references after range normalization. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function renumberRangeDocument(document, splitAliasesBySource) {
  const excluded = new Set(document.identity?.excludedPhases ?? [-1]);
  const keyMap = new Map();
  const absorbedMap = new Map();
  const splitAliases = new Map(splitAliasesBySource);
  for (const phase of document.phases ?? []) {
    if (excluded.has(phase.id)) continue;
    phase.tickets = phase.tickets ?? [];
    phase.tickets.forEach((ticket, index) => {
      const oldId = ticket.id;
      const newId = index + 1;
      const oldKey = ticketKeyOf({ phaseId: phase.id, id: oldId });
      const newKey = ticketKeyOf({ phaseId: phase.id, id: newId });
      keyMap.set(oldKey, newKey);
      for (const entry of ticket.condensedFrom?.tickets ?? []) {
        if (typeof entry?.key === 'string' && entry.key !== oldKey) {
          absorbedMap.set(entry.key, newKey);
          if (!keyMap.has(entry.key)) keyMap.set(entry.key, newKey);
        }
      }
      ticket.id = newId;
      ticket.phaseId = phase.id;
    });
  }
  for (const [sourceKey, targetKeys] of splitAliases) {
    const mapped = targetKeys.map((target) => keyMap.get(target) ?? target);
    splitAliases.set(sourceKey, [...new Set(mapped)]);
  }
  for (const phase of document.phases ?? []) {
    if (excluded.has(phase.id)) continue;
    phase.tickets = phase.tickets.map((ticket, index) => {
      const next = remapRangeValue(ticket, keyMap, splitAliases, `$.phases[${phase.id}].tickets[${index}]`);
      if (next.splitFrom && typeof next.splitFrom === 'object') {
        const sourceMapped = keyMap.get(next.splitFrom.sourceKey);
        if (sourceMapped !== undefined) next.splitFrom = { ...next.splitFrom, sourceKey: sourceMapped };
      }
      if (next.condensedFrom && typeof next.condensedFrom === 'object') {
        next.condensedFrom = { ...next.condensedFrom, generation: (document.identity?.generation ?? 0) + 1 };
      }
      return next;
    });
  }
  const previousAliases = document.identity?.aliases ?? {};
  const liveKeys = new Set((document.phases ?? []).flatMap((phase) => (
    (phase.tickets ?? []).map((ticket) => ticketKeyOf({ ...ticket, phaseId: phase.id }))
  )));
  const aliases = {};
  for (const [aliasKey, target] of Object.entries(previousAliases)) {
    const mappedTarget = typeof target === 'string' ? (keyMap.get(target) ?? target) : target;
    if (typeof mappedTarget === 'string' && liveKeys.has(mappedTarget)) aliases[aliasKey] = mappedTarget;
  }
  const generation = (document.identity?.generation ?? 0) + 1;
  for (const [oldKey, newKey] of keyMap) {
    if (oldKey !== newKey || absorbedMap.has(oldKey)) aliases[`${oldKey}@g${generation}`] = newKey;
  }
  document.identity = {
    ...(document.identity ?? {}),
    generation,
    aliases,
    splitAliases: Object.fromEntries(splitAliases),
    excludedPhases: [...excluded],
  };
  return { keyMap, splitAliases, generation };
}

/** Normalize every phase to the inclusive contract range. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function normalizeContractRange(inputDocument, options = {}) {
  const before = JSON.parse(JSON.stringify(inputDocument));
  const document = JSON.parse(JSON.stringify(inputDocument));
  const minContracts = Number.isInteger(options.minContracts) ? options.minContracts : MIN_CONTRACTS_PER_TICKET;
  const maxContracts = Number.isInteger(options.maxContracts) ? options.maxContracts : MAX_CONTRACTS_PER_TICKET;
  const budget = options.budget ?? DEFAULT_BUDGET;
  const components = options.components ?? CALIBRATED_WORKLOAD_COMPONENTS;
  const mergeStatusPolicy = options.mergeStatusPolicy ?? 'todo';
  const context = options.context ?? {};
  const excluded = new Set(document.identity?.excludedPhases ?? [-1]);
  const splitSourceKeys = new Set();
  const mergeGeneration = (document.identity?.generation ?? 0) + 1;
  let changed = false;

  document.phases = (document.phases ?? []).map((phase) => {
    if (excluded.has(phase.id)) return phase;
    const originalTickets = phase.tickets ?? [];
    let tickets;
    let expanded;
    try {
      expanded = splitOversizedTickets(phase, minContracts, maxContracts, context.graph ?? null);
      for (const ticket of expanded) {
        if (ticket.splitFrom?.sourceKey) splitSourceKeys.add(`${phase.id}:${ticket.splitFrom.sourceKey}`);
      }
      const partition = minimumContiguousPartition(expanded, context, budget, {
        components,
        mergeStatusPolicy,
        preserveCompleted: options.preserveCompleted === true,
        minContracts,
        maxContracts,
      });
      tickets = partition.groups.map((group) => {
        if (group.members.length === 1) {
          const ticket = JSON.parse(JSON.stringify(expanded[group.start]));
          ticket.phaseId = phase.id;
          return ticket;
        }
        const merged = mergeTicketGroup(expanded, group, {
          mergeStatusPolicy,
          generation: mergeGeneration,
          planDigest: null,
        }).ticket;
        const members = expanded.slice(group.start, group.end);
        const prerequisites = mergeRangePrerequisites(members);
        if (prerequisites.length > 0) merged.prerequisites = prerequisites;
        else delete merged.prerequisites;
        const distribution = mergeRangeDistribution(members);
        if (distribution !== null) merged.distribution = distribution;
        else delete merged.distribution;
        const formulas = mergeRangeFormulaObligations(members);
        if (formulas.length > 0) merged.formulaObligations = formulas;
        else delete merged.formulaObligations;
        merged.phaseId = phase.id;
        return merged;
      });
    } catch (error) {
      if (error?.code !== 'CONDENSE_CONTRACT_RANGE_INFEASIBLE') throw error;
      const runs = [];
      let currentRun = [];
      for (const ticket of originalTickets) {
        if (isMergeableTicket(ticket, mergeStatusPolicy)) {
          currentRun.push(ticket);
        } else {
          if (currentRun.length > 0) { runs.push({ mergeable: true, tickets: currentRun }); currentRun = []; }
          runs.push({ mergeable: false, tickets: [ticket] });
        }
      }
      if (currentRun.length > 0) runs.push({ mergeable: true, tickets: currentRun });
      const phaseMaxId = Math.max(0, ...originalTickets.map((ticket) => Number(ticket.id) || 0));
      let nextUniqueId = phaseMaxId + 1;
      tickets = runs.flatMap((run) => {
        if (!run.mergeable) return run.tickets.map((ticket) => JSON.parse(JSON.stringify(ticket)));
        const expandedRun = splitOversizedTickets({ id: phase.id, tickets: run.tickets }, minContracts, maxContracts, context.graph ?? null);
        try {
          const partition = minimumContiguousPartition(expandedRun, context, budget, {
            components,
            mergeStatusPolicy,
            preserveCompleted: options.preserveCompleted === true,
            minContracts,
            maxContracts,
          });
          return partition.groups.map((group) => {
            if (group.members.length === 1) return JSON.parse(JSON.stringify(expandedRun[group.start]));
            const merged = mergeTicketGroup(expandedRun, group, {
              mergeStatusPolicy,
              generation: mergeGeneration,
              planDigest: null,
            }).ticket;
            const members = expandedRun.slice(group.start, group.end);
            const prerequisites = mergeRangePrerequisites(members);
            if (prerequisites.length > 0) merged.prerequisites = prerequisites;
            else delete merged.prerequisites;
            const distribution = mergeRangeDistribution(members);
            if (distribution !== null) merged.distribution = distribution;
            else delete merged.distribution;
            const formulas = mergeRangeFormulaObligations(members);
            if (formulas.length > 0) merged.formulaObligations = formulas;
            else delete merged.formulaObligations;
            return merged;
          });
        } catch (runError) {
          if (runError?.code !== 'CONDENSE_CONTRACT_RANGE_INFEASIBLE') throw runError;
          const repartitioned = repartitionRunByContracts(run.tickets, minContracts, maxContracts, context.graph ?? null, mergeGeneration, mergeStatusPolicy, nextUniqueId);
          nextUniqueId = Math.max(nextUniqueId, ...repartitioned.map((ticket) => Number(ticket.id) || 0)) + 1;
          return repartitioned;
        }
      });
      tickets.forEach((ticket) => { ticket.phaseId = phase.id; });
      try {
        const finalPartition = minimumContiguousPartition(tickets, context, budget, {
          components,
          mergeStatusPolicy,
          preserveCompleted: options.preserveCompleted === true,
          minContracts,
          maxContracts,
        });
        if (finalPartition.groups.some((group) => group.members.length > 1)) {
          tickets = finalPartition.groups.map((group) => {
            if (group.members.length === 1) return tickets[group.start];
            const members = tickets.slice(group.start, group.end);
            const merged = mergeTicketGroup(tickets, group, {
              mergeStatusPolicy,
              generation: mergeGeneration,
              planDigest: null,
            }).ticket;
            const prerequisites = mergeRangePrerequisites(members);
            if (prerequisites.length > 0) merged.prerequisites = prerequisites;
            else delete merged.prerequisites;
            const distribution = mergeRangeDistribution(members);
            if (distribution !== null) merged.distribution = distribution;
            else delete merged.distribution;
            const formulas = mergeRangeFormulaObligations(members);
            if (formulas.length > 0) merged.formulaObligations = formulas;
            else delete merged.formulaObligations;
            return merged;
          });
          tickets.forEach((ticket) => { ticket.phaseId = phase.id; });
        }
      } catch (minimizeError) {
        if (minimizeError?.code !== 'CONDENSE_CONTRACT_RANGE_INFEASIBLE') throw minimizeError;
      }
      changed = true;
    }
    if (expanded === undefined || expanded.length !== originalTickets.length || tickets.length !== expanded.length) changed = true;
    if (tickets.length > 1) {
      for (let index = 1; index < tickets.length; index += 1) {
        if (isLockedTicket(tickets[index], mergeStatusPolicy)) continue;
        if (typeof tickets[index].splitReason !== 'string' || tickets[index].splitReason.length === 0) {
          tickets[index].splitReason = 'budget';
        }
      }
    }
    return { ...phase, tickets };
  });

  if (!changed) {
    const result = JSON.parse(JSON.stringify(inputDocument));
    return {
      document: result,
      conservation: auditConservedInformation(before, result),
      referenceAudit: auditReferenceIntegrity(result),
      changed: false,
      keyMap: new Map(),
      splitAliases: new Map(Object.entries(result.identity?.splitAliases ?? {})),
    };
  }

  const splitAliasesBySource = new Map();
  for (const phase of document.phases ?? []) {
    for (const ticket of phase.tickets ?? []) {
      const sources = splitSourcesOf(ticket);
      if (sources.length === 0) continue;
      const currentKey = ticketKeyOf({ ...ticket, phaseId: phase.id });
      for (const sourceKey of sources) {
        if (!splitAliasesBySource.has(sourceKey)) splitAliasesBySource.set(sourceKey, []);
        if (!splitAliasesBySource.get(sourceKey).includes(currentKey)) splitAliasesBySource.get(sourceKey).push(currentKey);
      }
    }
  }
  for (const map of splitAliasesBySource.values()) map.sort((first, second) => first.localeCompare(second, undefined, { numeric: true }));

  const renumber = renumberRangeDocument(document, splitAliasesBySource);
  const conservation = auditConservedInformation(before, document);
  const referenceAudit = auditReferenceIntegrity(document);
  return {
    document,
    conservation,
    referenceAudit,
    changed,
    keyMap: renumber.keyMap,
    splitAliases: renumber.splitAliases,
  };
}

/** Collect every primitive leaf from a value. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function collectPrimitiveValues(value, path, output = []) {
  if (value === null || value === undefined) return output;
  if (typeof value === 'string') {
    if (value.length > 0) output.push({ path, value });
    return output;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    output.push({ path, value });
    return output;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => collectPrimitiveValues(entry, `${path}[${index}]`, output));
    return output;
  }
  if (typeof value === 'object') {
    for (const [field, entry] of Object.entries(value)) {
      if (DERIVED_FIELDS.has(field)) continue;
      collectPrimitiveValues(entry, `${path}.${field}`, output);
    }
  }
  return output;
}

/** Audit that every pre-ticket value survives in the post document or its ledgers. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function auditStringOf(value) {
  return String(value).replace(/\s*\((?:internal|inbound)\)\s*$/, '');
}

// [::TICKET::] PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-533|PX-534)' --for-spec --no-implementation-order`.
function collectedStrings(value, output = new Set()) {
  if (typeof value === 'string') {
    output.add(value.replace(KEY_REFERENCE_TOKEN, '<KEY>'));
    output.add(auditStringOf(value).replace(KEY_REFERENCE_TOKEN, '<KEY>'));
    return output;
  }
  if (Array.isArray(value)) {
    for (const entry of value) collectedStrings(entry, output);
    return output;
  }
  if (value !== null && typeof value === 'object') {
    for (const entry of Object.values(value)) collectedStrings(entry, output);
  }
  return output;
}

/** Resolve a historical ticket key through the post-condense alias table. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function keyResolverFor(after) {
  const aliases = after?.identity?.aliases ?? {};
  const currentGeneration = after?.identity?.generation ?? 0;
  const liveKeys = new Set((after?.phases ?? []).flatMap((phase) => (
    (phase?.tickets ?? []).map((ticket) => ticketKeyOf({ ...ticket, phaseId: phase.id }))
  )));
  return (key) => {
    const direct = aliases[`${key}@g${currentGeneration}`];
    if (typeof direct === 'string' && direct.length > 0) return direct;
    if (liveKeys.has(key)) return key;
    let best = null;
    for (const [aliasKey, target] of Object.entries(aliases)) {
      const match = /^(.+?)@g(\d+)$/.exec(aliasKey);
      if (match === null || match[1] !== key || typeof target !== 'string') continue;
      const generation = Number(match[2]);
      if (generation > currentGeneration) continue;
      if (best === null || generation > best.generation) best = { generation, target };
    }
    return best === null ? key : best.target;
  };
}

/** Normalize ticket-key tokens inside one token for exact comparison. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function normalizeTokenKeys(token, resolveKey) {
  return String(token).replace(KEY_REFERENCE_TOKEN, (match, prefix, key) => `${prefix}${resolveKey(key)}`);
}

/** Gather every string value of a union-joined field in the post-condense document. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function collectUnionFieldValues(value, output = new Map()) {
  if (Array.isArray(value)) {
    for (const entry of value) collectUnionFieldValues(entry, output);
    return output;
  }
  if (value === null || typeof value !== 'object') return output;
  for (const [field, entry] of Object.entries(value)) {
    if (UNION_STRING_FIELDS.has(field)) {
      const entries = Array.isArray(entry) ? entry : [entry];
      const values = output.get(field) ?? [];
      for (const candidate of entries) {
        if (typeof candidate === 'string' && candidate.length > 0) values.push(candidate);
      }
      output.set(field, values);
    }
    collectUnionFieldValues(entry, output);
  }
  return output;
}

/** The delimiter that joined one union string field. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function unionDelimiterOf(field) {
  return field === 'relatedTicketIds' ? WHITESPACE_DELIMITER : PIPE_DELIMITER;
}

/** Whether one original value survives as an exact delimited member of a joined value. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function joinedValueContains(candidate, original, field, resolveKey) {
  const delimiter = unionDelimiterOf(field);
  const candidateTokens = candidate.split(delimiter).map((token) => token.trim()).filter(Boolean);
  const originalTokens = original.split(delimiter).map((token) => normalizeTokenKeys(token.trim(), resolveKey)).filter(Boolean);
  if (originalTokens.length === 0) return false;
  for (let index = 0; index + originalTokens.length <= candidateTokens.length; index += 1) {
    if (originalTokens.every((token, offset) => candidateTokens[index + offset] === token)) return true;
  }
  return false;
}

/** Whether a leaf with this path belongs to a union-joined string field. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function unionFieldOfPath(path) {
  const match = /\.([A-Za-z0-9_]+)$/.exec(path);
  return match !== null && UNION_STRING_FIELDS.has(match[1]) ? match[1] : null;
}

// [::TICKET::] PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-533|PX-534)' --for-spec --no-implementation-order`.
function auditConservedInformation(before, after) {
  const findings = [];
  const afterText = JSON.stringify(after);
  const afterStrings = collectedStrings(after);
  const afterUnionValues = collectUnionFieldValues(after);
  const resolveAfterKey = keyResolverFor(after);
  for (const phase of before?.phases ?? []) {
    for (const ticket of phase?.tickets ?? []) {
      const key = ticketKeyOf({ ...ticket, phaseId: phase.id });
      for (const leaf of collectPrimitiveValues(ticket, `$.phases[${phase.id}].tickets[${ticket.id}]`)) {
        if (leaf.path.endsWith('.splitFrom') || leaf.path.includes('.splitFrom.')) continue;
        if (leaf.path.includes('.condensedFrom.') || leaf.path.includes('.changes.')) continue;
        if (DERIVED_PATHS.some((suffix) => leaf.path.includes(suffix))) continue;
        if (typeof leaf.value === 'string') {
          const reduced = leaf.value.replace(KEY_REFERENCE_TOKEN, '<KEY>');
          const reducedEdge = auditStringOf(leaf.value).replace(KEY_REFERENCE_TOKEN, '<KEY>');
          const unionField = unionFieldOfPath(leaf.path);
          if (unionField !== null) {
            const candidates = afterUnionValues.get(unionField) ?? [];
            const candidatesWithEdge = candidates.flatMap((candidate) => [candidate, auditStringOf(candidate)]);
            if (candidatesWithEdge.some((candidate) => joinedValueContains(candidate, leaf.value, unionField, resolveAfterKey)
              || joinedValueContains(candidate, auditStringOf(leaf.value), unionField, resolveAfterKey))) continue;
          } else if (afterText.includes(JSON.stringify(leaf.value)) || afterStrings.has(reduced) || afterStrings.has(reducedEdge)) {
            continue;
          }
        } else if (afterText.includes(JSON.stringify(leaf.value))) {
          continue;
        }
        findings.push({
          code: 'CONDENSE_INFORMATION_LOST',
          ticketKey: key,
          path: leaf.path,
          message: 'before value is missing from the condensed document',
        });
        if (findings.length >= 20) return { ok: false, findings };
      }
    }
  }
  return { ok: findings.length === 0, findings };
}

/** Audit ticket-key and contract-id references for dangling targets. */
// [::TICKET::] PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-533|PX-534)' --for-spec --no-implementation-order`.
function auditReferenceIntegrity(document) {
  const findings = [];
  const liveKeys = new Set();
  for (const phase of document?.phases ?? []) {
    for (const ticket of phase?.tickets ?? []) {
      liveKeys.add(ticketKeyOf({ ...ticket, phaseId: phase.id }));
    }
  }
  const splitAliases = document?.identity?.splitAliases ?? {};
  const aliases = document?.identity?.aliases ?? {};
  const legacyReferences = document?.identity?.legacyReferences ?? {};
  const generation = document?.identity?.generation ?? 0;
  const excludedPhases = new Set(
    (Array.isArray(document?.identity?.excludedPhases) ? document.identity.excludedPhases : [-1])
      .filter((phaseId) => Number.isInteger(phaseId)),
  );
  const hasLegacyReference = (key) => Object.keys(legacyReferences).some((entry) => entry.startsWith(`${key}@g`));
  const resolveToken = (key) => liveKeys.has(key)
    || (Array.isArray(splitAliases[key]) && splitAliases[key].length > 0 && splitAliases[key].every((target) => liveKeys.has(target)))
    || (() => {
      const direct = aliases[`${key}@g${generation}`];
      if (typeof direct === 'string' && liveKeys.has(direct)) return true;
      return Object.entries(aliases).some(([aliasKey, target]) => aliasKey.startsWith(`${key}@g`) && liveKeys.has(target));
    })();
  for (const phase of document?.phases ?? []) {
    if (excludedPhases.has(phase.id)) continue;
    for (const ticket of phase?.tickets ?? []) {
      const liveTokens = collectKeyTokens(ticket, `$.phases[${phase.id}].tickets[${ticket.id}]`, [], true);
      for (const token of liveTokens) {
        if (!resolveToken(token.key)) {
          findings.push({ code: 'CONDENSE_REFERENCE_DANGLING', path: token.path, key: token.key });
        }
      }
      for (const historicalField of ['changes', 'condensedFrom', 'splitFrom']) {
        if (ticket[historicalField] === undefined) continue;
        for (const token of collectKeyTokens(ticket[historicalField], `$.phases[${phase.id}].tickets[${ticket.id}].${historicalField}`, [], false)) {
          if (!resolveToken(token.key) && !hasLegacyReference(token.key)) {
            findings.push({ code: 'CONDENSE_REFERENCE_DANGLING', path: token.path, key: token.key });
          }
        }
      }
      const contractIds = new Set((ticket.contracts ?? []).map((contract) => contract?.id).filter(Boolean));
      const text = JSON.stringify(ticket);
      for (const match of text.matchAll(/@verifies\s+(C\d{3,}|contract-boundary-\d+)(?![A-Za-z0-9_-])/g)) {
        if (!contractIds.has(match[1]) && !allContractIds(document).has(match[1])) {
          findings.push({ code: 'CONDENSE_REFERENCE_DANGLING', path: `$.phases[${phase.id}].tickets[${ticket.id}]`, key: match[1] });
        }
      }
    }
  }
  return { ok: findings.length === 0, findings };
}

/** Every live contract id in the document. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function allContractIds(document) {
  const ids = new Set();
  for (const phase of document?.phases ?? []) {
    for (const ticket of phase?.tickets ?? []) {
      for (const contract of ticket?.contracts ?? []) {
        if (typeof contract?.id === 'string') ids.add(contract.id);
      }
    }
  }
  return ids;
}

module.exports = {
  DEFAULT_BUDGET,
  distinctContractIds,
  isMergeableTicket,
  isLockedTicket,
  balancedContractChunks,
  splitOversizedTickets,
  remapRangeValue,
  normalizeContractRange,
  auditConservedInformation,
  auditReferenceIntegrity,
};
