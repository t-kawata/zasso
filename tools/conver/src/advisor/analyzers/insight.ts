// analyzers/insight.ts — diagnosis, explanation, planning and asset queries.
//
// Diagnosis reads the durable record (history, boundary, session, lock) rather
// than guessing why a package stopped. Explanation and asset queries search the
// selected package source first and then the workspace documents, so the answer
// names a definition instead of a documentation mention. JSON assets are
// reported by JSON pointer, which is the address a caller can act on.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import { isPackageEndpoint } from "../../boundary-state.js";
import { formulaTargetPaths } from "../formula.js";
import { isTerminalStatus, ticketKeyOf } from "../../ticket-status.js";
import {
  formatScope,
  isPathInScope,
  packageForPath,
  relativePackagePath,
  resolveScopePath,
  selectPackages,
} from "../scope-closure.js";
import type { AnalyzerContext, Finding } from "../types.js";
import { endpointReason } from "./work.js";

const MAX_SEARCH_FILES = 20_000;
const MAX_SEARCH_RESULTS = 40;
const MAX_JSON_RESULTS = 30;
const MATCHES_PER_FILE = 3;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const SEARCH_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".vue", ".rs", ".md"]);
const BACKUP_NAME = /(?:\.(?:bak|old|orig|backup)$)|(?:\.\d{4}-\d{2}-\d{2}T)|(?:\.pre[-.])|(?:\.before\.)/i;

