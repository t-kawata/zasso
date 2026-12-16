// crossing.ts — the crossing preset: one grain of the generic adviser.
//
// It combines order, contract, ticket, omission and diagnosis, returns a verdict
// and obligations, and never mutates state. Protected orchestration files are the
// only hard deny, and only when the caller declares them as write targets; an
// evidence citation of Tickets.json is a fact, not a write.
import path from "node:path";

import { isPackageEndpoint } from "../boundary-state.js";
import { createAnalyzerRegistry, runAnalyzers } from "./analyzers/index.js";
import { endpointReason } from "./analyzers/work.js";
import { formulaDisplayTarget, formulaTargetPaths } from "./formula.js";
import { DEFAULT_ADVISOR_COMMAND } from "./invocation.js";
import {
  isPathWithin,
  packageForPath,
  relativePackagePath,
  resolveScopePath,
} from "./scope-closure.js";
import type {
  AnalyzerContext,
  AssetIndex,
  AdvisoryReport,
  CrossingRequest,
  Finding,
  IndexedPackage,
  Verdict,
} from "./types.js";

const PROTECTED_DIRECTORIES = [".conver"];
const PROTECTED_FILES = new Set([
  "Tickets.json",
  ".conver-history.jsonl",
  ".conver-boundary.json",
  "Malfeasance.json",
]);
const CROSSING_ANGLES = ["order", "contract", "ticket", "omission", "diagnosis"] as const;
const MAX_RELATED_UNITS = 5;
const MAX_RELATED_FORMULAS = 5;
const MAX_OBLIGATIONS = 12;

/** Resolve a package selector to one package, or null. */
// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
function findPackage(index: AssetIndex, selector: string): IndexedPackage | null {
  const exact = index.packages.filter((pkg) => pkg.id === selector || pkg.name === selector);
  if (exact.length === 1) return exact[0] ?? null;
  if (exact.length > 1) return null;
  const matches = index.packages.filter((pkg) => pkg.name.includes(selector));
  return matches.length === 1 ? matches[0] ?? null : null;
}

/** True when a declared write target is orchestration state. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function touchesProtectedState(request: CrossingRequest, index: AssetIndex): boolean {
  return (request.files ?? []).some((entry) => {
    const absolute = resolveScopePath(index.root, entry);
    const relative = path.relative(index.root, absolute);
    const segments = relative.split(path.sep);
    if (segments.some((segment) => PROTECTED_DIRECTORIES.includes(segment))) return true;
    const base = segments[segments.length - 1] ?? "";
    return PROTECTED_FILES.has(base);
  });
}

/** True when a counterpart id or name names the package. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function isCounterpart(counterpart: string | undefined, pkg: IndexedPackage): boolean {
  return counterpart !== undefined && (counterpart === pkg.id || counterpart === pkg.name);
}

/** Distribution units that connect the two packages in either direction. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function relatedUnits(
  index: AssetIndex,
  from: IndexedPackage,
  to: IndexedPackage,
): AssetIndex["boundaryUnits"] {
  const seen = new Set<string>();
  return index.boundaryUnits.filter((unit) => {
    const related =
      (unit.packageId === from.id && isCounterpart(unit.counterpart, to)) ||
      (unit.packageId === to.id && isCounterpart(unit.counterpart, from));
    if (!related) return false;
    const key = `${unit.packageId}|${unit.unitId}|${unit.counterpart ?? ""}|${unit.subject ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Formulas whose declared implementation lives in the other package. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function relatedFormulas(
  index: AssetIndex,
  from: IndexedPackage,
  to: IndexedPackage,
): AssetIndex["formulas"] {
  return index.formulas.filter((formula) => {
    if (formula.packageId !== from.id && formula.packageId !== to.id) return false;
    const owners = formulaTargetPaths(index, formula)
      .map((candidate) => packageForPath(index, candidate))
      .filter((pkg) => pkg !== null);
    if (formula.packageId === from.id) return owners.some((pkg) => pkg.id === to.id);
    if (formula.packageId === to.id) return owners.some((pkg) => pkg.id === from.id);
    return false;
  });
}

/** A finding with the crossing evidence shape. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function crossingFinding(
  id: string,
  severity: Finding["severity"],
  statement: string,
  pointer: string,
  obligations: string[] = [],
  source = "crossing",
): Finding {
  return {
    id,
    angle: "crossing",
    severity,
    statement,
    evidence: [{ source, pointer }],
    obligations,
  };
}

/** Readable boundary file source for one package. */
function boundarySource(index: AssetIndex, pkg: IndexedPackage): string {
  const directory = relativePackagePath(index, pkg);
  return directory === "." ? ".conver-boundary.json" : `${directory}/.conver-boundary.json`;
}

