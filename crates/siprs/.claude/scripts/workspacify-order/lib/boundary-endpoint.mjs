// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
/**
 * boundary-endpoint — the one package-endpoint proof shared by conver and display.
 *
 * The endpoint predicate decides whether the boundary work for a terminal ticket
 * set is complete. conver's scheduler and the display completion token must answer
 * from the same predicate; a second copy would let the diamond claim readiness that
 * conver does not accept.
 */
import { ticketSetDigestMatches } from './ticket-set-digest.mjs';

export const BOUNDARY_STATE_VERSION = 1;
export const BOUNDARY_STATUS_IN_PROGRESS = 'IN_PROGRESS';
export const BOUNDARY_STATUS_COMPLETE = 'COMPLETE';
export const BOUNDARY_STATUS_SKIPPED = 'SKIPPED';
export const BOUNDARY_COMPLETION_BOUNDARY = 'boundary';
export const BOUNDARY_COMPLETION_LEGACY = 'legacy';

const ROUND_STATUS_PATTERN = /^R[1-9]\d*$/;

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function isTerminalStatus(status) {
  return status === 'reviewed' || ROUND_STATUS_PATTERN.test(status);
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function isPlainRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function totalTickets(ticketsData) {
  return (ticketsData?.phases ?? []).reduce(
    (count, phase) => count + (phase.tickets?.length ?? 0),
    0,
  );
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function parseFinishedAt(record) {
  if (record?.finishedAt === null || record?.finishedAt === undefined) return null;
  const parsed = Date.parse(record.finishedAt);
  return Number.isNaN(parsed) ? null : parsed;
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function boundaryFinishedAfterLastReview(state) {
  if (state.lastReviewedAt === null) return true;
  const lastReviewed = Date.parse(state.lastReviewedAt);
  if (Number.isNaN(lastReviewed)) return false;
  const consolidateFinished = parseFinishedAt(state.consolidate);
  if (consolidateFinished === null || consolidateFinished < lastReviewed) return false;
  if (state.find?.status === BOUNDARY_STATUS_SKIPPED) return true;
  const findFinished = parseFinishedAt(state.find);
  return findFinished !== null && findFinished >= lastReviewed;
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function describeEndpoint(condition, detail) {
  return { condition, detail };
}

/** True when every ticket is terminal. A non-terminal forNextRound ticket still blocks. */
export function isTicketSetTerminal(ticketsData) {
  return (ticketsData?.phases ?? []).every((phase) =>
    (phase.tickets ?? []).every((ticket) => isTerminalStatus(ticket.status)));
}

/** The first condition that keeps a package from its endpoint, in predicate order. */
export function explainEndpoint(ticketsData, state) {
  if (state === null) return describeEndpoint('BOUNDARY_MISSING', 'no boundary record');
  if (state.version !== BOUNDARY_STATE_VERSION) {
    return describeEndpoint('BOUNDARY_MISSING', `boundary record version ${state.version}`);
  }
  if (!isTicketSetTerminal(ticketsData)) {
    return describeEndpoint('TERMINAL_MISSING', 'a ticket is not terminal');
  }
  if (state.reviewedSinceResolve !== 0) {
    return describeEndpoint(
      'REVIEWED_SINCE_RESOLVE',
      `${state.reviewedSinceResolve} reviewed ticket(s) waiting for resolve`,
    );
  }
  if (state.ticketSetDigest === null) {
    return describeEndpoint('BOUNDARY_MISSING', 'no ticket-set digest in the record');
  }
  if (!ticketSetDigestMatches(state.ticketSetDigest, ticketsData)) {
    return describeEndpoint('DIGEST_MISMATCH', 'the ticket set changed after the boundary');
  }
  if (totalTickets(ticketsData) > 0 && state.lastReviewedAt === null) {
    return describeEndpoint('STALE_REVIEW', 'the record carries no review time');
  }
  if (
    state.completionSource === BOUNDARY_COMPLETION_LEGACY
    && state.consolidate === null
    && state.find === null
  ) {
    return typeof state.adoptedAt === 'string'
      ? describeEndpoint('READY', 'legacy completion adopted')
      : describeEndpoint('LEGACY_NOT_ADOPTED', 'legacy completion was not adopted');
  }
  if (state.consolidate?.status !== BOUNDARY_STATUS_COMPLETE) {
    return state.consolidate?.status === BOUNDARY_STATUS_IN_PROGRESS
      ? describeEndpoint('BOUNDARY_IN_PROGRESS', 'consolidate is in progress')
      : describeEndpoint('BOUNDARY_MISSING', 'consolidate did not complete');
  }
  if (state.find === null) return describeEndpoint('BOUNDARY_MISSING', 'find did not run');
  if (
    state.find.status !== BOUNDARY_STATUS_COMPLETE
    && state.find.status !== BOUNDARY_STATUS_SKIPPED
  ) {
    return state.find.status === BOUNDARY_STATUS_IN_PROGRESS
      ? describeEndpoint('BOUNDARY_IN_PROGRESS', 'find is in progress')
      : describeEndpoint('BOUNDARY_MISSING', 'find did not complete');
  }
  if (!boundaryFinishedAfterLastReview(state)) {
    return describeEndpoint('STALE_REVIEW', 'the boundary finished before the last review');
  }
  return describeEndpoint('READY', 'the record proves the boundary for this ticket set');
}

/** True only when the record proves the current ticket set completed its boundary. */
export function isPackageEndpoint(ticketsData, state) {
  return explainEndpoint(ticketsData, state).condition === 'READY';
}

/** True when a value is a plain JSON record. */
export function isRecord(value) {
  return isPlainRecord(value);
}
