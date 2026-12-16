// analyzers/work.ts — execution, order, ticket and status grains.
//
// These analyzers answer "what is the state of the work" without changing it.
// They reuse the runtime's own predicates so the adviser and conver cannot
// disagree about what pending, terminal or endpoint means. Every list that can
// grow with the workspace is scoped or capped: a package question must not print
// every package in the workspace.
import { isPackageEndpoint } from "../../boundary-state.js";
import { deriveNextAction } from "../../next-action.js";
import type { NextAction } from "../../next-action.js";
import { isKnownTicketStatus, isTerminalStatus, ticketKeyOf } from "../../ticket-status.js";
import { formulaDisplayTarget } from "../formula.js";
import { formatScope, selectPackages } from "../scope-closure.js";
import type { Finding, AnalyzerContext, IndexedPackage, Scope } from "../types.js";

const DEFAULT_RESOLVE_EVERY = 3;
const MAX_LISTED_TICKETS = 20;

/** Evidence for a package's durable file, with an optional #pointer fragment. */
// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
function evidenceForPackage(pkg: IndexedPackage, reference: string): { source: string; pointer: string } {
  const hash = reference.indexOf("#");
  const asset = hash === -1 ? reference : reference.slice(0, hash);
  const pointer = hash === -1 ? "/" : reference.slice(hash + 1);
  const directory = pkg.path.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
  const source = directory === "" || directory === "." ? asset : `${directory}/${asset}`;
  return { source, pointer };
}

/** The packages a scope selects; an unknown package is an empty selection. */
export function selectPackagesForScope(
  index: { readonly root: string; readonly packages: IndexedPackage[] },
  scope: Scope,
): IndexedPackage[] {
  return selectPackages(index, scope);
}

/** One finding with the common shape. */
// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js` --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
function createFinding(
  id: string,
  angle: Finding["angle"],
  severity: Finding["severity"],
  statement: string,
  detail: { readonly evidence: Finding["evidence"]; readonly obligations?: readonly string[] },
): Finding {
  return {
    id,
    angle,
    severity,
    statement,
    evidence: detail.evidence,
    obligations: [...(detail.obligations ?? [])],
  };
}

/** A readable name for the derived action. */
// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
function describeAction(action: NextAction): string {
  if (action.kind === "command") return `${action.command} ${action.ticketKey}`;
  if (action.kind === "resolve") return `/resolve-ticket ${action.ticketKey}`;
  if (action.kind === "consolidate") return "/consolidate-stubs";
  if (action.kind === "find") return "/find-omissions";
  return "complete";
}

/** Pending ticket keys in phase then ticket order. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function pendingTicketKeys(pkg: IndexedPackage): string[] {
  if (pkg.tickets === null) return [];
  const keys: string[] = [];
  for (const phase of pkg.tickets.phases) {
    for (const ticket of phase.tickets) {
      if (!isTerminalStatus(ticket.status)) keys.push(ticketKeyOf(phase.id, ticket.id));
    }
  }
  return keys;
}

/** The specific reason a package is not an endpoint, or "" when it is one. */
export function endpointReason(pkg: IndexedPackage): string {
  if (pkg.tickets === null) return "Tickets.json is missing";
  if (pkg.pending > 0) {
    const keys = pendingTicketKeys(pkg);
    return `${pkg.pending} pending ticket(s): ${keys.slice(0, MAX_LISTED_TICKETS).join(", ")}${
      keys.length > MAX_LISTED_TICKETS ? ", …" : ""
    }`;
  }
  if (pkg.boundary === null) return "no boundary record";
  if (pkg.boundary.reviewedSinceResolve > 0) {
    return `pending resolve (reviewedSinceResolve=${pkg.boundary.reviewedSinceResolve})`;
  }
  if (pkg.boundary.consolidate?.status !== "COMPLETE") {
    return `consolidate=${pkg.boundary.consolidate?.status ?? "not run"}`;
  }
  if (pkg.boundary.find === null) return "find not run";
  if (pkg.boundary.find.status !== "COMPLETE" && pkg.boundary.find.status !== "SKIPPED") {
    return `find=${pkg.boundary.find.status}`;
  }
  if (pkg.boundary.ticketSetDigest === null) return "ticket-set digest is not recorded";
  return "boundary digest does not match the current ticket set";
}

