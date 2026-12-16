// asset-index.ts — one deterministic read of every conver asset.
//
// The index is the adviser's only fact source. A file that exists but cannot be
// read is recorded in notAnalyzed rather than silently skipped; a missing
// manifest fails closed because no honest advice can be given without it.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
} from "node:fs";
import path from "node:path";

import { readBoundaryState } from "../boundary-state.js";
import { isTerminalStatus, ticketKeyOf } from "../ticket-status.js";
import { pendingTicketsOf } from "../tickets.js";
import type { Ticket, TicketsJson } from "../tickets.js";
import type { WorkspacePackage } from "../workspace.js";
import {
  BACKUP_NAME_PATTERN,
  MAX_TEXT_FILE_BYTES,
  SEARCH_EXTENSIONS,
  SKIP_DIRECTORIES,
  isGeneratedFile,
  isStubMarkerLine,
} from "./language.js";
import { isPathWithin } from "./scope-closure.js";
import { loadWorkspaceModel } from "./workspace-loader.js";
import type {
  AnalyzedAsset,
  AssetIndex,
  ContractRecord,
  ReportQualification,
  CrimeRecord,
  DistributionUnitRecord,
  FormulaRecord,
  HistoryRecord,
  IncompleteInput,
  IndexedPackage,
  LockRecord,
  NotAnalyzedAsset,
  SessionSummary,
  StubRecord,
} from "./types.js";
import { AdvisorError } from "./types.js";

const MAX_STUB_FILES = 20_000;
const MAX_STUBS = 20_000;
const MAX_HISTORY_RECORDS = 10_000;
const MAX_JSON_ASSETS = 5_000;
const MAX_JSON_ASSET_BYTES = 2 * 1024 * 1024;
const MAX_TEST_SCAN_FILES = 20_000;
const STUB_DIRECTORIES = ["src", "tests", "test", "scripts", ".claude/scripts", ".claude/commands", "docs", "specs"];
const DOC_DIRECTORIES = ["docs", "specs"];
const ROOT_ASSETS = [
  "SYSTEM-DESIGN.md",
  "SYSTEM-DESIGN-sequences.json",
  "SEQUENCES.json",
  "SEQUENCES.md",
  "SEQUENCES-DISTRIBUTIONS.json",
  "SMOOTH-SEQUENCES.json",
  "SMOOTH-VERDICT.json",
  "RFC.md",
  "RFC-SEED.md",
  "RFC-GRAPH.json",
  "RFC-Dirs-Tree.json",
  "RFC-STEP-CONTRACTS.json",
  "RFC-FORMULAS.json",
  "Tickets.json",
  "Malfeasance.json",
  "OMISSION-DISPOSITIONS.json",
  "CRYSTALIZE-Status.json",
  "DRILL-REPORT.json",
  "DESIGN-AMENDMENT-QUEUE.json",
  "CYCLE-REPORT.json",
  "TEST-INDEX.json",
  "CONTRACT-INVENTORY.json",
  "CONTRACT-COVERAGE.json",
] as const;
const VERIFIES_RE = /@verifies\s+([A-Za-z0-9_|./#-]+)/g;

/** sha256 of a file's text, short enough to read in a report. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function hashText(text: string): string {
  return "sha256:" + createHash("sha256").update(text).digest("hex").slice(0, 16);
}

/** Read a JSON file and record the failure reason for the caller. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function readJsonFile(file: string): { ok: true; value: unknown } | { ok: false; reason: string } {
  try {
    return { ok: true, value: JSON.parse(readFileSync(file, "utf8")) as unknown };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

/** Read every JSONL record, tolerating a malformed line as an explicit gap. */
// [::TICKET::] PX-508, PX-509, PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510|PX-522)' --for-spec --no-implementation-order`.
function readHistory(
  root: string,
  file: string,
  packageId: string | null,
  notAnalyzed: NotAnalyzedAsset[],
  records: HistoryRecord[],
): void {
  if (!existsSync(file)) return;
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    notAnalyzed.push({
      path: path.relative(root, file).split(path.sep).join("/"),
      reason: error instanceof Error ? error.message : String(error),
      consequence: "history events in this file cannot be determined",
    });
    return;
  }
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    try {
      const record = JSON.parse(line) as Record<string, unknown>;
      records.push({
        at: typeof record.at === "string" ? record.at : "",
        event: typeof record.event === "string" ? record.event : "",
        command: typeof record.command === "string" ? record.command : "",
        packageId: typeof record.packageId === "string" ? record.packageId : packageId,
        ...(typeof record.status === "string" ? { status: record.status } : {}),
        ...(typeof record.runId === "string" ? { runId: record.runId } : {}),
        ...(typeof record.ticketKey === "string" ? { ticketKey: record.ticketKey } : {}),
        ...(typeof record.stage === "string" ? { stage: record.stage } : {}),
      });
      if (records.length >= MAX_HISTORY_RECORDS) return;
    } catch {
      notAnalyzed.push({
        path: path.relative(root, file).split(path.sep).join("/"),
        reason: "malformed JSONL record",
        consequence: "later history events in this file cannot be determined",
      });
      return;
    }
  }
}

