// analyzers/work.ts — execution, order, ticket and status grains.
//
// These analyzers answer "what is the state of the work" without changing it.
// They reuse the runtime's own predicates so the adviser and conver cannot
// disagree about what pending, terminal or endpoint means.
import { isPackageEndpoint } from "../../boundary-state.js";
import { deriveNextAction } from "../../next-action.js";
import type { NextAction } from "../../next-action.js";
import { isTerminalStatus, ticketKeyOf } from "../../ticket-status.js";
import type { Finding, AnalyzerContext, IndexedPackage, Scope } from "../types.js";

/** Evidence pointer for a package's durable files. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function evidenceForPackage(pkg: IndexedPackage, pointer: string): { source: string; pointer: string } {
  return { source: pkg.directory, pointer };
}

/** The packages a scope selects; an unknown package is an empty selection. */
export function selectPackagesForScope(index: { packages: IndexedPackage[] }, scope: Scope): IndexedPackage[] {
  if (scope.kind === "workspace") return index.packages;
  if (scope.kind === "package") {
    const exact = index.packages.filter(
      (pkg) => pkg.id === scope.packageId || pkg.name === scope.packageId,
    );
    if (exact.length > 0) return exact;
    return index.packages.filter((pkg) => pkg.name.includes(scope.packageId));
  }
  if (scope.kind === "file") {
    return index.packages.filter((pkg) => scope.path.startsWith(pkg.directory));
  }
  return index.packages;
}

/** One finding with the common shape. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function createFinding(
  id: string,
  angle: Finding["angle"],
  severity: Finding["severity"],
  statement: string,
  evidence: Finding["evidence"],
  obligations: string[] = [],
): Finding {
  return { id, angle, severity, statement, evidence, obligations };
}

/** A readable name for the derived action. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function describeAction(action: NextAction): string {
  if (action.kind === "command") return `${action.command} ${action.ticketKey}`;
  if (action.kind === "resolve") return `/resolve-ticket ${action.ticketKey}`;
  if (action.kind === "consolidate") return "/consolidate-stubs";
  if (action.kind === "find") return "/find-omissions";
  return "complete";
}

/** Derive the next action each selected package would take. */
export function analyzeNextAction(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  for (const pkg of selectPackagesForScope(context.index, context.request.scope)) {
    if (pkg.tickets === null) {
      findings.push(
        createFinding(
          `next-action-${pkg.id}`,
          "next-action",
          "warn",
          `${pkg.name}: Tickets.json is missing, so no action can be derived`,
          [evidenceForPackage(pkg, "Tickets.json")],
          ["Run /split-to-tickets for this package before make"],
        ),
      );
      continue;
    }
    const progress = {
      reviewedSinceResolve: pkg.boundary?.reviewedSinceResolve ?? 0,
      resolveEvery: 3,
      consolidateDone: pkg.boundary?.consolidate?.status === "COMPLETE",
      findDone:
        pkg.boundary?.find?.status === "COMPLETE" || pkg.boundary?.find?.status === "SKIPPED",
      findRounds: 0,
      maxFindRounds: 5,
      noFind: false,
    };
    try {
      const action = deriveNextAction(pkg.tickets, progress);
      findings.push(
        createFinding(
          `next-action-${pkg.id}`,
          "next-action",
          "info",
          `${pkg.name}: next action is ${describeAction(action)}`,
          [
            evidenceForPackage(pkg, "Tickets.json"),
            evidenceForPackage(pkg, ".conver-boundary.json"),
          ],
        ),
      );
    } catch (error) {
      findings.push(
        createFinding(
          `next-action-${pkg.id}`,
          "next-action",
          "violation",
          `${pkg.name}: cannot derive the next action: ${error instanceof Error ? error.message : String(error)}`,
          [evidenceForPackage(pkg, "Tickets.json")],
        ),
      );
    }
  }
  return findings;
}