/** Readable Tickets.json source for one package id. */
function ticketsSource(index: AssetIndex, packageId: string): string {
  const pkg = index.packages.find((candidate) => candidate.id === packageId);
  if (pkg === undefined) return `${packageId}/Tickets.json`;
  const directory = relativePackagePath(index, pkg);
  return directory === "." ? "Tickets.json" : `${directory}/Tickets.json`;
}

/** The unknown-package violation, kept in one place. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function unknownPackageFinding(request: CrossingRequest): Finding {
  return {
    id: "crossing-unknown-package",
    angle: "crossing",
    severity: "violation",
    statement: `crossing package not found: from=${request.from} to=${request.to}`,
    evidence: [{ source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" }],
    obligations: ["Name a package id or unique package name from the implementation order"],
  };
}

/** Build the crossing advisory report. */
export function runCrossing(
  request: CrossingRequest,
  index: AssetIndex,
  invocation: string = DEFAULT_ADVISOR_COMMAND,
): AdvisoryReport {
  const from = findPackage(index, request.from);
  const to = findPackage(index, request.to);
  const findings: Finding[] = [];
  const units = from !== null && to !== null ? relatedUnits(index, from, to) : [];
  const formulas = from !== null && to !== null ? relatedFormulas(index, from, to) : [];
  if (from === null || to === null) {
    findings.push(unknownPackageFinding(request));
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
    // Crossing advice is a risk surface: info-level contract groups and ticket
    // inventories are summarized by the source/target facts below, not repeated.
    findings.push(...runAnalyzers(registry, context).filter((finding) => finding.severity !== "info"));
    findings.push(
      crossingFinding(
        "crossing-source",
        "info",
        `${from.name}: endpoint=${from.tickets !== null && isPackageEndpoint(from.tickets, from.boundary)}${
          from.tickets !== null && !isPackageEndpoint(from.tickets, from.boundary)
            ? ` — ${endpointReason(from)}`
            : ""
        }`,
        "reviewedSinceResolve",
        [],
        boundarySource(index, from),
      ),
      crossingFinding(
        "crossing-target",
        "info",
        `${to.name}: endpoint=${to.tickets !== null && isPackageEndpoint(to.tickets, to.boundary)}${
          to.tickets !== null && !isPackageEndpoint(to.tickets, to.boundary)
            ? ` — ${endpointReason(to)}`
            : ""
        }`,
        "reviewedSinceResolve",
        [],
        boundarySource(index, to),
      ),
    );
    for (const unit of units.slice(0, MAX_RELATED_UNITS)) {
      findings.push(
        crossingFinding(
          `crossing-unit-${unit.unitId}`,
          "info",
          `${unit.packageId} ${unit.direction ?? "relates"} ${unit.subject ?? unit.unitId} to ${unit.counterpart ?? "?"} (${unit.unitId})`,
          `${unit.ticketKey}.distribution.${unit.unitId}`,
          [`Deliver ${unit.subject ?? unit.unitId} to ${unit.counterpart ?? "the counterpart"}`],
          ticketsSource(index, unit.packageId),
        ),
      );
    }
    for (const formula of formulas.slice(0, MAX_RELATED_FORMULAS)) {
      findings.push(
        crossingFinding(
          `crossing-formula-${formula.id}`,
          "warn",
          `${formula.packageId} declares formula ${formula.id} implemented at ${formulaDisplayTarget(formula)}`,
          `${formula.ticketKey}.formulaObligations.${formula.id}`,
          [`Realize or verify ${formula.id} at ${formulaDisplayTarget(formula)} without redefining it`],
          ticketsSource(index, formula.packageId),
        ),
      );
    }
    findings.push(
      crossingFinding(
        "crossing-request",
        touchesProtectedState(request, index) ? "violation" : "info",
        `${from.name} -> ${to.name}: ${request.reason}`,
        request.evidence.length > 0 ? request.evidence.join("; ") : "no evidence supplied",
      ),
    );
  }

  const protectedState = touchesProtectedState(request, index);
  const known = from !== null && to !== null;
  const verdict: Verdict = protectedState
    ? "DENY_PROTECTED_STATE"
    : !known
      ? "SPLIT_RECOMMENDED"
      : request.evidence.length > 0 || units.length + formulas.length > 0
        ? "ALLOW_WITH_OBLIGATIONS"
        : "SPLIT_RECOMMENDED";
  const obligations = buildObligations({
    from,
    to,
    units,
    formulas,
    findings,
    protectedState,
    known,
  });
  const minimalScope = [
    ...(to === null ? [] : [relativePackagePath(index, to)]),
    ...(request.files ?? []).map((file) => {
      const relative = path.relative(index.root, resolveScopePath(index.root, file));
      return relative === "" ? "." : relative;
    }),
  ];
  const unknowns = [
    ...index.notAnalyzed.map((asset) => `${asset.path}: ${asset.reason}`),
    ...index.truncations,
  ];
  if (request.evidence.length === 0) {
    unknowns.push("no evidence was supplied; the crossing is provisional");
  }
  if (!known) {
    unknowns.push(`package lookup failed: from=${request.from} to=${request.to}`);
  }
  return {
    request,
    analyzed: index.analyzed,
    notAnalyzed: index.notAnalyzed,
    findings,
    obligations,
    minimalScope: [...new Set(minimalScope)],
    verdict,
    unknowns,
    reproductions: [
      `${invocation} --preset=crossing --from="${request.from}" --to="${request.to}" --reason="${request.reason}"` +
        request.evidence.map((entry) => ` --evidence="${entry}"`).join("") +
        (request.files ?? []).map((file) => ` --files="${file}"`).join(""),
    ],
    confidence: index.notAnalyzed.length === 0 && index.truncations.length === 0 ? "deterministic" : "high",
  };
}