/** True for implementation source rather than a document or backup. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function isSourceFile(file: string): boolean {
  return path.extname(file) !== ".md";
}

// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
interface TextHit {
  readonly file: string;
  readonly line: number;
  readonly text: string;
  readonly definition: boolean;
}

// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
interface JsonHit {
  readonly file: string;
  readonly pointer: string;
  readonly excerpt: string;
  readonly exact: boolean;
}

// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
interface SearchResult {
  readonly hits: TextHit[];
  readonly jsonHits: JsonHit[];
  readonly truncated: boolean;
}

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

/** Escape a term for a literal regular expression. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function escapeRegExp(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** True when a source line defines the term rather than mentioning it. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function isDefinition(line: string, term: string): boolean {
  const name = escapeRegExp(term);
  const rust = new RegExp(
    `\\b(?:pub(?:\\([^)]*\\))?\\s+)?(?:struct|enum|trait|fn|type|const|static|mod|union)\\s+${name}\\b`,
  );
  const script = new RegExp(
    `\\b(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?(?:function|class|interface|type|const|let|var|enum)\\s+${name}\\b`,
  );
  return rust.test(line) || script.test(line);
}

/** Walk the selected roots and collect definitions before references. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function searchText(
  root: string,
  term: string,
  directories: readonly string[],
): { hits: TextHit[]; truncated: boolean } {
  const needle = term.toLowerCase();
  const hits: TextHit[] = [];
  const seen = new Set<string>();
  let files = 0;
  let truncated = false;
  const walk = (directory: string): void => {
    if (files >= MAX_SEARCH_FILES || hits.length >= MAX_SEARCH_RESULTS) {
      truncated = true;
      return;
    }
    if (!existsSync(directory)) return;
    let entries: string[];
    try {
      entries = readdirSync(directory);
    } catch {
      return;
    }
    for (const entry of entries.sort()) {
      if (files >= MAX_SEARCH_FILES || hits.length >= MAX_SEARCH_RESULTS) {
        truncated = true;
        return;
      }
      if (["node_modules", "target", ".git", "dist", ".conver", "archive", "backups"].includes(entry)) continue;
      if (BACKUP_NAME.test(entry)) continue;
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
      const relative = path.relative(root, full);
      if (seen.has(relative)) continue;
      seen.add(relative);
      files += 1;
      let text: string;
      try {
        text = readFileSync(full, "utf8");
      } catch {
        continue;
      }
      let matches = 0;
      const lines = text.split("\n");
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index] ?? "";
        if (!line.toLowerCase().includes(needle)) continue;
        hits.push({ file: relative, line: index + 1, text: line.trim(), definition: isDefinition(line, term) });
        matches += 1;
        if (matches >= MATCHES_PER_FILE || hits.length >= MAX_SEARCH_RESULTS) break;
      }
    }
  };
  for (const directory of directories) walk(directory);
  return { hits, truncated };
}

/** The JSON pointer for one path segment. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function pointerSegment(segment: string): string {
  return segment.replace(/~/g, "~0").replace(/\//g, "~1");
}

/** Search parsed JSON keys and string values, reporting an actionable pointer. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function searchJson(root: string, term: string, files: readonly string[]): JsonHit[] {
  const needle = term.toLowerCase();
  const hits: JsonHit[] = [];
  for (const relative of files) {
    if (hits.length >= MAX_JSON_RESULTS) break;
    const file = path.join(root, relative);
    if (!existsSync(file)) continue;
    let text: string;
    try {
      if (statSync(file).size > MAX_JSON_BYTES) continue;
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    let value: unknown;
    try {
      value = JSON.parse(text) as unknown;
    } catch {
      continue;
    }
    const visit = (node: unknown, pointer: string): void => {
      if (hits.length >= MAX_JSON_RESULTS) return;
      if (typeof node === "string") {
        if (node.toLowerCase().includes(needle)) {
          hits.push({
            file: relative,
            pointer: pointer === "" ? "/" : pointer,
            excerpt: node.slice(0, 160),
            exact: node.toLowerCase() === needle,
          });
        }
        return;
      }
      if (Array.isArray(node)) {
        node.forEach((entry, index) => visit(entry, `${pointer}/${index}`));
        return;
      }
      if (node !== null && typeof node === "object") {
        for (const [key, entry] of Object.entries(node)) {
          const childPointer = `${pointer}/${pointerSegment(key)}`;
          if (key.toLowerCase().includes(needle)) {
            hits.push({
              file: relative,
              pointer: childPointer,
              excerpt: key,
              exact: key.toLowerCase() === needle,
            });
            if (hits.length >= MAX_JSON_RESULTS) return;
          }
          visit(entry, childPointer);
        }
      }
    };
    visit(value, "");
  }
  return hits;
}

/** The search roots for a scope: selected packages first, then shared documents. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function searchRoots(context: AnalyzerContext): string[] {
  const shared = [
    path.join(context.index.root, "docs"),
    path.join(context.index.root, "specs"),
    path.join(context.index.root, ".claude", "scripts"),
    path.join(context.index.root, ".claude", "commands"),
  ];
  if (context.request.scope.kind === "file") {
    return [resolveScopePath(context.index.root, context.request.scope.path), ...shared];
  }
  const packages = selectPackages(context.index, context.request.scope);
  return [
    ...(packages.length > 0 ? packages.map((pkg) => pkg.directory) : [context.index.root]),
    ...shared,
  ];
}

/** Search the selected scope and order definitions first. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function searchAssets(context: AnalyzerContext, term: string): SearchResult {
  const text = searchText(context.index.root, term, searchRoots(context));
  const jsonFiles = context.index.analyzed
    .map((asset) => asset.path)
    .filter(
      (assetPath) =>
        assetPath.endsWith(".json") &&
        isPathInScope(context.index, context.request.scope, assetPath),
    );
  const jsonHits = searchJson(context.index.root, term, jsonFiles).sort(
    (left, right) => Number(right.exact) - Number(left.exact),
  );
  const ordered = [
    ...text.hits.filter((hit) => hit.definition && isSourceFile(hit.file)),
    ...text.hits.filter((hit) => hit.definition && !isSourceFile(hit.file)),
    ...text.hits.filter((hit) => !hit.definition && isSourceFile(hit.file)),
    ...text.hits.filter((hit) => !hit.definition && !isSourceFile(hit.file)),
  ];
  return {
    hits: ordered,
    jsonHits,
    truncated: text.truncated || jsonHits.length >= MAX_JSON_RESULTS,
  };
}

/** Report why a package is stuck from its durable record. */
export function analyzeDiagnosis(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  const selected = selectPackages(context.index, context.request.scope);
  const selectedIds = new Set(selected.map((pkg) => pkg.id));
  for (const pkg of selected) {
    const boundary = pkg.boundary;
    if (boundary === null) {
      findings.push(
        createFinding(
          `diagnosis-${pkg.id}`,
          "diagnosis",
          "warn",
          `${pkg.name}: no boundary state; the next command will adopt or start the boundary`,
          { evidence: [{ source: pkg.path, pointer: ".conver-boundary.json" }] },
        ),
      );
    } else {
      if (boundary.reviewedSinceResolve > 0) {
        findings.push(
          createFinding(
            `diagnosis-${pkg.id}-resolve`,
            "diagnosis",
            "warn",
            `${pkg.name}: pending resolve (reviewedSinceResolve=${boundary.reviewedSinceResolve}) blocks the boundary`,
            { evidence: [{ source: pkg.path, pointer: ".conver-boundary.json#reviewedSinceResolve" }], obligations: ["Complete /resolve-ticket before consolidate and find"] },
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
            { evidence: [{ source: pkg.path, pointer: ".conver-boundary.json#consolidate" }], obligations: ["Rerun consolidate or repair the boundary state"] },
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
            { evidence: [{ source: pkg.path, pointer: ".conver-boundary.json#find" }], obligations: ["Rerun find or repair the boundary state"] },
          ),
        );
      }
    }
    const hasSpecificBoundaryFinding =
      boundary !== null &&
      (boundary.reviewedSinceResolve > 0 ||
        boundary.consolidate?.status === "IN_PROGRESS" ||
        boundary.find?.status === "IN_PROGRESS");
    if (
      pkg.tickets !== null &&
      pkg.pending === 0 &&
      !isPackageEndpoint(pkg.tickets, pkg.boundary) &&
      !hasSpecificBoundaryFinding
    ) {
      findings.push(
        createFinding(
          `diagnosis-${pkg.id}-endpoint`,
          "diagnosis",
          "warn",
          `${pkg.name}: terminal ticket set is not an endpoint — ${endpointReason(pkg)}`,
          { evidence: [{ source: pkg.path, pointer: ".conver-boundary.json" }], obligations: ["Complete the missing boundary command before moving to the next package"] },
        ),
      );
    }
  }
  const starts = new Map<string, { record: (typeof context.index.history)[number]; finished: boolean }>();
  for (const record of context.index.history) {
    if (record.packageId === null && context.request.scope.kind !== "workspace") continue;
    if (record.packageId !== null && !selectedIds.has(record.packageId)) continue;
    const runKey = record.runId ?? `${record.at}:${record.command}`;
    if (record.event === "start") {
      starts.set(runKey, { record, finished: false });
    } else if (record.event === "finish" || record.event === "complete") {
      const start = starts.get(runKey);
      if (start !== undefined) starts.set(runKey, { ...start, finished: true });
    }
  }
  const unfinishedByCommand = new Map<
    string,
    { record: (typeof context.index.history)[number]; count: number }
  >();
  for (const start of starts.values()) {
    if (start.finished) continue;
    const existing = unfinishedByCommand.get(start.record.command);
    if (existing === undefined || start.record.at > existing.record.at) {
      unfinishedByCommand.set(start.record.command, {
        record: start.record,
        count: (existing?.count ?? 0) + 1,
      });
    } else {
      unfinishedByCommand.set(start.record.command, {
        record: existing.record,
        count: existing.count + 1,
      });
    }
  }
  for (const [command, unfinished] of unfinishedByCommand) {
    findings.push(
      createFinding(
        `diagnosis-unfinished-${command}`,
        "diagnosis",
        "warn",
        `the last ${command} run has a start but no finish (latest ${unfinished.record.at}; ${unfinished.count} unfinished run(s))`,
        { evidence: [{ source: unfinished.record.packageId ?? "workspace", pointer: unfinished.record.at }], obligations: ["Rerun the command and capture the failure"] },
      ),
    );
  }
  const failedSessions = context.index.sessions.filter(
    (session) => (session.consecutiveFailures ?? 0) > 0,
  );
  if (failedSessions.length > 0) {
    findings.push(
      createFinding(
        "diagnosis-sessions-failed",
        "diagnosis",
        "warn",
        `${failedSessions.length} session record(s) have consecutive failures: ${failedSessions
          .slice(0, 10)
          .map((session) => `${session.sessionId ?? path.basename(session.file)}=${session.consecutiveFailures}`)
          .join(", ")}`,
        { evidence: failedSessions.slice(0, 10).map((session) => ({
          source: session.file,
          pointer: "watcherBackoff.consecutiveFailures",
        })) },
      ),
    );
  }
  const foreignSessions = context.index.sessions.filter(
    (session) => session.workspaceRoot !== undefined && session.workspaceRoot !== context.index.root,
  );
  if (foreignSessions.length > 0) {
    findings.push(
      createFinding(
        "diagnosis-sessions-foreign",
        "diagnosis",
        "warn",
        `${foreignSessions.length} session record(s) were written on a different workspace root ` +
          `(workspaceRoot=${foreignSessions[0]?.workspaceRoot ?? "?"}); their activity may be stale`,
        { evidence: foreignSessions.slice(0, 10).map((session) => ({
          source: session.file,
          pointer: "workspaceRoot",
        })), obligations: ["Confirm the session record belongs to this working tree before trusting its status"] },
      ),
    );
  }
  for (const lock of context.index.locks) {
    findings.push(
      createFinding(
        `diagnosis-lock-${path.basename(lock.file)}`,
        "diagnosis",
        "info",
        `lock ${lock.file} records pid=${lock.pid ?? "?"} heartbeat=${lock.heartbeatAt ?? "?"}`,
        { evidence: [{ source: lock.file, pointer: "pid/heartbeatAt" }] },
      ),
    );
  }
  if (findings.length === 0) {
    findings.push(
      createFinding("diagnosis-clean", "diagnosis", "info", "no stuck package or session was detected", { evidence: [
        { source: ".conver", pointer: "boundary/history/session" },
      ] }),
    );
  }
  return findings;
}

