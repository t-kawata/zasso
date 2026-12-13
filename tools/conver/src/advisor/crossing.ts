// crossing.ts — the crossing preset: one grain of the generic adviser.
//
// It combines order, contract, ticket, omission and diagnosis, returns a verdict
// and obligations, and never mutates state. Protected orchestration files are the
// only hard deny; every other crossing is advised and recorded.
import { createAnalyzerRegistry, runAnalyzers } from "./analyzers/index.js";
import type { AnalyzerContext, AssetIndex, AdvisoryReport, CrossingRequest, Finding, IndexedPackage, Verdict } from "./types.js";

const PROTECTED_PATHS = [".conver/", "Tickets.json", ".conver-history.jsonl"];
const CROSSING_ANGLES = ["order", "contract", "ticket", "omission", "diagnosis"] as const;

/** Resolve a package selector to one package, or null. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function findPackage(index: AssetIndex, selector: string): IndexedPackage | null {
  const exact = index.packages.find((pkg) => pkg.id === selector || pkg.name === selector);
  if (exact !== undefined) return exact;
  const matches = index.packages.filter((pkg) => pkg.name.includes(selector));
  return matches.length === 1 ? matches[0] ?? null : null;
}

/** True when any named path is orchestration state rather than implementation. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function touchesProtectedState(request: CrossingRequest): boolean {
  const paths = [...(request.files ?? []), ...request.evidence];
  return paths.some((entry) => PROTECTED_PATHS.some((protectedPath) => entry.includes(protectedPath)));
}

/** Build the crossing advisory report. */
export function runCrossing(request: CrossingRequest, index: AssetIndex): AdvisoryReport {
  const from = findPackage(index, request.from);
  const to = findPackage(index, request.to);
  const findings: Finding[] = [];
  if (from === null || to === null) {
    findings.push({
      id: "crossing-unknown-package",
      angle: "crossing",
      severity: "violation",
      statement: `crossing package not found: from=${request.from} to=${request.to}`,
      evidence: [{ source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" }],
      obligations: ["Name a package id or unique package name from the implementation order"],
    });
  } else {
    const context: AnalyzerContext = {
      index,
      request: {
        angles: [...CROSSING_ANGLES],
        purpose: "justify-crossing",
        scope: { kind: "package", packageId: to.name },
      },
      question: request.reason,
    };
    const registry = createAnalyzerRegistry().filter((analyzer) =>
      (CROSSING_ANGLES as readonly string[]).includes(analyzer.angle),
    );
    findings.push(...runAnalyzers(registry, context));
    findings.push({
      id: "crossing-request",
      angle: "crossing",
      severity: touchesProtectedState(request) ? "violation" : "info",
      statement: `${from.name} -> ${to.name}: ${request.reason}`,
      evidence: request.evidence.map((entry) => ({
        source: "crossing",
        pointer: entry,
      })),
      obligations: [],
    });
  }

  const protectedState = touchesProtectedState(request);
  const verdict: Verdict = protectedState
    ? "DENY_PROTECTED_STATE"
    : request.evidence.length > 0
      ? "ALLOW_WITH_OBLIGATIONS"
      : "SPLIT_RECOMMENDED";
  const obligations = deduplicateObligations([
    "Record the crossing in the session ledger",
    to === null
      ? "Name a target package before crossing"
      : `Do not edit ${to.name}/Tickets.json directly; use the documented commands`,
    to === null ? "Name a target package" : `Update contracts that reference ${to.name}`,
    to === null ? "Name a target package" : `Run ${to.name} tests and conformance`,
    ...(protectedState ? ["Remove protected orchestration paths from the crossing"] : []),
    ...findings.flatMap((finding) => finding.obligations),
  ]);
  const minimalScope =
    to === null ? [] : [to.directory, ...(request.files ?? [])];
  const unknowns = index.notAnalyzed.map((asset) => `${asset.path}: ${asset.reason}`);
  if (request.evidence.length === 0) {
    unknowns.push("no evidence was supplied; the crossing is provisional");
  }
  return {
    request,
    analyzed: index.analyzed,
    notAnalyzed: index.notAnalyzed,
    findings,
    obligations,
    minimalScope,
    verdict,
    unknowns,
    reproductions: [
      `node dist/advisor.js --preset=crossing --from ${request.from} --to ${request.to} --reason "${request.reason}"` +
        request.evidence.map((entry) => ` --evidence ${entry}`).join(""),
    ],
    confidence: index.notAnalyzed.length === 0 ? "deterministic" : "high",
  };
}

/** De-duplicate obligations while preserving order. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function deduplicateObligations(obligations: readonly string[]): string[] {
  return [...new Set(obligations.filter((obligation) => obligation.trim() !== ""))];
}
