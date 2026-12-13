// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// Next action = the first ticket that is not terminal, with its pipeline command.

import { allTickets, readTickets } from './ticket-store.mjs';

const ACTION_BY_STATUS = Object.freeze({
  todo: (key) => `/make-ticket ${key}`,
  made: (key) => `/plan-ticket ${key}`,
  planned: (key) => `/start-ticket ${key}`,
  done: (key) => `/review-ticket ${key}`,
});

/** Build 1 to 3 next actions. */
export function buildNextActions({ workspaceRoot }) {
  const loaded = readTickets(workspaceRoot);
  if (!loaded.ok) {
    return { actions: [{ command: 'repair Tickets.json', why: 'the ticket document is not readable' }], findings: [] };
  }
  const pending = allTickets(loaded.document)
    .filter((entry) => ACTION_BY_STATUS[entry.ticket.status ?? 'todo'] !== undefined)
    .slice(0, 3)
    .map((entry) => ({
      command: ACTION_BY_STATUS[entry.ticket.status ?? 'todo'](entry.key),
      why: `${entry.key} is ${entry.ticket.status ?? 'todo'}`,
    }));
  return {
    actions: pending.length === 0
      ? [{ command: 'complete', why: 'no ticket is waiting for a pipeline command' }]
      : pending,
    findings: [],
  };
}
