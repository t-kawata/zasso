// PX-323 @verifies C001 C002 C003 C004 C005 C006 C008
//
// The build order and the implementation order are different questions.
//
// The stage-1 tree DAG orders packages by the dependencies the seed declares; a consumer
// is placed after its providers. That is a build/dependency order. It cannot see whether a
// step in one package needs the implementation of an earlier step in another package,
// because those facts live in the artifact's sequences, the step contracts and the
// boundary registry. This module derives that second order and the ticket-level
// prerequisites it implies. It is pure: every caller supplies the parsed documents.

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// [::TICKET::] PX-358 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-358 --for-spec --no-implementation-order`.
const { isHardEdge, providerConsumerEdge } = require('../../rfc-graph/lib/edge-order.js');
const { isPastRoundStatus: isPastRoundStatusShared, isMergeableStatus } = require('../../tickets/lib/ticket-status.js');
const { findStronglyConnectedComponents } = require('../../conver/assist/lib/cycle-kernel.cjs');

/**
 * A prerequisite that describes workflow order, not implementation order.
 *
 * Sequence data edges show how facts flow at runtime. When coarse tickets own
 * operations on both sides of that flow, the edge set can cycle even though the
 * sequence itself is acyclic. Those edges stay visible in the sidecar but never
 * gate a ticket; the architectural edges (graph, build, boundary) still do.
 */
export function isDisplayPrerequisite(entry) {
  return entry?.ordering === 'display';
}

/** The named findings this module can report. */
export const PREREQUISITE_CODES = Object.freeze({
  IMPLEMENTATION_ORDER_CYCLE: 'IMPLEMENTATION_ORDER_CYCLE',
  PREREQUISITE_CYCLE: 'PREREQUISITE_CYCLE',
  UNRESOLVED_PROVIDER_TICKET: 'UNRESOLVED_PROVIDER_TICKET',
  MISSING_IMPLEMENTER: 'MISSING_IMPLEMENTER',
  MISSING_PACKAGE_VIEW: 'MISSING_PACKAGE_VIEW',
  OWNER_ROLE_UNDECIDED: 'OWNER_ROLE_UNDECIDED',
  PREREQUISITE_NOT_BEFORE: 'PREREQUISITE_NOT_BEFORE',
  PREREQUISITE_PACKAGE_BEFORE: 'PREREQUISITE_PACKAGE_BEFORE',
  PREREQUISITE_PACKAGE_UNSPLIT: 'PREREQUISITE_PACKAGE_UNSPLIT',
  PREREQUISITE_TICKET_MISSING: 'PREREQUISITE_TICKET_MISSING',
  PREREQUISITE_TICKETS_MISSING: 'PREREQUISITE_TICKETS_MISSING',
  PREREQUISITE_NOT_DONE: 'PREREQUISITE_NOT_DONE',
  PREREQUISITE_ORDER_STALE: 'PREREQUISITE_ORDER_STALE',
  PREREQUISITE_SET_MISMATCH: 'PREREQUISITE_SET_MISMATCH',
  STALE_IMPLEMENTATION_ORDER: 'STALE_IMPLEMENTATION_ORDER',
  UNKNOWN_PACKAGE: 'UNKNOWN_PACKAGE',
});

/** The two roles a package ledger may declare for an operation. */
export const OPERATION_ROLE = Object.freeze({
  IMPLEMENTER: 'implementer',
  CONSUMER: 'consumer',
});

/** The graph edge types that state a hard implementation direction. */
export const HARD_EDGE_TYPES = Object.freeze({
  depends_on: 'provider-is-to',
  precedes: 'provider-is-from',
  triggers: 'provider-is-from',
  implements: 'provider-is-to',
});

/** Whether this edge creates an implementation prerequisite under the shared rule. */
// [::TICKET::] PX-343 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-343 --for-spec --no-implementation-order`.
export function isHardOrderEdge(edge) {
  return isHardEdge(edge);
}

/**
 * Keep only the findings that name something this package owns, implements or depends on.
 *
 * A workspace-wide owner finding is not a package failure. The caller supplies the local
 * operation ids, ticket keys and prerequisite package/ticket names; a finding with no
 * subject is intentionally dropped here and remains the global gate's responsibility.
 */
export function packageRelevantFindings(findings = [], {
  localOperationIds = new Set(),
  localTicketKeys = new Set(),
  localPrerequisiteNames = new Set(),
} = {}) {
  return (findings ?? []).filter((entry) => {
    const subject = entry?.subject;
    if (typeof subject !== 'string' || subject.length === 0) return false;
    return localOperationIds.has(subject)
      || localTicketKeys.has(subject)
      || localPrerequisiteNames.has(subject);
  });
}

/** A ticket status that means the implementation is complete. */
export const COMPLETE_STATUSES = Object.freeze(new Set(['done', 'reviewed']));

/** True when the status records a completed implementation. */
export function isCompleteStatus(status) {
  return COMPLETE_STATUSES.has(status) || isPastRoundStatus(status);
}

/**
 * True when the status is a past-round completion record.
 *
 * A round-marked ticket finished in an earlier round and is kept as history. It is not
 * part of the active order, and the graph node ownership it recorded has since moved
 * to the current round's tickets, so re-deriving its prerequisite set against the
 * present graph would compare a record with a plan that no longer describes it.
 */
export function isPastRoundStatus(status) {
  return isPastRoundStatusShared(status);
}

const PX_PHASE_ID = -1;

/** One finding with a stable code and a human-readable message. */
// [::TICKET::] PX-323 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-323 --for-spec --no-implementation-order`.
function finding(code, subject, message) {
  return { code, subject: subject ?? null, message };
}

/** A ticket's public key, matching the project's ticket identity rule. */
export function ticketKeyOf(ticket) {
  const phaseId = ticket?.phaseId ?? PX_PHASE_ID;
  return phaseId === PX_PHASE_ID ? `PX-${ticket.id}` : `P${phaseId}-${ticket.id}`;
}

/**
 * The operation ids the artifact marks as an implementation obligation.
 *
 * Only an active operation that is not a declared residual owes an owner. The null answer
 * keeps every pre-disposition artifact on its old behavior: filtering to an empty set
 * would erase the order for a workspace whose operations predate the field.
 *
 * @param {{ operations?: Array<{ id?: string, disposition?: string }> }|null} artifact
 * @param {{ residualUnitIds?: Set<string>|null }} [options] — the units the package maps
 *   declare as residuals; a residual is distributed by a declaration, not an implementer.
 * @returns {Set<string>|null}
 */
// [::TICKET::] PX-328 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-328 --for-spec --no-implementation-order`.
export function activeOperationIdsOf(artifact, { residualUnitIds = null } = {}) {
  const operations = Array.isArray(artifact?.operations) ? artifact.operations : [];
  if (!operations.some((operation) => typeof operation?.disposition === 'string')) return null;
  const active = new Set();
  for (const operation of operations) {
    if (operation?.disposition !== 'active' || typeof operation?.id !== 'string') continue;
    if (residualUnitIds !== null && residualUnitIds !== undefined && residualUnitIds.has(`op-${operation.id}`)) continue;
    active.add(operation.id);
  }
  return active;
}

