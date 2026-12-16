// analyzers/preflight.ts — read-only readiness checks before plan/start/review.
//
// Preflight never executes writing gates. It reads the indexed workspace and
// returns evidence-backed blockers plus advisory options to verify.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { isPackageEndpoint } from "../../boundary-state.js";
import { isTerminalStatus, ticketKeyOf } from "../../ticket-status.js";
import { SOURCE_EXTENSIONS } from "../language.js";
import { isPathInScope, relativePackagePath, selectPackages } from "../scope-closure.js";
import type { AnalyzerContext, Finding, IndexedPackage } from "../types.js";
import {
  evaluateTicketPrerequisites,
  findTicketInScope,
  ticketKeyFromQuestion,
} from "./brief.js";
import { endpointReason } from "./work.js";

const MAX_LISTED = 20;

/** One finding with the common shape. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function createFinding(
  id: string,
  severity: Finding["severity"],
  statement: string,
  detail: { readonly evidence: Finding["evidence"]; readonly obligations?: readonly string[] },
): Finding {
  return {
    id,
    angle: "preflight",
    severity,
    statement,
    evidence: detail.evidence,
    obligations: [...(detail.obligations ?? [])],
  };
}

/** The status a pipeline purpose expects before the next stage runs. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function expectedStatusForPurpose(purpose: string): string | null {
  if (purpose === "plan") return "made";
  if (purpose === "implement") return "planned";
  if (purpose === "review") return "done";
  return null;
}

/** True when a target entry is not explicitly resolved or dismissed. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function hasUnresolvedTarget(entries: unknown): boolean {
  if (!Array.isArray(entries)) return false;
  return entries.some((entry) => {
    if (typeof entry === "string") return entry.trim() !== "";
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) return false;
    const status = (entry as Record<string, unknown>).status;
    if (typeof status === "string") {
      return status !== "resolved" && status !== "false_positive";
    }
    return true;
  });
}

/** Find provenance gaps in changed source files belonging to a package/ticket scope. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function provenanceGapFindings(context: AnalyzerContext, pkg: IndexedPackage): Finding[] {
  const findings: Finding[] = [];
  const packagePrefix = relativePackagePath(context.index, pkg);
  for (const relative of context.index.git.changedFiles) {
    if (!isPathInScope(context.index, context.request.scope, relative)) continue;
    if (packagePrefix !== "." && !relative.startsWith(packagePrefix + "/") && relative !== packagePrefix) continue;
    if (!SOURCE_EXTENSIONS.has(path.extname(relative).toLowerCase())) continue;
    const file = path.join(context.index.root, relative);
    if (!existsSync(file)) continue;
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    if (text.includes("[::TICKET::]") || text.includes("[::AMBIGUOUS::]")) continue;
    findings.push(
      createFinding(
        `preflight-provenance-${relative}`,
        "warn",
        `observed changed source file ${relative} lacks a [::TICKET::] provenance annotation`,
        {
          evidence: [{ source: relative, pointer: "1" }],
          obligations: ["Annotate the changed source file with its ticket key before review"],
        },
      ),
    );
  }
  return findings;
}

/** Check one package's preflight state. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function preflightPackage(context: AnalyzerContext, pkg: IndexedPackage): Finding[] {
  const findings: Finding[] = [];
  const pkgPath = relativePackagePath(context.index, pkg);
  const evidencePackage = [
    { source: `${pkgPath}/Tickets.json`, pointer: "phases" },
    { source: `${pkgPath}/.conver-boundary.json`, pointer: "reviewedSinceResolve" },
  ];
  findings.push(
    createFinding(
      `preflight-package-${pkg.id}`,
      "info",
      `${pkg.name}: observed pending=${pkg.pending}, reviewed=${pkg.reviewed}/${pkg.total}, endpoint=${
        pkg.tickets !== null && isPackageEndpoint(pkg.tickets, pkg.boundary)
      }`,
      { evidence: evidencePackage },
    ),
  );
  if (pkg.tickets === null) {
    findings.push(
      createFinding(
        `preflight-missing-tickets-${pkg.id}`,
        "warn",
        `${pkg.name}: Tickets.json is absent or unreadable, so ticket readiness is not determinable`,
        {
          evidence: [{ source: `${pkgPath}/Tickets.json`, pointer: "/" }],
          obligations: ["Repair or generate Tickets.json before running pipeline stages"],
        },
      ),
    );
  }
  const stubs = context.index.stubs.filter((stub) => stub.packageId === pkg.id);
  if (stubs.length > 0) {
    findings.push(
      createFinding(
        `preflight-stubs-${pkg.id}`,
        "warn",
        `${pkg.name}: observed ${stubs.length} [::STUB::] marker(s); advisory option: resolve or account for them`,
        {
          evidence: stubs.slice(0, 10).map((stub) => ({ source: stub.file, pointer: String(stub.line), excerpt: stub.content })),
          obligations: ["Resolve or ticket remaining stubs before review"],
        },
      ),
    );
  }
  if (pkg.tickets !== null && pkg.pending === 0 && !isPackageEndpoint(pkg.tickets, pkg.boundary)) {
    findings.push(
      createFinding(
        `preflight-endpoint-${pkg.id}`,
        "warn",
        `${pkg.name}: terminal ticket set is not an endpoint — ${endpointReason(pkg)}`,
        {
          evidence: [{ source: `${pkgPath}/.conver-boundary.json`, pointer: "reviewedSinceResolve" }],
          obligations: ["Complete the missing boundary commands before moving to another package"],
        },
      ),
    );
  }
  const position = context.index.packages.findIndex((candidate) => candidate.id === pkg.id);
  const earlierUnfinished = context.index.packages.slice(0, Math.max(0, position)).filter((candidate) => {
    if (candidate.tickets === null) return true;
    return candidate.pending > 0 || !isPackageEndpoint(candidate.tickets, candidate.boundary);
  });
  if (earlierUnfinished.length > 0) {
    findings.push(
      createFinding(
        `preflight-order-${pkg.id}`,
        "warn",
        `${pkg.name}: earlier package(s) are unfinished: ${earlierUnfinished
          .map((candidate) => `${candidate.name} (${endpointReason(candidate)})`)
          .join(", ")}`,
        {
          evidence: [{ source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" }],
          obligations: [`Verify implementation order before selecting ${pkg.name}`],
        },
      ),
    );
  }
  findings.push(...provenanceGapFindings(context, pkg));
  return findings;
}

/** Check focused ticket readiness without writing anything. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function preflightTicket(context: AnalyzerContext, key: string): Finding[] {
  const scoped = findTicketInScope(context, key);
  if (scoped === null) {
    return [
      createFinding(
        `preflight-ticket-missing-${key}`,
        "warn",
        `${key}: ticket is not in the selected scope; readiness is not determinable`,
        {
          evidence: [{ source: "Tickets.json", pointer: key }],
          obligations: ["Widen --scope or verify the ticket key"],
        },
      ),
    ];
  }
  const { pkg, ticket } = scoped;
  const pkgPath = relativePackagePath(context.index, pkg);
  const findings: Finding[] = [
    createFinding(
      `preflight-ticket-${key}`,
      "info",
      `${key}: observed status=${ticket.status}, title="${ticket.title ?? ""}" in ${pkg.name}`,
      { evidence: [{ source: `${pkgPath}/Tickets.json`, pointer: key }] },
    ),
  ];
  const expected = expectedStatusForPurpose(context.request.purpose);
  if (expected !== null && ticket.status !== expected) {
    findings.push(
      createFinding(
        `preflight-status-${key}`,
        "warn",
        `${key}: observed status=${ticket.status} while purpose=${context.request.purpose} expects ${expected}`,
        {
          evidence: [{ source: `${pkgPath}/Tickets.json`, pointer: `${key}.status` }],
          obligations: [`Check whether the pipeline command sequence matches status=${ticket.status}`],
        },
      ),
    );
  }
  const prerequisites = evaluateTicketPrerequisites(context, scoped);
  const unmet = prerequisites.filter((entry) => !entry.satisfied);
  if (unmet.length > 0) {
    findings.push(
      createFinding(
        `preflight-prerequisites-${key}`,
        "warn",
        `${key}: prerequisite(s) not observed as satisfied: ${unmet
          .map((entry) => `${entry.label}=${entry.status}`)
          .join(", ")}`,
        {
          evidence: unmet.map((entry) => ({ source: `${pkgPath}/Tickets.json`, pointer: `${key}.prerequisites`, excerpt: entry.pointer })),
          obligations: ["Verify prerequisite completion before advancing the ticket"],
        },
      ),
    );
  }
  const contracts = context.index.contracts.filter(
    (contract) => contract.packageId === pkg.id && contract.ticketKey === key,
  );
  const uncovered = contracts.filter((contract) => !contract.covered);
  const sourceUncovered = contracts.filter((contract) => !contract.sourceCovered);
  if (uncovered.length > 0 || sourceUncovered.length > 0) {
    findings.push(
      createFinding(
        `preflight-contracts-${key}`,
        "warn",
        `${key}: contracts plan-covered ${contracts.length - uncovered.length}/${contracts.length}, source-verified ${contracts.length - sourceUncovered.length}/${contracts.length}`,
        {
          evidence: [{ source: `${pkgPath}/Tickets.json`, pointer: `${key}.contracts` }],
          obligations: [
            ...uncovered.map((contract) => `Check plan coverage for ${contract.id}`),
            ...sourceUncovered.map((contract) => `Verify @verifies ${contract.id} in test files`),
          ],
        },
      ),
    );
  }
  const raw = ticket as unknown as Record<string, unknown>;
  if (hasUnresolvedTarget(raw.targetStubs) || hasUnresolvedTarget(raw.targetCrimes)) {
    findings.push(
      createFinding(
        `preflight-targets-${key}`,
        "warn",
        `${key}: targetStubs/targetCrimes contain unresolved entries`,
        {
          evidence: [{ source: `${pkgPath}/Tickets.json`, pointer: key }],
          obligations: ["Resolve target stubs and crimes before review"],
        },
      ),
    );
  }
  if (ticket.status === "done" || isTerminalStatus(ticket.status)) {
    findings.push(
      createFinding(
        `preflight-annotation-${key}`,
        "info",
        `${key}: check provenance annotations on changed files; status=${ticket.status}`,
        { evidence: [{ source: `${pkgPath}/Tickets.json`, pointer: key }] },
      ),
    );
  }
  return findings;
}

/** Build read-only preflight findings for the selected scope. */
export function analyzePreflight(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  const selected = selectPackages(context.index, context.request.scope);
  for (const pkg of selected) findings.push(...preflightPackage(context, pkg));
  const key = ticketKeyFromQuestion(context.question);
  if (key !== null) {
    findings.push(...preflightTicket(context, key));
  } else {
    for (const pkg of selected) {
      if (pkg.tickets === null) continue;
      for (const phase of pkg.tickets.phases) {
        for (const ticket of phase.tickets) {
          const ticketKey = ticketKeyOf(phase.id, ticket.id);
          if (!isTerminalStatus(ticket.status) && pkg.pending > 0 && findings.length < MAX_LISTED * 2) {
            findings.push(
              createFinding(
                `preflight-ticket-${ticketKey}`,
                "info",
                `${ticketKey}: observed status=${ticket.status}, title="${ticket.title ?? ""}" in ${pkg.name}`,
                { evidence: [{ source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: ticketKey }] },
              ),
            );
          }
        }
      }
    }
  }
  if (context.index.crimes.length > 0) {
    findings.push(
      createFinding(
        "preflight-crimes",
        "warn",
        `observed ${context.index.crimes.length} open crime record(s); advisory option: resolve or classify them`,
        {
          evidence: context.index.crimes.slice(0, 10).map((crime) => ({
            source: "Malfeasance.json",
            pointer: String(crime.id),
            excerpt: crime.description,
          })),
          obligations: ["Resolve or classify open Malfeasance records"],
        },
      ),
    );
  }
  if (findings.length === 0) {
    findings.push(
      createFinding(
        "preflight-empty",
        "info",
        `no preflight blockers were observed in ${context.request.scope.kind}`,
        { evidence: [{ source: "WORKSPACIFY-TREE-MANIFEST.json", pointer: "workspace.packages" }] },
      ),
    );
  }
  return findings;
}
