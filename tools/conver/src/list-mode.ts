// list-mode.ts — sequential ACP execution of a validated -l/--list plan.
//
// The loop preserves JSON order, gates every prompt start with the watcher
// window, persists each terminal entry outcome, and emits exactly one Slack
// notification per entry. Existing watcher schedule/backoff primitives are reused.
import { existsSync } from "node:fs";
import path from "node:path";
import { acquireLock, releaseLock, workspaceLockPath } from "./locks.js";
import type { LockHandle } from "./locks.js";
import { CronScheduler } from "./cron-scheduler.js";
import { sendSlackListEntry } from "./notifier.js";
import type { ListEntrySlackContext, StopDetail } from "./notifier.js";
import { waitForWindow as defaultWaitForWindow } from "./step-timer.js";
import { executeListEntry } from "./command-execution.js";
import type { ListExecutionCli } from "./command-execution.js";
import type { CliOptions } from "./cli.js";
import { listPendingEntries, markListSessionStatus, openListSession, recordListEntryOutcome, writeListSession } from "./list-session.js";
import type { ListSessionRecord, OpenedListSession } from "./list-session.js";
import type { ListEntryPlan, ListPlan } from "./list-plan.js";
import type { WatcherConfig } from "./watcher.js";
import { TREE_MANIFEST } from "./workspace.js";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ExecuteListEntryInput {
  readonly entry: ListEntryPlan;
  readonly cli?: ListExecutionCli;
  readonly watcherConfig: WatcherConfig;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ExecuteListEntryResult {
  readonly outcome: "completed" | "failed" | "stopped";
  readonly elapsedMs: number;
  readonly attempts: number;
  readonly code?: string;
  readonly reason?: string;
  readonly remedy?: string;
  readonly response?: string;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListModeScheduler {
  start(callback: () => void): void;
  stop(): void;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListModeDeps {
  now?: () => number;
  waitForWindow?: (config: WatcherConfig) => Promise<void>;
  executeEntry?: (input: ExecuteListEntryInput) => Promise<ExecuteListEntryResult> | ExecuteListEntryResult;
  sendSlackEntry?: (webhookUrl: string, context: ListEntrySlackContext) => Promise<void>;
  openSession?: (input: { root: string; sessionId: string; plan: ListPlan; at: string }) => OpenedListSession;
  persistSession?: (root: string, record: ListSessionRecord) => void;
  acquireWorkspaceLock?: (entry: ListEntryPlan) => () => void;
  createScheduler?: (config: WatcherConfig) => ListModeScheduler;
  logError?: (message: string) => void;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface RunListModeInput {
  readonly plan: ListPlan;
  readonly config: WatcherConfig;
  readonly sessionId: string;
  readonly cli?: CliOptions;
  readonly root?: string;
  readonly deps?: ListModeDeps;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface RunListModeResult {
  readonly outcome: "endpoint" | "stopped" | "terminated";
  readonly executedIndexes: readonly number[];
  readonly detail?: StopDetail;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function findAncestorWorkspaceRoot(start: string): string | null {
  let current = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(current, TREE_MANIFEST))) return current;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function defaultWorkspaceLock(entry: ListEntryPlan): () => void {
  const workspaceRoot = findAncestorWorkspaceRoot(entry.cwd);
  if (workspaceRoot === null) return () => {};
  const handle: LockHandle = acquireLock(workspaceLockPath(workspaceRoot), {
    pid: process.pid,
    now: () => new Date(),
    isAlive: isProcessAlive,
  });
  return () => releaseLock(handle);
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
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

/** Execute one list session under once or recurring watcher semantics. */
export async function runListMode(input: RunListModeInput): Promise<RunListModeResult> {
  const deps: ListModeDeps = input.deps ?? {};
  const now = deps.now ?? Date.now;
  const root = path.resolve(input.root ?? process.cwd());
  const at = new Date(now()).toISOString();
  const sessionFactory = deps.openSession ?? openListSession;
  const persist = deps.persistSession ?? writeListSession;
  const waitForWindow = deps.waitForWindow ?? defaultWaitForWindow;
  const acquireWorkspaceLock = deps.acquireWorkspaceLock ?? defaultWorkspaceLock;
  const sendSlack = deps.sendSlackEntry ?? sendSlackListEntry;
  const logError = deps.logError ?? ((message: string) => process.stderr.write(`${message}\n`));
  const cli = input.cli;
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
  const opened = sessionFactory({ root, sessionId: input.sessionId, plan: input.plan, at });
  let record = opened.record;
  const executedIndexes: number[] = [];

  const executeOne = async (entry: ListEntryPlan): Promise<ExecuteListEntryResult> => {
    await waitForWindow(input.config);
    const startedAt = new Date(now()).toISOString();
    const startedMs = now();
    let release: (() => void) | undefined;
    let result: ExecuteListEntryResult;
    try {
      release = acquireWorkspaceLock(entry);
      const cliForEntry: ListExecutionCli | undefined = cli === undefined || cli.apiKey === undefined || cli.model === undefined || cli.baseUrl === undefined
        ? undefined
        : {
            apiKey: cli.apiKey,
            model: cli.model,
            baseUrl: cli.baseUrl,
            timeoutMs: cli.timeoutMs ?? 5400_000,
            idleTimeoutMs: cli.idleTimeoutMs ?? 0,
            verbose: cli.verbose ?? false,
            ...(cli.watcherConfig === undefined ? {} : { watcherConfig: cli.watcherConfig }),
          };
      result = await executeEntry({ entry, ...(cliForEntry === undefined ? {} : { cli: cliForEntry }), watcherConfig: input.config });
    } catch (error) {
      result = {
        outcome: "failed",
        elapsedMs: now() - startedMs,
        attempts: 1,
        code: error !== null && typeof error === "object" && "code" in error
          ? String((error as { code?: unknown }).code ?? "LIST_ENTRY_FAILED")
          : "LIST_ENTRY_FAILED",
        reason: error instanceof Error ? error.message : String(error),
      };
    } finally {
      release?.();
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
    persist(root, record);
    executedIndexes.push(entry.index);
    try {
      await sendSlack(cli?.slackWebhookUrl ?? "", {
        listPath: input.plan.sourcePath,
        sessionId: record.sessionId,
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
    return result;
  };

  const mode = input.config.runMode ?? "recurring";
  if (mode === "once") {
    for (const entry of listPendingEntries(record, input.plan)) {
      const result = await executeOne(entry);
      if (result.outcome !== "completed") {
        record = markListSessionStatus(record, "exited", new Date(now()).toISOString());
        persist(root, record);
        return { outcome: "stopped", executedIndexes, detail: stopDetailFor(entry, result) };
      }
    }
    record = markListSessionStatus(record, "complete", new Date(now()).toISOString());
    persist(root, record);
    return { outcome: "endpoint", executedIndexes };
  }

  const pendingStart = listPendingEntries(record, input.plan);
  if (pendingStart.length === 0) {
    record = markListSessionStatus(record, "complete", new Date(now()).toISOString());
    persist(root, record);
    return { outcome: "endpoint", executedIndexes };
  }
  const scheduler = (deps.createScheduler ?? ((config) => new CronScheduler(config)))(input.config);
  return new Promise<RunListModeResult>((resolve) => {
    let running = false;
    const finish = (result: RunListModeResult): void => {
      scheduler.stop();
      resolve(result);
    };
    scheduler.start(() => {
      if (running) return;
      running = true;
      void (async () => {
        try {
          const next = listPendingEntries(record, input.plan)[0];
          if (next === undefined) {
            record = markListSessionStatus(record, "complete", new Date(now()).toISOString());
            persist(root, record);
            finish({ outcome: "endpoint", executedIndexes });
            return;
          }
          const result = await executeOne(next);
          if (result.outcome !== "completed") {
            record = markListSessionStatus(record, "exited", new Date(now()).toISOString());
            persist(root, record);
            finish({ outcome: "stopped", executedIndexes, detail: stopDetailFor(next, result) });
            return;
          }
          if (listPendingEntries(record, input.plan).length === 0) {
            record = markListSessionStatus(record, "complete", new Date(now()).toISOString());
            persist(root, record);
            finish({ outcome: "endpoint", executedIndexes });
          }
        } finally {
          running = false;
        }
      })();
    });
  });
}
