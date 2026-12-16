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
import { resolveCanonicalArtifacts } from "../canonical-artifacts.js";
import { runReadOnlyBridge } from "../command-bridge.js";
import {
  BACKUP_NAME_PATTERN,
  MAX_EXCERPT_CHARS,
  MAX_TEXT_FILE_BYTES,
  SKIP_DIRECTORIES,
  isDefinitionLine,
  isGeneratedFile,
  isSearchableFile,
  isSourceFile,
} from "../language.js";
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
import { findGraphNode, parseNodeTerm, searchDocumentSections } from "./search.js";
import { endpointReason } from "./work.js";

const MAX_SEARCH_FILES = 20_000;
const MAX_SEARCH_RESULTS = 40;
const MAX_JSON_RESULTS = 30;
const MATCHES_PER_FILE = 3;
const MAX_JSON_BYTES = 2 * 1024 * 1024;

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

// [::TICKET::] PX-510, PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-510|PX-523)' --for-spec --no-implementation-order`.
interface SearchResult {
  readonly hits: TextHit[];
  readonly jsonHits: JsonHit[];
  readonly sectionHits: ReturnType<typeof searchDocumentSections>;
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

/** Walk the selected roots and collect definitions before references. */
// [::TICKET::] PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-510|PX-522)' --for-spec --no-implementation-order`.
function searchText(
  root: string,
  term: string,
  roots: readonly string[],
): { hits: TextHit[]; truncated: boolean } {
  const needle = term.toLowerCase();
  const hits: TextHit[] = [];
  const seen = new Set<string>();
  let files = 0;
  let truncated = false;

  const scanFile = (full: string): void => {
    const relative = path.relative(root, full).split(path.sep).join("/");
    if (seen.has(relative)) return;
    if (isGeneratedFile(relative)) return;
    if (!isSearchableFile(full)) return;
    try {
      if (statSync(full).size > MAX_TEXT_FILE_BYTES) return;
    } catch {
      return;
    }
    seen.add(relative);
    files += 1;
    let text: string;
    try {
      text = readFileSync(full, "utf8");
    } catch {
      return;
    }
    let matches = 0;
    const lines = text.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? "";
      if (!line.toLowerCase().includes(needle)) continue;
      const excerpt = line.trim().replace(/\s+/g, " ").slice(0, MAX_EXCERPT_CHARS);
      hits.push({
        file: relative,
        line: index + 1,
        text: excerpt,
        definition: isDefinitionLine(line, term),
      });
      matches += 1;
      if (matches >= MATCHES_PER_FILE || hits.length >= MAX_SEARCH_RESULTS) break;
    }
  };