/** Whether one operation is an implementation obligation under the supplied active set. */
// [::TICKET::] PX-328 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-328 --for-spec --no-implementation-order`.
function isActiveOperation(activeOperationIds, operationId) {
  return activeOperationIds === null || activeOperationIds === undefined || activeOperationIds.has(operationId);
}

/** The text of one typed fact array, or an empty array. */
export function factTexts(facts) {
  return (Array.isArray(facts) ? facts : [])
    .map((fact) => (typeof fact === 'string' ? fact : (fact?.text ?? fact?.factId ?? '')))
    .filter((text) => typeof text === 'string' && text.length > 0);
}

/** The role each operation unit carries in one package view. */
export function rolesFromView(view, roles = new Map()) {
  for (const unit of view?.ownedOperationUnits ?? []) {
    if (typeof unit?.unitId !== 'string') continue;
    if (unit.roleCandidate === OPERATION_ROLE.IMPLEMENTER || unit.roleCandidate === OPERATION_ROLE.CONSUMER) {
      roles.set(unit.unitId, unit.roleCandidate);
    }
  }
  return roles;
}

/** The role each operation unit carries in a ticket document or ticket list. */
export function rolesFromTickets(tickets = [], roles = new Map()) {
  for (const ticket of tickets) {
    for (const unit of ticket?.distribution?.units ?? []) {
      if (unit?.kind !== 'operation' || typeof unit.unitId !== 'string') continue;
      const declared = unit.role === OPERATION_ROLE.IMPLEMENTER || unit.role === OPERATION_ROLE.CONSUMER
        ? unit.role
        : (unit.obligation?.mode === 'implement' ? OPERATION_ROLE.IMPLEMENTER : null);
      if (declared === OPERATION_ROLE.IMPLEMENTER) {
        roles.set(unit.unitId, OPERATION_ROLE.IMPLEMENTER);
      } else if (declared === OPERATION_ROLE.CONSUMER && roles.get(unit.unitId) !== OPERATION_ROLE.IMPLEMENTER) {
        roles.set(unit.unitId, OPERATION_ROLE.CONSUMER);
      }
    }
  }
  return roles;
}

// [::TICKET::] PX-330 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-330 --for-spec --no-implementation-order`.
/**
 * Resolve the claims of every operation to its implementers.
 *
 * A view that lists a unit is a candidate, not an owner. The implementer role is the
 * authority; a sole candidate without a declared role is accepted only for a view written
 * before roles existed. Zero implementers is a finding, never a silent skip.
 */
export function resolveOperationClaims(claims) {
  const owners = new Map();
  const findings = [];
  for (const [operationId, entries] of claims) {
    const implementers = entries.filter((entry) => entry.role === OPERATION_ROLE.IMPLEMENTER);
    const implementerPackageIds = [...new Set(implementers.map((entry) => entry.packageId))].sort();
    // A consumer package is a candidate for the reference relation. The relation is
    // classified against the boundary registry before it becomes a package edge, because
    // a consumer role can be an ownership fact rather than an implementation direction.
    const consumerPackageIds = [...new Set(
      entries
        .filter((entry) => entry.role === OPERATION_ROLE.CONSUMER)
        .map((entry) => entry.packageId),
    )].sort();
    if (implementerPackageIds.length > 0) {
      const implementerTicketKeys = {};
      for (const entry of implementers) {
        if (typeof entry.ticketKey === 'string') implementerTicketKeys[entry.packageId] = entry.ticketKey;
      }
      const localTicket = implementers.find((entry) => typeof entry.ticketKey === 'string');
      owners.set(operationId, {
        packageId: implementerPackageIds[0],
        implementerPackageIds,
        consumerPackageIds,
        implementerTicketKeys,
        ...(localTicket === undefined ? {} : { ticketKey: localTicket.ticketKey }),
      });
      continue;
    }
    if (entries.length === 1 && entries[0].role !== OPERATION_ROLE.CONSUMER) {
      owners.set(operationId, {
        packageId: entries[0].packageId,
        implementerPackageIds: [entries[0].packageId],
        consumerPackageIds,
        implementerTicketKeys: typeof entries[0].ticketKey === 'string'
          ? { [entries[0].packageId]: entries[0].ticketKey }
          : {},
        ...(typeof entries[0].ticketKey === 'string' ? { ticketKey: entries[0].ticketKey } : {}),
      });
      continue;
    }
    owners.set(operationId, {
      ambiguous: true,
      missingImplementer: true,
      implementerPackageIds: [],
      consumerPackageIds,
      implementerTicketKeys: {},
    });
    findings.push(finding(
      PREREQUISITE_CODES.OWNER_ROLE_UNDECIDED,
      operationId,
      `operation ${operationId} has no implementer among ${entries.map((entry) => entry.packageId).join(', ')}`,
    ));
  }
  return { owners, findings };
}

/** Add one ownership candidate to the claim table. */
export function addOperationClaim(claims, { operationId, packageId, role = null, ticketKey = undefined }) {
  if (typeof operationId !== 'string' || operationId.length === 0) return claims;
  const entries = claims.get(operationId) ?? [];
  const existing = entries.find((entry) => entry.packageId === packageId);
  if (existing === undefined) {
    entries.push({ packageId, role, ...(ticketKey === undefined ? {} : { ticketKey }) });
    claims.set(operationId, entries);
  } else if (existing.ticketKey === undefined && ticketKey !== undefined) {
    // One package may claim the operation from a view unit first and from its
    // implementing ticket later; the ticket key is the more concrete record.
    existing.ticketKey = ticketKey;
  }
  return claims;
}

/** The owner record of one step's operation, or undefined.
 *
 * An operation with no resolved implementer has no owner. The caller reports the finding;
 * this helper must not turn the absence into a guess.
 */
// [::TICKET::] PX-325 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-325 --for-spec --no-implementation-order`.
function ownerOf(operationOwners, step) {
  const operationId = step?.operation ?? step?.operationId;
  if (operationId === undefined) return undefined;
  const owner = operationOwners.get(operationId);
  return owner?.ambiguous === true || owner?.missingImplementer === true ? undefined : owner;
}

/** The boundary id a crossed fact names, or null. */
// [::TICKET::] PX-323 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-323 --for-spec --no-implementation-order`.
function boundaryIdOf(fact) {
  if (typeof fact === 'string') return fact.startsWith('boundary:') ? fact.slice('boundary:'.length).split('/')[0] : fact;
  return fact?.boundaryId ?? fact?.boundary ?? null;
}

/** The crossed boundary ids a step names. */
// [::TICKET::] PX-323 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-323 --for-spec --no-implementation-order`.
function crossedBoundaries(step) {
  return factTexts(step?.contract?.crosses).map(boundaryIdOf).filter(Boolean);
}

/** The ordered steps of one sequence. */
// [::TICKET::] PX-323 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-323 --for-spec --no-implementation-order`.
function orderedSteps(artifact, sequenceId) {
  return (artifact?.steps ?? [])
    .filter((step) => step?.sequence === sequenceId)
    .slice()
    .sort((left, right) => (left.order ?? left.line ?? 0) - (right.order ?? right.line ?? 0));
}

