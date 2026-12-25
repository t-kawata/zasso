'use strict';

/**
 * ticket-derived-repair — reconcile graph-derived ticket metadata without
 * deleting authored data.
 *
 * Condensation owns ticket identity and authored fields; the graph owns
 * phase.nodeIds and the distribution records that mirrors graph units. This
 * module repairs only those derived projections, fails closed on ambiguous
 * ownership, and never merges, splits, relabels or deletes authored content.
 */

const { ticketKeyOf } = require('./ticket-identity-renumber.js');
const {
  refreshTicketDistributionDigests,
  writeTicketDistributionAggregate,
  digestTicketDistribution,
  digestUnitObligation,
} = require('../add-tickets-for-phase.js');

const DERIVED_REPAIR_CODES = Object.freeze({
  PHASE_NODE_UNOWNED: 'DERIVED_PHASE_NODE_UNOWNED',
  UNIT_RECORD_MISSING: 'DERIVED_UNIT_RECORD_MISSING',
  UNIT_RECORD_CONFLICT: 'DERIVED_UNIT_RECORD_CONFLICT',
  UNIT_TARGET_UNRESOLVED: 'DERIVED_UNIT_TARGET_UNRESOLVED',
});

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function excludedPhaseIdsOf(document) {
  const raw = document?.identity?.excludedPhases;
  return new Set((Array.isArray(raw) ? raw : [-1]).filter((phaseId) => Number.isInteger(phaseId)));
}

