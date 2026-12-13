// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// Read plan = the smallest useful reading order and a rough token estimate.

import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { findTicket, readTickets, ticketKeyOf } from './ticket-store.mjs';

const BYTES_PER_TOKEN = 4;

/** Build an advisory reading plan for one ticket. */
export function buildReadPlan({ workspaceRoot, ticketKey }) {
  const loaded = readTickets(workspaceRoot);
  const selected = loaded.ok
    ? (ticketKey === null ? null : findTicket(loaded.document, ticketKey))
    : null;
  const candidates = [];
  if (selected !== null) {
    const key = ticketKeyOf(selected.phaseId, selected.ticket.id);
    candidates.push({ file: `specs/${key}.md`, why: 'ticket specification' });
    for (const file of selected.ticket.default_files ?? []) {
      candidates.push({ file, why: 'declared target file' });
    }
  }
  candidates.push({ file: 'RFC.md', why: 'design source' });
  candidates.push({ file: 'Tickets.json', why: 'ticket state' });

  const seen = new Set();
  const files = [];
  for (const candidate of candidates) {
    if (seen.has(candidate.file)) continue;
    seen.add(candidate.file);
    const path = join(workspaceRoot, candidate.file);
    if (!existsSync(path)) continue;
    const bytes = statSync(path).size;
    files.push({ ...candidate, bytes, tokens: Math.ceil(bytes / BYTES_PER_TOKEN) });
  }
  return {
    ticketKey: selected?.key ?? ticketKey,
    files,
    totalTokens: files.reduce((total, file) => total + file.tokens, 0),
    findings: [],
  };
}
