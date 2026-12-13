// analyzers/insight.ts — diagnosis, explanation, planning and asset queries.
//
// Diagnosis reads the durable record (history, boundary, session) rather than
// guessing why a package stopped. Explanation and asset queries search the
// repository deterministically and cite file:line.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import type { AnalyzerContext, Finding, IndexedPackage } from "../types.js";

const MAX_SEARCH_FILES = 2_000;
const MAX_SEARCH_RESULTS = 20;
const SEARCH_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".vue", ".rs", ".md", ".json"]);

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

/** The packages a scope selects. Kept local so insight does not depend on work.ts. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function selectPackages(context: AnalyzerContext): IndexedPackage[] {
  const scope = context.request.scope;
  if (scope.kind === "workspace") return context.index.packages;
  if (scope.kind === "package") {
    const exact = context.index.packages.filter(
      (pkg) => pkg.id === scope.packageId || pkg.name === scope.packageId,
    );
    return exact.length > 0 ? exact : context.index.packages.filter((pkg) => pkg.name.includes(scope.packageId));
  }
  if (scope.kind === "file") {
    return context.index.packages.filter((pkg) => scope.path.startsWith(pkg.directory));
  }
  return context.index.packages;
}

/** A deterministic text search with a hard file and result bound. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function searchText(
  root: string,
  term: string,
  directories: readonly string[],
): Array<{ file: string; line: number; text: string }> {
  if (term.trim() === "") return [];
  const needle = term.toLowerCase();
  const results: Array<{ file: string; line: number; text: string }> = [];
  let files = 0;
  const walk = (directory: string): void => {
    if (files >= MAX_SEARCH_FILES || results.length >= MAX_SEARCH_RESULTS) return;
    if (!existsSync(directory)) return;
    let entries: string[];
    try {
      entries = readdirSync(directory);
    } catch {
      return;
    }
    for (const entry of entries.sort()) {
      if (files >= MAX_SEARCH_FILES || results.length >= MAX_SEARCH_RESULTS) return;
      if (entry === "node_modules" || entry === "target" || entry === ".git" || entry === "dist") continue;
      const full = path.join(directory, entry);
      let isDirectory = false;
      try {
        isDirectory = statSync(full).isDirectory();
      } catch {
        continue;
      }
      if (isDirectory) {
        walk(full);
        continue;
      }
      if (!SEARCH_EXTENSIONS.has(path.extname(entry))) continue;
      files += 1;
      let text: string;
      try {
        text = readFileSync(full, "utf8");
      } catch {
        continue;
      }
      const lines = text.split("\n");
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index] ?? "";
        if (!line.toLowerCase().includes(needle)) continue;
        results.push({ file: path.relative(root, full), line: index + 1, text: line.trim() });
        if (results.length >= MAX_SEARCH_RESULTS) return;
        break;
      }
    }
  };
  for (const relative of directories) walk(path.join(root, relative));
  return results;
}

/** Report why a package is stuck from its durable record. */
export function analyzeDiagnosis(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  for (const pkg of selectPackages(context)) {
    const boundary = pkg.boundary;
    if (boundary === null) {
      findings.push(
        createFinding(
          `diagnosis-${pkg.id}`,
          "diagnosis",
          "warn",
          `${pkg.name}: no boundary state; the next command will adopt or start the boundary`,
          [{ source: pkg.directory, pointer: ".conver-boundary.json" }],
        ),
      );
    } else {
      if (boundary.reviewedSinceResolve > 0 && boundary.consolidate === null) {
        findings.push(
          createFinding(
            `diagnosis-${pkg.id}-resolve`,
            "diagnosis",
            "warn",
            `${pkg.name}: pending resolve (reviewedSinceResolve=${boundary.reviewedSinceResolve}) blocks the boundary`,
            [{ source: pkg.directory, pointer: ".conver-boundary.json#reviewedSinceResolve" }],
            ["Complete /resolve-ticket before consolidate and find"],
          ),
        );
      }
      if (boundary.consolidate?.status === "IN_PROGRESS") {
        findings.push(
          createFinding(
            `diagnosis-${pkg.id}-consolidate`,
            "diagnosis",
            "violation",
            `${pkg.name}: consolidate is IN_PROGRESS; the previous run did not finish`,
            [{ source: pkg.directory, pointer: ".conver-boundary.json#consolidate" }],
            ["Rerun consolidate or repair the boundary state"],
          ),
        );
      }
      if (boundary.find?.status === "IN_PROGRESS") {
        findings.push(
          createFinding(
            `diagnosis-${pkg.id}-find`,
            "diagnosis",
            "violation",
            `${pkg.name}: find is IN_PROGRESS; the previous run did not finish`,
            [{ source: pkg.directory, pointer: ".conver-boundary.json#find" }],
            ["Rerun find or repair the boundary state"],
          ),
        );
      }
    }
    const last = [...context.index.history]
      .reverse()
      .find((record) => record.packageId === pkg.id);
    if (last !== undefined && last.event === "start") {
      findings.push(
        createFinding(
          `diagnosis-${pkg.id}-unfinished`,
          "diagnosis",
          "warn",
          `${pkg.name}: the last command ${last.command} has a start but no finish (${last.at})`,
          [{ source: `${pkg.id}/.conver-history.jsonl`, pointer: last.at }],
          ["Rerun the command and capture the failure"],
        ),
      );
    }
  }
  for (const session of context.index.sessions) {
    if ((session.consecutiveFailures ?? 0) > 0) {
      findings.push(
        createFinding(
          `diagnosis-session-${path.basename(session.file)}`,
          "diagnosis",
          "warn",
          `session ${session.sessionId ?? path.basename(session.file)} has ${session.consecutiveFailures} consecutive failure(s)`,
          [{ source: session.file, pointer: "watcherBackoff.consecutiveFailures" }],
        ),
      );
    }
  }
  if (findings.length === 0) {
    findings.push(
      createFinding("diagnosis-clean", "diagnosis", "info", "no stuck package or session was detected", [
        { source: ".conver", pointer: "boundary/history/session" },
      ]),
    );
  }
  return findings;
}

