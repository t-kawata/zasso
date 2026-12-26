'use strict';

/**
 * ticket-set-digest — semantic identity of one ticket set.
 *
 * The ticket-set digest must not change when only the phase array order moves PX
 * first. The existing digest formula stays available as a legacy spelling so old
 * boundary records keep matching until they are migrated.
 */

const { createHash } = require('node:crypto');

/** The excluded phase id that must always precede the normal phases. */
const DEFAULT_EXCLUDED_PHASE_IDS = Object.freeze([-1]);

/** The configured excluded phase ids of one document. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function excludedPhaseIdsOf(document) {
  const declared = Array.isArray(document?.identity?.excludedPhases)
    ? document.identity.excludedPhases
    : DEFAULT_EXCLUDED_PHASE_IDS;
  return new Set(declared);
}

/** The canonical phase array: excluded phases first, then every other phase. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function canonicalPhaseOrder(document) {
  const phases = Array.isArray(document?.phases) ? document.phases : [];
  const excluded = excludedPhaseIdsOf(document);
  const filtered = phases.filter((phase) => phase !== null && phase !== undefined);
  return [
    ...filtered.filter((phase) => excluded.has(phase.id)),
    ...filtered.filter((phase) => !excluded.has(phase.id)),
  ];
}

/** Lines in the given phase order, preserving each phase's current ticket order. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function digestLinesOf(phases) {
  return phases.flatMap((phase) => (phase.tickets ?? []).map(
    (ticket) => `${phase.id}:${ticket.id}:${ticket.status}`,
  ));
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function sha256Lines(lines) {
  return 'sha256:' + createHash('sha256').update(lines.join('\n')).digest('hex');
}

/** The canonical digest: PX-first phase order, current ticket order. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function computeCanonicalTicketSetDigest(ticketsData) {
  return sha256Lines(digestLinesOf(canonicalPhaseOrder(ticketsData)));
}

/** The pre-PX-537 digest: original phase array order. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function computeLegacyTicketSetDigest(ticketsData) {
  const phases = Array.isArray(ticketsData?.phases) ? ticketsData.phases : [];
  return sha256Lines(digestLinesOf(phases));
}

/** True when the stored digest is either the canonical or the legacy spelling. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function ticketSetDigestMatches(storedDigest, ticketsData) {
  if (typeof storedDigest !== 'string') return false;
  return storedDigest === computeCanonicalTicketSetDigest(ticketsData)
    || storedDigest === computeLegacyTicketSetDigest(ticketsData);
}

/** The document with the canonical phase array and no other field changed. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function orderDocumentPhases(document) {
  return {
    ...document,
    phases: canonicalPhaseOrder(document),
  };
}

/**
 * True when the only difference between the two documents is phase array order.
 * Both sides must normalize to the same canonical document, and the inputs must
 * actually differ so an unchanged document is never reported as a repair.
 */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function isPhaseOrderOnlyTicketsChange(before, after) {
  if (before === null || typeof before !== 'object' || after === null || typeof after !== 'object') {
    return false;
  }
  if (JSON.stringify(before) === JSON.stringify(after)) return false;
  const normalizedBefore = JSON.stringify(orderDocumentPhases(before));
  const normalizedAfter = JSON.stringify(orderDocumentPhases(after));
  return normalizedBefore === normalizedAfter;
}

module.exports = {
  DEFAULT_EXCLUDED_PHASE_IDS,
  canonicalPhaseOrder,
  orderDocumentPhases,
  computeCanonicalTicketSetDigest,
  computeLegacyTicketSetDigest,
  ticketSetDigestMatches,
  isPhaseOrderOnlyTicketsChange,
};
