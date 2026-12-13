// analyzers/quality.ts — contract, omission, review and audit grains.
//
// These analyzers report what is missing or inconsistent. They are read-only and
// every statement names the evidence it came from. Contracts are grouped by
// ticket and filtered by scope: a package question must not return every
// contract in a 47-package workspace.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { isPackageEndpoint } from "../../boundary-state.js";
import { isKnownTicketStatus, isTerminalStatus, ticketKeyOf } from "../../ticket-status.js";
import { isPathInScope, relativePackagePath, selectPackages } from "../scope-closure.js";
import type { AnalyzerContext, ContractRecord, Finding, IndexedPackage } from "../types.js";
import { endpointReason } from "./work.js";

const MAX_REVIEW_FILES = 40;
const MAX_LISTED_CONTRACTS = 20;
const MAX_DETAILED_CONTRACTS = 5;
const INCOMPLETE_MARKER = /(?:TO[D]O|FIX[M]E|HA[C]K|XX[X]|todo!\(|unimplemented!\()/;

/** The marker text on one line, or null. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function incompleteMarkerIn(line: string): string | null {
  const match = line.match(INCOMPLETE_MARKER);
  if (match !== null) return match[0];
  return line.includes("[::STUB::]") ? "[::STUB::]" : null;
}
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".vue", ".rs"]);

/** One finding with the common shape. */
// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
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

/** The focused ticket key in a question, or null. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function focusedTicketKey(question: string): string | null {
  const match = question.match(/P(?:X|\d+)-\d+/);
  return match === null ? null : match[0];
}

/** Group contract records by their ticket. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function groupContracts(contracts: readonly ContractRecord[]): Map<string, ContractRecord[]> {
  const groups = new Map<string, ContractRecord[]>();
  for (const contract of contracts) {
    const key = `${contract.packageId}\u0000${contract.ticketKey}`;
    const group = groups.get(key) ?? [];
    group.push(contract);
    groups.set(key, group);
  }
  return groups;
}

/** The status of one ticket in a package, or null. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function ticketStatus(pkg: IndexedPackage | undefined, ticketKey: string): string | null {
  if (pkg === undefined || pkg.tickets === null) return null;
  for (const phase of pkg.tickets.phases) {
    for (const ticket of phase.tickets) {
      if (ticketKeyOf(phase.id, ticket.id) === ticketKey) return ticket.status;
    }
  }
  return null;
}

/** Contract coverage, grouped per ticket and filtered by scope. */
export function analyzeContract(context: AnalyzerContext): Finding[] {
  const packageIds = new Set(
    selectPackages(context.index, context.request.scope).map((pkg) => pkg.id),
  );
  const focused = focusedTicketKey(context.question);
  const contracts = context.index.contracts.filter(
    (contract) =>
      packageIds.has(contract.packageId) &&
      (focused === null || contract.ticketKey === focused),
  );
  if (contracts.length === 0) {
    return [
      createFinding(
        "contract-none",
        "contract",
        "info",
        focused === null
          ? "no contracts are recorded in the selected scope"
          : `no contracts are recorded for ${focused} in the selected scope`,
        { evidence: [{ source: "Tickets.json", pointer: "phases[].tickets[].contracts" }] },
      ),
    ];
  }
  const findings: Finding[] = [];
  for (const [, group] of groupContracts(contracts)) {
    const first = group[0];
    if (first === undefined) continue;
    const uncovered = group.filter((contract) => !contract.covered);
    const status = ticketStatus(
      context.index.packages.find((pkg) => pkg.id === first.packageId),
      first.ticketKey,
    );
    const terminal = status === null || isTerminalStatus(status);
    findings.push(
      createFinding(
        `contract-${first.ticketKey}`,
        "contract",
        uncovered.length > 0 && terminal ? "warn" : "info",
        `${first.ticketKey}: ${group.length - uncovered.length}/${group.length} contract ids appear in the test plan` +
          (group.length <= 5
            ? ` (${group
                .filter((contract) => contract.covered)
                .map((contract) => `${first.ticketKey}/${contract.id}`)
                .join(", ")})`
            : "") +
          (status !== null && !terminal ? ` (ticket status ${status})` : "") +
          (uncovered.length > 0
            ? `; uncovered ${uncovered
                .slice(0, MAX_LISTED_CONTRACTS)
                .map((contract) => contract.id)
                .join(", ")}${uncovered.length > MAX_LISTED_CONTRACTS ? ", …" : ""}`
            : ""),
        { evidence: [{ source: `${first.packageId}/Tickets.json`, pointer: `${first.ticketKey}.contracts` }], obligations: uncovered.map((contract) => `Add a test entry that names ${first.ticketKey}/${contract.id}`) },
      ),
    );
    if (focused !== null) {
      for (const contract of uncovered.slice(0, MAX_DETAILED_CONTRACTS)) {
        findings.push(
          createFinding(
            `contract-${first.ticketKey}-${contract.id}`,
            "contract",
            "warn",
            `${first.ticketKey}/${contract.id}: pre="${contract.precondition}" post="${contract.postcondition}" inv="${contract.invariant}"`,
            { evidence: [{ source: `${first.packageId}/Tickets.json`, pointer: `${first.ticketKey}.contracts.${contract.id}` }], obligations: [`Add a test that asserts ${contract.id}`] },
          ),
        );
      }
    }
  }
  return findings;
}

/** Omission coverage: stubs by area and open crimes, filtered by scope. */
export function analyzeOmission(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  const selected = selectPackages(context.index, context.request.scope);
  const selectedIds = new Set(selected.map((pkg) => pkg.id));
  const stubs = context.index.stubs.filter((stub) => {
    if (context.request.scope.kind === "workspace") return true;
    if (stub.packageId !== null) return selectedIds.has(stub.packageId);
    return isPathInScope(context.index, context.request.scope, stub.file);
  });
  if (stubs.length === 0) {
    findings.push(
      createFinding(
        "omission-stubs",
        "omission",
        "info",
        context.index.stubs.length === 0
          ? "no [::STUB::] markers were found in the workspace"
          : `no [::STUB::] markers are in the selected scope (workspace has ${context.index.stubs.length})`,
        { evidence: [{ source: "packages + .claude/scripts + docs + specs", pointer: "[::STUB::]" }] },
      ),
    );
  } else {
    const byArea = new Map<string, typeof stubs>();
    for (const stub of stubs) {
      const key = stub.packageId === null ? stub.area : `${stub.area}:${stub.packageId}`;
      const group = byArea.get(key) ?? [];
      group.push(stub);
      byArea.set(key, group);
    }
    for (const [area, group] of [...byArea.entries()].sort()) {
      findings.push(
        createFinding(
          `omission-stubs-${area}`,
          "omission",
          area.startsWith("package:") ? "warn" : "info",
          `${group.length} [::STUB::] marker(s) in ${area}`,
          { evidence: group.slice(0, 10).map((stub) => ({
            source: stub.file,
            pointer: String(stub.line),
            excerpt: stub.content,
          })), obligations: ["Resolve or ticket every remaining stub"] },
        ),
      );
    }
  }
  const crimes = context.index.crimes.filter((crime) => {
    if (context.request.scope.kind === "workspace") return true;
    if (crime.file === "") return false;
    return selected.some((pkg) => isPathInScope(context.index, { kind: "package", packageId: pkg.id }, crime.file));
  });
  if (crimes.length === 0) {
    findings.push(
      createFinding("omission-crimes", "omission", "info", "no open crimes were found in the selected scope", { evidence: [
        { source: "Malfeasance.json", pointer: "records" },
      ] }),
    );
  } else {
    findings.push(
      createFinding(
        "omission-crimes",
        "omission",
        "violation",
        `${crimes.length} open crime(s) were found`,
        { evidence: crimes.slice(0, 10).map((crime) => ({
          source: crime.file,
          pointer: String(crime.id),
          excerpt: crime.description,
        })), obligations: ["Resolve or classify every open crime"] },
      ),
    );
  }
  if (context.index.truncations.length > 0) {
    findings.push(
      createFinding(
        "omission-truncated",
        "omission",
        "warn",
        `the scan was truncated: ${context.index.truncations.join("; ")}`,
        { evidence: [{ source: "advisor", pointer: "truncations" }], obligations: ["Narrow --scope before treating the omission list as exhaustive"] },
      ),
    );
  }
  return findings;
}

/** Review the changed files in scope for incomplete markers and provenance. */
export function analyzeReview(context: AnalyzerContext): Finding[] {
  const changed = context.index.git.changedFiles.filter((relative) =>
    isPathInScope(context.index, context.request.scope, relative),
  );
  if (changed.length === 0) {
    return [
      createFinding("review-clean", "review", "info", "no changed files are in the selected scope", { evidence: [
        { source: "git", pointer: "git status --porcelain -z --untracked-files=all", command: "git status --porcelain -z --untracked-files=all" },
      ] }),
    ];
  }
  const findings: Finding[] = [];
  for (const relative of changed.slice(0, MAX_REVIEW_FILES)) {
    const file = path.join(context.index.root, relative);
    if (!existsSync(file)) continue;
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const lines = text.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? "";
      const pattern = incompleteMarkerIn(line);
      if (pattern === null) continue;
      findings.push(
        createFinding(
          `review-${relative}-${index + 1}`,
          "review",
          "warn",
          `${relative}:${index + 1} contains ${pattern}`,
          { evidence: [{ source: relative, pointer: String(index + 1), excerpt: line.trim() }], obligations: ["Resolve the incomplete implementation or add a [::STUB::] marker"] },
        ),
      );
      break;
    }
    if (SOURCE_EXTENSIONS.has(path.extname(relative))) {
      if (!text.includes("[::TICKET::]") && !text.includes("[::AMBIGUOUS::]")) {
        findings.push(
          createFinding(
            `review-provenance-${relative}`,
            "review",
            "warn",
            `${relative} has no [::TICKET::] provenance annotation`,
            { evidence: [{ source: relative, pointer: "1" }], obligations: ["Annotate the changed source file with its ticket key"] },
          ),
        );
      }
    }
  }
  if (changed.length > MAX_REVIEW_FILES) {
    findings.push(
      createFinding(
        "review-truncated",
        "review",
        "warn",
        `${changed.length - MAX_REVIEW_FILES} changed file(s) were not reviewed`,
        { evidence: [{ source: "git", pointer: "git status --porcelain -z --untracked-files=all" }], obligations: ["Narrow --scope for an exhaustive review"] },
      ),
    );
  }
  if (findings.length === 0) {
    findings.push(
      createFinding("review-changed", "review", "info", `${changed.length} changed file(s) have no incomplete markers`, { evidence: [
        { source: "git", pointer: "git status --porcelain -z --untracked-files=all", command: "git status --porcelain -z --untracked-files=all" },
      ] }),
    );
  }
  return findings;
}

/** Every ticket in the selected packages, paired with its package. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function selectedTickets(context: AnalyzerContext): Array<{ pkg: IndexedPackage; status: string; ticketKey: string }> {
  const entries: Array<{ pkg: IndexedPackage; status: string; ticketKey: string }> = [];
  for (const pkg of selectPackages(context.index, context.request.scope)) {
    if (pkg.tickets === null) continue;
    for (const phase of pkg.tickets.phases) {
      for (const ticket of phase.tickets) {
        entries.push({ pkg, status: ticket.status, ticketKey: ticketKeyOf(phase.id, ticket.id) });
      }
    }
  }
  return entries;
}

/** Audit the index for structural gaps. */
export function analyzeAudit(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  const placed = new Map<string, number>();
  for (const level of context.index.implementationOrder) {
    for (const id of level) placed.set(id, (placed.get(id) ?? 0) + 1);
  }
  const packageIds = new Set(context.index.packages.map((pkg) => pkg.id));
  for (const [id, count] of placed) {
    if (count > 1) {
      findings.push(
        createFinding(`audit-duplicate-order-${id}`, "audit", "violation", `${id} appears ${count} times in the implementation order`, { evidence: [
          { source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" },
        ] }),
      );
    }
    if (!packageIds.has(id)) {
      findings.push(
        createFinding(`audit-unknown-order-${id}`, "audit", "violation", `${id} is in the implementation order but not in the tree manifest`, { evidence: [
          { source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" },
        ] }),
      );
    }
  }
  if (context.index.implementationOrder.length > 0) {
    for (const pkg of context.index.packages) {
      if (!placed.has(pkg.id)) {
        findings.push(
          createFinding(`audit-unplaced-${pkg.id}`, "audit", "violation", `${pkg.name} is not placed in the implementation order`, { evidence: [
            { source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" },
          ] }),
        );
      }
    }
  }
  const seenNames = new Set<string>();
  for (const pkg of context.index.packages) {
    if (seenNames.has(pkg.name)) {
      findings.push(
        createFinding(`audit-duplicate-name-${pkg.id}`, "audit", "violation", `duplicate package name ${pkg.name}`, { evidence: [
          { source: "WORKSPACIFY-TREE-MANIFEST.json", pointer: "workspace.packages" },
        ] }),
      );
    }
    seenNames.add(pkg.name);
    if (pkg.tickets === null) {
      findings.push(
        createFinding(`audit-tickets-${pkg.id}`, "audit", "violation", `${pkg.name}: Tickets.json is missing or unreadable`, { evidence: [
          { source: pkg.path, pointer: "Tickets.json" },
        ] }),
      );
    } else if (pkg.pending === 0 && pkg.boundary === null) {
      findings.push(
        createFinding(`audit-boundary-${pkg.id}`, "audit", "warn", `${pkg.name}: terminal ticket set has no boundary record`, { evidence: [
          { source: pkg.path, pointer: ".conver-boundary.json" },
        ] }),
      );
    }
  }
  for (const entry of selectedTickets(context)) {
    if (!isKnownTicketStatus(entry.status)) {
      findings.push(
        createFinding(`audit-status-${entry.pkg.id}-${entry.ticketKey}`, "audit", "violation", `${entry.pkg.name}: ${entry.ticketKey} has unknown status "${entry.status}"`, { evidence: [
          { source: `${relativePackagePath(context.index, entry.pkg)}/Tickets.json`, pointer: entry.ticketKey },
        ] }),
      );
    }
  }
  for (const pkg of selectPackages(context.index, context.request.scope)) {
    if (pkg.tickets === null) continue;
    for (const phase of pkg.tickets.phases) {
      for (const ticket of phase.tickets) {
        const ids = (ticket.contracts ?? []).map((contract) => contract.id);
        if (new Set(ids).size !== ids.length) {
          findings.push(
            createFinding(`audit-contract-${pkg.id}-${ticketKeyOf(phase.id, ticket.id)}`, "audit", "violation", `${pkg.name}: ${ticketKeyOf(phase.id, ticket.id)} has duplicate contract ids`, { evidence: [
              { source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: `${ticketKeyOf(phase.id, ticket.id)}.contracts` },
            ] }),
          );
        }
      }
    }
    if (pkg.pending === 0 && pkg.tickets !== null && !isPackageEndpoint(pkg.tickets, pkg.boundary)) {
      findings.push(
        createFinding(
          `audit-endpoint-${pkg.id}`,
          "audit",
          "warn",
          `${pkg.name}: terminal ticket set is not an endpoint — ${endpointReason(pkg)}`,
          { evidence: [{ source: pkg.path, pointer: ".conver-boundary.json" }] },
        ),
      );
    }
  }
  findings.push(
    createFinding(
      "audit-assets",
      "audit",
      context.index.notAnalyzed.length === 0 && context.index.truncations.length === 0 ? "info" : "warn",
      `${context.index.analyzed.length} asset(s) analyzed, ${context.index.notAnalyzed.length} not analyzed, ` +
        `${context.index.truncations.length} truncated scan(s)`,
      { evidence: [{ source: "advisor", pointer: "asset-index" }] },
    ),
  );
  return findings;
}