/** Build a bounded, deduplicated obligation list. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
interface ObligationContext {
  readonly from: IndexedPackage | null;
  readonly to: IndexedPackage | null;
  readonly units: AssetIndex["boundaryUnits"];
  readonly formulas: AssetIndex["formulas"];
  readonly findings: readonly Finding[];
  readonly protectedState: boolean;
  readonly known: boolean;
}

// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function buildObligations(context: ObligationContext): string[] {
  const { from, to, units, formulas, findings, protectedState, known } = context;
  const obligations: string[] = ["Record the crossing in the session ledger"];
  if (to !== null) {
    obligations.push(`Do not edit ${to.name}/Tickets.json directly; use the documented commands`);
    obligations.push(`Run ${to.name} tests and conformance`);
    if (to.tickets !== null && !isPackageEndpoint(to.tickets, to.boundary)) {
      obligations.push(`Complete ${to.name} boundary: ${endpointReason(to)}`);
    }
  }
  if (known && from !== null && to !== null) {
    for (const unit of units.slice(0, MAX_RELATED_UNITS)) {
      obligations.push(`Deliver ${unit.subject ?? unit.unitId} to ${unit.counterpart ?? "the counterpart"}`);
    }
    for (const formula of formulas.slice(0, MAX_RELATED_FORMULAS)) {
      obligations.push(`Realize or verify ${formula.id} at ${formulaDisplayTarget(formula)}`);
    }
  }
  if (protectedState) obligations.push("Remove protected orchestration paths from the crossing");
  if (!known) obligations.push("Name a target package before crossing");
  for (const finding of findings) {
    if (finding.severity === "info") continue;
    for (const obligation of finding.obligations) {
      if (obligations.length >= MAX_OBLIGATIONS) break;
      obligations.push(obligation);
    }
  }
  return [...new Set(obligations.filter((obligation) => obligation.trim() !== ""))].slice(0, MAX_OBLIGATIONS);
}
