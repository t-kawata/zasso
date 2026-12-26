// diff.ts — pre/post workspace snapshots and protected-state restoration.
//
// The permission handler is the primary guard. This module is the backstop for
// a write that bypassed it: protected files are restored, out-of-scope paths are
// named, and the command's ticket-command context decides whether a Tickets.json
// change was expected.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
} from "node:fs";
import path from "node:path";

import { writeFileAtomically } from "../atomic-write.js";
import { readTicketsTextWithRetry } from "../tickets.js";
import type { TicketsJson, TicketsReadOptions } from "../tickets.js";
import { migrateBoundaryDigest } from "../boundary-state.js";
import {
  computeCanonicalTicketSetDigest,
  computeLegacyTicketSetDigest,
  isPhaseOrderOnlyTicketsChange,
  orderDocumentPhases,
} from "../../.claude/scripts/workspacify-order/lib/ticket-set-digest.mjs";
import type { CommandScope } from "./scope.js";
import {
  WORKSPACE_OUTPUT_CONTRACTS,
// [::TICKET::] PX-530, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-530|PX-537)' --for-spec --no-implementation-order`.
  type WorkspaceOutputContract,
  workspaceOutputContractsFor,
} from "./workspace-outputs.js";
import { validateHistoryRecord } from "../../.claude/scripts/conver/progress-gif/history.js";

// [::TICKET::] PX-509, PX-530, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-509|PX-530|PX-537)' --for-spec --no-implementation-order`.
export interface WorkspaceSnapshot {
  readonly head: string;
  readonly statusPaths: readonly string[];
  readonly protectedContents: Readonly<Record<string, string>>;
  readonly protectedIdentities: Readonly<Record<string, string | null>>;
  readonly protectedMtimes?: Readonly<Record<string, number | null>>;
  /** Pre-command bytes of declared workspace-root outputs, keyed by relative path. */
  readonly workspaceOutputContents: Readonly<Record<string, string>>;
}

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export type DiffReason = "PROTECTED_STATE" | "OUT_OF_SCOPE";

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export type Provenance = "agent-proven" | "unproven" | "none";

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export interface DiffViolation {
  readonly path: string;
  readonly reason: DiffReason;
  /** The recovery copy written before restore or deletion, when one exists. */
  readonly backup?: string | null;
  /** Whether a permission-journal entry attributed the write to the agent. */
  readonly provenance?: Provenance;
}

// [::TICKET::] PX-509, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-509|PX-537)' --for-spec --no-implementation-order`.
export interface AcceptedProtectedChange {
  readonly path: string;
  readonly kind: "phase-order";
  readonly backup: string | null;
  readonly digestBefore: string | null;
  readonly digestAfter: string;
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
export interface DiffResult {
  readonly violations: readonly DiffViolation[];
  readonly restored: readonly string[];
  readonly acceptedProtectedChanges?: readonly AcceptedProtectedChange[];
}

const MAX_PROTECTED_FILES = 2_000;
/** Upper bound for recovery git output (Tickets.json may exceed Node's 1 MiB exec buffer). */
export const RECOVERY_GIT_MAX_BUFFER_BYTES = 64 * 1024 * 1024;
/** Upper bound for one recovery git command so a stalled git cannot block conver. */
export const RECOVERY_GIT_TIMEOUT_MS = 10_000;

/** Recovery copies live under this directory and are never protected state. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export const RESTORE_BACKUP_ROOT = ".conver/restore-backups";

/** A filesystem-safe UTC stamp for one repair episode. */
export function restoreStamp(nowMs: number): string {
  return new Date(nowMs).toISOString().replace(/[:.]/g, "-");
}

export function restoreBackupRoot(root: string, nowMs: number): string {
  return path.join(root, RESTORE_BACKUP_ROOT, restoreStamp(nowMs));
}
// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
const TICKET_COMMANDS = new Set([
  "/make-ticket",
  "/plan-ticket",
  "/start-ticket",
  "/review-ticket",
  "/split-to-tickets",
  "/find-omissions",
  "/drill-rfc-down",
]);

/** Git output without leaking a non-repository warning to stderr. */
// [::TICKET::] PX-509, PX-512, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-509|PX-512|PX-528)' --for-spec --no-implementation-order`.
function runGitRaw(root: string, args: readonly string[], recoveryLimits = false): string {
  try {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      ...(recoveryLimits
        ? { maxBuffer: RECOVERY_GIT_MAX_BUFFER_BYTES, timeout: RECOVERY_GIT_TIMEOUT_MS }
        : {}),
    });
  } catch {
    return "";
  }
}

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
function runGit(root: string, args: readonly string[]): string {
  return runGitRaw(root, args).trim();
}