/** Whether the earlier step produces a fact the later step consumes. */
// [::TICKET::] PX-323, PX-348 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-323|PX-348) --for-spec --no-implementation-order`.
export function consumesWhatEarlierProduces(earlier, later) {
  const produced = new Set(factTexts(earlier?.contract?.produces));
  return factTexts(later?.contract?.consumes).some((fact) => produced.has(fact));
}

/**
 * The ordered step pairs whose earlier step produces a fact the later step consumes.
 *
 * Narrative sequence order alone creates no pair: a procedure can list independent steps in
 * a readable order, so only a data relation is an implementation prerequisite.
 */
// [::TICKET::] PX-348 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-348 --for-spec --no-implementation-order`.
export function sequenceDataPrerequisitePairs(artifact, sequenceId) {
  const steps = orderedSteps(artifact, sequenceId);
  const pairs = [];
  for (let earlierIndex = 0; earlierIndex < steps.length; earlierIndex += 1) {
    for (let laterIndex = earlierIndex + 1; laterIndex < steps.length; laterIndex += 1) {
      if (consumesWhatEarlierProduces(steps[earlierIndex], steps[laterIndex])) {
        pairs.push({ earlier: steps[earlierIndex], later: steps[laterIndex] });
      }
    }
  }
  return pairs;
}

/** The boundary id of the crossed boundary a later step depends on, or null. */
// [::TICKET::] PX-323, PX-325 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-323|PX-325) --for-spec --no-implementation-order`.
function matchingBoundaryId(later, earlierPackages, laterPackages, boundaries) {
  const match = crossedBoundaries(later).find((boundaryId) => {
    const row = boundaries.get(boundaryId);
    return row !== undefined
      && earlierPackages.includes(row.provider_package)
      && laterPackages.includes(row.consumer_package);
  });
  return match ?? null;
}

/**
 * The package-level precedence the artifact states.
 *
 * Only two facts create an edge: a consumed/produced fact pair, or a crossed boundary whose
 * registry provider is the earlier step's package. Narrative sequence order alone creates
 * no edge, because a procedure can list independent steps in a readable order.
 *
 * @returns {{ edges: Array<object>, findings: Array<object> }}
 */
