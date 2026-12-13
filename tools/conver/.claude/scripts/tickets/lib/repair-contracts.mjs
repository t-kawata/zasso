// [::TICKET::] PX-504 changes. Details: `node "20 20 12 61 79 80 81 98 701 33 100 204 250 395 398 399 400git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-504 --for-spec --no-implementation-order`.
// [::TICKET::] PX-503 changes. Details: `node "20 20 12 61 79 80 81 98 701 33 100 204 250 395 398 399 400git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-503 --for-spec --no-implementation-order`.
/**
 * repair-contracts — one definition of the repair contract namespace.
 *
 * A ticket contract may state a repair obligation rather than a graph edge. Closure,
 * merge and the sequences boundary gate must agree on what that namespace is, or the
 * same contract is accepted by one gate and reported as invented by another.
 */

export const REPAIR_CONTRACT_PREFIX = 'repair:';

/** True when the contract's source edge is a repair obligation. */
export function isRepairContract(contract) {
  return typeof contract?.sourceEdge === 'string'
    && contract.sourceEdge.trim().startsWith(REPAIR_CONTRACT_PREFIX);
}
