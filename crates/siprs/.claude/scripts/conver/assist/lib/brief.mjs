// Brief = one concise screen of state, gates, cycle risk, next action, and reading.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { advisory } from './finding.mjs';
import { checkArtifactLinks, inventoryArtifacts } from './artifact-index.mjs';

const STATUS_ACTION = Object.freeze({
  todo: (key) => `/make-ticket ${key}`,
  made: (key) => `/plan-ticket ${key}`,
  planned: (key) => `/start-ticket ${key}`,
  done: (key) => `/review-ticket ${key}`,
  reviewed: () => 'complete',
});

/** Ticket key for a phase-local id. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function ticketKeyOf(phaseId, id) {
  return phaseId === -1 ? `PX-${id}` : `P${phaseId}-${id}`;
}

/** Every ticket in a document with its public key. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function allTickets(document) {
  const rows = [];
  for (const phase of document?.phases ?? []) {
    for (const ticket of phase?.tickets ?? []) {
      rows.push({ key: ticketKeyOf(phase.id, ticket.id), phaseId: phase.id, ticket });
    }
  }
  return rows;
}

/** Read JSON without throwing; the caller turns a failure into a finding. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function readJson(path) {
  try {
    return { ok: true, value: JSON.parse(readFileSync(path, 'utf8')) };
  } catch (error) {
    return { ok: false, error };
  }
}

/** Last recorded pipeline event, or null. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function lastHistory(root) {
  const path = join(root, '.conver-history.jsonl');
  if (!existsSync(path)) return null;
  try {
    const lines = readFileSync(path, 'utf8').trim().split('\n').filter(Boolean);
    return lines.length === 0 ? null : JSON.parse(lines[lines.length - 1]);
  } catch {
    return null;
  }
}

/** Read the cycle report if it exists. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function readCycleReport(root) {
  const path = join(root, 'CYCLE-REPORT.json');
  if (!existsSync(path)) return null;
  const result = readJson(path);
  return result.ok ? result.value : null;
}

/** Build the brief model. Never throws for a malformed workspace. */
export function buildBrief({ workspaceRoot, ticketKey = null }) {
  const inventory = inventoryArtifacts(workspaceRoot);
  const links = checkArtifactLinks(workspaceRoot);
  const findings = [...links.findings];
  const ticketsPath = join(workspaceRoot, 'Tickets.json');
  const ticketsResult = readJson(ticketsPath);

  const base = {
    title: 'conver workspace',
    state: 'Tickets.json not applicable',
    gates: 'not applicable',
    cycle: 'not applicable',
    next: 'not applicable',
    read: 'not applicable',
    risks: 'none',
    findings,
  };

  if (!ticketsResult.ok) {
    findings.push(advisory({
      code: 'UNREADABLE_TICKETS',
      subject: 'Tickets.json',
      why: `the ticket document is not readable JSON: ${ticketsResult.error.message}`,
      fix: 'repair Tickets.json or run the ticket writer that owns it',
      recheck: 'assist brief reports the ticket state',
    }));
    return { ...base, state: 'Tickets.json unreadable', risks: 'unreadable Tickets.json' };
  }

  const document = ticketsResult.value;
  const tickets = allTickets(document);
  const selected = ticketKey === null
    ? tickets[0] ?? null
    : tickets.find((entry) => entry.key === ticketKey) ?? null;
  const reviewed = tickets.filter((entry) => ['done', 'reviewed'].includes(entry.ticket.status)).length;

  if (selected === null) {
    return {
      ...base,
      title: `${document.title ?? 'conver workspace'} / no ticket`,
      state: tickets.length === 0 ? 'no tickets' : `ticket ${ticketKey} not found`,
      gates: `${gatesLine(workspaceRoot, inventory)}`,
      cycle: cycleLine(workspaceRoot),
      next: '/make-ticket',
      read: readLine(workspaceRoot, null),
      risks: tickets.length === 0 ? 'empty ticket document' : 'ticket key not found',
    };
  }

  const status = selected.ticket.status ?? 'todo';
  const action = STATUS_ACTION[status] ?? (() => 'inspect the ticket status');
  const cycle = readCycleReport(workspaceRoot);
  const cycleBlocked = cycle !== null && (Array.isArray(cycle.components)
    ? cycle.components.some((component) => (component.size ?? 0) > 1)
    : cycle.unresolved === true);
  const staleCount = links.stale.length + links.missing.length;

  if (cycleBlocked) {
    findings.push(advisory({
      code: 'CYCLE_REPORT_BLOCKED',
      subject: 'CYCLE-REPORT.json',
      why: 'the report carries a non-trivial component or an unresolved verdict',
      fix: 'resolve the cycle before the next implementation step',
      recheck: 'assist brief reports Cycle: none',
    }));
  }
  for (const stale of links.stale) {
    findings.push(advisory({
      code: 'STALE_ARTIFACT',
      subject: `${stale.from} -> ${stale.to}`,
      why: 'the declared digest does not match the current file',
      fix: stale.fix,
      recheck: 'assist doctor reports zero stale links',
    }));
  }
  for (const missing of links.missing) {
    findings.push(advisory({
      code: 'MISSING_ARTIFACT',
      subject: `${missing.from} -> ${missing.to}`,
      why: 'the declared link target does not exist',
      fix: missing.fix,
      recheck: 'assist doctor reports the target fresh',
    }));
  }

  return {
    title: `${document.title ?? 'conver workspace'} / ${selected.key}`,
    state: `${selected.key} ${status} · ${reviewed}/${tickets.length} done or reviewed`,
    gates: gatesLine(workspaceRoot, inventory),
    cycle: cycleLine(workspaceRoot),
    next: cycleBlocked ? 'resolve cycle (CYCLE-REPORT.json)' : action(selected.key),
    read: readLine(workspaceRoot, selected.ticket),
    risks: staleCount === 0 ? 'none' : `${staleCount} stale or missing artifact link(s)`,
    findings,
  };
}