// [::TICKET::] PX-323, PX-328 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-323|PX-328) --for-spec --no-implementation-order`.
export function deriveSequencePrecedence({ artifact = null, operationOwners = new Map(), registry = [], activeOperationIds = null } = {}) {
  const edges = [];
  const findings = [];
  if (artifact === null) return { edges, findings };
  const boundaries = new Map((registry ?? []).map((row) => [row?.boundary_id, row]));
  const seen = new Set();
  const reported = new Set();

  const reportMissingOwner = (step, sequence, side) => {
    const operationId = step?.operation ?? step?.operationId ?? '?';
    const subject = `${sequence.id}:${step?.stepId ?? step?.id ?? '?'}:${side}`;
    if (reported.has(subject)) return;
    reported.add(subject);
    findings.push(finding(
      PREREQUISITE_CODES.MISSING_IMPLEMENTER,
      operationId,
      `${side} step ${step?.stepId ?? step?.id ?? '?'} of sequence ${sequence.id} has no implementer`,
    ));
  };

  for (const sequence of artifact.sequences ?? []) {
    if (sequence?.outcome === 'notASequence') continue;
    // A non-active operation is not an implementation obligation, so neither it nor its
    // step can create a prerequisite; smooth applies the same active disposition filter.
    const steps = orderedSteps(artifact, sequence.id)
      .filter((step) => isActiveOperation(activeOperationIds, step?.operation ?? step?.operationId));
    for (let earlierIndex = 0; earlierIndex < steps.length; earlierIndex += 1) {
      for (let laterIndex = earlierIndex + 1; laterIndex < steps.length; laterIndex += 1) {
        const earlier = steps[earlierIndex];
        const later = steps[laterIndex];
        const earlierOwner = ownerOf(operationOwners, earlier);
        const laterOwner = ownerOf(operationOwners, later);
        if (earlierOwner === undefined) reportMissingOwner(earlier, sequence, 'earlier');
        if (laterOwner === undefined) reportMissingOwner(later, sequence, 'later');
        if (earlierOwner === undefined || laterOwner === undefined) continue;

        const earlierPackages = earlierOwner.implementerPackageIds ?? [earlierOwner.packageId];
        const laterPackages = laterOwner.implementerPackageIds ?? [laterOwner.packageId];
        const dataRelation = consumesWhatEarlierProduces(earlier, later);
        const boundaryId = dataRelation ? null : matchingBoundaryId(later, earlierPackages, laterPackages, boundaries);
        if (!dataRelation && boundaryId === null) continue;

        const source = `sequence:${sequence.id}:${earlier.stepId ?? earlier.id}->${later.stepId ?? later.id}`;
        for (const fromPackage of earlierPackages) {
          for (const toPackage of laterPackages) {
            // A same-package relation is a ticket-level prerequisite, not a package edge.
            // derivePackagePrecedence filters it out of the package order; the ticket
            // derivation must still see it.
            const key = `${fromPackage}->${toPackage}:${source}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push({
              fromPackage,
              toPackage,
              fromOperation: earlier.operation ?? earlier.operationId,
              toOperation: later.operation ?? later.operationId,
              kind: 'sequence',
              source,
              boundaryId,
            });
          }
        }
      }
    }
  }
  return { edges, findings };
}

/** The provider-first edges the stage-1 tree DAG declares. */
export function deriveBuildPrecedence(treeManifest) {
  const canonical = treeManifest?.dependencies?.dag?.canonical_edges ?? [];
  return canonical
    .filter((edge) => typeof edge?.from === 'string' && typeof edge?.to === 'string')
    .map((edge) => ({
      fromPackage: edge.to,
      toPackage: edge.from,
      kind: 'build',
      source: `build:${edge.from}->${edge.to}`,
    }));
}

/** The provider-first edges the boundary registry declares. */
export function deriveBoundaryPrecedence(registry = []) {
  return (registry ?? [])
    .filter((row) => typeof row?.provider_package === 'string' && typeof row?.consumer_package === 'string')
    .map((row) => ({
      fromPackage: row.provider_package,
      toPackage: row.consumer_package,
      kind: 'boundary',
      source: `boundary:${row.boundary_id}`,
      boundaryId: row.boundary_id,
    }));
}

/**
 * Whether a boundary already carries the relation between a reference's implementer and
 * consumer.
 *
 * A reference role can be an ownership fact: the consumer package may own the operation's
 * result classes while the implementer consumes a boundary the consumer provides. Turning
 * that role into an implementation prerequisite would invert the boundary direction and
 * close a cycle. The operation's crossed boundaries are the authority. When no step states
 * a crossed boundary, a direct registry row between the packages is the only interface
 * evidence the operation carries.
 *
 * @returns {{ covered: boolean, boundaries: string[] }}
 */
// [::TICKET::] PX-330 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-330 --for-spec --no-implementation-order`.
export function collectReferenceBoundaryEvidence({ artifact = null, registry = [], operationId = null, providerPackage = null, consumerPackage = null } = {}) {
  if (typeof providerPackage !== 'string' || typeof consumerPackage !== 'string') {
    return { covered: false, boundaries: [] };
  }
  const registryRowsForPair = (registry ?? []).filter((row) => (
    (row?.provider_package === providerPackage && row?.consumer_package === consumerPackage)
    || (row?.provider_package === consumerPackage && row?.consumer_package === providerPackage)
  ));
  if (registryRowsForPair.length === 0) return { covered: false, boundaries: [] };

  const steps = (artifact?.steps ?? []).filter(
    (step) => operationId !== null && (step.operation ?? step.operationId) === operationId,
  );
  const crossedBoundaries = new Set(
    steps
      .flatMap((step) => step?.contract?.crosses ?? [])
      .map((fact) => boundaryIdOf(fact))
      .filter((boundaryId) => typeof boundaryId === 'string' && boundaryId.length > 0),
  );
  if (crossedBoundaries.size > 0) {
    const connecting = registryRowsForPair.filter((row) => crossedBoundaries.has(row.boundary_id));
    return connecting.length > 0
      ? { covered: true, boundaries: connecting.map((row) => row.boundary_id) }
      : { covered: false, boundaries: [] };
  }
  return { covered: true, boundaries: registryRowsForPair.map((row) => row.boundary_id) };
}

/** The provider-first edges a reference unit declares when no boundary carries it. */
// [::TICKET::] PX-330 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-330 --for-spec --no-implementation-order`.
export function deriveReferencePackagePrecedence({ artifact = null, registry = [], operationOwners = new Map() } = {}) {
  const edges = [];
  const seen = new Set();
  for (const [operationId, owner] of operationOwners ?? []) {
    if (owner?.ambiguous === true || owner?.missingImplementer === true) continue;
    const providers = owner.implementerPackageIds ?? [];
    for (const fromPackage of providers) {
      for (const toPackage of owner.consumerPackageIds ?? []) {
        if (fromPackage === toPackage) continue;
        const evidence = collectReferenceBoundaryEvidence({
          artifact,
          registry,
          operationId,
          providerPackage: fromPackage,
          consumerPackage: toPackage,
        });
        if (evidence.covered) continue;
        const source = `operation:${operationId}:reference`;
        const edgeKey = `${fromPackage}->${toPackage}:${source}`;
        if (seen.has(edgeKey)) continue;
        seen.add(edgeKey);
        edges.push({
          fromPackage,
          toPackage,
          fromOperation: operationId,
          toOperation: operationId,
          kind: 'reference',
          source,
          boundaryId: null,
        });
      }
    }
  }
  return edges.sort((left, right) => (
    `${left.fromPackage}->${left.toPackage}:${left.source}`
      .localeCompare(`${right.fromPackage}->${right.toPackage}:${right.source}`)
  ));
}

/**
 * The union of build, boundary, sequence and uncovered-reference precedence.
 *
 * The build edges are retained as their own source so the display can still show the
 * published build order; the caller decides which order to present. A reference whose
 * operation crosses a boundary connecting the two packages is carried by that boundary;
 * only a reference with no connecting boundary adds an implementation edge.
 */
// [::TICKET::] PX-323, PX-328 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-323|PX-328) --for-spec --no-implementation-order`.
// [::TICKET::] PX-330, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-330|PX-504)' --for-spec --no-implementation-order`.
function derivePrecedenceSets({ treeManifest = null, registry = [], artifact = null, operationOwners = new Map(), activeOperationIds = null } = {}) {
  const sequence = deriveSequencePrecedence({ artifact, operationOwners, registry, activeOperationIds });
  const buildEdges = deriveBuildPrecedence(treeManifest);
  const boundaryEdges = deriveBoundaryPrecedence(registry);
  const referenceEdges = deriveReferencePackagePrecedence({ artifact, registry, operationOwners });
  // A same-package step relation is a ticket-level prerequisite, not a package-level
  // edge; including it here would make the package order cycle on itself.
  const sequenceEdges = sequence.edges.filter((edge) => edge.fromPackage !== edge.toPackage);
  const orderingEdges = [...buildEdges, ...boundaryEdges, ...referenceEdges];
  return {
    orderingEdges,
    displayEdges: [...buildEdges, ...boundaryEdges, ...sequenceEdges, ...referenceEdges],
    findings: sequence.findings,
  };
}

/**
 * The edges that decide the package order.
 *
 * Build, boundary and uncovered-reference relations are architectural. A sequence
 * data relation is a workflow relation; it belongs to the ticket order, not here.
 */
export function deriveOrderingPrecedence(input = {}) {
  const { orderingEdges, findings } = derivePrecedenceSets(input);
  return { edges: orderingEdges, findings };
}

/**
 * The full precedence set: ordering edges plus the sequence edges kept for display.
 */
export function derivePackagePrecedence(input = {}) {
  const { orderingEdges, displayEdges, findings } = derivePrecedenceSets(input);
  return { edges: displayEdges, orderingEdges, findings };
}

/**
 * A deterministic topological order.
 *
 * Edges point from the prerequisite to the dependent. Levels are sorted, so two runs over
 * the same inputs produce the same serial order.
 *
 * @returns {{ ok: boolean, serial: string[], levels: string[][], findings: Array<object> }}
 */
export function topologicalOrder({ nodes = [], edges = [] } = {}) {
  const nodeSet = new Set(nodes);
  const findings = [];
  for (const edge of edges) {
    for (const endpoint of [edge.from, edge.to]) {
      if (!nodeSet.has(endpoint)) {
        nodeSet.add(endpoint);
        findings.push(finding(PREREQUISITE_CODES.UNKNOWN_PACKAGE, endpoint, `edge ${edge.source ?? ''} names ${endpoint}, which is not a declared node`));
      }
    }
  }
  const orderedNodes = [...nodeSet].sort();
  const indegree = new Map(orderedNodes.map((node) => [node, 0]));
  const dependents = new Map(orderedNodes.map((node) => [node, []]));
  for (const edge of edges) {
    if (edge.from === edge.to) continue;
    dependents.get(edge.from).push(edge.to);
    indegree.set(edge.to, (indegree.get(edge.to) ?? 0) + 1);
  }
  for (const values of dependents.values()) values.sort();

  const levels = [];
  const remaining = new Set(orderedNodes);
  while (remaining.size > 0) {
    const level = [...remaining].filter((node) => (indegree.get(node) ?? 0) === 0).sort();
    if (level.length === 0) {
      findings.push(finding(
        PREREQUISITE_CODES.IMPLEMENTATION_ORDER_CYCLE,
        null,
        `the prerequisite graph has a cycle through ${[...remaining].sort().join(', ')}`,
      ));
      return { ok: false, serial: levels.flat(), levels, findings };
    }
    levels.push(level);
    for (const node of level) {
      remaining.delete(node);
      for (const dependent of dependents.get(node) ?? []) {
        indegree.set(dependent, (indegree.get(dependent) ?? 0) - 1);
      }
    }
  }
  return { ok: findings.length === 0, serial: levels.flat(), levels, findings };
}

/**
 * The operation → implementer index across a workspace's package views.
 *
 * A view that lists a unit is a candidate, not an owner. The role declared by the package
 * ledger (or, for a sole legacy owner, the view candidate) decides. A candidate with no
 * implementer is a finding; the caller must fail rather than derive an unsafe order.
 *
 * @returns {{ owners: Map<string, object>, findings: Array<object> }}
 */
// [::TICKET::] PX-328 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-328 --for-spec --no-implementation-order`.
export function ownersFromViewsDetailed({ packages = [], views = {}, roles = {}, activeOperationIds = null } = {}) {
  const claims = new Map();
  const record = (unit, packageId, packageRoles) => {
    const operationId = unit?.operationId ?? (typeof unit?.unitId === 'string' && unit.unitId.startsWith('op-') ? unit.unitId.slice(3) : null);
    if (typeof operationId !== 'string' || operationId.length === 0) return;
    if (!isActiveOperation(activeOperationIds, operationId)) return;
    const role = packageRoles.get(unit.unitId) ?? unit.roleCandidate ?? null;
    addOperationClaim(claims, { operationId, packageId, role });
  };
  for (const pkg of packages) {
    const view = views[pkg.id] ?? null;
    if (view === null) continue;
    const packageRoles = roles[pkg.id] ?? rolesFromView(view);
    for (const unit of view.ownedOperationUnits ?? []) record(unit, pkg.id, packageRoles);
    for (const unit of view.obligationUnits ?? []) record(unit, pkg.id, packageRoles);
  }
  return resolveOperationClaims(claims);
}

/** The operation → implementer index, without the findings. */
export function ownersFromViews(input = {}) {
  return ownersFromViewsDetailed(input).owners;
}

/** The map a ticket's node ids give to the ticket that owns them. */
// [::TICKET::] PX-323 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-323 --for-spec --no-implementation-order`.
function ticketByNodeOf(tickets) {
  const byNode = new Map();
  for (const ticket of tickets) {
    for (const nodeId of Array.isArray(ticket?.nodeIds) ? ticket.nodeIds : []) {
      if (!byNode.has(nodeId)) byNode.set(nodeId, ticket);
    }
  }
  return byNode;
}

/** The ticket that implements an operation, when the caller did not supply one. */
// [::TICKET::] PX-323 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-323 --for-spec --no-implementation-order`.
function implementingTicketOf(tickets, operationId) {
  const unitId = `op-${operationId}`;
  return tickets.find((ticket) => (ticket?.distribution?.units ?? []).some((unit) => unit?.unitId === unitId
    && unit?.kind === 'operation'
    && unit?.obligation?.mode === 'implement'));
}

/** A stable key for one prerequisite entry. */
// [::TICKET::] PX-323 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-323 --for-spec --no-implementation-order`.
export function prerequisiteKey(entry) {
  return [entry.ticket ?? '', entry.package ?? '', entry.kind, entry.source, entry.boundary ?? ''].join('|');
}

/**
 * The implementation prerequisites each ticket carries.
 *
 * A same-package prerequisite names the ticket that must be implemented first. A
 * cross-package prerequisite names the package; the package's Tickets.json is read by the
 * consumer-side gate. Hard graph edges, contract-backed sequence relations, build edges,
 * boundary rows and reference units all create an entry.
 *
 * @returns {{ prerequisites: Map<string, Array<object>>, findings: Array<object> }}
 */
// [::TICKET::] PX-323, PX-328 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-323|PX-328) --for-spec --no-implementation-order`.
// [::TICKET::] PX-330 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-330 --for-spec --no-implementation-order`.
// [::TICKET::] PX-358 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-358 --for-spec --no-implementation-order`.
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
export function ticketPrerequisites({
  tickets = [],
  graph = null,
  artifact = null,
  operationOwners = new Map(),
  registry = [],
  packageId = null,
  treeManifest = null,
  activeOperationIds = null,
  localOperationIds = null,
  excludedPhases = null,
} = {}) {
  const prerequisites = new Map();
  const excludedPhaseSet = new Set((Array.isArray(excludedPhases) ? excludedPhases : [-1]).filter((phaseId) => Number.isInteger(phaseId)));
  const activeTickets = tickets.filter((ticket) => !excludedPhaseSet.has(ticket?.phaseId ?? 0));
  const findings = [];
  const crossPackageTicketEdges = [];
  const sequenceTicketEdges = [];
  const hasDistribution = activeTickets.some((ticket) => (ticket?.distribution?.units ?? []).length > 0);
  if (!hasDistribution) return { prerequisites, findings, crossPackageTicketEdges, sequenceTicketEdges };

  const byNode = ticketByNodeOf(activeTickets);
  const add = (consumerTicket, entry) => {
    const key = ticketKeyOf(consumerTicket);
    const entries = prerequisites.get(key) ?? [];
    const entryKey = prerequisiteKey(entry);
    if (!entries.some((candidate) => prerequisiteKey(candidate) === entryKey)) entries.push(entry);
    prerequisites.set(key, entries);
  };

  /** The operation id an `op-*` distribution unit names, or null for another unit kind. */
  // [::TICKET::] PX-329 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-329 --for-spec --no-implementation-order`.
  const operationIdOfUnit = (unit) => (typeof unit?.unitId === 'string' && unit.unitId.startsWith('op-')
    ? unit.unitId.slice('op-'.length)
    : null);

  /**
   * Whether an existing entry already names the same provider.
   *
   * A graph, sequence, build or boundary source can already declare the dependency. The
   * reference unit adds the missing edge only when the provider is not yet named, so the
   * prerequisite set keeps one entry per provider instead of one per source.
   */
  // [::TICKET::] PX-329 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-329 --for-spec --no-implementation-order`.
  const namesSameProvider = (entry, candidate) => (
    (typeof candidate.ticket === 'string' && entry.ticket === candidate.ticket)
    || (typeof candidate.package === 'string' && entry.package === candidate.package)
  );

  /** Add a reference-derived provider only when no source already names it. */
  // [::TICKET::] PX-329 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-329 --for-spec --no-implementation-order`.
  const addProviderOnce = (consumerTicket, entry) => {
    const key = ticketKeyOf(consumerTicket);
    const entries = prerequisites.get(key) ?? [];
    if (entries.some((candidate) => namesSameProvider(candidate, entry))) return;
    add(consumerTicket, entry);
  };

  const graphLinks = [];
  const ticketOrder = new Map(activeTickets.map((ticket, index) => [ticket, index]));
  for (const edge of graph?.edges ?? []) {
    if (!isHardOrderEdge(edge)) continue;
    const pair = providerConsumerEdge(edge);
    if (pair === null) continue;
    const providerTicket = byNode.get(pair.from);
    const consumerTicket = byNode.get(pair.to);
    if (providerTicket === undefined || consumerTicket === undefined) continue;
    if (providerTicket === consumerTicket) continue;
    // A locked ticket cannot be reordered by condensation; a backward edge touching one
    // stays a display fact instead of an unsatisfiable placement constraint.
    const backward = (ticketOrder.get(providerTicket) ?? 0) > (ticketOrder.get(consumerTicket) ?? -1)
      && (!isMergeableStatus(providerTicket?.status) || !isMergeableStatus(consumerTicket?.status));
    graphLinks.push({
      providerKey: ticketKeyOf(providerTicket),
      consumerKey: ticketKeyOf(consumerTicket),
      consumerTicket,
      backward,
      entry: {
        ticket: ticketKeyOf(providerTicket),
        kind: 'implementation',
        source: `graph:${edge.type}:${edge.from}->${edge.to}`,
      },
    });
  }
  const graphNodes = [...new Set(graphLinks.flatMap((link) => [link.providerKey, link.consumerKey]))].sort();
  const graphComponents = graphLinks.length === 0
    ? { components: [] }
    : findStronglyConnectedComponents({
      nodes: graphNodes,
      edges: graphLinks.map((link) => ({ from: link.providerKey, to: link.consumerKey })),
    });
  const cyclicGraphNodes = new Set(
    graphComponents.components
      .filter((component) => component.size > 1)
      .flatMap((component) => component.nodes),
  );
  for (const link of graphLinks) {
    const cyclic = cyclicGraphNodes.has(link.providerKey) && cyclicGraphNodes.has(link.consumerKey);
    const display = cyclic || link.backward;
    add(link.consumerTicket, display ? { ...link.entry, ordering: 'display' } : link.entry);
  }

  const sequence = deriveSequencePrecedence({ artifact, operationOwners, registry, activeOperationIds });
  const sequenceFindings = localOperationIds === null || localOperationIds === undefined
    ? sequence.findings
    : packageRelevantFindings(sequence.findings, { localOperationIds });
  findings.push(...sequenceFindings);
  const sequenceLinks = [];
  for (const edge of sequence.edges) {
    const provider = operationOwners.get(edge.fromOperation);
    const consumer = operationOwners.get(edge.toOperation);
    if (provider === undefined || consumer === undefined) continue;
    if (provider.ambiguous === true || consumer.ambiguous === true) continue;
    // An operation may be implemented by several packages. The edge reaches every one
    // of them, not only the first sorted package id.
    const consumerPackages = consumer.implementerPackageIds ?? [consumer.packageId];
    if (!consumerPackages.includes(packageId)) continue;
    const consumerTicket = consumer.ticketKey === undefined
      ? implementingTicketOf(activeTickets, edge.toOperation)
      : activeTickets.find((ticket) => ticketKeyOf(ticket) === consumer.ticketKey);
    if (consumerTicket === undefined) {
      findings.push(finding(PREREQUISITE_CODES.MISSING_IMPLEMENTER, edge.toOperation, `consumer operation ${edge.toOperation} reaches no ticket`));
      continue;
    }
    const consumerKey = `${packageId}:${ticketKeyOf(consumerTicket)}`;

    const providerPackages = provider.implementerPackageIds ?? [provider.packageId];
    for (const providerPackage of providerPackages) {
      if (providerPackage === packageId) {
        const providerTicket = provider.ticketKey !== undefined
          ? activeTickets.find((ticket) => ticketKeyOf(ticket) === provider.ticketKey)
          : implementingTicketOf(activeTickets, edge.fromOperation);
        if (providerTicket === undefined) {
          findings.push(finding(PREREQUISITE_CODES.MISSING_IMPLEMENTER, edge.fromOperation, `provider operation ${edge.fromOperation} reaches no ticket`));
          continue;
        }
        if (providerTicket === consumerTicket) continue;
        sequenceLinks.push({
          providerKey: `${packageId}:${ticketKeyOf(providerTicket)}`,
          consumerKey,
          consumerTicket,
          crossPackage: false,
          crossEdge: null,
          entry: {
            ticket: ticketKeyOf(providerTicket),
            kind: 'implementation',
            source: edge.source,
            ...(edge.boundaryId === null ? {} : { boundary: edge.boundaryId }),
          },
        });
      } else {
        const providerTicketKey = provider.implementerTicketKeys?.[providerPackage]
          ?? (providerPackages.length === 1 ? provider.ticketKey : undefined);
        if (typeof providerTicketKey === 'string' && providerTicketKey.length > 0) {
          sequenceLinks.push({
            providerKey: `${providerPackage}:${providerTicketKey}`,
            consumerKey,
            consumerTicket,
            crossPackage: true,
            crossEdge: {
              providerPackage,
              providerTicket: providerTicketKey,
              consumerPackage: packageId,
              consumerTicket: ticketKeyOf(consumerTicket),
              source: edge.source,
            },
            entry: {
              package: providerPackage,
              ticket: providerTicketKey,
              kind: 'implementation',
              source: edge.source,
              ...(edge.boundaryId === null ? {} : { boundary: edge.boundaryId }),
            },
          });
        } else {
          // No ticket names the provider. The package-wide entry is the only actionable
          // form, and it cannot participate in the ticket cycle.
          add(consumerTicket, {
            package: providerPackage,
            kind: 'implementation',
            source: edge.source,
            ...(edge.boundaryId === null ? {} : { boundary: edge.boundaryId }),
          });
          findings.push(finding(
            PREREQUISITE_CODES.UNRESOLVED_PROVIDER_TICKET,
            edge.fromOperation,
            `provider operation ${edge.fromOperation} in ${providerPackage} resolves to no implementer ticket`,
          ));
        }
      }
    }
  }

  // A same-package sequence edge inside a non-trivial ticket component cannot order
  // the two tickets: the sequence is a runtime flow, while the coarse tickets own
  // operations on both sides of it. Demote exactly those local edges to display; an
  // acyclic local edge keeps its implementation meaning.
  //
  // A cross-package sequence edge is always display. Package implementation order is
  // decided by the architectural build and boundary edges, and a cross-package data
  // relation is a workflow fact. Treating it as a ticket wait lets two coarse tickets
  // that each own operations on both sides of a linear sequence deadlock each other.
  const localLinks = sequenceLinks.filter((link) => !link.crossPackage);
  const sequenceNodes = [...new Set(localLinks.flatMap((link) => [link.providerKey, link.consumerKey]))].sort();
  const { components } = findStronglyConnectedComponents({
    nodes: sequenceNodes,
    edges: localLinks.map((link) => ({ from: link.providerKey, to: link.consumerKey })),
  });
  const cyclicNodes = new Set(
    components
      .filter((component) => component.size > 1)
      .flatMap((component) => component.nodes),
  );
  for (const link of sequenceLinks) {
    const localCycle = !link.crossPackage
      && cyclicNodes.has(link.providerKey)
      && cyclicNodes.has(link.consumerKey);
    const display = link.crossPackage || localCycle;
    add(link.consumerTicket, display ? { ...link.entry, ordering: 'display' } : link.entry);
    if (link.crossPackage) sequenceTicketEdges.push(link.crossEdge);
  }

  // A build edge says this package depends on the provider package. Every ticket in the
  // consumer package waits for the provider package's implementation; the package entry
  // is the unit the make gate can check before the provider is split.
  for (const edge of treeManifest?.dependencies?.dag?.canonical_edges ?? []) {
    if (edge?.from !== packageId || edge?.to === packageId) continue;
    for (const ticket of activeTickets) {
      add(ticket, { package: edge.to, kind: 'implementation', source: `build:${edge.from}->${edge.to}` });
    }
  }

  // A boundary registry row declares a provider/consumer direction. It is a package-level
  // prerequisite even when no step crosses it: the consumer cannot integrate without the
  // provider's implementation.
  for (const row of registry ?? []) {
    if (row?.consumer_package !== packageId || row?.provider_package === packageId) continue;
    for (const ticket of activeTickets) {
      add(ticket, {
        package: row.provider_package,
        kind: 'implementation',
        source: `boundary:${row.boundary_id}`,
        boundary: row.boundary_id,
      });
    }
  }

  // A reference operation unit names the ticket or package that implements the operation.
  // That is an implementation dependency even when no graph edge, sequence relation or
  // boundary row declares it: the consumer's integration test cannot run against an
  // implementation that does not exist. Deriving it here keeps the split attachment, the
  // order gate and the make/plan/start/review entry gate on one rule.
  for (const ticket of activeTickets) {
    const consumerKey = ticketKeyOf(ticket);
    for (const unit of ticket?.distribution?.units ?? []) {
      if (unit?.obligation?.mode !== 'reference') continue;
      if (typeof unit?.unitId !== 'string' || unit.unitId.length === 0) continue;
      const operationId = operationIdOfUnit(unit);
      if (operationId !== null && !isActiveOperation(activeOperationIds, operationId)) continue;

      // The durable key is the identity consolidation remaps; the numeric id is the
      // phase-local fallback for a record written before the key existed.
      const implementerKey = typeof unit.obligation.implementerTicketKey === 'string'
        && unit.obligation.implementerTicketKey.length > 0
        ? unit.obligation.implementerTicketKey
        : (typeof unit.obligation.implementerTicketId === 'number'
          ? ticketKeyOf({ phaseId: ticket.phaseId, id: unit.obligation.implementerTicketId })
          : null);
      if (implementerKey !== null) {
        // A ticket that names itself owes nothing to itself; the entry would also make the
        // canonical prerequisite comparison unstable across phases.
        if (implementerKey === consumerKey) continue;
        addProviderOnce(ticket, {
          ticket: implementerKey,
          kind: 'implementation',
          source: `reference:${unit.unitId}`,
        });
        continue;
      }

      // The provider list is a record of the implementer packages. When the owner table
      // knows the implementers, a package that merely consumes the same operation is not
      // a provider; keeping it would demand an order edge that does not exist. A boundary
      // that connects the two packages carries the reference instead, so it adds no
      // implementation prerequisite in either direction.
      const knownImplementers = operationId === null
        ? null
        : (ownerOf(operationOwners, { operation: operationId })?.implementerPackageIds ?? null);
      const declaredProviders = (Array.isArray(unit.obligation.providers) ? unit.obligation.providers : [])
        .filter((provider) => typeof provider === 'string' && provider.length > 0);
      const externalProviders = declaredProviders.filter((provider) => provider !== packageId);
      const classifiedProviders = externalProviders.map((provider) => ({
        provider,
        evidence: collectReferenceBoundaryEvidence({
          artifact,
          registry,
          operationId,
          providerPackage: provider,
          consumerPackage: packageId,
        }),
      }));
      const uncoveredImplementers = classifiedProviders
        .filter((entry) => entry.evidence.covered === false)
        .filter((entry) => knownImplementers === null || knownImplementers.includes(entry.provider));
      for (const { provider } of uncoveredImplementers) {
        addProviderOnce(ticket, {
          package: provider,
          kind: 'implementation',
          source: `reference:${unit.unitId}`,
        });
      }
      const boundaryCarried = classifiedProviders.some((entry) => entry.evidence.covered);
      if (uncoveredImplementers.length === 0 && !boundaryCarried) {
        // A reference with no provider and no boundary would be a satisfied prerequisite
        // by silence. It is a distribution defect, and the split must stop rather than
        // emit an incomplete set.
        findings.push(finding(
          PREREQUISITE_CODES.MISSING_IMPLEMENTER,
          unit.unitId,
          `reference unit ${unit.unitId} names no implementer ticket, external provider package or connecting boundary`,
        ));
      }
    }
  }

  for (const entries of prerequisites.values()) {
    entries.sort((left, right) => `${left.kind}|${left.ticket ?? left.package}|${left.source}`.localeCompare(`${right.kind}|${right.ticket ?? right.package}|${right.source}`));
  }
  return { prerequisites, findings, crossPackageTicketEdges, sequenceTicketEdges };
}

/**
 * Check that every prerequisite is placed before the ticket that needs it.
 *
 * The placement is the flattened (phase, ticket) order. A cross-package prerequisite must
 * be in an earlier package level and must already have a Tickets.json; an unsplit package
 * is a named failure, not an assumption.
 */
/** The ticket keys a package document holds, or null when it is unreadable. */
// [::TICKET::] PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
function packageTicketKeys(document) {
  if (document === null || document === undefined) return null;
  const phases = Array.isArray(document) ? [{ id: null, tickets: document }] : (document.phases ?? []);
  const keys = new Set();
  for (const phase of phases) {
    for (const ticket of phase?.tickets ?? []) {
      keys.add(ticketKeyOf({ ...ticket, phaseId: phase.id ?? ticket.phaseId }));
    }
  }
  return keys;
}

export function checkPlacement({ tickets = [], packageId = null, packageOrder = {}, packageTickets = {} } = {}) {
  const findings = [];
  const indexOfTicket = new Map(tickets.map((ticket, index) => [ticketKeyOf(ticket), index]));
  const currentLevel = packageOrder[packageId];
  for (const ticket of tickets) {
    // A past-round record is not scheduled again; its entries describe the round that
    // finished, not a position in this order.
    if (isPastRoundStatus(ticket?.status)) continue;
    for (const entry of Array.isArray(ticket?.prerequisites) ? ticket.prerequisites : []) {
      if (entry?.kind !== 'implementation') continue;
      if (isDisplayPrerequisite(entry)) continue;
      // A named provider ticket is a ticket-level wait. Its package may be at the
      // same level or later; the runtime evaluator enforces the ticket itself.
      if (typeof entry.package === 'string' && typeof entry.ticket === 'string') {
        const providerKeys = packageTicketKeys(packageTickets[entry.package]);
        if (providerKeys === null) {
          findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_PACKAGE_UNSPLIT, entry.package, `prerequisite package ${entry.package} has no readable Tickets.json`));
          continue;
        }
        if (!providerKeys.has(entry.ticket)) {
          findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_TICKET_MISSING, entry.ticket, `ticket ${ticketKeyOf(ticket)} needs ${entry.ticket} in ${entry.package}, which that Tickets.json does not hold`));
        }
        continue;
      }
      if (typeof entry.ticket === 'string') {
        const prerequisiteIndex = indexOfTicket.get(entry.ticket);
        if (prerequisiteIndex === undefined) {
          findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_TICKET_MISSING, entry.ticket, `ticket ${ticketKeyOf(ticket)} needs ${entry.ticket}, which is not in this Tickets.json`));
          continue;
        }
        if (prerequisiteIndex >= indexOfTicket.get(ticketKeyOf(ticket))) {
          findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_NOT_BEFORE, ticketKeyOf(ticket), `prerequisite ${entry.ticket} (${entry.source}) is placed at or after ${ticketKeyOf(ticket)}`));
        }
        continue;
      }
      if (typeof entry.package === 'string') {
        const prerequisiteTickets = packageTickets[entry.package];
        if (prerequisiteTickets === undefined || prerequisiteTickets === null) {
          findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_PACKAGE_UNSPLIT, entry.package, `prerequisite package ${entry.package} has no readable Tickets.json`));
          continue;
        }
        const prerequisiteLevel = packageOrder[entry.package];
        if (prerequisiteLevel === undefined || currentLevel === undefined || prerequisiteLevel >= currentLevel) {
          findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_PACKAGE_BEFORE, entry.package, `prerequisite package ${entry.package} (level ${prerequisiteLevel ?? 'unknown'}) is not before ${packageId} (level ${currentLevel ?? 'unknown'})`));
        }
      }
    }
  }
  return { ok: findings.length === 0, findings };
}

