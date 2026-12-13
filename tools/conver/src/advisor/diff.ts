// diff.ts — pre/post workspace snapshots and protected-state restoration.
//
// The permission handler is the primary guard. This module is the backstop for
// a write that bypassed it: protected files are restored, out-of-scope paths are
// named, and the command's ticket-command context decides whether a Tickets.json
// change was expected.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { CommandScope } from "./scope.js";

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export interface WorkspaceSnapshot {
  readonly head: string;
  readonly statusPaths: readonly string[];
  readonly protectedContents: Readonly<Record<string, string>>;
  readonly protectedIdentities: Readonly<Record<string, string | null>>;
}

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export type DiffReason = "PROTECTED_STATE" | "OUT_OF_SCOPE";

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export interface DiffViolation {
  readonly path: string;
  readonly reason: DiffReason;
}

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export interface DiffResult {
  readonly violations: readonly DiffViolation[];
  readonly restored: readonly string[];
}

const MAX_PROTECTED_FILES = 2_000;
const TICKET_COMMANDS = new Set([
  "/make-ticket",
  "/plan-ticket",
  "/start-ticket",
  "/review-ticket",
  "/split-to-tickets",
  "/find-omissions",
]);

/** Git output without leaking a non-repository warning to stderr. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function runGit(root: string, args: readonly string[]): string {
  try {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

/** Paths from porcelain output, relative to the workspace root. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function readStatusPaths(root: string): string[] {
  const output = runGit(root, ["status", "--porcelain"]);
  if (output === "") return [];
  return output
    .split("\n")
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
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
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
      if (entry === "grants" || entry === "advisories") continue;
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

/** Capture the workspace before a command runs. */
export function snapshotWorkspace(root: string, scope: CommandScope): WorkspaceSnapshot {
  const protectedContents: Record<string, string> = {};
  const protectedIdentities: Record<string, string | null> = {};
  for (const file of collectProtectedFiles(scope)) {
    let content: string;
    try {
      content = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const relative = path.relative(root, file).split(path.sep).join("/");
    protectedContents[relative] = content;
    if (isHeartbeatFile(relative)) protectedIdentities[relative] = readIdentity(relative, content);
  }
  return {
    head: runGit(root, ["rev-parse", "HEAD"]),
    statusPaths: readStatusPaths(root),
    protectedContents,
    protectedIdentities,
  };
}

/** Restore one protected file from the snapshot. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function restore(root: string, relative: string, content: string): void {
  const file = path.join(root, relative);
  writeFileSync(file, content, "utf8");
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

/** Compare the workspace after the command and restore protected state. */
export function verifyWorkspace(
  snapshot: WorkspaceSnapshot,
  root: string,
  scope: CommandScope,
  options: { readonly command: string },
): DiffResult {
  const violations: DiffViolation[] = [];
  const restored: string[] = [];
  const ticketCommand = TICKET_COMMANDS.has(options.command);

  for (const [relative, before] of Object.entries(snapshot.protectedContents)) {
    const file = path.join(root, relative);
    if (!existsSync(file)) {
      restore(root, relative, before);
      restored.push(relative);
      violations.push({ path: relative, reason: "PROTECTED_STATE" });
      continue;
    }
    const after = readFileSync(file, "utf8");
    if (after === before) continue;
    if (relative.endsWith(".conver-history.jsonl") && after.startsWith(before)) continue;
    if (relative.endsWith("Tickets.json") && ticketCommand) continue;
    if (isHeartbeatFile(relative)) {
      const identity = readIdentity(relative, after);
      if (identity !== null && identity === snapshot.protectedIdentities[relative]) continue;
    }
    restore(root, relative, before);
    restored.push(relative);
    violations.push({ path: relative, reason: "PROTECTED_STATE" });
  }

  const known = new Set(Object.keys(snapshot.protectedContents));
  for (const file of collectProtectedFiles(scope)) {
    const relative = path.relative(root, file).split(path.sep).join("/");
    if (known.has(relative)) continue;
    if (existsSync(file)) rmSync(file);
    restored.push(relative);
    violations.push({ path: relative, reason: "PROTECTED_STATE" });
  }

  const beforePaths = new Set(snapshot.statusPaths);
  for (const absolutePath of readStatusPaths(root)) {
    if (beforePaths.has(absolutePath)) continue;
    if (!isOutOfScope(root, absolutePath, scope)) continue;
    violations.push({ path: path.relative(root, absolutePath), reason: "OUT_OF_SCOPE" });
  }

  const afterHead = runGit(root, ["rev-parse", "HEAD"]);
  if (snapshot.head !== "" && afterHead !== "" && snapshot.head !== afterHead) {
    const committed = runGit(root, ["diff", "--name-only", `${snapshot.head}..${afterHead}`]);
    for (const relative of committed.split("\n").filter((line) => line !== "")) {
      const absolutePath = path.resolve(root, relative);
      if (!isOutOfScope(root, absolutePath, scope)) continue;
      violations.push({ path: relative, reason: "OUT_OF_SCOPE" });
    }
  }

  return { violations, restored };
}
