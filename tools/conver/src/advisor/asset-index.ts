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
  statSync,
} from "node:fs";
import path from "node:path";

import { readBoundaryState } from "../boundary-state.js";
import { isTerminalStatus, ticketKeyOf } from "../ticket-status.js";
import { pendingTicketsOf } from "../tickets.js";
import type { Ticket, TicketsJson } from "../tickets.js";
import { readWorkspace } from "../workspace.js";
import type { WorkspacePackage } from "../workspace.js";
import type {
  AnalyzedAsset,
  AssetIndex,
  ContractRecord,
  CrimeRecord,
  HistoryRecord,
  IndexedPackage,
  NotAnalyzedAsset,
  SessionSummary,
  StubRecord,
} from "./types.js";
import { AdvisorError } from "./types.js";

const MAX_STUB_FILES = 2_000;
const MAX_STUBS = 500;
const MAX_HISTORY_RECORDS = 5_000;
const STUB_DIRECTORIES = ["src", ".claude/scripts", ".claude/commands", "docs", "specs"];
const STUB_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".vue", ".rs", ".md"]);
const DOC_DIRECTORIES = ["docs", "specs"];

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
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function readHistory(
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
    notAnalyzed.push({ path: file, reason: error instanceof Error ? error.message : String(error) });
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
      });
      if (records.length >= MAX_HISTORY_RECORDS) return;
    } catch {
      notAnalyzed.push({ path: file, reason: "malformed JSONL record" });
      return;
    }
  }
}