/** Paths from porcelain output, relative to the workspace root. */
// [::TICKET::] PX-509, PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-509|PX-512)' --for-spec --no-implementation-order`.
function readStatusPaths(root: string): string[] {
  // Porcelain keeps a meaningful leading space in the XY prefix for a modified
  // worktree entry, so the raw output is parsed here; trimming the whole output
  // would shift the first path by one character.
  const output = runGitRaw(root, ["status", "--porcelain"]);
  if (output === "") return [];
  return output
    .split("\n")
    .filter((line) => line.length > 3)
    .map((line) => line.slice(3).trim())
    .filter((line) => line !== "")
    .map((line) => path.resolve(root, line));
}

/** True when a file is one whose heartbeat or updatedAt may move. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function isHeartbeatFile(relative: string): boolean {
  return (
    relative === ".conver/workspace.lock" ||
    relative.endsWith(".lock") ||
    (relative.startsWith(".conver/sessions/") && relative.endsWith(".json"))
  );
}

/** Stable identity of a heartbeat file; a revert changes it, a heartbeat does not. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function readIdentity(relative: string, content: string): string | null {
  try {
    const record = JSON.parse(content) as Record<string, unknown>;
    if (relative.endsWith(".json") && relative.startsWith(".conver/sessions/")) {
      return [record.sessionId, record.workspaceRoot, record.createdAt]
        .map((value) => (typeof value === "string" ? value : ""))
        .join(":");
    }
    return [record.pid, record.startedAt]
      .map((value) => (typeof value === "string" || typeof value === "number" ? String(value) : ""))
      .join(":");
  } catch {
    return null;
  }
}

/** Enumerate every protected file under the scope. */
// [::TICKET::] PX-509, PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-509|PX-512)' --for-spec --no-implementation-order`.
function collectProtectedFiles(scope: CommandScope): string[] {
  const files: string[] = [];
  const walk = (directory: string): void => {
    if (files.length >= MAX_PROTECTED_FILES) return;
    let entries: string[];
    try {
      entries = readdirSync(directory);
    } catch {
      return;
    }
    for (const entry of entries.sort()) {
      if (files.length >= MAX_PROTECTED_FILES) return;
      const full = path.join(directory, entry);
      if (entry === "grants" || entry === "advisories" || entry === "restore-backups") continue;
      let isDirectory = false;
      try {
        isDirectory = statSync(full).isDirectory();
      } catch {
        continue;
      }
      if (isDirectory) {
        walk(full);
      } else {
        files.push(full);
      }
    }
  };
  for (const protectedPath of scope.protectedPaths) {
    if (!existsSync(protectedPath)) continue;
    let isDirectory = false;
    try {
      isDirectory = statSync(protectedPath).isDirectory();
    } catch {
      continue;
    }
    if (isDirectory) walk(protectedPath);
    else files.push(protectedPath);
  }
  return files;
}

/** Optional read seam for deterministic Tickets.json snapshot retry tests. */
// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
export interface SnapshotOptions {
  readonly ticketsRead?: TicketsReadOptions;
}

// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
function isTicketsJsonPath(relative: string): boolean {
  return relative === "Tickets.json" || relative.endsWith("/Tickets.json");
}

// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
function snapshotTicketsText(
  file: string,
  relative: string,
  options?: TicketsReadOptions,
): string {
  try {
    return readTicketsTextWithRetry(file, options);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Tickets.json snapshot unreadable: ${relative}: ${reason}`);
  }
}

// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
export function isValidTicketsSnapshot(content: string): boolean {
  if (content.trim().length === 0) return false;
  try {
    JSON.parse(content);
    return true;
  } catch {
    return false;
  }
}

/** Validate the minimal Tickets document shape a recovery source must provide. */
export function isValidTicketsDocument(content: string): boolean {
  if (content.trim().length === 0) return false;
  try {
    const parsed: unknown = JSON.parse(content);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return false;
    return Array.isArray((parsed as { phases?: unknown }).phases);
  } catch {
    return false;
  }
}

/**
 * True when a newly created history file contains only records the documented
 * run-history writer can produce. Malformed JSON, missing required fields or
 * unknown enum values are rejected so a direct protected-state write stays a
 * violation.
 */
// [::TICKET::] PX-526, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-526|PX-527)' --for-spec --no-implementation-order`.
function isValidNewHistoryFile(content: string): boolean {
  for (const line of content.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      return false;
    }
    if (validateHistoryRecord(parsed) !== null) return false;
  }
  return true;
}
/** Root-relative path normalized to forward slashes for cross-platform matching. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function relativeWorkspacePath(root: string, absolutePath: string): string {
  return path.relative(root, absolutePath).split(path.sep).join("/");
}

/** Capture the current bytes of every declared workspace-root output that exists. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function snapshotWorkspaceOutputContents(root: string): Record<string, string> {
  const contents: Record<string, string> = {};
  const relativePaths = new Set(WORKSPACE_OUTPUT_CONTRACTS.map((contract) => contract.relativePath));
  for (const relative of relativePaths) {
    const file = path.join(root, relative);
    try {
      if (!statSync(file).isFile()) continue;
      contents[relative] = readFileSync(file, "utf8");
    } catch {
      continue;
    }
  }
  return contents;
}

/** Capture the workspace before a command runs. */
export function snapshotWorkspace(
  root: string,
  scope: CommandScope,
  options: SnapshotOptions = {},
): WorkspaceSnapshot {
  const protectedContents: Record<string, string> = {};
  const protectedIdentities: Record<string, string | null> = {};
  const protectedMtimes: Record<string, number | null> = {};
  for (const file of collectProtectedFiles(scope)) {
    const relative = relativeWorkspacePath(root, file);
    let content: string;
    if (isTicketsJsonPath(relative)) {
      content = snapshotTicketsText(file, relative, options.ticketsRead);
    } else {
      try {
        content = readFileSync(file, "utf8");
      } catch {
        continue;
      }
    }
    protectedContents[relative] = content;
    try {
      protectedMtimes[relative] = statSync(file).mtimeMs;
    } catch {
      protectedMtimes[relative] = null;
    }
    if (isHeartbeatFile(relative)) protectedIdentities[relative] = readIdentity(relative, content);
  }
  const workspaceOutputContents = scope.workspaceRoot === null ? {} : snapshotWorkspaceOutputContents(root);
  return {
    head: runGit(root, ["rev-parse", "HEAD"]),
    statusPaths: readStatusPaths(root),
    protectedContents,
    protectedIdentities,
    protectedMtimes,
    workspaceOutputContents,
  };
}

/** Write a recovery copy of the bytes a repair is about to replace. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export function writeRestoreBackup(
  root: string,
  relative: string,
  content: string,
  backupRoot: string,
): string {
  const target = path.join(backupRoot, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileAtomically(target, content);
  return target;
}

/** True when a permission-journal entry attributes the path to the agent. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export function classifyProvenance(
  journalPaths: readonly string[],
  absolutePath: string,
): Provenance {
  const resolved = path.resolve(absolutePath);
  return journalPaths.some((entry) => path.resolve(entry) === resolved)
    ? "agent-proven"
    : "unproven";
}

/** Atomically restore one protected file from the snapshot, preserving its mtime. */
// [::TICKET::] PX-509, PX-512, PX-518, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-509|PX-512|PX-518|PX-537)' --for-spec --no-implementation-order`.
function restore(
  root: string,
  relative: string,
  content: string,
  mtimeMs?: number | null,
): void {
  const file = path.join(root, relative);
  writeFileAtomically(file, content);
  if (typeof mtimeMs === "number" && Number.isFinite(mtimeMs)) {
    const restoredTime = new Date(mtimeMs);
    utimesSync(file, restoredTime, restoredTime);
  }
}

/** One corrupt Tickets.json repaired from the last valid recovery source. */
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
export interface TicketsRepair {
  readonly path: string;
  readonly source: "git-head" | "restore-backup";
  readonly backup: string | null;
}

/** Options for repairing invalid protected Tickets.json files. */
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
export interface RepairOptions {
  readonly backupRoot?: string;
  readonly nowMs?: number;
}

/** Read the committed Tickets.json blob when it is valid JSON, else null. */
// [::TICKET::] PX-521, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-521|PX-528)' --for-spec --no-implementation-order`.
function readValidHeadTickets(root: string, relative: string): string | null {
  const content = runGitRaw(root, ["show", `HEAD:${relative}`], true);
  return isValidTicketsDocument(content) ? content : null;
}

/** Read the newest valid recovery copy for one relative path, else null. */
// [::TICKET::] PX-521, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-521|PX-528)' --for-spec --no-implementation-order`.
function readNewestValidRestoreBackup(root: string, relative: string): string | null {
  const backupRoot = path.join(root, RESTORE_BACKUP_ROOT);
  if (!existsSync(backupRoot)) return null;
  let stamps: string[];
  try {
    stamps = readdirSync(backupRoot).sort().reverse();
  } catch {
    return null;
  }
  for (const stamp of stamps) {
    const file = path.join(backupRoot, stamp, relative);
    if (!existsSync(file)) continue;
    try {
      if (statSync(file).isDirectory()) continue;
      const content = readFileSync(file, "utf8");
      if (isValidTicketsDocument(content)) return content;
    } catch {
      continue;
    }
  }
  return null;
}

/** Choose the last known-good content: committed HEAD first, then restore backups. */
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
export function recoverTicketsContent(
  root: string,
  relative: string,
): { content: string; source: TicketsRepair["source"] } | null {
  const head = readValidHeadTickets(root, relative);
  if (head !== null) return { content: head, source: "git-head" };
  const backup = readNewestValidRestoreBackup(root, relative);
  if (backup !== null) return { content: backup, source: "restore-backup" };
  return null;
}

/**
 * Repair invalid protected Tickets.json files before a command snapshots them.
 *
 * An interrupted or external writer can leave a protected Tickets.json empty
 * between two guarded commands. The next snapshot would throw and stop the
 * workspace, so the corrupt bytes are backed up and replaced atomically with
 * the last valid committed or backed-up document.
 */
export function repairInvalidProtectedTickets(
  root: string,
  scope: CommandScope,
  options: RepairOptions = {},
): TicketsRepair[] {
  const repairs: TicketsRepair[] = [];
  const backupRoot = options.backupRoot
    ?? restoreBackupRoot(root, options.nowMs ?? Date.now());
  for (const file of collectProtectedFiles(scope)) {
    const relative = path.relative(root, file).split(path.sep).join("/");
    if (!isTicketsJsonPath(relative)) continue;
    let current: string | null = null;
    if (existsSync(file)) {
      try {
        current = readFileSync(file, "utf8");
      } catch {
        current = null;
      }
    }
    if (current !== null && isValidTicketsSnapshot(current)) continue;
    const recovery = recoverTicketsContent(root, relative);
    if (recovery === null) continue;
    const backup = writeRestoreBackup(root, relative, current ?? "", backupRoot);
    restore(root, relative, recovery.content);
    repairs.push({ path: relative, source: recovery.source, backup });
  }
  return repairs;
}

/** True when a path is outside every allowed write root. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function isOutOfScope(root: string, absolutePath: string, scope: CommandScope): boolean {
  const relative = path.relative(root, absolutePath).split(path.sep).join("/");
  if (relative === ".git" || relative.startsWith(".git/")) return false;
  if (relative === ".conver" || relative.startsWith(".conver/")) return false;
  return !scope.writeRoots.some(
    (rootPath) => absolutePath === rootPath || absolutePath.startsWith(rootPath + path.sep),
  );
}

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export interface VerifyOptions {
  readonly command: string;
  /** Where recovery copies are written before a restore or deletion. */
  readonly backupRoot?: string;
  /** Paths the permission journal attributed to the agent in this command. */
  readonly journalPaths?: readonly string[];
}