/** Read session records; a malformed record is an explicit gap. */
// [::TICKET::] PX-508, PX-509, PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510|PX-522)' --for-spec --no-implementation-order`.
function readSessions(root: string, notAnalyzed: NotAnalyzedAsset[]): SessionSummary[] {
  const directory = path.join(root, ".conver", "sessions");
  if (!existsSync(directory)) return [];
  const sessions: SessionSummary[] = [];
  for (const name of readdirSync(directory).sort()) {
    if (!name.endsWith(".json")) continue;
    const file = path.join(directory, name);
    const parsed = readJsonFile(file);
    if (!parsed.ok) {
      notAnalyzed.push({
        path: path.relative(root, file).split(path.sep).join("/"),
        reason: parsed.reason,
        consequence: "session activity in this record cannot be determined",
      });
      continue;
    }
    const record = parsed.value as Record<string, unknown>;
    const backoff = record.watcherBackoff as Record<string, unknown> | undefined;
    sessions.push({
      file: path.relative(root, file).split(path.sep).join("/"),
      ...(typeof record.sessionId === "string" ? { sessionId: record.sessionId } : {}),
      ...(typeof record.status === "string" ? { status: record.status } : {}),
      ...(typeof record.updatedAt === "string" ? { updatedAt: record.updatedAt } : {}),
      ...(typeof record.workspaceRoot === "string" ? { workspaceRoot: record.workspaceRoot } : {}),
      ...(typeof record.workspaceName === "string" ? { workspaceName: record.workspaceName } : {}),
      ...(typeof record.lastAction === "string" ? { lastAction: record.lastAction } : {}),
      ...(typeof record.lastExitReason === "string" ? { lastExitReason: record.lastExitReason } : {}),
      ...(typeof record.phase === "string" ? { phase: record.phase } : {}),
      ...(typeof backoff?.consecutiveFailures === "number"
        ? { consecutiveFailures: backoff.consecutiveFailures }
        : {}),
      ...(typeof backoff?.nextTickNotBefore === "string" || backoff?.nextTickNotBefore === null
        ? { nextTickNotBefore: backoff.nextTickNotBefore as string | null }
        : {}),
    });
  }
  return sessions;
}

/** Every stub marker under the source and documentation roots. */
// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
function classifyStub(
  root: string,
  full: string,
  packages: readonly IndexedPackage[],
): { area: string; packageId: string | null } {
  const relative = path.relative(root, full).split(path.sep).join("/");
  if (relative.startsWith(".claude/")) return { area: "tooling", packageId: null };
  const isDoc = path.extname(full).toLowerCase() === ".md";
  const matches = packages.filter((pkg) => isPathWithin(pkg.directory, full));
  if (matches.length > 0) {
    const deepest = matches.reduce((longest, pkg) =>
      pkg.directory.length > longest.directory.length ? pkg : longest,
    );
    if (deepest.path === "." && (relative.startsWith("docs/") || relative.startsWith("specs/"))) {
      return { area: "docs", packageId: null };
    }
    return { area: isDoc ? "package-doc" : "package", packageId: deepest.id };
  }
  if (isDoc || relative.startsWith("docs/") || relative.startsWith("specs/")) {
    return { area: "docs", packageId: null };
  }
  return { area: "workspace", packageId: null };
}