/** Read session records; a malformed record is an explicit gap. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function readSessions(root: string, notAnalyzed: NotAnalyzedAsset[]): SessionSummary[] {
  const directory = path.join(root, ".conver", "sessions");
  if (!existsSync(directory)) return [];
  const sessions: SessionSummary[] = [];
  for (const name of readdirSync(directory).sort()) {
    if (!name.endsWith(".json")) continue;
    const file = path.join(directory, name);
    const parsed = readJsonFile(file);
    if (!parsed.ok) {
      notAnalyzed.push({ path: file, reason: parsed.reason });
      continue;
    }
    const record = parsed.value as Record<string, unknown>;
    const backoff = record.watcherBackoff as Record<string, unknown> | undefined;
    sessions.push({
      file,
      ...(typeof record.sessionId === "string" ? { sessionId: record.sessionId } : {}),
      ...(typeof record.status === "string" ? { status: record.status } : {}),
      ...(typeof record.updatedAt === "string" ? { updatedAt: record.updatedAt } : {}),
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
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function readStubs(root: string): StubRecord[] {
  const stubs: StubRecord[] = [];
  let files = 0;
  const walk = (directory: string): void => {
    if (files >= MAX_STUB_FILES || stubs.length >= MAX_STUBS) return;
    if (!existsSync(directory)) return;
    let entries: string[];
    try {
      entries = readdirSync(directory);
    } catch {
      return;
    }
    for (const entry of entries.sort()) {
      if (files >= MAX_STUB_FILES || stubs.length >= MAX_STUBS) return;
      const full = path.join(directory, entry);
      let isDirectory = false;
      try {
        isDirectory = statSync(full).isDirectory();
      } catch {
        continue;
      }
      if (isDirectory) {
        if (entry === "node_modules" || entry === "target" || entry === ".git") continue;
        walk(full);
        continue;
      }
      if (!STUB_EXTENSIONS.has(path.extname(entry))) continue;
      files += 1;
      let text: string;
      try {
        text = readFileSync(full, "utf8");
      } catch {
        continue;
      }
      const lines = text.split("\n");
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        if (line !== undefined && line.includes("[::STUB::]")) {
          stubs.push({ file: path.relative(root, full), line: index + 1, content: line.trim() });
          if (stubs.length >= MAX_STUBS) return;
        }
      }
    }
  };
  for (const relative of STUB_DIRECTORIES) walk(path.join(root, relative));
  return stubs;
}

/** Open crimes are the ones not resolved and not classified as false positives. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function readCrimes(root: string, notAnalyzed: NotAnalyzedAsset[]): CrimeRecord[] {
  const file = path.join(root, "Malfeasance.json");
  if (!existsSync(file)) return [];
  const parsed = readJsonFile(file);
  if (!parsed.ok) {
    notAnalyzed.push({ path: file, reason: parsed.reason });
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

/** HEAD and changed paths; a tree without git is not an error. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function readGit(root: string): { head: string; changedFiles: string[] } {
  try {
    const head = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const status = execFileSync("git", ["status", "--porcelain"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const changedFiles = status
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "")
      .map((line) => line.slice(3));
    return { head, changedFiles };
  } catch {
    return { head: "", changedFiles: [] };
  }
}

/** Every contract carried by a package ticket, with its test-plan coverage. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function readContracts(packageId: string, tickets: TicketsJson | null): ContractRecord[] {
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
        });
      }
    }
  }
  return records;
}

/** One package's durable state and ticket counts. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function readPackage(
  pkg: WorkspacePackage,
  analyzed: AnalyzedAsset[],
  notAnalyzed: NotAnalyzedAsset[],
): IndexedPackage {
  let tickets: TicketsJson | null = null;
  if (existsSync(pkg.ticketsPath)) {
    const parsed = readJsonFile(pkg.ticketsPath);
    if (parsed.ok) {
      tickets = parsed.value as TicketsJson;
      const text = readFileSync(pkg.ticketsPath, "utf8");
      analyzed.push({
        path: path.relative(pkg.directory, pkg.ticketsPath),
        kind: "tickets",
        count: tickets.phases.reduce((sum, phase) => sum + phase.tickets.length, 0),
        hash: hashText(text),
      });
    } else {
      notAnalyzed.push({ path: pkg.ticketsPath, reason: parsed.reason });
    }
  }
  const boundary = readBoundaryState(pkg.directory);
  if (boundary !== null) {
    analyzed.push({
      path: path.relative(pkg.directory, path.join(pkg.directory, ".conver-boundary.json")),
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
    directory: pkg.directory,
    ticketsPath: pkg.ticketsPath,
    tickets,
    boundary,
    total,
    reviewed,
    pending: tickets === null ? 0 : pendingTicketsOf(tickets).length,
  };
}

/** Build the deterministic asset index for one workspace root. */
export function buildAssetIndex(root: string): AssetIndex {
  let model;
  try {
    model = readWorkspace(root);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new AdvisorError("MISSING_MANIFEST", `cannot read workspace manifests: ${message}`);
  }

  const analyzed: AnalyzedAsset[] = [];
  const notAnalyzed: NotAnalyzedAsset[] = [];
  for (const name of [
    "WORKSPACIFY-TREE-MANIFEST.json",
    "WORKSPACIFY-ALLOCATE-MANIFEST.json",
    "WORKSPACIFY-IMPLEMENTATION-ORDER.json",
  ]) {
    const file = path.join(root, name);
    try {
      analyzed.push({ path: name, kind: "manifest", count: 1, hash: hashText(readFileSync(file, "utf8")) });
    } catch (error) {
      notAnalyzed.push({ path: name, reason: error instanceof Error ? error.message : String(error) });
    }
  }

  const packages = model.packages.map((pkg) => readPackage(pkg, analyzed, notAnalyzed));
  const contracts = packages.flatMap((pkg) => readContracts(pkg.id, pkg.tickets));

  const history: HistoryRecord[] = [];
  readHistory(path.join(root, ".conver-history.jsonl"), null, notAnalyzed, history);
  for (const pkg of packages) {
    readHistory(path.join(pkg.directory, ".conver-history.jsonl"), pkg.id, notAnalyzed, history);
  }

  const sessions = readSessions(root, notAnalyzed);
  const stubs = readStubs(root);
  const crimes = readCrimes(root, notAnalyzed);
  const git = readGit(root);

  for (const relative of DOC_DIRECTORIES) {
    const directory = path.join(root, relative);
    if (!existsSync(directory)) continue;
    let count = 0;
    for (const name of readdirSync(directory)) {
      if (!name.endsWith(".md")) continue;
      const file = path.join(directory, name);
      try {
        analyzed.push({ path: path.join(relative, name), kind: "doc", count: 1, hash: hashText(readFileSync(file, "utf8")) });
        count += 1;
      } catch (error) {
        notAnalyzed.push({ path: path.join(relative, name), reason: error instanceof Error ? error.message : String(error) });
      }
    }
    if (count > 0) {
      analyzed.push({ path: relative, kind: "doc-directory", count, hash: hashText(String(count)) });
    }
  }

  return {
    root,
    packages,
    contracts,
    history,
    sessions,
    stubs,
    crimes,
    git,
    analyzed,
    notAnalyzed,
  };
}
