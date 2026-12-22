// list-mode.ts — sequential ACP execution of a validated -l/--list plan.
//
// The loop preserves JSON order, gates every prompt start with the watcher
// window, persists each terminal entry outcome, and emits exactly one Slack
// notification per entry. Existing watcher schedule/backoff primitives are reused.
import { existsSync } from "node:fs";
import path from "node:path";
import {
  DEFAULT_LOCK_STALE_MS,
  acquireLock,
  acquireSessionLock,
  releaseLock,
  touchLock,
  workspaceLockPath,
} from "./locks.js";
import type { LockHandle, LockOptions } from "./locks.js";
import { CronScheduler } from "./cron-scheduler.js";
import { sendSlackListEntry } from "./notifier.js";
import type { ListEntrySlackContext, StopDetail } from "./notifier.js";
import { waitForWindow as defaultWaitForWindow } from "./step-timer.js";
import { executeListEntry } from "./command-execution.js";
import type { ListExecutionCli } from "./command-execution.js";
import type { CliOptions } from "./cli.js";
import { canonicalizeSessionId } from "./session-ledger.js";
import {
  listPendingEntries,
  markListSessionStatus,
  openListSession,
  recordListEntryOutcome,
  writeListSession,
} from "./list-session.js";
import type { ListSessionRecord, OpenedListSession } from "./list-session.js";
import type { ListEntryPlan, ListPlan } from "./list-plan.js";
import type { WatcherConfig } from "./watcher.js";
import { TREE_MANIFEST } from "./workspace.js";

export interface ExecuteListEntryInput {
  readonly entry: ListEntryPlan;
  readonly cli?: ListExecutionCli;
  readonly watcherConfig: WatcherConfig;
}

export interface ExecuteListEntryResult {
  readonly outcome: "completed" | "failed" | "stopped";
  readonly elapsedMs: number;
  readonly attempts: number;
  readonly code?: string;
  readonly reason?: string;
  readonly remedy?: string;
  readonly response?: string;
}