/** Report implementation order and whether a selection would skip pending work. */
export function analyzeOrder(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  const order = context.index.packages.map((pkg) => pkg.id);
  findings.push(
    createFinding(
      "order-summary",
      "order",
      "info",
      `implementation order: ${order.join(" -> ")}`,
      [{ source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" }],
    ),
  );
  for (const [position, pkg] of context.index.packages.entries()) {
    findings.push(
      createFinding(
        `order-${pkg.id}`,
        "order",
        pkg.pending > 0 ? "info" : "info",
        `${pkg.name}: position ${position + 1}/${context.index.packages.length}, pending ${pkg.pending}`,
        [evidenceForPackage(pkg, "Tickets.json")],
      ),
    );
  }
  if (context.request.scope.kind === "package") {
    for (const pkg of selectPackagesForScope(context.index, context.request.scope)) {
      const selectedIndex = context.index.packages.findIndex((candidate) => candidate.id === pkg.id);
      const earlierPending = context.index.packages
        .slice(0, Math.max(0, selectedIndex))
        .filter((candidate) => candidate.pending > 0)
        .map((candidate) => candidate.name);
      if (earlierPending.length > 0) {
        findings.push(
          createFinding(
            `order-skip-${pkg.id}`,
            "order",
            "violation",
            `${pkg.name}: selecting this package would skip pending package(s): ${earlierPending.join(", ")}`,
            [{ source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" }],
            [`Complete ${earlierPending.join(", ")} before selecting ${pkg.name}`],
          ),
        );
      }
    }
  }
  return findings;
}

/** Report pending and terminal tickets per selected package. */
export function analyzeTicket(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  const question = context.question.toUpperCase();
  for (const pkg of selectPackagesForScope(context.index, context.request.scope)) {
    if (pkg.tickets === null) continue;
    const pendingKeys: string[] = [];
    for (const phase of pkg.tickets.phases) {
      for (const ticket of phase.tickets) {
        if (!isTerminalStatus(ticket.status)) pendingKeys.push(ticketKeyOf(phase.id, ticket.id));
      }
    }
    const focused = question.match(/P(?:X|\d+)-\d+/);
    if (focused !== null) {
      const key = focused[0];
      const ticket = pkg.tickets.phases
        .flatMap((phase) => phase.tickets.map((entry) => ({ phase, ticket: entry })))
        .find((entry) => ticketKeyOf(entry.phase.id, entry.ticket.id) === key);
      if (ticket !== undefined) {
        findings.push(
          createFinding(
            `ticket-${pkg.id}-${key}`,
            "ticket",
            "info",
            `${pkg.name}: ${key} status is ${ticket.ticket.status}`,
            [evidenceForPackage(pkg, `Tickets.json#${key}`)],
          ),
        );
      }
      continue;
    }
    findings.push(
      createFinding(
        `ticket-${pkg.id}`,
        "ticket",
        "info",
        `${pkg.name}: ${pkg.reviewed}/${pkg.total} terminal, pending ${pendingKeys.length}${
          pendingKeys.length > 0 ? ` (${pendingKeys.join(", ")})` : ""
        }`,
        [evidenceForPackage(pkg, "Tickets.json")],
      ),
    );
  }
  return findings;
}

/** Report endpoint and boundary status, plus session activity. */
export function analyzeStatus(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  for (const pkg of selectPackagesForScope(context.index, context.request.scope)) {
    const endpoint =
      pkg.tickets !== null && isPackageEndpoint(pkg.tickets, pkg.boundary);
    const consolidate = pkg.boundary?.consolidate?.status ?? "none";
    const find = pkg.boundary?.find?.status ?? "none";
    findings.push(
      createFinding(
        `status-${pkg.id}`,
        "status",
        endpoint ? "info" : "warn",
        `${pkg.name}: endpoint=${endpoint}, reviewed=${pkg.reviewed}/${pkg.total}, pending=${pkg.pending}, consolidate=${consolidate}, find=${find}`,
        [
          evidenceForPackage(pkg, "Tickets.json"),
          evidenceForPackage(pkg, ".conver-boundary.json"),
        ],
      ),
    );
  }
  findings.push(
    createFinding(
      "status-sessions",
      "status",
      "info",
      `sessions: ${context.index.sessions.length} record(s)${
        context.index.sessions.some((session) => session.status === "in_progress")
          ? " (one is in_progress)"
          : ""
      }`,
      [{ source: ".conver/sessions", pointer: "*.json" }],
    ),
  );
  return findings;
}
