// locks.ts — one live conver per workspace and one live process per session.
//
// A lock is an exclusive create. A holder that is alive and whose heartbeat is
// fresh blocks a second process; a dead pid or a stale heartbeat is reclaimed.
// The exclusive create, not the read, decides the winner of a reclaim race.
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

import { SESSION_DIR } from "./session-ledger.js";

/** A heartbeat older than this is stale even when the pid still exists. */
export const DEFAULT_LOCK_STALE_MS = 10 * 60 * 1000;

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export type LockErrorCode = "SESSION_LOCKED" | "LOCK_WRITE_FAILED";

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export class LockError extends Error {
  constructor(
    readonly code: LockErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "LockError";
  }
}

/** The file-system seam so stale reclaim is testable without real processes. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface LockIo {
  openExclusive(file: string, content: string): void;
  readFile(file: string): string;
  writeFile(file: string, content: string): void;
  unlink(file: string): void;
  exists(file: string): boolean;
}

export const nodeLockIo: LockIo = {
  openExclusive: (file, content) => {
    mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(file, content, { encoding: "utf8", flag: "wx", mode: 0o600 });
  },
  readFile: (file) => readFileSync(file, "utf8"),
  writeFile: (file, content) => writeFileSync(file, content, "utf8"),
  unlink: (file) => unlinkSync(file),
  exists: (file) => existsSync(file),
};

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface LockOptions {
  readonly pid: number;
  readonly now: () => Date;
  readonly isAlive: (pid: number) => boolean;
  readonly staleMs?: number;
  readonly io?: LockIo;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface LockHandle {
  readonly file: string;
  readonly pid: number;
  readonly acquired: true;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
interface LockRecord {
  pid: number;
  startedAt: string;
  heartbeatAt: string;
}

/** Absolute path of one session lock. */
export function sessionLockPath(root: string, sessionId: string): string {
  return path.join(root, SESSION_DIR, `${sessionId}.lock`);
}

/** Absolute path of the workspace-wide lock. */
export function workspaceLockPath(root: string): string {
  return path.join(root, ".conver", "workspace.lock");
}

/**
 * Acquire one file lock.
 *
 * A live holder with a fresh heartbeat throws SESSION_LOCKED. A dead pid or a
 * stale heartbeat is removed and the exclusive create is retried once.
 */
export function acquireLock(file: string, options: LockOptions): LockHandle {
  const io = options.io ?? nodeLockIo;
  const staleMs = options.staleMs ?? DEFAULT_LOCK_STALE_MS;
  const content = JSON.stringify({
    pid: options.pid,
    startedAt: options.now().toISOString(),
    heartbeatAt: options.now().toISOString(),
  } satisfies LockRecord);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      io.openExclusive(file, content);
      return { file, pid: options.pid, acquired: true };
    } catch (error) {
      if (!isAlreadyExists(error)) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new LockError("LOCK_WRITE_FAILED", `cannot create ${file}: ${reason}`);
      }
      const holder = readLockRecord(file, io);
      if (holder !== null && isFreshLiveHolder(holder, options, staleMs)) {
        throw new LockError(
          "SESSION_LOCKED",
          `${file} is held by pid ${holder.pid}; stop that process or remove the lock`,
        );
      }
      io.unlink(file);
    }
  }
  throw new LockError("LOCK_WRITE_FAILED", `cannot reclaim ${file}`);
}

/** Bounded backoff retry settings for exclusive lock acquisition. */
// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
export interface LockRetryOptions {
  readonly maxAttempts?: number;
  readonly baseDelayMs?: number;
  readonly sleep?: (delayMs: number) => Promise<void>;
}

const DEFAULT_LOCK_RETRY_ATTEMPTS = 3;
const DEFAULT_LOCK_RETRY_BASE_DELAY_MS = 1_000;

// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Run one lock operation with bounded backoff on LockError.
 *
 * Non-lock failures propagate immediately; a live holder keeps its lock and
 * the last lock diagnostic is rethrown when the attempt budget ends.
 */
// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
export async function retryLockOperation<T>(
  operation: () => T | Promise<T>,
  retry: LockRetryOptions = {},
): Promise<T> {
  const maxAttempts = Math.max(1, Math.trunc(retry.maxAttempts ?? DEFAULT_LOCK_RETRY_ATTEMPTS));
  const baseDelayMs = Math.max(0, retry.baseDelayMs ?? DEFAULT_LOCK_RETRY_BASE_DELAY_MS);
  const sleep = retry.sleep ?? delayMs;
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!(error instanceof LockError) || attempt >= maxAttempts) throw error;
      await sleep(baseDelayMs * 2 ** (attempt - 1));
    }
  }
}

/**
 * Acquire one lock with bounded backoff.
 *
 * A live holder keeps its lock: this retries acquisition so the holder can
 * release it, then rethrows the lock diagnostic when the attempt budget ends.
 */
// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
export async function acquireLockWithRetry(
  file: string,
  options: LockOptions,
  retry: LockRetryOptions = {},
): Promise<LockHandle> {
  return retryLockOperation(() => acquireLock(file, options), retry);
}

/** Refresh the heartbeat of the lock this handle owns. */
export function touchLock(handle: LockHandle, options: LockOptions): void {
  const io = options.io ?? nodeLockIo;
  const holder = readLockRecord(handle.file, io);
  if (holder === null || holder.pid !== handle.pid) return;
  io.writeFile(
    handle.file,
    JSON.stringify({ ...holder, heartbeatAt: options.now().toISOString() }),
  );
}

/** Release only the lock this handle owns. */
export function releaseLock(handle: LockHandle, io: LockIo = nodeLockIo): void {
  const holder = readLockRecord(handle.file, io);
  if (holder !== null && holder.pid !== handle.pid) return;
  if (io.exists(handle.file)) io.unlink(handle.file);
}

export function acquireSessionLock(
  root: string,
  sessionId: string,
  options: LockOptions,
): LockHandle {
  return acquireLock(sessionLockPath(root, sessionId), options);
}

export function acquireWorkspaceLock(root: string, options: LockOptions): LockHandle {
  return acquireLock(workspaceLockPath(root), options);
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function isAlreadyExists(error: unknown): boolean {
  return (
    typeof error === "object"
    && error !== null
    && (error as NodeJS.ErrnoException).code === "EEXIST"
  );
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function readLockRecord(file: string, io: LockIo): LockRecord | null {
  if (!io.exists(file)) return null;
  try {
    const parsed: unknown = JSON.parse(io.readFile(file));
    if (typeof parsed !== "object" || parsed === null) return null;
    const candidate = parsed as Record<string, unknown>;
    if (
      typeof candidate.pid !== "number"
      || typeof candidate.startedAt !== "string"
      || typeof candidate.heartbeatAt !== "string"
    ) {
      return null;
    }
    return {
      pid: candidate.pid,
      startedAt: candidate.startedAt,
      heartbeatAt: candidate.heartbeatAt,
    };
  } catch {
    return null;
  }
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function isFreshLiveHolder(
  holder: LockRecord,
  options: LockOptions,
  staleMs: number,
): boolean {
  if (!options.isAlive(holder.pid)) return false;
  const heartbeat = Date.parse(holder.heartbeatAt);
  if (Number.isNaN(heartbeat)) return false;
  return options.now().getTime() - heartbeat <= staleMs;
}
