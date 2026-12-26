'use strict';

/**
 * canonical-order — one definition of ticket order for every ticket writer.
 *
 * The array order of phases and tickets is the implementation order. A writer that
 * appends, deletes or edits a ticket must leave that order canonical: excluded phases
 * first, each phase's tickets in prerequisite order, and ids dense from one. The rule
 * lives here and nowhere else; writers orchestrate, they do not sort.
 */

const {
  DEFAULT_EXCLUDED_PHASES,
  renumberDocument,
} = require('./ticket-identity-renumber.js');
const { isPastRoundStatus } = require('./ticket-status.js');

/** The named refusal for a prerequisite cycle. */
const ORDER_CYCLE = 'ORDER_CYCLE';

/** The named refusal for a status-only update over order findings. */
const ORDER_REPAIR_REQUIRED = 'ORDER_REPAIR_REQUIRED';

/** The key of one ticket, using the PX spelling for the excluded phase. */
// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function keyOf(phaseId, id) {
  return phaseId === -1 ? `PX-${id}` : `P${phaseId}-${id}`;
}

/** The excluded phase ids a document declares, PX first. */
// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function excludedPhaseIdsOf(document) {
  const declared = Array.isArray(document?.identity?.excludedPhases)
    ? document.identity.excludedPhases
    : DEFAULT_EXCLUDED_PHASES;
  return new Set(declared);
}

/**
 * The canonical order of one phase's tickets.
 *
 * Only an intra-phase `{ ticket }` prerequisite constrains the sort. A cross-phase
 * entry names a provider the placement gate owns, not a move this phase can make.
 * Independent tickets keep their authored order, so a canonical document stays stable.
 *
 * @returns {{ ok: true, keys: string[] } | { ok: false, cycle: string[] }}
 */
// [::TICKET::] PX-503, PX-504, PX-505, PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504|PX-505|PX-506)' --for-spec --no-implementation-order`.
function orderPhaseTickets(phase, phaseId) {
  const tickets = Array.isArray(phase?.tickets) ? phase.tickets : [];
  const keyByIndex = tickets.map((ticket) => keyOf(phaseId, ticket.id));
  const authoredIndex = new Map(keyByIndex.map((key, index) => [key, index]));
  const dependents = new Map(keyByIndex.map((key) => [key, []]));
  const indegree = new Map(keyByIndex.map((key) => [key, 0]));

  for (let index = 0; index < tickets.length; index += 1) {
    const consumerKey = keyByIndex[index];
    for (const entry of tickets[index]?.prerequisites ?? []) {
      if (entry?.kind !== 'implementation' || typeof entry.ticket !== 'string') continue;
      // A cross-package entry names a provider another package owns. A local ticket
      // that happens to share the key is not that provider.
      if (typeof entry.package === 'string') continue;
      // A display edge is workflow order; it cannot move a ticket in the array.
      if (entry?.ordering === 'display') continue;
      if (!authoredIndex.has(entry.ticket) || entry.ticket === consumerKey) continue;
      dependents.get(entry.ticket).push(consumerKey);
      indegree.set(consumerKey, indegree.get(consumerKey) + 1);
    }
  }

  const remaining = new Set(keyByIndex);
  const keys = [];
  while (remaining.size > 0) {
    const [next] = [...remaining]
      .filter((key) => indegree.get(key) === 0)
      .sort((left, right) => authoredIndex.get(left) - authoredIndex.get(right));
    if (next === undefined) return { ok: false, cycle: [...remaining].sort() };
    remaining.delete(next);
    keys.push(next);
    for (const dependent of dependents.get(next)) {
      indegree.set(dependent, indegree.get(dependent) - 1);
    }
  }
  return { ok: true, keys };
}

/**
 * The canonical order of a ticket document without mutating it.
 *
 * Excluded phases come first and keep their ids; every other phase's tickets are
 * dense from one in prerequisite order. A cycle is a finding, not a guess.
 *
 * @returns {{ keys: string[], phases: Array<object>, changed: boolean, findings: Array<object> }}
 */