/** Find where a question term is defined or used. */
export function analyzeExplain(context: AnalyzerContext): Finding[] {
  const term = context.question.trim() === "" ? readScopeTerm(context) : context.question;
  const hits = searchText(context.index.root, term, ["src", ".claude/scripts", ".claude/commands", "docs", "specs"]);
  if (hits.length === 0) {
    return [
      createFinding(
        `explain-${term}`,
        "explain",
        "warn",
        `no definition or reference was found for "${term}"`,
        [{ source: "src", pointer: term }],
      ),
    ];
  }
  return hits.map((hit, index) =>
    createFinding(
      `explain-${term}-${index + 1}`,
      "explain",
      "info",
      `${hit.file}:${hit.line} mentions "${term}"`,
      [{ source: hit.file, pointer: String(hit.line), excerpt: hit.text }],
    ),
  );
}

/** The scope's natural search term when no question is supplied. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function readScopeTerm(context: AnalyzerContext): string {
  if (context.request.scope.kind === "file") return path.basename(context.request.scope.path);
  if (context.request.scope.kind === "package") return context.request.scope.packageId;
  return "";
}

/** Plan the smallest package/file set for the selected scope. */
export function analyzePlanning(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  const packages = selectPackages(context);
  if (packages.length === 0) {
    return [
      createFinding("planning-empty", "planning", "warn", "the scope selects no package", [
        { source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" },
      ]),
    ];
  }
  for (const pkg of packages) {
    const contracts = context.index.contracts.filter((contract) => contract.packageId === pkg.id);
    const uncovered = contracts.filter((contract) => !contract.covered);
    findings.push(
      createFinding(
        `planning-${pkg.id}`,
        "planning",
        uncovered.length > 0 ? "warn" : "info",
        `${pkg.name}: pending ${pkg.pending}, contracts ${contracts.length}, uncovered ${uncovered.length}, scope ${pkg.directory}`,
        [
          { source: pkg.directory, pointer: "Tickets.json" },
          { source: pkg.directory, pointer: ".conver-boundary.json" },
        ],
        uncovered.map((contract) => `Add a test for ${contract.ticketKey}/${contract.id}`),
      ),
    );
  }
  return findings;
}

/** Search JSON, Markdown, code and docs for the requested term. */
export function analyzeAssetQuery(context: AnalyzerContext): Finding[] {
  const term = context.question.trim();
  if (term === "") {
    return [
      createFinding("asset-query-empty", "asset-query", "warn", "no question was supplied for the asset query", [
        { source: "advisor", pointer: "--question" },
      ]),
    ];
  }
  const hits = searchText(context.index.root, term, ["src", ".claude", "docs", "specs"]);
  if (hits.length === 0) {
    return [
      createFinding(`asset-query-${term}`, "asset-query", "warn", `no asset mentions "${term}"`, [
        { source: "workspace", pointer: term },
      ]),
    ];
  }
  return hits.map((hit, index) =>
    createFinding(
      `asset-query-${term}-${index + 1}`,
      "asset-query",
      "info",
      `${hit.file}:${hit.line} matches "${term}"`,
      [{ source: hit.file, pointer: String(hit.line), excerpt: hit.text }],
    ),
  );
}