/** Every node id any ticket in the document owns, directly or through a graph node. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function globallyOwnedNodeIds(document, graph) {
  const owned = new Set();
  const nodeById = new Map((graph?.nodes ?? []).map((node) => [node?.id, node]));
  for (const phase of document?.phases ?? []) {
    for (const ticket of phase?.tickets ?? []) {
      for (const nodeId of Array.isArray(ticket?.nodeIds) ? ticket.nodeIds : []) {
        if (typeof nodeId !== 'string') continue;
        owned.add(nodeId);
        const node = nodeById.get(nodeId);
        for (const unitId of Array.isArray(node?.unitIds) ? node.unitIds : []) {
          if (typeof unitId === 'string') owned.add(unitId);
        }
      }
    }
  }
  return owned;
}

/** The ordered, unique node union carried by the tickets of one phase. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function ticketNodeUnion(phase) {
  const union = [];
  const seen = new Set();
  for (const ticket of phase?.tickets ?? []) {
    for (const nodeId of Array.isArray(ticket?.nodeIds) ? ticket.nodeIds : []) {
      if (typeof nodeId !== 'string' || seen.has(nodeId)) continue;
      seen.add(nodeId);
      union.push(nodeId);
    }
  }
  return union;
}

/**
 * Reconcile phase.nodeIds with the union of its tickets' node ids.
 * Every removed id must be owned by some ticket somewhere in the document.
 */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function reconcilePhaseNodeIds(document, { graph = null } = {}) {
  const original = cloneJson(document);
  const clone = cloneJson(document);
  const owned = globallyOwnedNodeIds(clone, graph);
  const excluded = excludedPhaseIdsOf(clone);
  const findings = [];
  const changes = [];
  for (const phase of clone?.phases ?? []) {
    if (excluded.has(phase.id)) continue;
    const current = Array.isArray(phase?.nodeIds) ? phase.nodeIds : null;
    const union = ticketNodeUnion(phase);
    if (current === null && union.length === 0) continue;
    const currentList = current ?? [];
    const unionSet = new Set(union);
    const removed = currentList.filter((nodeId) => !unionSet.has(nodeId));
    const unowned = [...new Set(removed)].filter((nodeId) => !owned.has(nodeId));
    if (unowned.length > 0) {
      findings.push({
        code: DERIVED_REPAIR_CODES.PHASE_NODE_UNOWNED,
        phaseId: phase.id,
        nodeIds: unowned,
        message: `phase ${phase.id} drops node ids no ticket owns: ${unowned.join(', ')}`,
      });
      continue;
    }
    const next = [];
    const seen = new Set();
    for (const nodeId of currentList) {
      if (!unionSet.has(nodeId) || seen.has(nodeId)) continue;
      seen.add(nodeId);
      next.push(nodeId);
    }
    for (const nodeId of union) {
      if (seen.has(nodeId)) continue;
      seen.add(nodeId);
      next.push(nodeId);
    }
    if (JSON.stringify(next) !== JSON.stringify(currentList)) {
      changes.push({
        kind: 'phase-node-ids',
        phaseId: phase.id,
        before: currentList,
        after: next,
      });
      phase.nodeIds = next;
    }
  }
  if (findings.length > 0) {
    return { ok: false, changed: false, document: original, findings, changes: [] };
  }
  return { ok: true, changed: changes.length > 0, document: changedOrOriginal(original, clone, changes), findings: [], changes };
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function changedOrOriginal(original, clone, changes) {
  return changes.length > 0 ? clone : original;
}

/** The graph units a ticket owns through graph nodes named by its nodeIds. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function carriedUnitsOfTicket(ticket, nodeById) {
  const units = new Set();
  for (const nodeId of Array.isArray(ticket?.nodeIds) ? ticket.nodeIds : []) {
    const node = nodeById.get(nodeId);
    for (const unitId of Array.isArray(node?.unitIds) ? node.unitIds : []) {
      if (typeof unitId === 'string') units.add(unitId);
    }
  }
  return units;
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function unitsOfTicket(ticket) {
  return Array.isArray(ticket?.distribution?.units) ? ticket.distribution.units : [];
}

/** A sequence unit is legitimately distributed as different step subsets per ticket. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function isSharedSequenceUnit(unit) {
  const unitId = typeof unit?.unitId === 'string' ? unit.unitId : '';
  return unit?.kind === 'sequence'
    || unit?.kind === 'cross-boundary-sequence'
    || unitId.startsWith('seq-')
    || unitId.startsWith('xdir-');
}

/** An operation unit may be carried by an implementer and a reference ticket alike. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function isOperationUnit(unit) {
  const unitId = typeof unit?.unitId === 'string' ? unit.unitId : '';
  return unit?.kind === 'operation' || unitId.startsWith('op-');
}

/**
 * Relocate existing distribution unit records onto graph-carrier tickets.
 * Existing records are cloned intact; conflicting, missing or targetless
 * records fail closed before any write.
 */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function relocateDistributionUnits(document, { graph = null } = {}) {
  const original = cloneJson(document);
  if (graph === null || graph === undefined) {
    return { ok: true, changed: false, document: original, findings: [], changes: [] };
  }
  const clone = cloneJson(document);
  const excluded = excludedPhaseIdsOf(clone);
  const nodeById = new Map((graph.nodes ?? []).map((node) => [node?.id, node]));
  const graphCarriedUnits = new Set();
  for (const node of graph.nodes ?? []) {
    for (const unitId of Array.isArray(node?.unitIds) ? node.unitIds : []) {
      if (typeof unitId === 'string') graphCarriedUnits.add(unitId);
    }
  }

  const entries = [];
  const carriedByKey = new Map();
  const carrierKeysByUnit = new Map();
  for (const phase of clone?.phases ?? []) {
    for (const ticket of phase?.tickets ?? []) {
      const key = ticketKeyOf({ ...ticket, phaseId: phase.id });
      const carried = carriedUnitsOfTicket(ticket, nodeById);
      carriedByKey.set(key, carried);
      if (!excluded.has(phase.id)) {
        for (const unitId of carried) {
          const list = carrierKeysByUnit.get(unitId) ?? [];
          list.push(key);
          carrierKeysByUnit.set(unitId, list);
        }
      }
      for (const unit of unitsOfTicket(ticket)) {
        entries.push({
          phase,
          ticket,
          key,
          unit,
          template: {
            sourceMapDigest: ticket.distribution?.sourceMapDigest ?? null,
            sourceViewDigest: ticket.distribution?.sourceViewDigest ?? null,
          },
        });
      }
    }
  }

  const findings = [];
  const recordsByUnit = new Map();
  for (const entry of entries) {
    const unitId = entry.unit?.unitId;
    if (typeof unitId !== 'string') continue;
    const existing = recordsByUnit.get(unitId) ?? [];
    const fingerprint = JSON.stringify({
      unitId,
      kind: entry.unit?.kind ?? null,
      obligation: entry.unit?.obligation ?? null,
    });
    if (!isSharedSequenceUnit(entry.unit) && !isOperationUnit(entry.unit)
        && existing.length > 0 && existing.some((record) => record.fingerprint !== fingerprint)) {
      findings.push({
        code: DERIVED_REPAIR_CODES.UNIT_RECORD_CONFLICT,
        unitId,
        message: `unit ${unitId} has conflicting existing records`,
      });
    }
    existing.push({ ...entry, fingerprint });
    recordsByUnit.set(unitId, existing);
  }

  const additionsByKey = new Map();
  const removalsByKey = new Map();
  const changes = [];
  for (const phase of clone?.phases ?? []) {
    if (excluded.has(phase.id)) continue;
    for (const ticket of phase?.tickets ?? []) {
      const key = ticketKeyOf({ ...ticket, phaseId: phase.id });
      const carried = carriedByKey.get(key) ?? new Set();
      const existingUnits = unitsOfTicket(ticket);
      const existingIds = new Set(existingUnits.map((unit) => unit?.unitId));
      const additions = [];
      for (const unitId of carried) {
        if (existingIds.has(unitId)) continue;
        const source = recordsByUnit.get(unitId)?.[0];
        if (source === undefined) {
          findings.push({
            code: DERIVED_REPAIR_CODES.UNIT_RECORD_MISSING,
            unitId,
            ticketKey: key,
            message: `ticket ${key} carries ${unitId} on a graph node but no unit record exists`,
          });
          continue;
        }
        additions.push({ unit: cloneJson(source.unit), template: source.template });
      }
      const removals = new Set();
      for (const unit of existingUnits) {
        const unitId = unit?.unitId;
        if (typeof unitId !== 'string' || isSharedSequenceUnit(unit) || !graphCarriedUnits.has(unitId) || carried.has(unitId)) continue;
        const carriers = carrierKeysByUnit.get(unitId) ?? [];
        if (carriers.length === 0) {
          findings.push({
            code: DERIVED_REPAIR_CODES.UNIT_TARGET_UNRESOLVED,
            unitId,
            ticketKey: key,
            message: `unit ${unitId} has no graph-carrier ticket`,
          });
          continue;
        }
        removals.add(unitId);
      }
      if (additions.length > 0) additionsByKey.set(key, additions);
      if (removals.size > 0) removalsByKey.set(key, removals);
    }
  }

  if (findings.length > 0) {
    return { ok: false, changed: false, document: original, findings, changes: [] };
  }
  let digestStale = false;
  for (const entry of entries) {
    if (excluded.has(entry.phase?.id)) continue;
    const distribution = entry.ticket?.distribution;
    if (distribution === undefined || distribution === null) continue;
    if (distribution.digest !== digestTicketDistribution(distribution)) digestStale = true;
    for (const unit of Array.isArray(distribution.units) ? distribution.units : []) {
      if (unit?.obligationDigest !== digestUnitObligation(unit?.obligation)) digestStale = true;
    }
  }
  if (additionsByKey.size === 0 && removalsByKey.size === 0 && !digestStale) {
    return { ok: true, changed: false, document: original, findings: [], changes: [] };
  }

  for (const phase of clone?.phases ?? []) {
    if (excluded.has(phase.id)) continue;
    for (const ticket of phase?.tickets ?? []) {
      const key = ticketKeyOf({ ...ticket, phaseId: phase.id });
      const additions = additionsByKey.get(key) ?? [];
      const removals = removalsByKey.get(key) ?? new Set();
      if (additions.length === 0 && removals.size === 0) continue;
      let distribution = ticket.distribution === undefined
        ? {
          sourceMapDigest: additions[0]?.template.sourceMapDigest ?? null,
          sourceViewDigest: additions[0]?.template.sourceViewDigest ?? null,
          units: [],
          digest: null,
        }
        : {
          ...ticket.distribution,
          units: Array.isArray(ticket.distribution.units) ? ticket.distribution.units : [],
          digest: null,
        };
      const nextUnits = distribution.units.filter((unit) => !removals.has(unit?.unitId));
      for (const addition of additions) {
        if (!nextUnits.some((unit) => unit?.unitId === addition.unit?.unitId)) nextUnits.push(addition.unit);
      }
      nextUnits.sort((left, right) => String(left?.unitId ?? '').localeCompare(String(right?.unitId ?? '')));
      distribution = { ...distribution, units: nextUnits };
      ticket.distribution = distribution;
      changes.push({
        kind: 'distribution-units',
        phaseId: phase.id,
        ticketKey: key,
        added: additions.map((entry) => entry.unit?.unitId),
        removed: [...removals],
      });
    }
  }

  refreshTicketDistributionDigests((clone.phases ?? []).filter((phase) => !excluded.has(phase.id)));
  const beforeAggregate = JSON.stringify(original.distribution ?? null);
  if (entries.length > 0) {
    writeTicketDistributionAggregate(clone);
    if (JSON.stringify(clone.distribution ?? null) !== beforeAggregate) {
      changes.push({ kind: 'distribution-digest' });
    }
  }
  if (changes.length === 0) changes.push({ kind: 'distribution-digest' });
  return { ok: true, changed: true, document: clone, findings: [], changes };
}

/**
 * Run both derived repairs as one reportable, idempotent operation.
 */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function repairTicketDerivedState(document, { graph = null } = {}) {
  const original = cloneJson(document);
  const reconciled = reconcilePhaseNodeIds(document, { graph });
  if (!reconciled.ok) {
    return { ok: false, changed: false, document: original, findings: reconciled.findings, changes: [] };
  }
  const relocated = relocateDistributionUnits(reconciled.document, { graph });
  if (!relocated.ok) {
    return { ok: false, changed: false, document: original, findings: relocated.findings, changes: [] };
  }
  const changed = reconciled.changed || relocated.changed;
  return {
    ok: true,
    changed,
    document: changed ? relocated.document : original,
    findings: [],
    changes: [...reconciled.changes, ...relocated.changes],
  };
}

module.exports = {
  DERIVED_REPAIR_CODES,
  reconcilePhaseNodeIds,
  relocateDistributionUnits,
  repairTicketDerivedState,
};