/** Every stub marker under the packages and the workspace tooling roots. */
// [::TICKET::] PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-510|PX-522)' --for-spec --no-implementation-order`.
function readStubs(
  root: string,
  packages: readonly IndexedPackage[],
  truncations: string[],
): StubRecord[] {
  const stubs: StubRecord[] = [];
  const seenFiles = new Set<string>();
  let files = 0;
  let truncated = false;
  const walk = (directory: string): void => {
    if (files >= MAX_STUB_FILES || stubs.length >= MAX_STUBS) {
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
      if (files >= MAX_STUB_FILES || stubs.length >= MAX_STUBS) {
        truncated = true;
        return;
      }
      const full = path.join(directory, entry);
      let isDirectory = false;
      try {
        isDirectory = statSync(full).isDirectory();
      } catch {
        continue;
      }
      if (isDirectory) {
        if (SKIP_DIRECTORIES.has(entry)) continue;
        walk(full);
        continue;
      }
      if (!SEARCH_EXTENSIONS.has(path.extname(entry).toLowerCase())) continue;
      const relativeFile = path.relative(root, full).split(path.sep).join("/");
      if (BACKUP_NAME_PATTERN.test(entry) || isGeneratedFile(relativeFile)) continue;
      if (seenFiles.has(full)) continue;
      try {
        if (statSync(full).size > MAX_TEXT_FILE_BYTES) continue;
      } catch {
        continue;
      }
      seenFiles.add(full);
      files += 1;
      let text: string;
      try {
        text = readFileSync(full, "utf8");
      } catch {
        continue;
      }
      const classification = classifyStub(root, full, packages);
      const isDocument = path.extname(full).toLowerCase() === ".md";
      const lines = text.split("\n");
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        if (line !== undefined && isStubMarkerLine(line, !isDocument)) {
          stubs.push({
            file: path.relative(root, full),
            line: index + 1,
            content: line.trim(),
            area: classification.area,
            packageId: classification.packageId,
          });
          if (stubs.length >= MAX_STUBS) {
            truncated = true;
            return;
          }
        }
      }
    }
  };
  const rootPackage = packages.find((pkg) => pkg.path === ".");
  if (rootPackage !== undefined) {
    walk(root);
  } else {
    for (const pkg of packages) walk(pkg.directory);
    for (const relative of STUB_DIRECTORIES) walk(path.join(root, relative));
  }
  if (truncated) {
    truncations.push(
      `stub scan stopped at ${files} files / ${stubs.length} markers; narrow the scope for exhaustive results`,
    );
  }
  return stubs;
}

/** Open crimes are the ones not resolved and not classified as false positives. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function readCrimes(root: string, notAnalyzed: NotAnalyzedAsset[]): CrimeRecord[] {
  const file = path.join(root, "Malfeasance.json");
  if (!existsSync(file)) return [];
  const parsed = readJsonFile(file);
  if (!parsed.ok) {
    notAnalyzed.push({
      path: path.relative(root, file).split(path.sep).join("/"),
      reason: parsed.reason,
      consequence: "open crime records cannot be determined",
    });
    return [];
  }
  const records = (parsed.value as Record<string, unknown>).records;
  if (!Array.isArray(records)) return [];
  return records
    .filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null)
    .filter((entry) => entry.status !== "resolved" && entry.status !== "false_positive")
    .map((entry) => ({
      id: typeof entry.id === "number" ? entry.id : 0,
      file: typeof entry.file === "string" ? entry.file : "",
      status: typeof entry.status === "string" ? entry.status : "open",
      description: typeof entry.description === "string" ? entry.description : "",
    }));
}

/** Convert a repository-relative git path to a workspace-relative POSIX path, or null when outside the workspace. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function workspaceRelativeGitPath(workspaceRoot: string, repositoryRoot: string, gitPath: string): string | null {
  const absolute = path.resolve(repositoryRoot, gitPath);
  let canonicalWorkspaceRoot: string;
  try {
    canonicalWorkspaceRoot = realpathSync(workspaceRoot);
  } catch {
    canonicalWorkspaceRoot = path.resolve(workspaceRoot);
  }
  const relative = path.relative(canonicalWorkspaceRoot, absolute);
  if (relative === "" || relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
    return null;
  }
  return relative.split(path.sep).join("/");
}

/** HEAD and changed paths; a tree without git is not an error. */
// [::TICKET::] PX-508, PX-509, PX-510, PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510|PX-523)' --for-spec --no-implementation-order`.
function readGit(root: string): { head: string; changedFiles: string[] } {
  try {
    const head = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const repositoryRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const status = execFileSync(
      "git",
      ["status", "--porcelain", "-z", "--untracked-files=all"],
      {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        maxBuffer: 64 * 1024 * 1024,
      },
    );
    const entries = status.split("\0").filter((entry) => entry !== "");
    const changedFiles: string[] = [];
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index] ?? "";
      const statusCode = entry.slice(0, 2);
      const relative = entry.slice(3);
      if (relative !== "") {
        // Porcelain status prints repository-relative paths even from a subdirectory.
        const workspaceRelative = workspaceRelativeGitPath(root, repositoryRoot, relative);
        if (workspaceRelative !== null) changedFiles.push(workspaceRelative);
      }
      // With -z a rename or copy prints the destination, then the source.
      if (statusCode.includes("R") || statusCode.includes("C")) index += 1;
    }
    return { head, changedFiles };
  } catch {
    return { head: "", changedFiles: [] };
  }
}