/** The progress a package carries in its durable record. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function progressOf(pkg: IndexedPackage, resolveEvery: number) {
  return {
    reviewedSinceResolve: pkg.boundary?.reviewedSinceResolve ?? 0,
    resolveEvery,
    consolidateDone: pkg.boundary?.consolidate?.status === "COMPLETE",
    findDone:
      pkg.boundary?.find?.status === "COMPLETE" || pkg.boundary?.find?.status === "SKIPPED",
    findRounds: 0,
    maxFindRounds: 5,
    noFind: false,
  };
}

/** Derive the next action each selected package would take. */
export function analyzeNextAction(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  for (const pkg of selectPackages(context.index, context.request.scope)) {
    if (pkg.tickets === null) {
      findings.push(
        createFinding(
          `next-action-${pkg.id}`,
          "next-action",
          "warn",
          `${pkg.name}: Tickets.json is missing, so no action can be derived`,
          { evidence: [evidenceForPackage(pkg, "Tickets.json")], obligations: ["Run /split-to-tickets for this package before make"] },
        ),
      );
      continue;
    }
    try {
      const action = deriveNextAction(pkg.tickets, progressOf(pkg, DEFAULT_RESOLVE_EVERY));
      const reviewedSinceResolve = pkg.boundary?.reviewedSinceResolve ?? 0;
      let statement = `${pkg.name}: next action is ${describeAction(action)}`;
      const obligations: string[] = [];
      if (pkg.pending > 0 && reviewedSinceResolve > 0 && reviewedSinceResolve < DEFAULT_RESOLVE_EVERY) {
        const alternative = deriveNextAction(pkg.tickets, progressOf(pkg, reviewedSinceResolve));
        if (describeAction(alternative) !== describeAction(action)) {
          statement += ` (resolve-every=${DEFAULT_RESOLVE_EVERY} assumed; with ${reviewedSinceResolve} it is ${describeAction(alternative)})`;
          obligations.push(
            "Confirm the watcher resolve cadence; the durable record does not store --resolve-every",
          );
        }
      }
      findings.push(
        createFinding(
          `next-action-${pkg.id}`,
          "next-action",
          "info",
          statement,
          { evidence: [
            evidenceForPackage(pkg, "Tickets.json"),
            evidenceForPackage(pkg, ".conver-boundary.json"),
          ], obligations: obligations },
        ),
      );
    } catch (error) {
      findings.push(
        createFinding(
          `next-action-${pkg.id}`,
          "next-action",
          "violation",
          `${pkg.name}: cannot derive the next action: ${error instanceof Error ? error.message : String(error)}`,
          { evidence: [evidenceForPackage(pkg, "Tickets.json")] },
        ),
      );
    }
  }
  return findings;
}