/** Find where a question term is defined or used. */
export function analyzeExplain(context: AnalyzerContext): Finding[] {
  const term = context.question.trim() === "" ? readScopeTerm(context) : context.question.trim();
  if (term === "") {
    return [
      createFinding("explain-empty", "explain", "warn", "no question or scope term was supplied", { evidence: [
        { source: "advisor", pointer: "--question" },
      ] }),
    ];
  }
  const result = searchAssets(context, term);
  if (result.hits.length === 0 && result.jsonHits.length === 0) {
    return [
      createFinding(
        `explain-${term}`,
        "explain",
        "warn",
        `no definition or reference was found for "${term}" in ${formatScope(context.request.scope)}`,
        { evidence: [{ source: "packages + docs + specs", pointer: term }] },
      ),
    ];
  }
  const findings = [
    ...result.hits.map((hit, index) =>
      createFinding(
        `explain-${term}-${index + 1}`,
        "explain",
        "info",
        `${hit.file}:${hit.line} ${hit.definition ? "defines" : "mentions"} "${term}"`,
        { evidence: [{ source: hit.file, pointer: String(hit.line), excerpt: hit.text }] },
      ),
    ),
    ...result.jsonHits.map((hit, index) =>
      createFinding(
        `explain-${term}-json-${index + 1}`,
        "explain",
        "info",
        `${hit.file}#${hit.pointer} mentions "${term}"`,
        { evidence: [{ source: hit.file, pointer: hit.pointer, excerpt: hit.excerpt }] },
      ),
    ),
  ];
  if (result.truncated) {
    findings.push(
      createFinding(
        `explain-${term}-truncated`,
        "explain",
        "warn",
        `the search stopped after ${result.hits.length} text hit(s); narrow --scope for exhaustive results`,
        { evidence: [{ source: "advisor", pointer: "search cap" }] },
      ),
    );
  }
  return findings;
}

