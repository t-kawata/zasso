// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// Impact is an advisory approximation from declared target files, not a proof.

import { advisory } from './finding.mjs';
import { allTickets, findTicket, readTickets } from './ticket-store.mjs';

/** Build an advisory impact estimate for one ticket. */
export function buildImpact({ workspaceRoot, ticketKey }) {
  const loaded = readTickets(workspaceRoot);
  if (!loaded.ok) {
    return {
      ticketKey,
      changedFiles: [],
      affectedTickets: [],
      affectedPackages: [],
      recommendedTests: [],
      findings: [advisory({
        code: 'IMPACT_UNAVAILABLE',
        subject: ticketKey,
        why: 'Tickets.json is not readable',
        fix: 'repair Tickets.json and rerun assist impact',
        recheck: 'assist impact exits 0 with a ticket estimate',
      })],
    };
  }

  const entries = allTickets(loaded.document);
  const selected = ticketKey === null ? entries[0] ?? null : findTicket(loaded.document, ticketKey);
  if (selected === null) {
    return {
      ticketKey,
      changedFiles: [],
      affectedTickets: [],
      affectedPackages: [],
      recommendedTests: [],
      findings: [advisory({
        code: 'IMPACT_TICKET_NOT_FOUND',
        subject: ticketKey,
        why: 'the ticket key is absent from Tickets.json',
        fix: 'pass an existing ticket key',
        recheck: 'assist impact names the ticket',
      })],
    };
  }

  const changedFiles = [...new Set(selected.ticket.default_files ?? [])];
  const changed = new Set(changedFiles);
  const affected = entries.filter((entry) => (
    entry.key === selected.key
    || (entry.ticket.default_files ?? []).some((file) => changed.has(file))
  ));
  const affectedPackages = [...new Set(affected.map((entry) => entry.ticket.packageId ?? `phase:${entry.phaseId}`))];
  const recommendedTests = affected.map((entry) => `tests covering ${entry.key}`);

  return {
    ticketKey: selected.key,
    changedFiles,
    affectedTickets: affected.map((entry) => entry.key),
    affectedPackages,
    recommendedTests,
    findings: [advisory({
      code: 'IMPACT_ESTIMATE',
      subject: selected.key,
      why: 'the estimate uses declared target files and shared-file overlap, not a runtime call graph',
      fix: 'confirm with the actual diff and run the recommended tests',
      evidence: changedFiles,
      recheck: 'the recommended test set passes',
    })],
  };
}