/** Report implementation order and whether a selection would skip unfinished work. */
export function analyzeOrder(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  const explicitOrder = context.request.angles.includes("order");
  if (!explicitOrder && context.request.scope.kind === "package") {
    const selected = selectPackages(context.index, context.request.scope);
    for (const pkg of selected) {
      const position = context.index.packages.findIndex((candidate) => candidate.id === pkg.id);
      const earlierUnfinished = context.index.packages
        .slice(0, Math.max(0, position))
        .filter((candidate) => {
          if (candidate.tickets === null) return true;
          return candidate.pending > 0 || !isPackageEndpoint(candidate.tickets, candidate.boundary);
        });
      if (earlierUnfinished.length > 0) {
        const reasons = earlierUnfinished.map(
          (candidate) => `${candidate.name} (${endpointReason(candidate)})`,
        );
        findings.push(
          createFinding(
            `order-skip-${pkg.id}`,
            "order",
            "violation",
            `${pkg.name}: selecting this package would skip unfinished package(s): ${reasons.join(", ")}`,
            { evidence: [{ source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" }], obligations: [`Complete ${earlierUnfinished.map((candidate) => candidate.name).join(", ")} before selecting ${pkg.name}`] },
          ),
        );
      }
    }
    return findings;
  }
  const order = context.index.packages.map((pkg) => pkg.name);
  const shown = order.length <= 30 ? order : [...order.slice(0, 30), `… ${order.length - 30} more`];
  findings.push(
    createFinding(
      "order-summary",
      "order",
      "info",
      `implementation order (${order.length}): ${shown.join(" -> ")}`,
      { evidence: [{ source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" }] },
    ),
  );
  const selected = selectPackages(context.index, context.request.scope);
  for (const pkg of selected) {
    const position = context.index.packages.findIndex((candidate) => candidate.id === pkg.id);
    const endpoint = pkg.tickets !== null && isPackageEndpoint(pkg.tickets, pkg.boundary);
    findings.push(
      createFinding(
        `order-${pkg.id}`,
        "order",
        "info",
        `${pkg.name}: position ${position + 1}/${context.index.packages.length}, pending ${pkg.pending}, endpoint=${endpoint}${
          endpoint ? "" : ` — ${endpointReason(pkg)}`
        }`,
        { evidence: [evidenceForPackage(pkg, "Tickets.json"), evidenceForPackage(pkg, ".conver-boundary.json")] },
      ),
    );
    const earlierUnfinished = context.index.packages
      .slice(0, Math.max(0, position))
      .filter((candidate) => {
        if (candidate.tickets === null) return true;
        return candidate.pending > 0 || !isPackageEndpoint(candidate.tickets, candidate.boundary);
      });
    if (earlierUnfinished.length > 0) {
      const reasons = earlierUnfinished.map(
        (candidate) => `${candidate.name} (${endpointReason(candidate)})`,
      );
      findings.push(
        createFinding(
          `order-skip-${pkg.id}`,
          "order",
          "violation",
          `${pkg.name}: selecting this package would skip unfinished package(s): ${reasons.join(", ")}`,
          { evidence: [{ source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" }], obligations: [`Complete ${earlierUnfinished.map((candidate) => candidate.name).join(", ")} before selecting ${pkg.name}`] },
        ),
      );
    }
  }
  return findings;
}

/** Every contract a ticket carries, with covered/uncovered ids. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function contractSummary(pkg: IndexedPackage, ticketKey: string): {
  readonly total: number;
  readonly covered: number;
  readonly uncovered: string[];
} {
  const contracts = pkg.tickets === null
    ? []
    : pkg.tickets.phases.flatMap((phase) =>
        phase.tickets
          .filter((ticket) => ticketKeyOf(phase.id, ticket.id) === ticketKey)
          .flatMap((ticket) => ticket.contracts ?? []),
      );
  const uncovered = contracts
    .filter((contract) => !isContractCovered(pkg, ticketKey, contract.id))
    .map((contract) => contract.id);
  return { total: contracts.length, covered: contracts.length - uncovered.length, uncovered };
}

/** True when the contract id appears in the ticket's declared test plan. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function isContractCovered(pkg: IndexedPackage, ticketKey: string, contractId: string): boolean {
  if (pkg.tickets === null) return false;
  for (const phase of pkg.tickets.phases) {
    for (const ticket of phase.tickets) {
      if (ticketKeyOf(phase.id, ticket.id) !== ticketKey) continue;
      const testUnit = Array.isArray(ticket.testUnit) ? ticket.testUnit : [];
      const testIntegration = Array.isArray(ticket.testIntegration) ? ticket.testIntegration : [];
      return [...testUnit, ...testIntegration].join("\n").includes(contractId);
    }
  }
  return false;
}

/** The focused ticket key in a question, or null. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function focusedTicketKey(question: string): string | null {
  const match = question.match(/P(?:X|\d+)-\d+/);
  return match === null ? null : match[0];
}

/** Report pending and terminal tickets per selected package. */
export function analyzeTicket(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  const selected = selectPackages(context.index, context.request.scope);
  const focused = focusedTicketKey(context.question);
  if (focused !== null) {
    let found = false;
    for (const pkg of selected) {
      if (pkg.tickets === null) continue;
      for (const phase of pkg.tickets.phases) {
        for (const ticket of phase.tickets) {
          if (ticketKeyOf(phase.id, ticket.id) !== focused) continue;
          found = true;
          const contracts = contractSummary(pkg, focused);
          const testUnit = Array.isArray(ticket.testUnit) ? ticket.testUnit.length : 0;
          const testIntegration = Array.isArray(ticket.testIntegration) ? ticket.testIntegration.length : 0;
          const acceptance = Array.isArray(ticket.acceptanceCriteria) ? ticket.acceptanceCriteria.length : 0;
          const obligations: string[] = [];
          if (!isTerminalStatus(ticket.status)) {
            obligations.push(`Advance ${focused} from status ${ticket.status}`);
          }
          if (contracts.uncovered.length > 0) {
            obligations.push(
              `Add test coverage for ${focused}/${contracts.uncovered.slice(0, MAX_LISTED_TICKETS).join(", ")}`,
            );
          }
          findings.push(
            createFinding(
              `ticket-${pkg.id}-${focused}`,
              "ticket",
              isKnownTicketStatus(ticket.status) ? "info" : "warn",
              `${pkg.name}: ${focused} position ${context.index.packages.findIndex((candidate) => candidate.id === pkg.id) + 1}/${context.index.packages.length} status=${ticket.status} title="${ticket.title ?? ""}" ` +
                `contracts=${contracts.covered}/${contracts.total} covered, ` +
                `tests=${testUnit} unit/${testIntegration} integration, acceptance=${acceptance}`,
              { evidence: [evidenceForPackage(pkg, `Tickets.json#${focused}`)], obligations: obligations },
            ),
          );
          const units = context.index.boundaryUnits.filter(
            (unit) => unit.packageId === pkg.id && unit.ticketKey === focused,
          );
          for (const unit of units) {
            findings.push(
              createFinding(
                `ticket-${pkg.id}-${focused}-${unit.unitId}`,
                "ticket",
                "info",
                `${pkg.name}: ${unit.unitId} ${unit.direction ?? ""} ${unit.subject ?? ""} ` +
                  `counterpart=${unit.counterpart ?? "-"} paths=${unit.paths.join(",")}`,
                { evidence: [evidenceForPackage(pkg, `Tickets.json#${focused}.distribution.${unit.unitId}`)], obligations: unit.counterpart === undefined
                  ? []
                  : [`Deliver ${unit.subject ?? unit.unitId} to ${unit.counterpart}`] },
              ),
            );
          }
          const formulas = context.index.formulas.filter(
            (formula) => formula.packageId === pkg.id && formula.ticketKey === focused,
          );
          for (const formula of formulas) {
            findings.push(
              createFinding(
                `ticket-${pkg.id}-${focused}-${formula.id}`,
                "ticket",
                "info",
                `${pkg.name}: formula ${formula.id} (${formula.designClass}) -> ` +
                  `${formulaDisplayTarget(formula)}`,
                { evidence: [evidenceForPackage(pkg, `Tickets.json#${focused}.formulaObligations.${formula.id}`)], obligations: [`Realize ${formula.id} at ${formulaDisplayTarget(formula)}`] },
              ),
            );
          }
        }
      }
    }
    if (!found) {
      findings.push(
        createFinding(
          `ticket-${focused}-missing`,
          "ticket",
          "warn",
          `${focused} is not in the selected scope ${formatScope(context.request.scope)}`,
          { evidence: [{ source: "Tickets.json", pointer: focused }], obligations: ["Widen --scope or check the ticket key"] },
        ),
      );
    }
    return findings;
  }
  for (const pkg of selected) {
    if (pkg.tickets === null) continue;
    const pendingKeys = pendingTicketKeys(pkg);
    findings.push(
      createFinding(
        `ticket-${pkg.id}`,
        "ticket",
        "info",
        `${pkg.name}: ${pkg.reviewed}/${pkg.total} terminal, pending ${pendingKeys.length}${
          pendingKeys.length > 0
            ? ` (${pendingKeys.slice(0, MAX_LISTED_TICKETS).join(", ")}${
                pendingKeys.length > MAX_LISTED_TICKETS ? ", …" : ""
              })`
            : ""
        }`,
        { evidence: [evidenceForPackage(pkg, "Tickets.json")] },
      ),
    );
  }
  return findings;
}

/** Report endpoint and boundary status, plus session activity. */
export function analyzeStatus(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  for (const pkg of selectPackages(context.index, context.request.scope)) {
    const endpoint =
      pkg.tickets !== null && isPackageEndpoint(pkg.tickets, pkg.boundary);
    const consolidate = pkg.boundary?.consolidate?.status ?? "none";
    const find = pkg.boundary?.find?.status ?? "none";
    findings.push(
      createFinding(
        `status-${pkg.id}`,
        "status",
        endpoint ? "info" : "warn",
        `${pkg.name}: endpoint=${endpoint}, reviewed=${pkg.reviewed}/${pkg.total}, pending=${pkg.pending}, ` +
          `consolidate=${consolidate}, find=${find}${endpoint ? "" : ` — ${endpointReason(pkg)}`}`,
        { evidence: [
          evidenceForPackage(pkg, "Tickets.json"),
          evidenceForPackage(pkg, ".conver-boundary.json"),
        ] },
      ),
    );
  }
  const inProgress = context.index.sessions.filter((session) => session.status === "in_progress");
  const failed = context.index.sessions.filter((session) => (session.consecutiveFailures ?? 0) > 0);
  const foreign = context.index.sessions.filter(
    (session) => session.workspaceRoot !== undefined && session.workspaceRoot !== context.index.root,
  );
  findings.push(
    createFinding(
      "status-sessions",
      "status",
      failed.length > 0 ? "warn" : "info",
      `sessions: ${context.index.sessions.length} record(s), ${inProgress.length} in_progress, ` +
        `${failed.length} with consecutive failures, ${foreign.length} written on another workspace root`,
      { evidence: [{ source: ".conver/sessions", pointer: "*.json" }] },
    ),
  );
  return findings;
}