  const walk = (target: string): void => {
    if (files >= MAX_SEARCH_FILES || hits.length >= MAX_SEARCH_RESULTS) {
      truncated = true;
      return;
    }
    if (!existsSync(target)) return;
    let isTargetFile = false;
    try {
      isTargetFile = !statSync(target).isDirectory();
    } catch {
      return;
    }
    if (isTargetFile) {
      scanFile(target);
      return;
    }
    let entries: string[];
    try {
      entries = readdirSync(target);
    } catch {
      return;
    }
    for (const entry of entries.sort()) {
      if (files >= MAX_SEARCH_FILES || hits.length >= MAX_SEARCH_RESULTS) {
        truncated = true;
        return;
      }
      if (SKIP_DIRECTORIES.has(entry)) continue;
      if (BACKUP_NAME_PATTERN.test(entry)) continue;
      const full = path.join(target, entry);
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
      scanFile(full);
    }
  };
  for (const target of roots) walk(target);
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
// [::TICKET::] PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-510|PX-522)' --for-spec --no-implementation-order`.
function searchRoots(context: AnalyzerContext): string[] {
  const root = context.index.root;
  const shared = [
    path.join(root, "docs"),
    path.join(root, "specs"),
    path.join(root, ".claude", "scripts"),
    path.join(root, ".claude", "commands"),
  ];
  if (context.request.scope.kind === "file") {
    const absolute = resolveScopePath(root, context.request.scope.path);
    const owner = packageForPath(context.index, absolute);
    return [...new Set([absolute, ...(owner === null ? [] : [owner.directory]), ...shared])];
  }
  const packages = selectPackages(context.index, context.request.scope);
  const packageRoots =
    packages.length > 0
      ? packages.map((pkg) => pkg.directory)
      : context.request.scope.kind === "workspace"
        ? [root]
        : [];
  return [...new Set([...packageRoots, ...shared])];
}

/** Search the selected scope and order definitions first. */
// [::TICKET::] PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-510|PX-522)' --for-spec --no-implementation-order`.
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function searchAssets(context: AnalyzerContext, term: string): SearchResult {
  const roots = searchRoots(context);
  const text = searchText(context.index.root, term, roots);
  const sectionHits = searchDocumentSections(context.index.root, term, roots);
  const jsonFiles = [
    ...new Set([
      ...context.index.jsonAssets,
      ...context.index.analyzed.map((asset) => asset.path).filter((assetPath) => assetPath.endsWith(".json")),
    ]),
  ].filter((assetPath) => isPathInScope(context.index, context.request.scope, assetPath));
  const jsonHits = searchJson(context.index.root, term, jsonFiles).sort(
    (left, right) => Number(right.exact) - Number(left.exact),
  );
  if (context.request.scope.kind === "file") {
    const target = path
      .relative(context.index.root, resolveScopePath(context.index.root, context.request.scope.path))
      .split(path.sep)
      .join("/");
    const ordered = [
      ...text.hits.filter((hit) => hit.file === target),
      ...text.hits.filter((hit) => hit.file !== target),
    ];
    return {
      hits: ordered,
      jsonHits,
      sectionHits,
      truncated: text.truncated || jsonHits.length >= MAX_JSON_RESULTS,
    };
  }
  const ordered = [
    ...text.hits.filter((hit) => hit.definition && isSourceFile(hit.file)),
    ...text.hits.filter((hit) => hit.definition && !isSourceFile(hit.file)),
    ...text.hits.filter((hit) => !hit.definition && isSourceFile(hit.file)),
    ...text.hits.filter((hit) => !hit.definition && !isSourceFile(hit.file)),
  ];
  return {
    hits: ordered,
    jsonHits,
    sectionHits,
    truncated: text.truncated || jsonHits.length >= MAX_JSON_RESULTS,
  };
}

/** Find graph-node findings and bridge fallback status for N#### questions. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function nodeLookupFindings(context: AnalyzerContext, term: string): Finding[] {
  const nodeId = parseNodeTerm(term);
  if (nodeId === null) return [];
  const findings: Finding[] = [];
  const bridgeScript = ".claude/scripts/rfc-graph/query.js";
  const scriptExists = existsSync(path.join(context.index.root, bridgeScript));
  let observed = false;
  for (const pkg of selectPackages(context.index, context.request.scope)) {
    const artifacts = resolveCanonicalArtifacts(pkg.directory);
    if (artifacts.graph === null) continue;
    const hit = findGraphNode(context.index.root, artifacts.graph, nodeId);
    if (hit !== null) {
      observed = true;
      findings.push(
        createFinding(
          `explain-${term}-node-${pkg.id}-${nodeId}`,
          "explain",
          "info",
          `${hit.file}#${hit.pointer} node ${hit.id} ${hit.title} — observed in graph JSON`,
          { evidence: [{ source: hit.file, pointer: hit.pointer, excerpt: hit.excerpt }] },
        ),
      );
    }
    if (scriptExists) {
      const bridged = runReadOnlyBridge(context.index.root, {
        id: "rfc-graph-query",
        relativeScript: bridgeScript,
        args: [
          `--graph=${artifacts.graph}`,
          ...(artifacts.rfc === null ? [] : [`--source=${artifacts.rfc}`]),
          `--id=${nodeId}`,
          "--hops=1",
        ],
        timeoutMs: 5_000,
        maxOutputBytes: 64 * 1024,
      });
      if (bridged.ok) {
        observed = true;
        findings.push(
          createFinding(
            `explain-${term}-bridge-${pkg.id}`,
            "explain",
            "info",
            `${pkg.name}: read-only rfc-graph query returned node ${nodeId} evidence`,
            {
              evidence: [{
                source: path.relative(context.index.root, artifacts.graph).split(path.sep).join("/"),
                pointer: `node:${nodeId}`,
                command: bridged.command,
                excerpt: bridged.stdout.trim().replace(/\s+/g, " ").slice(0, MAX_EXCERPT_CHARS),
              }],
            },
          ),
        );
      } else {
        findings.push(
          createFinding(
            `explain-${term}-bridge-unknown-${pkg.id}`,
            "explain",
            "warn",
            `${pkg.name}: read-only rfc-graph bridge did not return node ${nodeId} evidence: ${bridged.reason ?? "unknown failure"}`,
            {
              evidence: [{
                source: path.relative(context.index.root, artifacts.graph).split(path.sep).join("/"),
                pointer: `node:${nodeId}`,
                command: bridged.command,
              }],
            },
          ),
        );
      }
    }
  }
  if (!scriptExists) {
    const firstPackage = selectPackages(context.index, context.request.scope)[0];
    const artifacts = firstPackage === undefined ? null : resolveCanonicalArtifacts(firstPackage.directory);
    const source =
      artifacts?.graph === null || artifacts?.graph === undefined
        ? bridgeScript
        : path.relative(context.index.root, artifacts.graph).split(path.sep).join("/");
    findings.push(
      createFinding(
        `explain-${term}-bridge-unavailable`,
        "explain",
        "info",
        `${observed ? "read-only rfc-graph bridge is unavailable; observed node evidence comes from graph JSON only" : "read-only rfc-graph bridge is unavailable and no graph node was observed"}`,
        { evidence: [{ source, pointer: `node:${nodeId}` }] },
      ),
    );
  }
  return findings;
}

/** Report why a package is stuck from its durable record. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
export function analyzeDiagnosis(context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  const selected = selectPackages(context.index, context.request.scope);
  const selectedIds = new Set(selected.map((pkg) => pkg.id));
  const boundarySource = (pkg: (typeof selected)[number]): string => {
    const directory = relativePackagePath(context.index, pkg);
    return directory === "." ? ".conver-boundary.json" : `${directory}/.conver-boundary.json`;
  };
  for (const pkg of selected) {
    const boundary = pkg.boundary;
    if (boundary === null) {
      findings.push(
        createFinding(
          `diagnosis-${pkg.id}`,
          "diagnosis",
          "warn",
          `${pkg.name}: no boundary state; the next command will adopt or start the boundary`,
          { evidence: [{ source: boundarySource(pkg), pointer: "/" }] },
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
            { evidence: [{ source: boundarySource(pkg), pointer: "reviewedSinceResolve" }], obligations: ["Complete /resolve-ticket before consolidate and find"] },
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
            { evidence: [{ source: boundarySource(pkg), pointer: "consolidate" }], obligations: ["Rerun consolidate or repair the boundary state"] },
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
            { evidence: [{ source: boundarySource(pkg), pointer: "find" }], obligations: ["Rerun find or repair the boundary state"] },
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
          { evidence: [{ source: boundarySource(pkg), pointer: "reviewedSinceResolve" }], obligations: ["Complete the missing boundary command before moving to the next package"] },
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
    const packageOwner =
      unfinished.record.packageId === null
        ? undefined
        : context.index.packages.find((pkg) => pkg.id === unfinished.record.packageId);
    const historyDirectory =
      packageOwner === undefined ? "." : relativePackagePath(context.index, packageOwner);
    const historySource =
      historyDirectory === "."
        ? ".conver-history.jsonl"
        : `${historyDirectory}/.conver-history.jsonl`;
    findings.push(
      createFinding(
        `diagnosis-unfinished-${command}`,
        "diagnosis",
        "warn",
        `the last ${command} run has a start but no finish (latest ${unfinished.record.at}; ${unfinished.count} unfinished run(s))`,
        { evidence: [{ source: historySource, pointer: unfinished.record.at }], obligations: ["Rerun the command and capture the failure"] },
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
  for (const session of context.index.sessions.slice(0, 10)) {
    findings.push(
      createFinding(
        `diagnosis-session-${session.sessionId ?? path.basename(session.file)}`,
        "diagnosis",
        session.status === "in_progress" ? "info" : "info",
        `session ${session.sessionId ?? path.basename(session.file)}: status=${session.status ?? "unknown"} phase=${session.phase ?? "unknown"} lastAction=${session.lastAction ?? "unknown"} lastExitReason=${session.lastExitReason ?? "unknown"}`,
        { evidence: [{ source: session.file, pointer: "phase" }] },
      ),
    );
  }
  const cycleReportFile = path.join(context.index.root, "CYCLE-REPORT.json");
  if (existsSync(cycleReportFile)) {
    try {
      const parsed = JSON.parse(readFileSync(cycleReportFile, "utf8")) as Record<string, unknown>;
      const cycleVerdict =
        parsed.cycleVerdict !== null && typeof parsed.cycleVerdict === "object" && !Array.isArray(parsed.cycleVerdict)
          ? (parsed.cycleVerdict as Record<string, unknown>)
          : null;
      const verdict = typeof cycleVerdict?.verdict === "string" ? cycleVerdict.verdict : "unknown";
      const components = Array.isArray(cycleVerdict?.components) ? cycleVerdict.components : [];
      const blocked = verdict === "blocked" || verdict === "unresolved" || components.length > 0;
      findings.push(
        createFinding(
          "diagnosis-cycle-report",
          "diagnosis",
          blocked ? "warn" : "info",
          `CYCLE-REPORT observed: cycle verdict=${verdict} components=${components.length}; advisory observation only, verify the stage graph before healing`,
          {
            evidence: [{ source: "CYCLE-REPORT.json", pointer: "/cycleVerdict", command: "read-only JSON read" }],
            obligations: ["Review CYCLE-REPORT.json and choose any repair decision explicitly"],
          },
        ),
      );
    } catch (error) {
      findings.push(
        createFinding(
          "diagnosis-cycle-report-unreadable",
          "diagnosis",
          "warn",
          `CYCLE-REPORT.json could not be parsed: ${error instanceof Error ? error.message : String(error)}`,
          { evidence: [{ source: "CYCLE-REPORT.json", pointer: "/" }] },
        ),
      );
    }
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
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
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
  const nodeFindings = nodeLookupFindings(context, term);
  if (result.hits.length === 0 && result.jsonHits.length === 0 && nodeFindings.length === 0) {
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
    ...result.sectionHits.map((hit, index) =>
      createFinding(
        `explain-${term}-section-${index + 1}`,
        "explain",
        "info",
        `${hit.file}:${hit.line} section "${hit.heading}" mentions "${term}"`,
        { evidence: [{ source: hit.file, pointer: `section:${hit.heading}`, excerpt: hit.excerpt }] },
      ),
    ),
    ...nodeFindings,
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
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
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
  for (const [index, hit] of result.sectionHits.entries()) {
    findings.push(
      createFinding(
        `asset-query-section-${index + 1}`,
        "asset-query",
        "info",
        `${hit.file}:${hit.line} section "${hit.heading}" mentions "${term}"`,
        { evidence: [{ source: hit.file, pointer: `section:${hit.heading}`, excerpt: hit.excerpt }] },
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