/** Backup the current bytes and restore the tracked HEAD version of one path. */
// [::TICKET::] PX-512, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-512|PX-528)' --for-spec --no-implementation-order`.
function repairOutOfScope(
  root: string,
  absolutePath: string,
  beforePaths: ReadonlySet<string>,
  backupRoot: string | undefined,
): { backup: string | null } {
  // A path that was already dirty before the command is not this command's
  // write; repair would destroy the earlier edit, so it is only reported.
  if (beforePaths.has(absolutePath)) return { backup: null };
  if (!existsSync(absolutePath)) return { backup: null };
  try {
    if (statSync(absolutePath).isDirectory()) return { backup: null };
  } catch {
    return { backup: null };
  }
  const relative = path.relative(root, absolutePath).split(path.sep).join("/");
  const content = readFileSync(absolutePath, "utf8");
  const backup = backupRoot === undefined
    ? null
    : writeRestoreBackup(root, relative, content, backupRoot);
  const tracked = runGit(root, ["ls-files", "--error-unmatch", "--", relative]) !== "";
  if (tracked) {
    // The raw show output preserves the file's trailing newline.
    restore(root, relative, runGitRaw(root, ["show", `HEAD:${relative}`], true));
  } else {
    rmSync(absolutePath);
  }
  return { backup };
}