/** The scope's natural search term when no question is supplied. */
// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
function readScopeTerm(context: AnalyzerContext): string {
  if (context.request.scope.kind === "file") return path.basename(context.request.scope.path);
  if (context.request.scope.kind === "package") return context.request.scope.packageId;
  return "";
}

/** Plan the smallest package set and the facts that drive it. */
export function analyzePlanning(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  const packages = selectPackages(context.index, context.request.scope);
  if (packages.length === 0) {
    return [
      createFinding("planning-empty", "planning", "warn", `the scope ${formatScope(context.request.scope)} selects no package`, { evidence: [
        { source: "WORKSPACIFY-IMPLEMENTATION-ORDER.json", pointer: "implementationOrder.levels" },
      ] }),
    ];
  }
  for (const pkg of packages) {
    const contracts = context.index.contracts.filter((contract) => contract.packageId === pkg.id);
    const uncovered = contracts.filter((contract) => !contract.covered);
    const units = context.index.boundaryUnits.filter((unit) => unit.packageId === pkg.id);
    const formulas = context.index.formulas.filter((formula) => formula.packageId === pkg.id);
    const pending = pkg.tickets === null
      ? []
      : pkg.tickets.phases.flatMap((phase) =>
          phase.tickets
            .filter((ticket) => !isTerminalStatus(ticket.status))
            .map((ticket) => ticketKeyOf(phase.id, ticket.id)),
        );
    const obligations: string[] = [];
    if (uncovered.length > 0) {
      obligations.push(
        `Add tests for ${uncovered.slice(0, 10).map((contract) => `${contract.ticketKey}/${contract.id}`).join(", ")}`,
      );
    }
    const counterparts = units.filter((unit) => unit.counterpart !== undefined);
    if (counterparts.length > 0) {
      obligations.push(
        `Satisfy ${counterparts.slice(0, 5).map((unit) => `${unit.unitId}->${unit.counterpart}`).join(", ")}`,
      );
    }
    const crossPackage = formulas.filter((formula) => {
      const owner = formulaTargetPaths(context.index, formula)
        .map((candidate) => packageForPath(context.index, candidate))
        .find((candidate) => candidate !== null);
      if (owner !== undefined && owner !== null) return owner.id !== pkg.id;
      return formula.implementationPath !== "" &&
        !formula.implementationPath.startsWith(relativePackagePath(context.index, pkg));
    });
    if (crossPackage.length > 0) {
      obligations.push(
        `Realize cross-package formula(s) ${crossPackage.slice(0, 5).map((formula) => `${formula.id}@${formula.implementationSymbol || formula.implementationPath}`).join(", ")}`,
      );
    }
    findings.push(
      createFinding(
        `planning-${pkg.id}`,
        "planning",
        uncovered.length > 0 ? "warn" : "info",
        `${pkg.name}: pending ${pending.length}${
          pending.length > 0 ? ` (${pending.slice(0, 20).join(", ")}${pending.length > 20 ? ", …" : ""})` : ""
        }, contracts ${contracts.length} uncovered ${uncovered.length}, ` +
          `boundary units ${units.length} (${counterparts.length} with counterpart), formulas ${formulas.length}, scope ${relativePackagePath(context.index, pkg)}`,
        { evidence: [
          { source: `${relativePackagePath(context.index, pkg)}/Tickets.json`, pointer: "phases" },
          { source: `${relativePackagePath(context.index, pkg)}/.conver-boundary.json`, pointer: "reviewedSinceResolve" },
        ], obligations: obligations },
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
      createFinding("asset-query-empty", "asset-query", "warn", "no question was supplied for the asset query", { evidence: [
        { source: "advisor", pointer: "--question" },
      ] }),
    ];
  }
  const result = searchAssets(context, term);
  const findings: Finding[] = [];
  for (const [index, hit] of result.jsonHits.entries()) {
    findings.push(
      createFinding(
        `asset-query-json-${index + 1}`,
        "asset-query",
        "info",
        `${hit.file}#${hit.pointer} matches "${term}"`,
        { evidence: [{ source: hit.file, pointer: hit.pointer, excerpt: hit.excerpt }] },
      ),
    );
  }
  for (const [index, hit] of result.hits.entries()) {
    findings.push(
      createFinding(
        `asset-query-${index + 1}`,
        "asset-query",
        "info",
        `${hit.file}:${hit.line} ${hit.definition ? "defines" : "mentions"} "${term}"`,
        { evidence: [{ source: hit.file, pointer: String(hit.line), excerpt: hit.text }] },
      ),
    );
  }
  if (findings.length === 0) {
    return [
      createFinding(`asset-query-${term}`, "asset-query", "warn", `no asset mentions "${term}" in ${formatScope(context.request.scope)}`, { evidence: [
        { source: "workspace", pointer: term },
      ] }),
    ];
  }
  if (result.truncated) {
    findings.push(
      createFinding(
        "asset-query-truncated",
        "asset-query",
        "warn",
        `the search stopped after ${findings.length} hit(s); narrow --scope for exhaustive results`,
        { evidence: [{ source: "advisor", pointer: "search cap" }] },
      ),
    );
  }
  return findings;
}
