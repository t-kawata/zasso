// analyzers/quality.ts — contract, omission, review and audit grains.
//
// These analyzers report what is missing or inconsistent. They are read-only and
// every statement names the evidence it came from.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import type { AnalyzerContext, Finding } from "../types.js";

const MAX_REVIEW_FILES = 20;
const INCOMPLETE_PATTERNS = ["[::STUB::]", "TODO", "FIXME", "HACK", "XXX", "todo!(", "unimplemented!("];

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

/** Contract coverage: every contract id must appear in its test plan. */
export function analyzeContract(context: AnalyzerContext): Finding[] {
  if (context.index.contracts.length === 0) {
    return [
      createFinding("contract-none", "contract", "info", "no contracts are recorded in the selected scope", [
        { source: "Tickets.json", pointer: "phases[].tickets[].contracts" },
      ]),
    ];
  }
  const findings: Finding[] = [];
  for (const contract of context.index.contracts) {
    findings.push(
      createFinding(
        `contract-${contract.ticketKey}-${contract.id}`,
        "contract",
        contract.covered ? "info" : "warn",
        `${contract.ticketKey}/${contract.id}: ${
          contract.covered ? "covered by the test plan" : "not mentioned by testUnit or testIntegration"
        }`,
        [{ source: `${contract.packageId}/Tickets.json`, pointer: `${contract.ticketKey}.contracts.${contract.id}` }],
        contract.covered ? [] : [`Add a test entry that names ${contract.id}`],
      ),
    );
  }
  return findings;
}

/** Omission coverage: unresolved stubs and open crimes. */
export function analyzeOmission(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  if (context.index.stubs.length === 0) {
    findings.push(
      createFinding("omission-stubs", "omission", "info", "no [::STUB::] markers were found", [
        { source: "src", pointer: "[::STUB::]" },
      ]),
    );
  } else {
    findings.push(
      createFinding(
        "omission-stubs",
        "omission",
        "warn",
        `${context.index.stubs.length} [::STUB::] marker(s) remain`,
        context.index.stubs.slice(0, 10).map((stub) => ({
          source: stub.file,
          pointer: `${stub.line}`,
          excerpt: stub.content,
        })),
        ["Resolve or ticket every remaining stub"],
      ),
    );
  }
  if (context.index.crimes.length === 0) {
    findings.push(
      createFinding("omission-crimes", "omission", "info", "no open crimes were found", [
        { source: "Malfeasance.json", pointer: "records" },
      ]),
    );
  } else {
    findings.push(
      createFinding(
        "omission-crimes",
        "omission",
        "violation",
        `${context.index.crimes.length} open crime(s) were found`,
        context.index.crimes.slice(0, 10).map((crime) => ({
          source: crime.file,
          pointer: String(crime.id),
          excerpt: crime.description,
        })),
        ["Resolve or classify every open crime"],
      ),
    );
  }
  return findings;
}

/** Review the changed files for incomplete or risky patterns. */
export function analyzeReview(context: AnalyzerContext): Finding[] {
  const changed = context.index.git.changedFiles.slice(0, MAX_REVIEW_FILES);
  if (changed.length === 0) {
    return [
      createFinding("review-clean", "review", "info", "the working tree has no changed files", [
        { source: "git", pointer: "git status --porcelain", command: "git status --porcelain" },
      ]),
    ];
  }
  const findings: Finding[] = [];
  for (const relative of changed) {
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
      const pattern = INCOMPLETE_PATTERNS.find((candidate) => line.includes(candidate));
      if (pattern === undefined) continue;
      findings.push(
        createFinding(
          `review-${relative}-${index + 1}`,
          "review",
          "warn",
          `${relative}:${index + 1} contains ${pattern}`,
          [{ source: relative, pointer: String(index + 1), excerpt: line.trim() }],
          ["Resolve the incomplete implementation or add a [::STUB::] marker"],
        ),
      );
      break;
    }
  }
  if (findings.length === 0) {
    findings.push(
      createFinding("review-changed", "review", "info", `${changed.length} changed file(s) have no incomplete markers`, [
        { source: "git", pointer: "git status --porcelain", command: "git status --porcelain" },
      ]),
    );
  }
  return findings;
}

/** Audit the index for structural gaps. */
export function analyzeAudit(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  const packageIds = new Set(context.index.packages.map((pkg) => pkg.id));
  for (const pkg of context.index.packages) {
    if (!packageIds.has(pkg.id)) {
      findings.push(
        createFinding(`audit-${pkg.id}`, "audit", "violation", `${pkg.name}: package id is not in the implementation order`, [
          { source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" },
        ]),
      );
    }
    if (pkg.boundary === null) {
      findings.push(
        createFinding(
          `audit-boundary-${pkg.id}`,
          "audit",
          "warn",
          `${pkg.name}: no boundary state is recorded`,
          [{ source: pkg.directory, pointer: ".conver-boundary.json" }],
        ),
      );
    }
  }
  findings.push(
    createFinding(
      "audit-assets",
      "audit",
      context.index.notAnalyzed.length === 0 ? "info" : "warn",
      `${context.index.analyzed.length} asset(s) analyzed, ${context.index.notAnalyzed.length} not analyzed`,
      [{ source: "advisor", pointer: "asset-index" }],
    ),
  );
  return findings;
}
