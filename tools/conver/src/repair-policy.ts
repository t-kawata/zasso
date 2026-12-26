// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// repair-policy.ts — classify command incompletions into mechanical, AI-directed or stop repair.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export type RepairClassificationKind = "mechanical" | "ai" | "stop";

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface RepairFailureInput {
  readonly code: string;
  readonly message?: string;
  readonly stage?: string | null;
  readonly packageId?: string | null;
  readonly artifactPath?: string | null;
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface RepairClassification {
  readonly kind: RepairClassificationKind;
  readonly repairId: string | null;
  readonly retryable: boolean;
  readonly reason: string;
}

/** Failure codes whose recovery is deterministic and backed up by a registered repair. */
export const MECHANICAL_REPAIR_BY_CODE: Readonly<Record<string, string>> = Object.freeze({
  TICKETS_UNREADABLE: "repair-corrupt-tickets",
  TICKET_READ_ERROR: "repair-corrupt-tickets",
  STALE_LOCK: "reclaim-stale-locks",
  WORK_NO_PROGRESS: "repair-work-progress",
});

/** Incompletion codes that require the AI command with a diagnostic directive. */
// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
export const RETRYABLE_AI_CODES: ReadonlySet<string> = new Set([
  "WORKSPACE_BLOCKED",
  "REPAIR_REQUIRED",
  "STAGE_NOT_ACCEPTED",
  "MISSING_STAGE_ARTIFACT",
  "ESCALATION_EXHAUSTED",
  "STAGE_COMMAND_REFUSED",
  "SCOPE_VIOLATION",
  "RESIDUE_RESOLUTION_REQUIRED",
  "STAGE_NOT_ADVANCING",
  "MISSING_STAGE_INPUT",
  "RESIDUE_REMAINING",
  "residue-remaining",
  "IMPLEMENTATION_STOPPED",
  "implementation-stopped",
  "LOCK_WRITE_FAILED",
  "FIND_ROUND_LIMIT",
  "CONTRACT_CLAUSE_UNTESTED",
  "IDENTITY_DUPLICATE_KEY",
  "STAGE_ACTION_ISOLATED",
]);

/**
 * Conditions that cannot be repaired automatically and whose attempted repair
 * would be dangerous: operator-scope or explicit-budget contracts, live locks,
 * impossible order cycles, missing runtime binaries, hung ticks, safety refusals.
 * Only these end a run without a repair cycle.
 */
export const HARD_STOP_REPAIR_CODES: ReadonlySet<string> = new Set([
// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
  "SELECTION_BLOCKED",
  "selection-blocked",
  "BUDGET_EXHAUSTED",
  "budget-exhausted",
  "ORDER_CROSSING",
  "STALE",
  "STALE_SCOPE",
  "STALE_SELECTION",
  "MISSING_RUNTIME_DEPENDENCY",
  "WATCHDOG_IDLE_TIMEOUT",
  "SESSION_LOCKED",
  "DRILL_WITHOUT_CRYSTALIZE",
  "EMPTY_WORKSPACE_FOR_PACKAGE_STAGE",
  "CHECKPOINT_REFUSED",
  "PREREQUISITE_CYCLE",
  "ORDER_CYCLE",
  "IMPLEMENTATION_ORDER_CYCLE",
  "CYCLE_REPORT_BLOCKED",
  "STALE_CYCLE_VERDICT",
  "UNRESOLVED_CYCLE",
]);

/** Backward-compatible name for the hard-stop set. */
export const STOP_REPAIR_CODES: ReadonlySet<string> = HARD_STOP_REPAIR_CODES;

/** True when a code is an impossible-and-dangerous hard stop. */
export function isHardStopCode(code: string | null | undefined): boolean {
  return typeof code === "string" && HARD_STOP_REPAIR_CODES.has(code.trim());
}

const SEMANTIC_ARTIFACT_SUFFIXES = ["-GRAPH.json", "-Dirs-Tree.json"] as const;
const SEMANTIC_ARTIFACT_NAMES: ReadonlySet<string> = new Set([
  "RFC.md",
  "README.md",
  "DesignTree.json",
  "CheckList.md",
  "OBLIGATION.json",
]);

/** True when the path names semantic design or product content a mechanical repair must not rewrite. */
export function isSemanticArtifactPath(artifactPath: string | null | undefined): boolean {
  if (artifactPath === null || artifactPath === undefined || artifactPath.trim() === "") return false;
  const base = artifactPath.split(/[\\/]/).pop() ?? artifactPath;
  return SEMANTIC_ARTIFACT_NAMES.has(base)
    || SEMANTIC_ARTIFACT_SUFFIXES.some((suffix) => base.endsWith(suffix));
}

/** Classify one failure for the three-layer repair policy. */
export function classifyFailureForRepair(input: RepairFailureInput): RepairClassification {
  const code = input.code.trim();
  if (code === "CHECKPOINT_PUSH_FAILED" && !(input.message ?? "").includes("PUSH_FAILED")) {
    return {
      kind: "stop",
      repairId: null,
      retryable: false,
      reason: "checkpoint push safety refusal needs operator action",
    };
  }
  const mechanicalId = MECHANICAL_REPAIR_BY_CODE[code];
  if (mechanicalId !== undefined) {
    if (isSemanticArtifactPath(input.artifactPath)) {
      return {
        kind: "ai",
        repairId: null,
        retryable: true,
        reason: "semantic artifacts need AI repair, not mechanical rewrite",
      };
    }
    return {
      kind: "mechanical",
      repairId: mechanicalId,
      retryable: true,
      reason: `registered mechanical repair ${mechanicalId}`,
    };
  }
  if (RETRYABLE_AI_CODES.has(code)) {
    return {
      kind: "ai",
      repairId: null,
      retryable: true,
      reason: `AI repair for ${code}`,
    };
  }
  if (HARD_STOP_REPAIR_CODES.has(code)) {
    return {
      kind: "stop",
      repairId: null,
      retryable: false,
      reason: `impossible-or-dangerous condition ${code}`,
    };
  }
  return {
    kind: "ai",
    repairId: null,
    retryable: true,
    reason: `bounded AI repair for unclassified failure ${code || "unknown"}`,
  };
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface RepairFingerprintInput {
  readonly code: string;
  readonly stage?: string | null;
  readonly packageId?: string | null;
  readonly stateDigest?: string | null;
}

/** Stable fingerprint for consecutive repair cycles over one failure and workspace state. */
export function computeRepairFingerprint(input: RepairFingerprintInput): string {
  const canonical = JSON.stringify([
    input.code,
    input.stage ?? null,
    input.packageId ?? null,
    input.stateDigest ?? "",
  ]);
  return `sha256:${createHash("sha256").update(canonical).digest("hex")}`;
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface RepairProgressDecision {
  readonly action: "continue" | "stop-no-progress";
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface RepairProgressGuardOptions {
  readonly maxCycles?: number;
}

/** Stops when the same failure/state fingerprint repeats or the change budget is exhausted. */
// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export class RepairProgressGuard {
  readonly #maxCycles: number;
  #lastFingerprint: string | null = null;
  #cycles = 0;

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
  constructor(options: RepairProgressGuardOptions = {}) {
    this.#maxCycles = options.maxCycles === undefined || options.maxCycles < 1
      ? 3
      : options.maxCycles;
  }

  observe(fingerprint: string): RepairProgressDecision {
    if (this.#lastFingerprint === fingerprint) return { action: "stop-no-progress" };
    this.#cycles += 1;
    this.#lastFingerprint = fingerprint;
    return this.#cycles > this.#maxCycles
      ? { action: "stop-no-progress" }
      : { action: "continue" };
  }

  reset(): void {
    this.#lastFingerprint = null;
    this.#cycles = 0;
  }
}

/** One structured audit line for repair policy decisions; contains no secrets. */
export function formatRepairAuditLine(input: {
  readonly code: string;
  readonly classification: RepairClassificationKind;
  readonly repairId: string | null;
  readonly attempt: number;
  readonly result: "applied" | "no-op" | "rolled-back" | "stopped";
}): string {
  return `[repair] code=${input.code} classification=${input.classification} ` +
    `repair=${input.repairId ?? "-"} attempt=${input.attempt} result=${input.result}`;
}

const DIGEST_EXCLUDED_DIRECTORIES: ReadonlySet<string> = new Set([
  ".git",
  ".conver",
  "node_modules",
  "target",
  "dist",
]);
const DIGEST_HISTORY_NAMES: ReadonlySet<string> = new Set([
  ".conver-history.jsonl",
  ".conver-history.backfill.jsonl",
]);
const DIGEST_GIT_TIMEOUT_MS = 5000;
const DIGEST_GIT_MAX_BUFFER_BYTES = 8 * 1024 * 1024;
const DIGEST_MAX_HASHED_BYTES = 64 * 1024 * 1024;

// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
function isDigestIgnoredPath(relative: string): boolean {
  const normalized = relative.split(path.sep).join("/");
  if (normalized === ".conver" || normalized.startsWith(".conver/")) return true;
  return DIGEST_HISTORY_NAMES.has(path.posix.basename(normalized));
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
function hashPathContent(hash: ReturnType<typeof createHash>, root: string, relative: string): void {
  hash.update(relative);
  hash.update("\0");
  try {
    const file = path.join(root, relative);
    const stats = statSync(file);
    hash.update(String(stats.size));
    hash.update("\0");
    hash.update(readFileSync(file));
  } catch {
    hash.update("unreadable");
  }
  hash.update("\0");
}

// [::TICKET::] PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-527|PX-528)' --for-spec --no-implementation-order`.
function listGitChangedPaths(root: string): string[] | null {
  try {
    const modified = execFileSync(
      "git",
      ["ls-files", "--modified", "--others", "--exclude-standard", "-z"],
      {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: DIGEST_GIT_TIMEOUT_MS,
        maxBuffer: DIGEST_GIT_MAX_BUFFER_BYTES,
      },
    );
    const staged = execFileSync("git", ["diff", "--cached", "--name-only", "-z"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: DIGEST_GIT_TIMEOUT_MS,
      maxBuffer: DIGEST_GIT_MAX_BUFFER_BYTES,
    });
    const paths = new Set<string>();
    for (const listing of [modified, staged]) {
      for (const entry of listing.split("\0")) {
        if (entry.length > 0 && !isDigestIgnoredPath(entry)) paths.add(entry);
      }
    }
    return [...paths].sort();
  } catch {
    return null;
  }
}

// [::TICKET::] PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-527|PX-528)' --for-spec --no-implementation-order`.
function gitChangeListing(root: string): string[] | null {
  try {
    const head = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: DIGEST_GIT_TIMEOUT_MS,
    }).trim();
    const paths = listGitChangedPaths(root);
    if (paths === null) return null;
    return [head, ...paths];
  } catch {
    return null;
  }
}

// [::TICKET::] PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-527|PX-528)' --for-spec --no-implementation-order`.
function collectWorkspaceFiles(root: string, directory: string, files: string[]): void {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true }).sort((left, right) =>
      left.name.localeCompare(right.name));
  } catch {
    return;
  }
  for (const entry of entries) {
    if (DIGEST_EXCLUDED_DIRECTORIES.has(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      collectWorkspaceFiles(root, absolute, files);
    } else if (entry.isFile()) {
      files.push(path.relative(root, absolute).split(path.sep).join("/"));
    }
  }
}

// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
function hashNonGitFile(
  hash: ReturnType<typeof createHash>,
  root: string,
  relative: string,
  remainingBytes: number,
): number {
  hash.update(relative);
  hash.update("\0");
  try {
    const file = path.join(root, relative);
    const stats = statSync(file);
    hash.update(`${stats.size}:${stats.mtimeMs}`);
    hash.update("\0");
    if (stats.size <= remainingBytes) {
      hash.update(readFileSync(file));
      hash.update("\0");
      return remainingBytes - stats.size;
    }
    hash.update("content-skipped");
  } catch {
    hash.update("unreadable");
  }
  hash.update("\0");
  return remainingBytes;
}

/**
 * Digest the workspace state that repair progress is measured against.
 *
 * Git workspaces hash HEAD plus every modified or untracked file's bytes, which
 * is cheap and ignores ignored build output. Non-git workspaces fall back to a
 * bounded recursive file hash. Harness-private state under `.conver` is always
 * excluded so persisting repair bookkeeping does not look like progress.
 */
export function computeRepairStateDigest(root: string): string {
  const hash = createHash("sha256");
  if (!existsSync(root)) {
    hash.update("absent");
    return `sha256:${hash.digest("hex")}`;
  }
  const listing = gitChangeListing(root);
  if (listing !== null) {
    for (let index = 0; index < listing.length; index += 1) {
      const entry = listing[index]!;
      if (index === 0) {
        hash.update(entry);
        hash.update("\0");
      } else {
        hashPathContent(hash, root, entry);
      }
    }
    return `sha256:${hash.digest("hex")}`;
  }
  const files: string[] = [];
  collectWorkspaceFiles(root, root, files);
  const relevantFiles = [...files].sort().filter((file) => !isDigestIgnoredPath(file));
  let remainingBytes = DIGEST_MAX_HASHED_BYTES;
  for (const file of relevantFiles) {
    remainingBytes = hashNonGitFile(hash, root, file, remainingBytes);
  }
  return `sha256:${hash.digest("hex")}`;
}
