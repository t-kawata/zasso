// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// Read Tickets.json without throwing. Every assist module uses the same key rule.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Public ticket key for a phase-local id. */
export function ticketKeyOf(phaseId, id) {
  return phaseId === -1 ? `PX-${id}` : `P${phaseId}-${id}`;
}

/** Every ticket with its public key. */
export function allTickets(document) {
  const rows = [];
  for (const phase of document?.phases ?? []) {
    for (const ticket of phase?.tickets ?? []) {
      rows.push({ key: ticketKeyOf(phase.id, ticket.id), phaseId: phase.id, ticket });
    }
  }
  return rows;
}

/** Read the ticket document; a failure is returned, never thrown. */
export function readTickets(workspaceRoot) {
  try {
    return { ok: true, document: JSON.parse(readFileSync(join(workspaceRoot, 'Tickets.json'), 'utf8')) };
  } catch (error) {
    return { ok: false, error };
  }
}

/** Find one ticket by public key. */
export function findTicket(document, ticketKey) {
  return allTickets(document).find((entry) => entry.key === ticketKey) ?? null;
}