/** Every contract carried by a package ticket, with its test-plan coverage. */
// [::TICKET::] PX-508, PX-509, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-522)' --for-spec --no-implementation-order`.
function readContracts(
  packageId: string,
  tickets: TicketsJson | null,
  verifiedContractIds: ReadonlySet<string>,
): ContractRecord[] {
  if (tickets === null) return [];
  const contractText = (ticket: Ticket): string =>
    [...(ticket.testUnit ?? []), ...(ticket.testIntegration ?? [])].join("\n");
  const records: ContractRecord[] = [];
  for (const phase of tickets.phases) {
    for (const ticket of phase.tickets) {
      const contracts = ticket.contracts ?? [];
      for (const contract of contracts) {
        records.push({
          packageId,
          ticketKey: ticketKeyOf(phase.id, ticket.id),
          id: contract.id,
          precondition: contract.precondition,
          postcondition: contract.postcondition,
          invariant: contract.invariant,
          covered: contractText(ticket).includes(contract.id),
          sourceCovered: verifiedContractIds.has(contract.id),
        });
      }
    }
  }
  return records;
}

/** Every distribution unit a package ticket carries. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function readDistributionUnits(
  packageId: string,
  tickets: TicketsJson | null,
): DistributionUnitRecord[] {
  if (tickets === null) return [];
  const records: DistributionUnitRecord[] = [];
  for (const phase of tickets.phases) {
    for (const ticket of phase.tickets) {
      const raw = ticket as unknown as Record<string, unknown>;
      const distribution = raw.distribution;
      if (distribution === null || typeof distribution !== "object" || Array.isArray(distribution)) {
        continue;
      }
      const units = (distribution as Record<string, unknown>).units;
      if (!Array.isArray(units)) continue;
      for (const unit of units) {
        if (unit === null || typeof unit !== "object" || Array.isArray(unit)) continue;
        const entry = unit as Record<string, unknown>;
        const obligation =
          entry.obligation !== null && typeof entry.obligation === "object" && !Array.isArray(entry.obligation)
            ? (entry.obligation as Record<string, unknown>)
            : {};
        const placement =
          entry.placement !== null && typeof entry.placement === "object" && !Array.isArray(entry.placement)
            ? (entry.placement as Record<string, unknown>)
            : {};
        const paths = Array.isArray(placement.paths)
          ? placement.paths.filter((value): value is string => typeof value === "string")
          : [];
        const nodeIds = Array.isArray(placement.nodeIds)
          ? placement.nodeIds.filter((value): value is string => typeof value === "string")
          : [];
        records.push({
          packageId,
          ticketKey: ticketKeyOf(phase.id, ticket.id),
          unitId: typeof entry.unitId === "string" ? entry.unitId : "",
          kind: typeof entry.kind === "string" ? entry.kind : "",
          role: typeof entry.role === "string" ? entry.role : null,
          mode: typeof obligation.mode === "string" ? obligation.mode : "",
          ...(typeof obligation.subject === "string" ? { subject: obligation.subject } : {}),
          ...(typeof obligation.direction === "string" ? { direction: obligation.direction } : {}),
          ...(typeof obligation.counterpart === "string" ? { counterpart: obligation.counterpart } : {}),
          paths,
          nodeIds,
        });
      }
    }
  }
  return records;
}

/** Every formula a package ticket must realize. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function readFormulas(packageId: string, tickets: TicketsJson | null): FormulaRecord[] {
  if (tickets === null) return [];
  const records: FormulaRecord[] = [];
  for (const phase of tickets.phases) {
    for (const ticket of phase.tickets) {
      const raw = ticket as unknown as Record<string, unknown>;
      if (!Array.isArray(raw.formulaObligations)) continue;
      for (const formula of raw.formulaObligations) {
        if (formula === null || typeof formula !== "object" || Array.isArray(formula)) continue;
        const entry = formula as Record<string, unknown>;
        const implementation =
          entry.implementation !== null &&
          typeof entry.implementation === "object" &&
          !Array.isArray(entry.implementation)
            ? (entry.implementation as Record<string, unknown>)
            : {};
        const design =
          entry.design !== null && typeof entry.design === "object" && !Array.isArray(entry.design)
            ? (entry.design as Record<string, unknown>)
            : {};
        const origin =
          entry.origin !== null && typeof entry.origin === "object" && !Array.isArray(entry.origin)
            ? (entry.origin as Record<string, unknown>)
            : {};
        records.push({
          packageId,
          ticketKey: ticketKeyOf(phase.id, ticket.id),
          id: typeof entry.id === "string" ? entry.id : "",
          body: typeof entry.body === "string" ? entry.body : "",
          implementationPath:
            typeof implementation.path === "string" ? implementation.path : "",
          implementationSymbol:
            typeof implementation.symbol === "string" ? implementation.symbol : "",
          designClass: typeof design.class === "string" ? design.class : "",
          originPath: typeof origin.path === "string" ? origin.path : "",
          originLine: typeof origin.line === "number" ? origin.line : 0,
        });
      }
    }
  }
  return records;
}

/** The raw implementation-order levels, used to audit package placement. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function readImplementationOrder(root: string): string[][] {
  const file = path.join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json");
  if (!existsSync(file)) return [];
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    const order = parsed.implementationOrder;
    if (order === null || typeof order !== "object" || Array.isArray(order)) return [];
    const levels = (order as Record<string, unknown>).levels;
    if (!Array.isArray(levels)) return [];
    return levels.map((level) =>
      Array.isArray(level) ? level.filter((value): value is string => typeof value === "string") : [],
    );
  } catch {
    return [];
  }
}

/** Lock files record orchestration ownership; liveness is not guessed. */
// [::TICKET::] PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-510|PX-522)' --for-spec --no-implementation-order`.
function readLocks(root: string, notAnalyzed: NotAnalyzedAsset[]): LockRecord[] {
  const files = [path.join(root, ".conver", "workspace.lock")];
  const sessions = path.join(root, ".conver", "sessions");
  if (existsSync(sessions)) {
    for (const name of readdirSync(sessions).sort()) {
      if (!name.endsWith(".lock")) continue;
      files.push(path.join(sessions, name));
    }
  }
  const locks: LockRecord[] = [];
  for (const file of files) {
    if (!existsSync(file)) continue;
    const parsed = readJsonFile(file);
    if (!parsed.ok) {
      notAnalyzed.push({
        path: path.relative(root, file).split(path.sep).join("/"),
        reason: parsed.reason,
        consequence: "lock ownership and liveness hints cannot be determined",
      });
      continue;
    }
    const record = parsed.value as Record<string, unknown>;
    locks.push({
      file: path.relative(root, file),
      ...(typeof record.pid === "number" ? { pid: record.pid } : {}),
      ...(typeof record.startedAt === "string" ? { startedAt: record.startedAt } : {}),
      ...(typeof record.heartbeatAt === "string" ? { heartbeatAt: record.heartbeatAt } : {}),
    });
  }
  return locks;
}