export interface ListModeScheduler {
  start(callback: () => void): void;
  stop(): void;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
export interface ListWorkspaceLockLease {
  touch(): void;
  release(): void;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
export interface ListSessionLock {
  release(): void;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
export interface ListSignalSource {
  on(event: string, listener: () => void): unknown;
  off(event: string, listener: () => void): unknown;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
export interface ListModeDeps {
  now?: () => number;
  waitForWindow?: (config: WatcherConfig) => Promise<void>;
  executeEntry?: (input: ExecuteListEntryInput) => Promise<ExecuteListEntryResult> | ExecuteListEntryResult;
  sendSlackEntry?: (webhookUrl: string, context: ListEntrySlackContext) => Promise<void>;
  openSession?: (input: { root: string; sessionId: string; plan: ListPlan; at: string }) => OpenedListSession;
  persistSession?: (root: string, record: ListSessionRecord) => void;
  acquireWorkspaceLock?: (entry: ListEntryPlan) => ListWorkspaceLockLease | (() => void);
  acquireSessionLock?: (input: { root: string; sessionId: string }) => ListSessionLock;
  createScheduler?: (config: WatcherConfig) => ListModeScheduler;
  heartbeatIntervalMs?: number;
  signal?: ListSignalSource;
  logError?: (message: string) => void;
}

export interface RunListModeInput {
  readonly plan: ListPlan;
  readonly config: WatcherConfig;
  readonly sessionId: string;
  readonly cli?: CliOptions;
  readonly root?: string;
  readonly deps?: ListModeDeps;
}

export interface RunListModeResult {
  readonly outcome: "endpoint" | "stopped" | "terminated";
  readonly executedIndexes: readonly number[];
  readonly detail?: StopDetail;
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function findAncestorWorkspaceRoot(start: string): string | null {
  let current = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(current, TREE_MANIFEST))) return current;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function lockOptions(now: () => number): LockOptions {
  return {
    pid: process.pid,
    now: () => new Date(now()),
    isAlive: isProcessAlive,
  };
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function defaultWorkspaceLock(entry: ListEntryPlan, now: () => number): ListWorkspaceLockLease {
  const workspaceRoot = findAncestorWorkspaceRoot(entry.cwd);
  if (workspaceRoot === null) return { touch: () => {}, release: () => {} };
  const options = lockOptions(now);
  const handle: LockHandle = acquireLock(workspaceLockPath(workspaceRoot), options);
  return {
    touch: () => touchLock(handle, options),
    release: () => releaseLock(handle),
  };
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function defaultSessionLock(root: string, sessionId: string, now: () => number): ListSessionLock {
  const options = lockOptions(now);
  const handle = acquireSessionLock(root, canonicalizeSessionId(sessionId), options);
  return { release: () => releaseLock(handle) };
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function normalizeLease(raw: ListWorkspaceLockLease | (() => void)): ListWorkspaceLockLease {
  if (typeof raw === "function") return { touch: () => {}, release: raw };
  return raw;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function failureResult(
  error: unknown,
  startedMs: number,
  now: () => number,
  fallbackCode: string,
): ExecuteListEntryResult {
  const code = error !== null && typeof error === "object" && "code" in error
    ? String((error as { code?: unknown }).code ?? fallbackCode)
    : fallbackCode;
  return {
    outcome: "failed",
    elapsedMs: Math.max(0, now() - startedMs),
    attempts: 1,
    code,
    reason: error instanceof Error ? error.message : String(error),
  };
}

function stopDetailFor(entry: ListEntryPlan, result: ExecuteListEntryResult): StopDetail {
  return {
    code: result.code ?? "LIST_ENTRY_FAILED",
    stage: null,
    packageId: null,
    packageName: entry.id,
    ticketKey: null,
    command: entry.commandName ?? entry.prompt.split("\n", 1)[0] ?? null,
    round: null,
    reason: result.reason ?? result.outcome,
    remedy: result.remedy ?? null,
  };
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function stopDetailForFailure(code: string, reason: string, entry: ListEntryPlan | undefined): StopDetail {
  return {
    code,
    stage: null,
    packageId: null,
    packageName: entry?.id ?? null,
    ticketKey: null,
    command: entry?.commandName ?? null,
    round: null,
    reason,
    remedy: null,
  };
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function cliForEntry(cli: CliOptions | undefined): ListExecutionCli | undefined {
  if (cli === undefined || cli.apiKey === undefined || cli.model === undefined || cli.baseUrl === undefined) {
    return undefined;
  }
  return {
    apiKey: cli.apiKey,
    model: cli.model,
    baseUrl: cli.baseUrl,
    timeoutMs: cli.timeoutMs ?? 5400_000,
    idleTimeoutMs: cli.idleTimeoutMs ?? 0,
    verbose: cli.verbose ?? false,
    ...(cli.watcherConfig === undefined ? {} : { watcherConfig: cli.watcherConfig }),
  };
}

export async function runListMode(input: RunListModeInput): Promise<RunListModeResult> {
  const deps: ListModeDeps = input.deps ?? {};
  const now = deps.now ?? Date.now;
  const root = path.resolve(input.root ?? process.cwd());
  const at = new Date(now()).toISOString();
  const sessionFactory = deps.openSession ?? openListSession;
  const persist = deps.persistSession ?? writeListSession;
  const waitForWindow = deps.waitForWindow ?? defaultWaitForWindow;
  const acquireWorkspaceLock = deps.acquireWorkspaceLock ?? ((entry: ListEntryPlan) => defaultWorkspaceLock(entry, now));
  const acquireSession = deps.acquireSessionLock
    ?? ((lockInput: { root: string; sessionId: string }) => defaultSessionLock(lockInput.root, lockInput.sessionId, now));
  const sendSlack = deps.sendSlackEntry ?? sendSlackListEntry;
  const logError = deps.logError ?? ((message: string) => process.stderr.write(`${message}\n`));
  const cli = input.cli;
  const executedIndexes: number[] = [];
  const heartbeatIntervalMs = Math.max(
    1,
    deps.heartbeatIntervalMs ?? Math.max(1000, Math.floor(DEFAULT_LOCK_STALE_MS / 2)),
  );
  const signalSource: ListSignalSource | undefined = deps.signal ?? (process as unknown as ListSignalSource);
  let terminationRequested = false;
  const onSignal = (): void => { terminationRequested = true; };
  signalSource.on("SIGINT", onSignal);
  signalSource.on("SIGTERM", onSignal);

  const sendEntryNotification = async (
    entry: ListEntryPlan | undefined,
    sessionId: string,
    result: ExecuteListEntryResult,
  ): Promise<void> => {
    if (entry === undefined) return;
    try {
      await sendSlack(cli?.slackWebhookUrl ?? "", {
        listPath: input.plan.sourcePath,
        sessionId,
        entryIndex: entry.index,
        entryId: entry.id,
        totalEntries: input.plan.entries.length,
        cwd: entry.cwd,
        command: entry.commandName ?? entry.prompt.split("\n", 1)[0] ?? entry.prompt,
        outcome: result.outcome,
        elapsedMs: result.elapsedMs,
        ...(result.code === undefined ? {} : { code: result.code }),
        ...(result.reason === undefined ? {} : { reason: result.reason }),
        ...(result.remedy === undefined ? {} : { remedy: result.remedy }),
      });
    } catch (error) {
      logError(`[list] Slack notification failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  let sessionLock: ListSessionLock | undefined;
  try {
    try {
      sessionLock = acquireSession({ root, sessionId: input.sessionId });
    } catch (error) {
      const code = error !== null && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "SESSION_LOCKED")
        : "SESSION_LOCKED";
      const reason = error instanceof Error ? error.message : String(error);
      const result = failureResult(error, now(), now, code);
      await sendEntryNotification(input.plan.entries[0], input.sessionId, result);
      return {
        outcome: "stopped",
        executedIndexes,
        detail: stopDetailForFailure(code, reason, input.plan.entries[0]),
      };
    }
    let opened: OpenedListSession;
    try {
      opened = sessionFactory({ root, sessionId: input.sessionId, plan: input.plan, at });
    } catch (error) {
      const result = failureResult(error, now(), now, "LIST_SESSION_ERROR");
      await sendEntryNotification(input.plan.entries[0], input.sessionId, result);
      return {
        outcome: "stopped",
        executedIndexes,
        detail: stopDetailForFailure(result.code ?? "LIST_SESSION_ERROR", result.reason ?? "session open failed", input.plan.entries[0]),
      };
    }
    let record = opened.record;
    const executeEntry = deps.executeEntry ?? (async (entryInput: ExecuteListEntryInput): Promise<ExecuteListEntryResult> => {
      if (entryInput.cli === undefined) {
        return { outcome: "failed", elapsedMs: 0, attempts: 0, code: "LIST_CLI_MISSING", reason: "list execution requires CLI options" };
      }
      return executeListEntry({
        entry: entryInput.entry,
        cli: entryInput.cli,
        watcherConfig: entryInput.watcherConfig,
      });
    });

    const executeOne = async (entry: ListEntryPlan): Promise<ExecuteListEntryResult> => {
      const startedMs = now();
      const startedAt = new Date(startedMs).toISOString();
      let result: ExecuteListEntryResult;
      let lease: ListWorkspaceLockLease | undefined;
      let heartbeat: ReturnType<typeof setInterval> | undefined;
      try {
        await waitForWindow(input.config);
        const acquired = acquireWorkspaceLock(entry);
        lease = normalizeLease(acquired);
        heartbeat = setInterval(() => {
          try {
            lease?.touch();
          } catch (error) {
            logError(`[list] workspace lock heartbeat failed: ${error instanceof Error ? error.message : String(error)}`);
          }
        }, heartbeatIntervalMs);
        heartbeat.unref?.();
        const entryCli = cliForEntry(cli);
        result = await executeEntry({
          entry,
          ...(entryCli === undefined ? {} : { cli: entryCli }),
          watcherConfig: input.config,
        });
      } catch (error) {
        result = failureResult(error, startedMs, now, "LIST_ENTRY_FAILED");
      } finally {
        if (heartbeat !== undefined) clearInterval(heartbeat);
        if (lease !== undefined) {
          try {
            lease.release();
          } catch (error) {
            logError(`[list] workspace lock release failed: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
      }
      const finishedAt = new Date(now()).toISOString();
      record = recordListEntryOutcome(record, entry.index, {
        status: result.outcome,
        startedAt,
        finishedAt,
        outcome: result.outcome,
        ...(result.code === undefined ? {} : { code: result.code }),
        ...(result.reason === undefined ? {} : { reason: result.reason }),
      }, finishedAt);
      try {
        persist(root, record);
      } catch (error) {
        logError(`[list] session persist failed: ${error instanceof Error ? error.message : String(error)}`);
        result = failureResult(error, startedMs, now, "LIST_SESSION_WRITE_FAILED");
      }
      executedIndexes.push(entry.index);
      await sendEntryNotification(entry, record.sessionId, result);
      return result;
    };

    const persistSafely = (candidate: ListSessionRecord): Error | null => {
      try {
        persist(root, candidate);
        return null;
      } catch (error) {
        logError(`[list] session persist failed: ${error instanceof Error ? error.message : String(error)}`);
        return error instanceof Error ? error : new Error(String(error));
      }
    };

    const mode = input.config.runMode ?? "recurring";
    if (mode === "once") {
      for (const entry of listPendingEntries(record, input.plan)) {
        if (terminationRequested) {
          record = markListSessionStatus(record, "exited", new Date(now()).toISOString());
          persistSafely(record);
          return { outcome: "terminated", executedIndexes };
        }
        const result = await executeOne(entry);
        if (terminationRequested) {
          record = markListSessionStatus(record, "exited", new Date(now()).toISOString());
          persistSafely(record);
          return { outcome: "terminated", executedIndexes };
        }
        if (result.outcome !== "completed") {
          record = markListSessionStatus(record, "exited", new Date(now()).toISOString());
          persistSafely(record);
          return { outcome: "stopped", executedIndexes, detail: stopDetailFor(entry, result) };
        }
      }
      record = markListSessionStatus(record, "complete", new Date(now()).toISOString());
      const completeError = persistSafely(record);
      if (completeError !== null) {
        const result = failureResult(completeError, now(), now, "LIST_SESSION_WRITE_FAILED");
        const last = input.plan.entries[input.plan.entries.length - 1];
        await sendEntryNotification(last, record.sessionId, result);
        return {
          outcome: "stopped",
          executedIndexes,
          ...(last === undefined ? {} : { detail: stopDetailFor(last, result) }),
        };
      }
      return { outcome: "endpoint", executedIndexes };
    }

    const pendingStart = listPendingEntries(record, input.plan);
    if (pendingStart.length === 0) {
      record = markListSessionStatus(record, "complete", new Date(now()).toISOString());
      const completeError = persistSafely(record);
      if (completeError !== null) {
        const result = failureResult(completeError, now(), now, "LIST_SESSION_WRITE_FAILED");
        const last = input.plan.entries[input.plan.entries.length - 1];
        await sendEntryNotification(last, record.sessionId, result);
        return {
          outcome: "stopped",
          executedIndexes,
          ...(last === undefined ? {} : { detail: stopDetailFor(last, result) }),
        };
      }
      return { outcome: "endpoint", executedIndexes };
    }
    const scheduler = (deps.createScheduler ?? ((config) => new CronScheduler(config)))(input.config);
    return await new Promise<RunListModeResult>((resolve) => {
      let running = false;
      let settled = false;
      const finish = (result: RunListModeResult): void => {
        if (settled) return;
        settled = true;
        scheduler.stop();
        resolve(result);
      };
      scheduler.start(() => {
        if (running) return;
        if (terminationRequested) {
          finish({ outcome: "terminated", executedIndexes });
          return;
        }
        running = true;
        void (async () => {
          let next: ListEntryPlan | undefined;
          try {
            next = listPendingEntries(record, input.plan)[0];
            if (next === undefined) {
              record = markListSessionStatus(record, "complete", new Date(now()).toISOString());
              persistSafely(record);
              finish({ outcome: "endpoint", executedIndexes });
              return;
            }
            const result = await executeOne(next);
            if (terminationRequested) {
              record = markListSessionStatus(record, "exited", new Date(now()).toISOString());
              persistSafely(record);
              finish({ outcome: "terminated", executedIndexes });
              return;
            }
            if (result.outcome !== "completed") {
              record = markListSessionStatus(record, "exited", new Date(now()).toISOString());
              persistSafely(record);
              finish({ outcome: "stopped", executedIndexes, detail: stopDetailFor(next, result) });
              return;
            }
            if (listPendingEntries(record, input.plan).length === 0) {
              record = markListSessionStatus(record, "complete", new Date(now()).toISOString());
              persistSafely(record);
              finish({ outcome: "endpoint", executedIndexes });
            }
          } catch (error) {
            const result = failureResult(error, now(), now, "LIST_TICK_FAILED");
            const target = next ?? listPendingEntries(record, input.plan)[0];
            await sendEntryNotification(target, record.sessionId, result);
            record = markListSessionStatus(record, "exited", new Date(now()).toISOString());
            try {
              persist(root, record);
            } catch (persistError) {
              logError(`[list] session persist failed: ${persistError instanceof Error ? persistError.message : String(persistError)}`);
            }
            finish({
              outcome: "stopped",
              executedIndexes,
              ...(target === undefined ? {} : { detail: stopDetailFor(target, result) }),
            });
          } finally {
            running = false;
          }
        })();
      });
    });
  } finally {
    signalSource.off("SIGINT", onSignal);
    signalSource.off("SIGTERM", onSignal);
    try {
      sessionLock?.release();
    } catch (error) {
      logError(`[list] session lock release failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