/** Current state of one declared workspace-root output path. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
interface InspectedWorkspaceOutput {
  readonly exists: boolean;
  readonly isFile: boolean;
  readonly content: string | null;
}

/** Read one declared workspace-root output without following errors into content. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function inspectWorkspaceOutput(file: string): InspectedWorkspaceOutput {
  if (!existsSync(file)) return { exists: false, isFile: false, content: null };
  try {
    if (!statSync(file).isFile()) return { exists: true, isFile: false, content: null };
    return { exists: true, isFile: true, content: readFileSync(file, "utf8") };
  } catch {
    return { exists: true, isFile: false, content: null };
  }
}

/** The snapshot bytes for one relative workspace output path, or null when absent. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function readWorkspaceOutputSnapshot(
  contents: Readonly<Record<string, string>>,
  relative: string,
): string | null {
  return Object.prototype.hasOwnProperty.call(contents, relative) ? (contents[relative] ?? null) : null;
}

/** Result of enforcing the declared workspace-root output contracts for one command. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
interface WorkspaceOutputVerification {
  readonly violations: readonly DiffViolation[];
  readonly restored: readonly string[];
  readonly handledPaths: ReadonlySet<string>;
}

/**
 * Accept valid documented output for its owning command and repair every other
 * change to a declared workspace-root output before the generic out-of-scope scan.
 */
/** Inputs needed to verify one command's workspace-root output contracts. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
interface WorkspaceOutputVerificationInput {
  readonly snapshot: WorkspaceSnapshot;
  readonly root: string;
  readonly scope: CommandScope;
  readonly options: VerifyOptions;
  readonly journalPaths: readonly string[];
  readonly recordBackup: (relative: string, content: string) => string | null;
}

// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function verifyWorkspaceOutputContracts(
  input: WorkspaceOutputVerificationInput,
): WorkspaceOutputVerification {
  const { snapshot, root, scope, options, journalPaths, recordBackup } = input;
  const violations: DiffViolation[] = [];
  const restored: string[] = [];
  const handledPaths = new Set<string>();
  if (scope.workspaceRoot === null) return { violations, restored, handledPaths };

  const contractsByPath = new Map<string, WorkspaceOutputContract>();
  for (const contract of workspaceOutputContractsFor(options.command)) {
    contractsByPath.set(contract.relativePath, contract);
  }
  const declaredPaths = new Set(WORKSPACE_OUTPUT_CONTRACTS.map((contract) => contract.relativePath));

  for (const relative of declaredPaths) {
    const file = path.join(root, relative);
    const ownerContract = contractsByPath.get(relative);
    const before = readWorkspaceOutputSnapshot(snapshot.workspaceOutputContents, relative);
    const current = inspectWorkspaceOutput(file);
    const provenance = classifyProvenance(journalPaths, file);

    if (!current.exists) {
      if (before === null) continue;
      if (ownerContract !== undefined) {
        // The documented writer removes the sidecar fail-closed on gate findings;
        // restoring stale bytes would publish an order the writer rejected.
        handledPaths.add(relative);
        continue;
      }
      const backup = recordBackup(relative, before);
      restore(root, relative, before);
      restored.push(relative);
      handledPaths.add(relative);
      violations.push({ path: relative, reason: "OUT_OF_SCOPE", backup, provenance });
      continue;
    }

    const after = current.isFile ? current.content : null;
    if (current.isFile && after === before) continue;
    if (ownerContract !== undefined && current.isFile && after !== null && ownerContract.validate(root, after)) {
      handledPaths.add(relative);
      continue;
    }

    const backup = after !== null ? recordBackup(relative, after) : null;
    if (before !== null && current.isFile) {
      restore(root, relative, before);
      restored.push(relative);
    } else if (before === null && current.isFile) {
      rmSync(file, { force: true });
    }
    handledPaths.add(relative);
    violations.push({ path: relative, reason: "OUT_OF_SCOPE", backup, provenance });
  }
  return { violations, restored, handledPaths };
}

/** Parse a valid Tickets document; malformed or non-document text is null. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function parseTicketsDocument(text: string): TicketsJson | null {
  if (!isValidTicketsDocument(text)) return null;
  try {
    return JSON.parse(text) as TicketsJson;
  } catch {
    return null;
  }
}

/**
 * Accept a protected change whose only difference is phase array order.
 * The canonical PX-first order and a matching boundary digest are saved together;
 * an audit record names the backup when one was written.
 */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function acceptPhaseOrderOnlyChange(input: {
  readonly root: string;
  readonly relative: string;
  readonly before: string;
  readonly after: string;
  readonly backupRoot: string | undefined;
  readonly recordBackup: (relative: string, content: string) => string | null;
}): AcceptedProtectedChange | null {
  const { root, relative, before, after, backupRoot, recordBackup } = input;
  const beforeDocument = parseTicketsDocument(before);
  const afterDocument = parseTicketsDocument(after);
  if (
    beforeDocument === null
    || afterDocument === null
    || !isPhaseOrderOnlyTicketsChange(beforeDocument, afterDocument)
  ) {
    return null;
  }
  const file = path.join(root, relative);
  const canonicalDocument = orderDocumentPhases(afterDocument) as unknown as TicketsJson;
  const canonicalText = `${JSON.stringify(canonicalDocument, null, 2)}\n`;
  let ticketBackup: string | null = null;
  if (canonicalText !== after) {
    ticketBackup = recordBackup(relative, after);
    writeFileAtomically(file, canonicalText);
  }
  const packageDirectory = path.dirname(file);
  const relativeDirectory = path.posix.dirname(relative);
  const boundaryBackup = backupRoot === undefined
    ? undefined
    : path.join(backupRoot, relativeDirectory, ".conver-boundary.json");
  const migration = migrateBoundaryDigest(
    packageDirectory,
    canonicalDocument,
    {
      previousTicketsData: beforeDocument,
      ...(boundaryBackup === undefined ? {} : { backupPath: boundaryBackup }),
    },
  );
  return {
    path: relative,
    kind: "phase-order",
    backup: migration.backupPath ?? ticketBackup,
    digestBefore: migration.digestBefore ?? computeLegacyTicketSetDigest(beforeDocument),
    digestAfter: migration.digestAfter ?? computeCanonicalTicketSetDigest(canonicalDocument),
  };
}