/** One package's durable state and ticket counts. */
// [::TICKET::] PX-508, PX-509, PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510|PX-522)' --for-spec --no-implementation-order`.
function readPackage(
  root: string,
  pkg: WorkspacePackage,
  analyzed: AnalyzedAsset[],
  notAnalyzed: NotAnalyzedAsset[],
  metadata?: IndexedPackage["metadata"],
): IndexedPackage {
  let tickets: TicketsJson | null = null;
  const relativeTickets = path.relative(root, pkg.ticketsPath).split(path.sep).join("/");
  if (existsSync(pkg.ticketsPath)) {
    const parsed = readJsonFile(pkg.ticketsPath);
    if (parsed.ok) {
      tickets = parsed.value as TicketsJson;
      const text = readFileSync(pkg.ticketsPath, "utf8");
      analyzed.push({
        path: relativeTickets,
        kind: "tickets",
        count: tickets.phases.reduce((sum, phase) => sum + phase.tickets.length, 0),
        hash: hashText(text),
      });
    } else {
      notAnalyzed.push({
        path: relativeTickets,
        reason: parsed.reason,
        consequence: `ticket status, contracts and next actions for ${pkg.name} cannot be determined`,
      });
    }
  } else {
    notAnalyzed.push({
      path: relativeTickets,
      reason: "Tickets.json is absent",
      consequence: `ticket status, contracts and next actions for ${pkg.name} cannot be determined`,
    });
  }
  const boundary = readBoundaryState(pkg.directory);
  if (boundary !== null) {
    analyzed.push({
      path: path.relative(root, path.join(pkg.directory, ".conver-boundary.json")),
      kind: "boundary",
      count: 1,
      hash: hashText(JSON.stringify(boundary)),
    });
  }
  const total = tickets?.phases.reduce((sum, phase) => sum + phase.tickets.length, 0) ?? 0;
  const reviewed =
    tickets?.phases.reduce(
      (sum, phase) => sum + phase.tickets.filter((ticket) => isTerminalStatus(ticket.status)).length,
      0,
    ) ?? 0;
  return {
    id: pkg.id,
    name: pkg.name,
    path: pkg.path,
    directory: pkg.directory,
    ticketsPath: pkg.ticketsPath,
    tickets,
    boundary,
    total,
    reviewed,
    pending: tickets === null ? 0 : pendingTicketsOf(tickets).length,
    ...(metadata === undefined ? {} : { metadata }),
  };
}