// [::TICKET::] PX-330 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-330 --for-spec --no-implementation-order`.
/**
 * Evaluate a ticket's prerequisites against statuses read by the caller.
 *
 * A missing array is the Case B shape: there is no distribution and therefore nothing to
 * wait for. It is a skip, not a pass and not a failure. A provider package that predates
 * the distribution is evaluated through its own tickets, so its absence of work units is
 * not mistaken for an absence of implementation.
 */
// [::TICKET::] PX-414 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-414 --for-spec --no-implementation-order`.
export function evaluatePrerequisites({ prerequisites, samePackageStatuses = new Map(), packageStatuses = new Map() } = {}) {
  if (!Array.isArray(prerequisites) || prerequisites.length === 0) {
    return { ok: true, skipped: 'no-prerequisites', findings: [] };
  }
  const findings = [];
  for (const entry of prerequisites) {
    if (entry?.kind !== 'implementation') continue;
    if (isDisplayPrerequisite(entry)) continue;
    // A { package, ticket } entry waits for one named provider ticket, not for the
    // whole provider package. Another ticket in that package is unrelated.
    if (typeof entry.package === 'string' && typeof entry.ticket === 'string') {
      const statuses = packageStatuses.get(entry.package);
      if (statuses === undefined || statuses === null) {
        findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_TICKETS_MISSING, entry.package, `prerequisite package ${entry.package} has no readable Tickets.json`));
        continue;
      }
      const named = statuses.find((candidate) => candidate?.ticket === entry.ticket);
      if (named === undefined) {
        findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_TICKET_MISSING, entry.ticket, `prerequisite ticket ${entry.ticket} (${entry.source}) is not in ${entry.package}`));
      } else if (!isCompleteStatus(named.status)) {
        findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_NOT_DONE, entry.ticket, `prerequisite ticket ${entry.ticket} in ${entry.package} is ${named.status}; it must be done or reviewed`));
      }
      continue;
    }
    if (typeof entry.ticket === 'string') {
      const status = samePackageStatuses.get(entry.ticket);
      if (status === undefined) {
        findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_TICKET_MISSING, entry.ticket, `prerequisite ticket ${entry.ticket} (${entry.source}) is not in this Tickets.json`));
      } else if (!isCompleteStatus(status)) {
        findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_NOT_DONE, entry.ticket, `prerequisite ticket ${entry.ticket} is ${status}; it must be done or reviewed`));
      }
      continue;
    }
    if (typeof entry.package === 'string') {
      const statuses = packageStatuses.get(entry.package);
      if (statuses === undefined || statuses === null) {
        findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_TICKETS_MISSING, entry.package, `prerequisite package ${entry.package} has no readable Tickets.json`));
        continue;
      }
      // A package written before the distribution has no work-carrying ticket. It is
      // still a real prerequisite, so its own tickets decide completion; treating the
      // absence of distribution as an absence of work would block every such provider.
      const workCandidates = statuses.filter((candidate) => candidate?.carriesWork === true || candidate?.implements === true);
      const candidates = workCandidates.length > 0 ? workCandidates : statuses;
      let checked = false;
      for (const candidate of candidates) {
        if (candidate === null || candidate === undefined) continue;
        checked = true;
        if (!isCompleteStatus(candidate.status)) {
          findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_NOT_DONE, candidate.ticket, `prerequisite ticket ${candidate.ticket} in ${entry.package} is ${candidate.status}; it must be done or reviewed`));
        }
      }
      if (!checked) {
        findings.push(finding(PREREQUISITE_CODES.PREREQUISITE_TICKETS_MISSING, entry.package, `prerequisite package ${entry.package} has no ticket carrying distribution work`));
      }
    }
  }
  return { ok: findings.length === 0, findings };
}

