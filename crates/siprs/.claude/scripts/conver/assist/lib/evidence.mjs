// Evidence = why each selected source belongs to the ticket. Every item names a
// file, a positive line, and the reason it was included.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Ticket key for a phase-local id. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function ticketKeyOf(phaseId, id) {
  return phaseId === -1 ? `PX-${id}` : `P${phaseId}-${id}`;
}

/** Find one ticket by public key. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function findTicket(document, ticketKey) {
  for (const phase of document?.phases ?? []) {
    for (const ticket of phase?.tickets ?? []) {
      if (ticketKeyOf(phase.id, ticket.id) === ticketKey) return { ticket, phaseId: phase.id };
    }
  }
  return null;
}

/** Read JSON without throwing. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

/** Build evidence items for a ticket. */
export function buildEvidence({ workspaceRoot, ticketKey }) {
  const document = readJson(join(workspaceRoot, 'Tickets.json'));
  const found = document === null ? null : findTicket(document, ticketKey);
  if (found === null) return [];

  const { ticket, phaseId } = found;
  const key = ticketKeyOf(phaseId, ticket.id);
  const graph = readJson(join(workspaceRoot, 'RFC-GRAPH.json'));
  const nodes = new Map((graph?.nodes ?? []).map((node) => [String(node.id), node]));
  const edges = Array.isArray(graph?.edges) ? graph.edges : [];
  const items = [];

  for (const nodeId of ticket.nodeIds ?? []) {
    const node = nodes.get(String(nodeId));
    if (node === undefined) continue;
    const file = typeof node.file === 'string' && node.file.length > 0 ? node.file : 'RFC-GRAPH.json';
    const line = Number.isFinite(Number(node.line)) && Number(node.line) > 0 ? Number(node.line) : 1;
    items.push({
      file,
      line,
      why: `ticket ${key} node ${nodeId}: ${node.title ?? 'mapped graph node'}`,
    });
    for (const edge of edges) {
      if (String(edge.from) !== String(nodeId) && String(edge.to) !== String(nodeId)) continue;
      items.push({
        file: 'RFC-GRAPH.json',
        line: 1,
        why: `edge ${edge.from} -> ${edge.to} touches ticket node ${nodeId}`,
      });
    }
  }

  if (items.length === 0) {
    for (const file of ticket.default_files ?? []) {
      items.push({ file, line: 1, why: `ticket ${key} declares this target file` });
    }
  }
  if (items.length === 0 && typeof ticket.referenceSection === 'string') {
    items.push({ file: 'RFC.md', line: 1, why: `ticket ${key} references ${ticket.referenceSection}` });
  }
  if (items.length === 0) {
    items.push({ file: 'Tickets.json', line: 1, why: `ticket ${key} record` });
  }
  return items;
}