/** Parse the contract id from one @verifies annotation token. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function contractIdFromVerifiesToken(token: string): string | null {
  if (token.startsWith("clause|")) {
    const parts = token.split("|");
    return parts.length >= 3 && parts[2] !== undefined && parts[2] !== "" ? parts[2] : null;
  }
  const head = token.split(/[/#]/)[0] ?? "";
  return head === "" ? null : head;
}

/** Scan package-owned source files for @verifies annotations per package. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function collectVerifiedContractIds(
  root: string,
  packages: readonly IndexedPackage[],
): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>();
  for (const pkg of packages) result.set(pkg.id, new Set<string>());
  let filesRead = 0;
  const walk = (packageId: string, directory: string): void => {
    if (filesRead >= MAX_TEST_SCAN_FILES) return;
    let entries: string[];
    try {
      entries = readdirSync(directory);
    } catch {
      return;
    }
    for (const entry of entries) {
      if (filesRead >= MAX_TEST_SCAN_FILES) return;
      const full = path.join(directory, entry);
      let isDirectory = false;
      try {
        isDirectory = statSync(full).isDirectory();
      } catch {
        continue;
      }
      if (isDirectory) {
        if (SKIP_DIRECTORIES.has(entry) || entry === ".claude") continue;
        // A root package walk must not claim nested package test files.
        const nestedPackage = packages.find(
          (candidate) => candidate.id !== packageId && candidate.directory === full,
        );
        if (nestedPackage !== undefined) continue;
        walk(packageId, full);
        continue;
      }
      if (!SEARCH_EXTENSIONS.has(path.extname(entry).toLowerCase())) continue;
      const relative = path.relative(root, full).split(path.sep).join("/");
      if (BACKUP_NAME_PATTERN.test(entry) || isGeneratedFile(relative)) continue;
      try {
        if (statSync(full).size > MAX_TEXT_FILE_BYTES) continue;
      } catch {
        continue;
      }
      filesRead += 1;
      let text: string;
      try {
        text = readFileSync(full, "utf8");
      } catch {
        continue;
      }
      VERIFIES_RE.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = VERIFIES_RE.exec(text)) !== null) {
        const token = match[1];
        if (token === undefined) continue;
        const id = contractIdFromVerifiesToken(token);
        if (id !== null) result.get(packageId)?.add(id);
      }
    }
  };
  for (const pkg of packages) walk(pkg.id, pkg.directory);
  return result;
}

/** Discover root and package JSON assets for JSON pointer search. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function discoverJsonAssets(root: string, truncations: string[]): string[] {
  const assets: string[] = [];
  const walk = (directory: string): void => {
    if (assets.length >= MAX_JSON_ASSETS) return;
    let entries: string[];
    try {
      entries = readdirSync(directory);
    } catch {
      return;
    }
    for (const entry of entries.sort()) {
      if (assets.length >= MAX_JSON_ASSETS) {
        truncations.push(`JSON asset scan stopped after ${MAX_JSON_ASSETS} files`);
        return;
      }
      const full = path.join(directory, entry);
      let isDirectory = false;
      try {
        isDirectory = statSync(full).isDirectory();
      } catch {
        continue;
      }
      if (isDirectory) {
        if (SKIP_DIRECTORIES.has(entry) || entry === ".claude") continue;
        walk(full);
        continue;
      }
      if (!entry.endsWith(".json") || BACKUP_NAME_PATTERN.test(entry)) continue;
      try {
        if (statSync(full).size > MAX_JSON_ASSET_BYTES) continue;
      } catch {
        continue;
      }
      assets.push(path.relative(root, full).split(path.sep).join("/"));
    }
  };
  walk(root);
  return assets.sort();
}

/** Read package metadata from the tree manifest for briefings. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function readPackageMetadata(
  tree: Record<string, unknown> | undefined,
): Map<string, IndexedPackage["metadata"]> {
  const metadata = new Map<string, IndexedPackage["metadata"]>();
  if (tree === undefined) return metadata;
  const workspace = tree.workspace;
  if (workspace === null || typeof workspace !== "object" || Array.isArray(workspace)) return metadata;
  const packages = (workspace as Record<string, unknown>).packages;
  if (!Array.isArray(packages)) return metadata;
  for (const raw of packages) {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) continue;
    const entry = raw as Record<string, unknown>;
    if (typeof entry.id !== "string") continue;
    metadata.set(entry.id, {
      ...(typeof entry.kind === "string" ? { kind: entry.kind } : {}),
      ...(typeof entry.layer === "string" ? { layer: entry.layer } : {}),
      responsibilities: Array.isArray(entry.responsibilities)
        ? entry.responsibilities.filter((value): value is string => typeof value === "string")
        : [],
    });
  }
  return metadata;
}

/** Build the deterministic asset index for one workspace root. */
export function buildAssetIndex(root: string): AssetIndex {
  let model;
  try {
    model = loadWorkspaceModel(root);
  } catch (error) {
    if (error instanceof AdvisorError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    throw new AdvisorError("MISSING_MANIFEST", `cannot read workspace manifests: ${message}`);
  }

  const analyzed: AnalyzedAsset[] = [];
  const notAnalyzed: NotAnalyzedAsset[] = [];
  const incomplete: IncompleteInput[] = [...model.incomplete];
  const truncations: string[] = [];
  const seenAssets = new Set<string>();
  const addAsset = (relative: string, kind: string): void => {
    if (seenAssets.has(relative)) return;
    const file = path.join(root, relative);
    if (!existsSync(file)) return;
    try {
      const text = readFileSync(file, "utf8");
      let count = 1;
      if (kind !== "doc" && file.endsWith(".json")) {
        try {
          const parsed = JSON.parse(text) as unknown;
          if (Array.isArray(parsed)) count = parsed.length;
        } catch {
          count = 1;
        }
      }
      seenAssets.add(relative);
      analyzed.push({ path: relative, kind, count, hash: hashText(text) });
    } catch (error) {
      notAnalyzed.push({
        path: relative,
        reason: error instanceof Error ? error.message : String(error),
        consequence: "facts that depend on this workspace asset are not determined",
      });
    }
  };

  for (const name of [
    "WORKSPACIFY-TREE-MANIFEST.json",
    "WORKSPACIFY-ALLOCATE-MANIFEST.json",
    "WORKSPACIFY-IMPLEMENTATION-ORDER.json",
  ]) {
    addAsset(name, "manifest");
  }
  for (const name of ROOT_ASSETS) {
    addAsset(name, name.endsWith(".json") ? "workspace-json" : "workspace-doc");
  }
  // Root JSON assets outside the fixed list are still part of the workspace
  // record. Backups and staged deltas are excluded because they are history,
  // not current state; the cap is named in the index truncations.
  const skippedJson = /(?:^|[._-])(?:pre|before|baseline|staging|backup|delta|archive)(?:[._-]|$)|\.\d{4}-\d{2}-\d{2}T/i;
  let extraJson = 0;
  for (const name of readdirSync(root).sort()) {
    if (!name.endsWith(".json") || seenAssets.has(name) || skippedJson.test(name)) continue;
    if (extraJson >= 50) {
      truncations.push("root JSON asset scan stopped after 50 files");
      break;
    }
    addAsset(name, "workspace-json");
    extraJson += 1;
  }

  const metadataByPackage = readPackageMetadata(model.treeManifest);
  const packages = model.packages.map((pkg) =>
    readPackage(root, pkg, analyzed, notAnalyzed, metadataByPackage.get(pkg.id)),
  );
  for (const pkg of packages) {
    if (pkg.tickets === null) {
      incomplete.push({
        path: path.relative(root, pkg.ticketsPath).split(path.sep).join("/"),
        reason: "Tickets.json is absent or unreadable",
        consequence: `ticket status, contracts and next actions for ${pkg.name} cannot be determined`,
      });
    }
  }
  for (const asset of analyzed) seenAssets.add(asset.path);
  const verifiedContracts = collectVerifiedContractIds(root, packages);
  const contracts = packages.flatMap((pkg) =>
    readContracts(pkg.id, pkg.tickets, verifiedContracts.get(pkg.id) ?? new Set<string>()),
  );
  const boundaryUnits = packages.flatMap((pkg) => readDistributionUnits(pkg.id, pkg.tickets));
  const formulas = packages.flatMap((pkg) => readFormulas(pkg.id, pkg.tickets));

  const history: HistoryRecord[] = [];
  readHistory(root, path.join(root, ".conver-history.jsonl"), null, notAnalyzed, history);
  for (const pkg of packages) {
    readHistory(root, path.join(pkg.directory, ".conver-history.jsonl"), pkg.id, notAnalyzed, history);
  }
  const jsonAssets = discoverJsonAssets(root, truncations);

  const sessions = readSessions(root, notAnalyzed);
  const locks = readLocks(root, notAnalyzed);
  const crimes = readCrimes(root, notAnalyzed);
  const git = readGit(root);
  const implementationOrder = readImplementationOrder(root);

  for (const relative of DOC_DIRECTORIES) {
    const directory = path.join(root, relative);
    if (!existsSync(directory)) continue;
    let count = 0;
    for (const name of readdirSync(directory)) {
      if (!name.endsWith(".md")) continue;
      const assetPath = path.join(relative, name);
      try {
        seenAssets.add(assetPath);
        analyzed.push({
          path: assetPath,
          kind: "doc",
          count: 1,
          hash: hashText(readFileSync(path.join(directory, name), "utf8")),
        });
        count += 1;
      } catch (error) {
        notAnalyzed.push({
          path: assetPath.split(path.sep).join("/"),
          reason: error instanceof Error ? error.message : String(error),
          consequence: "this document could not be searched or summarized",
        });
      }
    }
    if (count > 0) {
      analyzed.push({ path: relative, kind: "doc-directory", count, hash: hashText(String(count)) });
    }
  }

  for (const missing of notAnalyzed) {
    incomplete.push({
      path: missing.path,
      reason: missing.reason,
      consequence: missing.consequence ?? "this input could not be read, so facts that depend on it are not determined",
    });
  }
  const completeness: ReportQualification["completeness"] =
    incomplete.length > 0 || notAnalyzed.length > 0
      ? "partial"
      : model.tier === "pre-manifest"
        ? "unknown"
        : "complete";
  const qualification: ReportQualification = {
    advisoryOnly: true,
    scopeLimit:
      "Advisory observations are limited to the conver assets the advisor could read in the analyzed scope; the advisor does not execute commands or prove runtime behavior.",
    completeness,
    notDeterminable: [...new Set(incomplete.map((entry) => `${entry.path}: ${entry.consequence}`))],
  };
  const deduplicatedAnalyzed = [...new Map(analyzed.map((asset) => [asset.path, asset])).values()];
  let stubCache: StubRecord[] | null = null;
  return {
    root,
    packages,
    implementationOrder,
    contracts,
    boundaryUnits,
    formulas,
    history,
    sessions,
    locks,
    // [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
    get stubs() {
      stubCache ??= readStubs(root, packages, truncations);
      return stubCache;
    },
    crimes,
    git,
    jsonAssets,
    incomplete,
    qualification,
    analyzed: deduplicatedAnalyzed,
    notAnalyzed,
    truncations,
  };
}
