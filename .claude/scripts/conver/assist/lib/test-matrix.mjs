// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// Test matrix = a checklist derived from the ticket's own obligations.
// It never generates test code; the AI writes the tests.

/** Build one row per contract, acceptance criterion, and invariant. */
export function buildTestMatrix({ ticket = null } = {}) {
  if (ticket === null) return { rows: [], findings: [] };
  const rows = [];
  for (const contract of ticket.contracts ?? []) {
    rows.push(`${contract.id}: ${contract.precondition} -> ${contract.postcondition} / ${contract.invariant}`);
  }
  for (const criterion of ticket.acceptanceCriteria ?? []) rows.push(`acceptance: ${criterion}`);
  const invariants = typeof ticket.invariants === 'string'
    ? ticket.invariants.split('\n').map((line) => line.trim()).filter(Boolean)
    : [];
  for (const invariant of invariants) rows.push(`invariant: ${invariant}`);
  return { rows, findings: [] };
}