/** Compare the workspace after the command and restore protected state. */
// [::TICKET::] PX-531, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-531|PX-537)' --for-spec --no-implementation-order`.
export function verifyWorkspace(
  snapshot: WorkspaceSnapshot,
  root: string,
  scope: CommandScope,
  options: VerifyOptions,
): DiffResult {
  const violations: DiffViolation[] = [];
  const restored: string[] = [];
  const acceptedProtectedChanges: AcceptedProtectedChange[] = [];
  const acceptedBoundaryContents = new Map<string, string>();
  const ticketCommand = TICKET_COMMANDS.has(options.command);
  const policyAllowsTickets = scope.policy !== undefined
    && scope.policy.kind !== "package"
    && scope.policy.allowCrossPackageTicketWrites === true;
  const packageTicketsPath = path.resolve(scope.packageDirectory, "Tickets.json");
  const journalPaths = options.journalPaths ?? [];
  const recordBackup = (relative: string, content: string): string | null =>
    options.backupRoot === undefined
      ? null
      : writeRestoreBackup(root, relative, content, options.backupRoot);

  // Ticket files are evaluated first so a matching boundary migration is known
  // before the boundary file itself reaches the protected-state loop.
  const protectedEntries = Object.entries(snapshot.protectedContents).sort(([left], [right]) =>
    Number(right.endsWith("Tickets.json")) - Number(left.endsWith("Tickets.json")),
  );
  for (const [relative, before] of protectedEntries) {
    const file = path.join(root, relative);
    if (isTicketsJsonPath(relative) && !isValidTicketsSnapshot(before)) {
      throw new Error(`invalid Tickets.json snapshot for ${relative}`);
    }
    const provenance = classifyProvenance(journalPaths, file);
    const originalMtime = snapshot.protectedMtimes?.[relative] ?? null;
    if (!existsSync(file)) {
      const backup = recordBackup(relative, before);
      restore(root, relative, before, originalMtime);
      restored.push(relative);
      violations.push({ path: relative, reason: "PROTECTED_STATE", backup, provenance });
      continue;
    }
    const after = readFileSync(file, "utf8");
    if (after === before) continue;
    if (acceptedBoundaryContents.get(relative) === after) continue;
    if (relative.endsWith(".conver-history.jsonl") && after.startsWith(before)) continue;
    // A ticket command owns only its package's Tickets.json and must leave it
    // a valid Tickets document; cross-package or malformed writes are violations.
    if (
      relative.endsWith("Tickets.json")
      && ((ticketCommand && path.resolve(file) === packageTicketsPath) || policyAllowsTickets)
      && isValidTicketsDocument(after)
    ) {
      continue;
    }
    if (relative.endsWith("Tickets.json")) {
      const accepted = acceptPhaseOrderOnlyChange({
        root,
        relative,
        before,
        after,
        backupRoot: options.backupRoot,
        recordBackup,
      });
      if (accepted !== null) {
        acceptedProtectedChanges.push(accepted);
        const boundaryRelative = path.posix.join(path.posix.dirname(relative), ".conver-boundary.json");
        const boundaryFile = path.join(root, boundaryRelative);
        if (existsSync(boundaryFile)) {
          acceptedBoundaryContents.set(boundaryRelative, readFileSync(boundaryFile, "utf8"));
        }
        continue;
      }
    }
    if (isHeartbeatFile(relative)) {
      const identity = readIdentity(relative, after);
      if (identity !== null && identity === snapshot.protectedIdentities[relative]) continue;
    }
    const backup = recordBackup(relative, after);
    restore(root, relative, before, originalMtime);
    restored.push(relative);
    violations.push({ path: relative, reason: "PROTECTED_STATE", backup, provenance });
  }

  const workspaceOutputs = verifyWorkspaceOutputContracts({
    snapshot,
    root,
    scope,
    options,
    journalPaths,
    recordBackup,
  });
  violations.push(...workspaceOutputs.violations);
  restored.push(...workspaceOutputs.restored);

  const known = new Set(Object.keys(snapshot.protectedContents));
  for (const file of collectProtectedFiles(scope)) {
    const relative = relativeWorkspacePath(root, file);
    if (known.has(relative)) continue;
    if (workspaceOutputs.handledPaths.has(relative)) continue;
    let content: string | null = null;
    try {
      content = readFileSync(file, "utf8");
    } catch {
      content = null;
    }
    if (relative.endsWith(".conver-history.jsonl") && content !== null && isValidNewHistoryFile(content)) {
      continue;
    }
    // A ticket-writing command owns only its package's Tickets.json, so a newly
    // created valid document is legitimate work rather than a protected write.
    if (
      relative.endsWith("Tickets.json")
      && ((ticketCommand && path.resolve(file) === packageTicketsPath) || policyAllowsTickets)
      && content !== null
      && isValidTicketsDocument(content)
    ) {
      continue;
    }
    const backup = recordBackup(relative, content ?? "");
    if (existsSync(file)) rmSync(file);
    restored.push(relative);
    violations.push({
      path: relative,
      reason: "PROTECTED_STATE",
      backup,
      provenance: classifyProvenance(journalPaths, file),
    });
  }

  const beforePaths = new Set(snapshot.statusPaths);
  for (const absolutePath of readStatusPaths(root)) {
    if (beforePaths.has(absolutePath)) continue;
    if (!isOutOfScope(root, absolutePath, scope)) continue;
    const relative = relativeWorkspacePath(root, absolutePath);
    if (workspaceOutputs.handledPaths.has(relative)) continue;
    const repair = repairOutOfScope(root, absolutePath, beforePaths, options.backupRoot);
    violations.push({
      path: path.relative(root, absolutePath),
      reason: "OUT_OF_SCOPE",
      backup: repair.backup,
      provenance: classifyProvenance(journalPaths, absolutePath),
    });
  }

  const afterHead = runGit(root, ["rev-parse", "HEAD"]);
  if (snapshot.head !== "" && afterHead !== "" && snapshot.head !== afterHead) {
    const committed = runGit(root, ["diff", "--name-only", `${snapshot.head}..${afterHead}`]);
    for (const relative of committed.split("\n").filter((line) => line !== "")) {
      const absolutePath = path.resolve(root, relative);
      if (!isOutOfScope(root, absolutePath, scope)) continue;
      violations.push({
        path: relative,
        reason: "OUT_OF_SCOPE",
        backup: null,
        provenance: classifyProvenance(journalPaths, absolutePath),
      });
    }
  }

  return { violations, restored, acceptedProtectedChanges };
}