/** Gate summary from the conventional receipts. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function gatesLine(workspaceRoot, inventory) {
  const smoothPath = join(workspaceRoot, 'SMOOTH-VERDICT.json');
  const orderPath = join(workspaceRoot, 'WORKSPACIFY-IMPLEMENTATION-ORDER.json');
  const smooth = existsSync(smoothPath)
    ? (readJson(smoothPath).value?.verdictPass === true ? 'smooth:pass' : 'smooth:fail')
    : 'smooth:not applicable';
  const order = existsSync(orderPath) ? 'order:present' : 'order:not applicable';
  const history = lastHistory(workspaceRoot);
  const last = history === null ? 'history:not applicable' : `history:${history.command ?? '?'} ${history.status ?? '?'}`;
  const missingCount = inventory.filter((entry) => entry.kind === 'file' && entry.exists === false).length;
  return `${smooth} · ${order} · ${last} · ${missingCount} missing artifact(s)`;
}

/** Cycle summary from the optional report. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function cycleLine(workspaceRoot) {
  const report = readCycleReport(workspaceRoot);
  if (report === null) return 'none';
  if (Array.isArray(report.components)) {
    const blocked = report.components.filter((component) => (component.size ?? 0) > 1).length;
    return blocked === 0 ? 'acyclic' : `${blocked} non-trivial component(s)`;
  }
  return report.verdict ?? 'report present';
}

/** Smallest useful reading list for the selected ticket. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function readLine(workspaceRoot, ticket) {
  const candidates = [];
  if (ticket !== null) {
    const key = ticketKeyOf(ticket.phaseId, ticket.id);
    candidates.push(`specs/${key}.md`);
    for (const file of ticket.default_files ?? []) candidates.push(file);
    if (typeof ticket.referenceSection === 'string') candidates.push('RFC.md');
  }
  candidates.push('RFC.md', 'Tickets.json');
  const unique = [...new Set(candidates)].filter((file) => existsSync(join(workspaceRoot, file)));
  return unique.length === 0 ? 'not applicable' : unique.join(' · ');
}
