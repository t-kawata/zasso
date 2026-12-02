// checkpoint-push.ts — a deterministic commit-and-push checkpoint.
//
// The automated path never runs the agent /epush-branch command: a blind
// `git add .` per round is neither safe nor reproducible. This module stages the
// workspace except .conver/, refuses secrets and protected branches, commits a
// deterministic message and pushes without force.
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";

import type { StageName } from "./stage-plan.js";

export const CHECKPOINT_MESSAGE_PREFIX = "chore(conver): checkpoint";
export const MAX_SECRET_SCAN_BYTES = 1024 * 1024;

const PROTECTED_BRANCH_NAMES: readonly string[] = ["main", "master"];
const PROTECTED_BRANCH_PREFIXES: readonly string[] = ["release/"];
const SESSION_DIRECTORY_EXCLUDE = ":(exclude).conver";

const SECRET_PATH_PATTERNS: readonly RegExp[] = [
  /(^|\/)\.env(\.|$)/,
  /\.(pem|key|p12|pfx)$/i,
  /(^|\/)(id_rsa|id_ed25519|credentials|secrets)(\.|$)/i,
];

const SECRET_CONTENT_PATTERNS: readonly RegExp[] = [
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /api[_-]?key\s*[:=]\s*["'][^"']{8,}["']/i,
  /(secret|token)\s*[:=]\s*["'][^"']{8,}["']/i,
];

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export type CheckpointRefusalCode =
  | "NOT_A_REPO"
  | "CONFLICT"
  | "DETACHED_HEAD"
  | "PROTECTED_BRANCH"
  | "SECRET_PATH"
  | "SECRET_CONTENT"
  | "NO_REMOTE"
  | "COMMIT_FAILED"
  | "PUSH_FAILED";

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export type CheckpointPushResult =
  | { kind: "pushed"; commit: string; branch: string }
  | { kind: "nothing"; reason: "clean" | "already-pushed" }
  | { kind: "refused"; code: CheckpointRefusalCode; detail: string };

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export class CheckpointPushError extends Error {
  constructor(
    readonly code: CheckpointRefusalCode,
    message: string,
  ) {
    super(message);
    this.name = "CheckpointPushError";
  }
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface GitResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** The git seam so the pre-check, secret scan and push sequence stay testable. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface CheckpointGitIo {
  run(args: string[], cwd: string): GitResult;
  exists(file: string): boolean;
  readFile(file: string): string;
}

export const nodeCheckpointGitIo: CheckpointGitIo = {
  run: (args, cwd) => {
    try {
      const stdout = execFileSync("git", args, {
        cwd,
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      });
      return { status: 0, stdout, stderr: "" };
    } catch (error) {
      const result = error as {
        status?: number;
        stdout?: string;
        stderr?: string;
      };
      return {
        status: result.status ?? 1,
        stdout: result.stdout ?? "",
        stderr: result.stderr ?? (error instanceof Error ? error.message : String(error)),
      };
    }
  },
  exists: (file) => {
    try {
      return statSync(file).isFile();
    } catch {
      return false;
    }
  },
  readFile: (file) => readFileSync(file, "utf8"),
};

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface CheckpointPushInput {
  readonly repoRoot: string;
  readonly sessionId: string;
  readonly stage: StageName;
  readonly round: number;
  readonly allowProtectedBranch: boolean;
}

/** The distinct git repositories the round's targets live in. */
export function collectCheckpointRepoRoots(
  targets: readonly (string | null)[],
  workspaceRoot: string,
  packages: readonly { id: string; directory: string }[],
  io: Pick<CheckpointGitIo, "run"> = nodeCheckpointGitIo,
): string[] {
  const roots = new Set<string>();
  for (const target of targets.length === 0 ? [null] : targets) {
    const directory = target === null
      ? workspaceRoot
      : packages.find((pkg) => pkg.id === target)?.directory;
    if (directory === undefined) {
      throw new CheckpointPushError("NOT_A_REPO", `target ${target} has no package directory`);
    }
    const result = io.run(["rev-parse", "--show-toplevel"], directory);
    if (result.status !== 0 || result.stdout.trim() === "") {
      throw new CheckpointPushError("NOT_A_REPO", `${directory} is not inside a git repository`);
    }
    roots.add(path.resolve(result.stdout.trim()));
  }
  return [...roots];
}

/**
 * Commit and push one checkpoint, or refuse with a named code.
 *
 * The function performs no retry and no force push. The caller records the
 * refusal/failure in the session and decides whether to stop.
 */
export function runCheckpointPush(
  input: CheckpointPushInput,
  io: CheckpointGitIo = nodeCheckpointGitIo,
): CheckpointPushResult {
  const repoRoot = input.repoRoot;
  const inside = io.run(["rev-parse", "--is-inside-work-tree"], repoRoot);
  if (inside.status !== 0 || inside.stdout.trim() !== "true") {
    return refuse("NOT_A_REPO", `${repoRoot} is not a git work tree`);
  }

  const branchResult = io.run(["rev-parse", "--abbrev-ref", "HEAD"], repoRoot);
  const branch = branchResult.stdout.trim();
  if (branchResult.status !== 0 || branch === "" || branch === "HEAD") {
    return refuse("DETACHED_HEAD", `${repoRoot} has no current branch`);
  }
  if (!input.allowProtectedBranch && isProtectedBranch(branch)) {
    return refuse(
      "PROTECTED_BRANCH",
      `branch ${branch} is protected; use a working branch or --allow-protected-branch 1`,
    );
  }

  const conflicts = io.run(["diff", "--name-only", "--diff-filter=U"], repoRoot);
  if (conflicts.stdout.trim() !== "") {
    return refuse("CONFLICT", `unresolved conflicts in ${repoRoot}`);
  }

  const statusResult = io.run(["status", "--porcelain=v1"], repoRoot);
  const changedPaths = statusPaths(statusResult.stdout);
  for (const changedPath of changedPaths) {
    if (isSecretPath(changedPath)) {
      return refuse("SECRET_PATH", `refusing to commit a secret-like path: ${changedPath}`);
    }
    if (containsSecretContent(repoRoot, changedPath, io)) {
      return refuse("SECRET_CONTENT", `refusing to commit secret-like content: ${changedPath}`);
    }
  }

  const remote = io.run(["remote", "get-url", "origin"], repoRoot);
  if (remote.status !== 0 || remote.stdout.trim() === "") {
    return refuse("NO_REMOTE", `${repoRoot} has no origin remote`);
  }

  const upstream = io.run(
    ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"],
    repoRoot,
  );
  const unpushed = upstream.status === 0
    ? countUnpushed(repoRoot, io)
    : 0;

  if (changedPaths.length === 0) {
    if (unpushed === 0) return { kind: "nothing", reason: "clean" };
    const head = io.run(["rev-parse", "HEAD"], repoRoot);
    const push = io.run(["push", "-u", "origin", branch], repoRoot);
    if (push.status !== 0) {
      return refuse("PUSH_FAILED", `git push failed: ${push.stderr.trim()}`);
    }
    return { kind: "pushed", commit: head.stdout.trim(), branch };
  }

  const add = io.run(["add", "-A", "--", ".", SESSION_DIRECTORY_EXCLUDE], repoRoot);
  if (add.status !== 0) {
    return refuse("COMMIT_FAILED", `git add failed: ${add.stderr.trim()}`);
  }
  const message = `${CHECKPOINT_MESSAGE_PREFIX} ${input.stage} round ${input.round} (${input.sessionId})`;
  const commit = io.run(["commit", "-m", message], repoRoot);
  if (commit.status !== 0) {
    return refuse("COMMIT_FAILED", `git commit failed: ${commit.stderr.trim()}`);
  }
  const head = io.run(["rev-parse", "HEAD"], repoRoot);
  const commitSha = head.stdout.trim();

  const push = io.run(["push", "-u", "origin", branch], repoRoot);
  if (push.status !== 0) {
    return refuse("PUSH_FAILED", `git push failed: ${push.stderr.trim()}`);
  }
  return { kind: "pushed", commit: commitSha, branch };
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function refuse(code: CheckpointRefusalCode, detail: string): CheckpointPushResult {
  return { kind: "refused", code, detail };
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function isProtectedBranch(branch: string): boolean {
  return PROTECTED_BRANCH_NAMES.includes(branch)
    || PROTECTED_BRANCH_PREFIXES.some((prefix) => branch.startsWith(prefix));
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function statusPaths(porcelain: string): string[] {
  const paths: string[] = [];
  for (const line of porcelain.split("\n")) {
    if (line.length < 4) continue;
    const entry = line.slice(3);
    const renameIndex = entry.indexOf(" -> ");
    if (renameIndex >= 0) {
      paths.push(entry.slice(0, renameIndex));
      paths.push(entry.slice(renameIndex + 4));
    } else {
      paths.push(entry);
    }
  }
  return paths;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function isSecretPath(file: string): boolean {
  return SECRET_PATH_PATTERNS.some((pattern) => pattern.test(file));
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function containsSecretContent(
  repoRoot: string,
  file: string,
  io: CheckpointGitIo,
): boolean {
  const absolute = path.join(repoRoot, file);
  if (!io.exists(absolute)) return false;
  let content: string;
  try {
    content = io.readFile(absolute);
  } catch {
    return false;
  }
  if (content.length > MAX_SECRET_SCAN_BYTES) content = content.slice(0, MAX_SECRET_SCAN_BYTES);
  return SECRET_CONTENT_PATTERNS.some((pattern) => pattern.test(content));
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function countUnpushed(repoRoot: string, io: CheckpointGitIo): number {
  const result = io.run(["rev-list", "--count", "@{u}..HEAD"], repoRoot);
  if (result.status !== 0) return 0;
  const parsed = Number.parseInt(result.stdout.trim(), 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}