/**
 * Refuse a ticket-level prerequisite cycle across packages.
 *
 * The package order cannot express interleaved ownership, so the sequence relation
 * lives at ticket granularity. Two tickets that each wait for the other are a real
 * impossibility; a cycle here is not a projection artifact and must fail closed.
 *
 * @param {Array<{ providerPackage: string, providerTicket: string,
 *   consumerPackage: string, consumerTicket: string, source: string }>} edges
 * @returns {{ ok: boolean, findings: Array<object> }}
 */
export function detectTicketPrerequisiteCycle(edges = []) {
  const dependents = new Map();
  const indegree = new Map();

  for (const edge of edges) {
    if (typeof edge?.providerTicket !== 'string' || typeof edge?.consumerTicket !== 'string') continue;
    const provider = `${edge.providerPackage}:${edge.providerTicket}`;
    const consumer = `${edge.consumerPackage}:${edge.consumerTicket}`;
    if (!dependents.has(provider)) dependents.set(provider, []);
    dependents.get(provider).push(consumer);
    for (const node of [provider, consumer]) {
      if (!dependents.has(node)) dependents.set(node, []);
      if (!indegree.has(node)) indegree.set(node, 0);
    }
    indegree.set(consumer, indegree.get(consumer) + 1);
  }

  const ready = [...indegree.entries()]
    .filter(([, degree]) => degree === 0)
    .map(([node]) => node)
    .sort();
  const ordered = [];
  while (ready.length > 0) {
    const node = ready.shift();
    ordered.push(node);
    for (const dependent of dependents.get(node) ?? []) {
      indegree.set(dependent, indegree.get(dependent) - 1);
      if (indegree.get(dependent) === 0) ready.push(dependent);
    }
    ready.sort();
  }

  if (ordered.length === indegree.size) return { ok: true, findings: [] };
  const cyclicKeys = [...indegree.keys()].filter((node) => !ordered.includes(node)).sort();
  return {
    ok: false,
    findings: [finding(
      PREREQUISITE_CODES.PREREQUISITE_CYCLE,
      null,
      `the ticket prerequisite graph has a cycle through ${cyclicKeys.join(', ')}`,
    )],
  };
}