// [::TICKET::] PX-503, PX-504, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504|PX-537)' --for-spec --no-implementation-order`.
function canonicalOrder(document) {
  const excluded = excludedPhaseIdsOf(document);
  const phases = Array.isArray(document?.phases) ? document.phases : [];
  const orderedPhases = [
    ...phases.filter((phase) => phase !== null && phase !== undefined && excluded.has(phase.id)),
    ...phases.filter((phase) => phase !== null && phase !== undefined && !excluded.has(phase.id)),
  ];

  const findings = [];
  const resultPhases = [];
  const keys = [];
  // The phase array order is part of the canonical form: moving the excluded
  // phase to the front must be visible even when every ticket id is dense.
  let changed = orderedPhases.length !== phases.length
    || orderedPhases.some((phase, index) => phase !== phases[index]);

  for (const phase of orderedPhases) {
    const phaseId = phase.id;
    const order = orderPhaseTickets(phase, phaseId);
    if (order.ok === false) {
      findings.push({ code: ORDER_CYCLE, phaseId, keys: order.cycle });
      resultPhases.push({ id: phaseId, name: phase.name, keys: [], tickets: [] });
      continue;
    }

    const ticketByKey = new Map(
      (phase.tickets ?? []).map((ticket) => [keyOf(phaseId, ticket.id), ticket]),
    );
    const isExcluded = excluded.has(phaseId);
    // The tickets keep their old ids so repairTicketOrder can map every old key to
    // the dense id the canonical position assigns. The returned keys are the dense
    // keys the caller asserts on.
    const orderedTickets = order.keys.map((key) => ({ ...ticketByKey.get(key) }));
    const orderedKeys = orderedTickets.map((ticket, index) => (
      isExcluded ? keyOf(phaseId, ticket.id) : keyOf(phaseId, index + 1)
    ));
    if (!isExcluded) {
      orderedTickets.forEach((ticket, index) => {
        if (ticket.id !== index + 1) changed = true;
      });
    }
    const authoredKeys = (phase.tickets ?? []).map((ticket) => keyOf(phaseId, ticket.id));
    if (orderedKeys.join('|') !== authoredKeys.join('|')) changed = true;

    resultPhases.push({ id: phaseId, name: phase.name, keys: orderedKeys, tickets: orderedTickets });
    keys.push(...orderedKeys);
  }

  return { keys, phases: resultPhases, changed, findings };
}

/**
 * Apply the canonical order and densify ids, remapping every live key reference.
 *
 * The mature renumber path already owns aliases, historical stamps and reference
 * remapping; this function only reorders the arrays it reads.
 *
 * @returns {object} the repaired document
 */
/**
 * Apply the canonical order and return the old-key to new-key map with it.
 *
 * @returns {{ document: object, keyMap: Map<string, string> }}
 */
// [::TICKET::] PX-503, PX-504, PX-505, PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504|PX-505|PX-506)' --for-spec --no-implementation-order`.
function repairTicketOrderDetailed(document) {
  const order = canonicalOrder(document);
  if (order.findings.length > 0) {
    const error = new Error(order.findings[0].code);
    error.code = order.findings[0].code;
    error.findings = order.findings;
    throw error;
  }
  if (order.changed === false) {
    return { document, keyMap: new Map(), changed: false };
  }

  const reordered = {
    ...document,
    phases: order.phases.map((phase) => ({
      ...(document.phases.find((entry) => entry.id === phase.id) ?? {}),
      id: phase.id,
      tickets: phase.tickets,
    })),
  };
  // Reordering an excluded phase changes array order but not public keys. Running
  // the dense renumber there would rewrite historical prose for no identity gain.
  const excluded = excludedPhaseIdsOf(document);
  const idsChange = order.phases.some((phase) => !excluded.has(phase.id)
    && phase.tickets.some((ticket, index) => ticket.id !== index + 1));
  if (!idsChange) {
    return { document: reordered, keyMap: new Map(), changed: true };
  }
  const renumbered = renumberDocument(reordered, { forceChanged: true, strictReferences: false });
  if (renumbered.findings.length > 0) {
    const error = new Error(renumbered.findings[0].code);
    error.code = renumbered.findings[0].code;
    error.findings = renumbered.findings;
    throw error;
  }
  return { document: renumbered.document, keyMap: renumbered.keyMap, changed: true };
}

/** Apply the canonical order and return only the repaired document. */
// [::TICKET::] PX-503, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-503|PX-504)' --for-spec --no-implementation-order`.
function repairTicketOrder(document) {
  return repairTicketOrderDetailed(document).document;
}

module.exports = {
  ORDER_CYCLE,
  ORDER_REPAIR_REQUIRED,
  canonicalOrder,
  repairTicketOrder,
  repairTicketOrderDetailed,
  excludedPhaseIdsOf,
  keyOf,
  isPastRoundStatus,
};
