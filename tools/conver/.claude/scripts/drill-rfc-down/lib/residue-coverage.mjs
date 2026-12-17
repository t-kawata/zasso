/**
 * residue-coverage.mjs — RESIDUE records from README matched to tickets.
 *
 * This module keeps the P2 advisory API and delegates lifecycle classification
 * to residue-lifecycle.mjs so the gate, the read-only audit and conver share one
 * policy.
 */
import {
  EXAMPLES_RESIDUE_MARKER,
  README_RESIDUE_MARKER,
  RESIDUE_FINDING_CODES,
  classifyResidueLifecycle,
  isTerminalTicketStatus,
  parseResidueRecords,
  ticketKeyOfTicket,
  validateResidueResolution,
} from "./residue-lifecycle.mjs";

export { EXAMPLES_RESIDUE_MARKER, README_RESIDUE_MARKER, parseResidueRecords, isTerminalTicketStatus };

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
export const RESIDUE_UNCOVERED = RESIDUE_FINDING_CODES.UNCOVERED;
export const RESIDUE_UNSTRUCTURED = RESIDUE_FINDING_CODES.UNSTRUCTURED;
export const RESIDUE_RESOLUTION_REQUIRED = RESIDUE_FINDING_CODES.RESOLUTION_REQUIRED;
export const RESIDUE_RESOLUTION_INVALID = RESIDUE_FINDING_CODES.RESOLUTION_INVALID;
export const RESIDUE_RETIREMENT_PENDING = RESIDUE_FINDING_CODES.RETIREMENT_PENDING;
export const RESIDUE_RETIREMENT_INVALID = RESIDUE_FINDING_CODES.RETIREMENT_INVALID;
export const RESIDUE_RETIREMENT_STALE = RESIDUE_FINDING_CODES.RETIREMENT_STALE;

export function ticketResidueIds(tickets) {
  const residueToTicketKeys = new Map();
  const phases = tickets && Array.isArray(tickets.phases) ? tickets.phases : [];
  for (const phase of phases) {
    for (const ticket of phase.tickets || []) {
      if (isTerminalTicketStatus(ticket.status)) continue;
      const ids = Array.isArray(ticket.residueIds) ? ticket.residueIds : [];
      if (ids.length === 0) continue;
      const validation = validateResidueResolution(ticket);
      if (!validation.ok && !validation.legacy) continue;
      const key = ticketKeyOfTicket(ticket);
      for (const id of ids) {
        const list = residueToTicketKeys.get(id) || [];
        if (!list.includes(key)) list.push(key);
        residueToTicketKeys.set(id, list);
      }
    }
  }
  return residueToTicketKeys;
}

export function evaluateResidueCoverage(input = {}) {
  const {
    readmeText = "",
    workspaceReadmeText = "",
    tickets = null,
    status = null,
    retirementRecords = [],
    graph = undefined,
    evaluatePredicate = undefined,
  } = input;
  const lifecycle = classifyResidueLifecycle({
    readmeText,
    workspaceReadmeText,
    tickets,
    status,
    retirementRecords,
    graph,
    evaluatePredicate,
  });
  const residual = lifecycle.uncovered.length + lifecycle.unstructured.length;
  return {
    records: lifecycle.records,
    covered: lifecycle.covered,
    uncovered: lifecycle.uncovered,
    unstructured: lifecycle.unstructured,
    lifecycle,
    gate: {
      name: "residue-coverage",
      exitCode: residual > 0 ? 1 : 0,
      status: residual > 0 ? "failed" : "passed",
      detail: `${lifecycle.records.length} residue(s), ${lifecycle.covered.length} covered, ${lifecycle.uncovered.length} uncovered, ${lifecycle.unstructured.length} unstructured`,
    },
    findings: lifecycle.findings,
  };
}
