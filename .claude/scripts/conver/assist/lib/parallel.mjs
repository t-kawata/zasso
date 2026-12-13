// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// Parallel plan = independent tickets and shared-file conflicts. Advisory only.

import { advisory } from './finding.mjs';
import { allTickets, readTickets } from './ticket-store.mjs';

/** Build an advisory parallelization plan. */
export function buildParallelPlan({ workspaceRoot }) {
  const loaded = readTickets(workspaceRoot);
  if (!loaded.ok) {
    return {
      independent: [],
      conflicts: [],
      findings: [advisory({
        code: 'PARALLEL_UNAVAILABLE',
        subject: 'Tickets.json',
        why: 'the ticket document is not readable',
        fix: 'repair Tickets.json and rerun assist parallel',
        recheck: 'assist parallel exits 0 with a plan',
      })],
    };
  }

  const entries = allTickets(loaded.document);
  const independent = entries
    .filter((entry) => (entry.ticket.prerequisites ?? []).length === 0)
    .map((entry) => entry.key);
  const conflicts = [];
  for (let left = 0; left < entries.length; left += 1) {
    for (let right = left + 1; right < entries.length; right += 1) {
      const leftFiles = new Set(entries[left].ticket.default_files ?? []);
      const shared = (entries[right].ticket.default_files ?? []).filter((file) => leftFiles.has(file));
      if (shared.length > 0) {
        conflicts.push({ tickets: [entries[left].key, entries[right].key], shared });
      }
    }
  }
  return {
    independent,
    conflicts,
    findings: conflicts.length === 0 ? [] : [advisory({
      code: 'PARALLEL_CONFLICT',
      subject: `${conflicts.length} shared-file pair(s)`,
      why: 'two tickets name the same target file',
      fix: 'serialize the conflicting tickets or split the shared file',
      evidence: conflicts.flatMap((conflict) => conflict.shared),
      recheck: 'assist parallel reports no conflict for the selected batch',
    })],
  };
}
