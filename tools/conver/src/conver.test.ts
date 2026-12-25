// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// [::TICKET::] PX-526 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-526 --for-spec --no-implementation-order`.
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
// [::TICKET::] PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-519 --for-spec --no-implementation-order`.
// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
// [::TICKET::] PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-413 --for-spec --no-implementation-order`.
// conver.test.ts — workspace entry gate, normal mode, watcher mode and crash handlers.
import { describe, it, mock, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import chalk from "chalk";

// [::TICKET::] PX-403, PX-404, PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404|PX-454) --for-spec --no-implementation-order`.
// [::TICKET::] PX-454, PX-471, PX-474, PX-497, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-454|PX-471|PX-474|PX-497|PX-500)' --for-spec --no-implementation-order`.
interface MockCli {
  apiKey: string;
  metaApiKey: string;
  mode?: string;
  model: string;
  baseUrl: string;
  packages: string[];
  packageSelectionGiven?: boolean;
  packageSelectionRaw?: string[];
  allowWorkspaceScope?: boolean;
  maxCount: number;
  resolveEvery: number;
  pushEnabled: boolean;
  slackWebhookUrl: string;
  verbose: boolean;
  timeoutMs: number;
  bindReviewInOneSession: boolean;
  dashboardIntervalSeconds: number;
  noDashboard: boolean;
  noFind: boolean;
  watcherConfig?: string;
  tasks?: string;
  sessionId?: string;
  notifyStages?: "off" | "all" | string[];
  pushStages?: "off" | "all" | string[];
  allowProtectedBranch?: boolean;
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
interface MockWorkspace {
  root: string;
  name: string;
  packages: Array<{
    id: string;
    name: string;
    path: string;
    directory: string;
    ticketsPath: string;
  }>;
}

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
}

/** A promise the test resolves when it wants the watcher to shut down. */
function createDeferred(): Deferred {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
const state: {
  cli: MockCli;
  workspace: MockWorkspace;
  runOptions: Record<string, unknown> | null;
  runError: Error | null;
  gateError: Error | null;
  watcherError: Error | null;
  watcherRunMode?: "recurring" | "once";
  watcherPackages?: string[];
  watcherRepairMaxRetries?: number;
  withinWindow: boolean;
  schedulerStarted: boolean;
  schedulerStopped: boolean;
  termination: Deferred;
  callback: (() => void) | null;
  exitCalls: number[];
  runtimeCheck: { blocked: boolean; message: string };
  runResult: { processed: number; allSelectedComplete: boolean; blocked: never[] };
  allPackagesEndpoint: boolean;
  readWorkspaceCalls: number;
  readInitialWorkspaceCalls: number;
  initialWorkspaceSequence: MockWorkspace[];
  stageInitialModels: Array<MockWorkspace | undefined>;
  missingTicketsError: Error | null;
  stagePlans: Array<{ selections: Array<{ name: string; count: number }> }>;
  stageWatcherConfigs: unknown[];
  stageOutcome: string;
  stageBlockedRecords: Array<{
    stage: string;
    packageId: string | null;
    round: number;
    code: string;
    evidence: string;
    diagnostic?: {
      code: string;
      problem: string;
      cause: string;
      why: string;
      remedy: string;
      recheck: string;
      evidence: string;
    };
  }>;
  stageRepairDirectives: Array<string | undefined>;
  stageError: Error | null;
  stageErrorSequence?: Array<Error | null>;
  stageOutcomeSequence?: string[];
  onceRepairDelayMs?: number;
  stageDeps: {
    runStageCommand?: (input: {
      cwd: string;
      command: string;
      stage: string;
      round: number;
      packageId: string | null;
      promptOverride?: string;
      packageReference?: string;
      isResume?: boolean;
    }) => Promise<void>;
  } | null;
  stageActivityHooks: {
    onCommandStart?: (activity: { packageName: string; command: string }) => void;
    onCommandEnd?: () => void;
  } | null;
  stageScope: {
    request?: unknown;
    resolved?: unknown;
    allow?: boolean;
    callback?: (scope: unknown) => void;
  } | null;
  emittedScope: unknown;
  /** When true, the mocked stage engine fires the activity hooks it received. */
  emitStageActivity: boolean;
  sessionCommands: Array<{ command: string; runOptions: Record<string, unknown> }>;
  /** Extra retries the mocked retryWithBackoff performs after the first failure. */
  retryRuns: number;
  /** When true, the next withSession call fails once before it runs the body. */
  failFirstSession: boolean;
  waitForWindowCalls: number;
  waitGate: Deferred | null;
  waitOrder: string[];
  sessionOrder: string[];
  sessionInitialProgress: Map<string, { targets: (string | null)[]; attempt: number; targetIndex: number }> | null;
  sessionPipeline: unknown;
  sessionCommits: unknown[];
  sessionStatus: string;
  sessionExitReason: string | null;
  sessionExitDetail: unknown;
  sessionResumed: boolean;
  sessionOpenError: Error | null;
  metaProxyStarts: Array<{ upstream: string; metaApiKey?: string; deepseekUpstream?: string }>;
  metaProxyStops: number;
  metaProxyError: Error | null;
  stageInitialProgress: unknown;
  stageInitialPipeline: unknown;
  stageActionCommit: ((record: unknown) => Promise<void>) | null;
  harnessDriftReadings: Array<{ changed: boolean; paths: string[] }>;
  harnessDriftIndex: number;
} = {
  cli: {
    apiKey: "k",
    metaApiKey: "",
    model: "m",
    baseUrl: "http://localhost",
    packages: [],
    maxCount: 10,
    resolveEvery: 3,
    pushEnabled: false,
    slackWebhookUrl: "https://example.invalid",
    verbose: false,
    timeoutMs: 1000,
    bindReviewInOneSession: true,
    dashboardIntervalSeconds: 5,
    noDashboard: false,
    noFind: false,
    sessionId: "s-test",
    notifyStages: "off",
    pushStages: "off",
    allowProtectedBranch: false,
  },
  workspace: { root: "/ws", name: "ws", packages: [] },
  runOptions: null,
  runError: null,
  gateError: null,
  watcherError: null,
  watcherRunMode: undefined,
  watcherPackages: undefined,
  watcherRepairMaxRetries: undefined,
  withinWindow: true,
  schedulerStarted: false,
  schedulerStopped: false,
  termination: createDeferred(),
  callback: null,
  exitCalls: [],
  runtimeCheck: { blocked: false, message: "" },
  runResult: { processed: 0, allSelectedComplete: false, blocked: [] },
  allPackagesEndpoint: false,
  readWorkspaceCalls: 0,
  readInitialWorkspaceCalls: 0,
  initialWorkspaceSequence: [],
  stageInitialModels: [],
  missingTicketsError: null,
  stagePlans: [],
  stageWatcherConfigs: [],
  stageOutcome: "workspace-complete",
  stageBlockedRecords: [],
  stageRepairDirectives: [],
  stageError: null,
  stageErrorSequence: [],
  stageOutcomeSequence: [],
  onceRepairDelayMs: undefined,
  stageDeps: null,
  stageActivityHooks: null,
  stageScope: null,
  emittedScope: null,
  emitStageActivity: false,
  sessionCommands: [],
  retryRuns: 0,
  failFirstSession: false,
  waitForWindowCalls: 0,
  waitGate: null,
  waitOrder: [],
  sessionOrder: [],
  sessionInitialProgress: null,
  sessionPipeline: null,
  sessionCommits: [],
  sessionStatus: "in_progress",
  sessionExitReason: null,
  sessionExitDetail: undefined,
  sessionResumed: false,
  sessionOpenError: null,
  metaProxyStarts: [],
  metaProxyStops: 0,
  metaProxyError: null,
  stageInitialProgress: null,
  stageInitialPipeline: null,
  stageActionCommit: null,
  harnessDriftReadings: [],
  harnessDriftIndex: 0,
};

// [::TICKET::] PX-403, PX-404, PX-474, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-474|PX-500)' --for-spec --no-implementation-order`.
class MockWorkspaceGateError extends Error {}
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
class MockLoopStoppedError extends Error {
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
  constructor(readonly context: {
    reason: string;
    workspace?: string;
    packageName?: string;
    phaseId?: number | null;
    ticketKey?: string | null;
    command?: string | null;
    stage?: string | null;
    round?: number | null;
    code?: string | null;
    remedy?: string | null;
  }) {
    super(context.reason);
  }
}
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
class MockPackageSelectionError extends Error {
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
  constructor(readonly candidates: string[] = []) {
    super("selection failed");
  }
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
class MockSessionCliError extends Error {
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
  constructor(readonly code: string, message: string) {
    super(message);
  }
}
mock.module("./cli.js", {
  exports: {
    parseCliOptions: () => state.cli,
    validateSessionFlag: (input: { watcherConfig?: string; sessionId?: string }) => {
      if (input.watcherConfig !== undefined && input.sessionId === undefined) {
        throw new MockSessionCliError("SESSION_REQUIRED", "-S / --session is required with -w");
      }
    },
    validateListModeInvocation: () => {},
    SessionCliError: MockSessionCliError,
    DEEPSEEK_BASE_URL: "https://api.deepseek.com/anthropic",
    parseStageHookSelection: (raw: string | undefined) => {
      if (raw === undefined || raw === "" || raw === "off") return "off";
      if (raw === "all") return "all";
      return raw.split(",").map((value) => value.trim()).filter((value) => value.length > 0);
    },
  },
});
mock.module("./workspace.js", {
  exports: {
    TREE_MANIFEST: "WORKSPACIFY-TREE-MANIFEST.json",
    resolveWorkspaceRoot: () => {
      if (state.gateError) throw state.gateError;
      return state.workspace.root;
    },
    resolveStageWorkspaceRoot: () => state.workspace.root,
    readInitialWorkspaceForPlan: () => {
      state.readInitialWorkspaceCalls += 1;
      const next = state.initialWorkspaceSequence.length > 1
        ? state.initialWorkspaceSequence.shift()
        : state.initialWorkspaceSequence[0];
      return next ?? state.workspace;
    },
    readWorkspaceForStagePlan: () => state.workspace,
    readProgressWorkspace: () => null,
    validateImplementationOrder: () => {},
    readWorkspace: () => {
      state.readWorkspaceCalls += 1;
      return state.workspace;
    },
    WorkspaceGateError: MockWorkspaceGateError,
  },
});
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
mock.module("./runner.js", {
  exports: {
    runWorkspaceLoop: async (options: Record<string, unknown>) => {
      state.runOptions = options;
      if (state.runError) throw state.runError;
      return state.runResult;
    },
    allPackagesAreEndpoint: () => state.allPackagesEndpoint,
    repairCorruptWorkspaceTickets: () => [],
    assertSelectedPackagesHaveTickets: () => {
      if (state.missingTicketsError !== null) throw state.missingTicketsError;
    },
    isRecoverableError: () => false,
    retryPolicy: { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, jitterMs: 0 },
    runForcedBoundaryCommand: async () => {},
    retryWithBackoff: async (operation: () => Promise<unknown>) => {
      let lastError: unknown;
      for (let attempt = 0; attempt <= state.retryRuns; attempt++) {
        try {
          return await operation();
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError;
    },
    LoopStoppedError: MockLoopStoppedError,
    MAX_DIRECTIVE_RETRIES: 1,
    buildProtectedStateDirective: (paths: string[], command: string) =>
      `# Protected state repair\n${command}: ${paths.join(", ")}`,
  },
// [::TICKET::] PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-493 --for-spec --no-implementation-order`.
});
mock.module("./watcher.js", {
  exports: {
    DEFAULT_WATCHER_RUN_MODE: "recurring",
    // PX-493 resilience helpers: faithful miniatures of src/watcher.ts so the
    // watcher wiring in conver.ts runs against the same state transitions.
    resolveWatcherResilienceConfig: (cfg: Record<string, number | undefined>) => ({
      backoffMaxMinutes: cfg.backoffMaxMinutes ?? 60,
      backoffNotifyAfterFailures: cfg.backoffNotifyAfterFailures ?? 4,
      idleTimeoutMinutes: cfg.idleTimeoutMinutes ?? 180,
      onceRepairMaxRetries: cfg.onceRepairMaxRetries ?? 3,
      repairMaxRetries: cfg.repairMaxRetries ?? 3,
    }),
    createWatcherBackoffState: (restored?: { consecutiveFailures?: number; nextTickNotBeforeMs?: number | null; degradedNotified?: boolean } | null) => ({
      consecutiveFailures: restored?.consecutiveFailures ?? 0,
      nextTickNotBeforeMs: restored?.nextTickNotBeforeMs ?? null,
      degradedNotified: restored?.degradedNotified ?? false,
    }),
    registerTickFailure: (
      state: { consecutiveFailures: number; degradedNotified: boolean },
      nowMs: number,
      cfg: { intervalMinutes: number; backoffMaxMinutes?: number; backoffNotifyAfterFailures?: number },
    ) => {
      const consecutiveFailures = state.consecutiveFailures + 1;
      const shouldNotifyDegraded = !state.degradedNotified && consecutiveFailures >= (cfg.backoffNotifyAfterFailures ?? 4);
      const delayMinutes = Math.min(cfg.intervalMinutes * 2 ** (consecutiveFailures - 1), cfg.backoffMaxMinutes ?? 60);
      return {
        state: {
          consecutiveFailures,
          nextTickNotBeforeMs: nowMs + delayMinutes * 60_000,
          degradedNotified: state.degradedNotified || shouldNotifyDegraded,
        },
        shouldNotifyDegraded,
      };
    },
    registerTickSuccess: (state: { degradedNotified: boolean }) => ({
      state: { consecutiveFailures: 0, nextTickNotBeforeMs: null, degradedNotified: false },
      shouldNotifyRecovery: state.degradedNotified,
    }),
    evaluateIdleWatchdog: (input: {
      nowMs: number; lastActivityMs: number; tickRunning: boolean;
      isWithinWindow: boolean; idleTimeoutMinutes: number; alreadyNotified: boolean;
    }) => {
      if (!input.tickRunning || !input.isWithinWindow || input.idleTimeoutMinutes <= 0) return "none";
      const idleMs = input.nowMs - input.lastActivityMs;
      if (idleMs < input.idleTimeoutMinutes * 60_000) return "none";
      if (!input.alreadyNotified) return "notify";
      return idleMs >= (input.idleTimeoutMinutes + 30) * 60_000 ? "stop" : "none";
    },
    computeOnceRepairDelayMs: (retryIndex: number, randomUnit: number) => {
      if (state.onceRepairDelayMs !== undefined) return state.onceRepairDelayMs;
      const exponentialMs = Math.min(1000 * 2 ** Math.max(0, retryIndex - 1), 60_000);
      return exponentialMs + Math.min(1, Math.max(0, randomUnit)) * 500;
    },
    loadWatcherConfig: () => {
      if (state.watcherError) throw state.watcherError;
      return {
        timezone: "UTC",
        intervalMinutes: 5,
        ...(state.watcherRunMode === undefined ? {} : { runMode: state.watcherRunMode }),
        ...(state.watcherPackages === undefined ? {} : { packages: state.watcherPackages }),
        ...(state.watcherRepairMaxRetries === undefined ? {} : { repairMaxRetries: state.watcherRepairMaxRetries }),
        filters: [{ startTime: "09:00", endTime: "17:00" }],
      };
    },
  },
});
mock.module("./step-timer.js", {
  exports: {
    isWithinTimeWindow: () => state.withinWindow,
    waitForWindow: async () => {
      state.waitForWindowCalls += 1;
      state.waitOrder.push("wait");
      if (state.waitGate !== null) await state.waitGate.promise;
      state.waitOrder.push("ready");
    },
  },
});
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
class MockSessionLedgerError extends Error {
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
  constructor(readonly code: string, message: string) {
    super(message);
  }
}
mock.module("./session-ledger.js", {
  exports: {
    SESSION_VERSION: 1,
    canonicalizeSessionId: (raw: string) => raw.toLowerCase(),
    computeBatchKey: () => "sha256:test",
    openSession: (input: {
      sessionId: string;
      workspaceName: string;
      batchKey: string;
      allowWorkspaceScope: boolean;
      at: string;
    }) => {
      if (state.sessionOpenError) throw state.sessionOpenError;
      const record = {
        version: 1,
        sessionId: input.sessionId,
        workspaceRoot: "/ws",
        workspaceName: input.workspaceName,
        batchKey: input.batchKey,
        status: state.sessionStatus,
        plan: [],
        packageScope: { given: false, names: [] },
        allowWorkspaceScope: input.allowWorkspaceScope,
        phase: "upstream",
        relative: {},
        events: {},
        lastAction: null,
        lastExitReason: null,
        createdAt: input.at,
        updatedAt: input.at,
        ...(state.sessionPipeline === null ? {} : { pipeline: state.sessionPipeline }),
      };
      return { record, resumed: state.sessionResumed };
    },
    toRelativeProgress: () => state.sessionInitialProgress ?? new Map(),
    applyActionCommit: (record: Record<string, unknown>, commit: {
      completedRounds: Array<{ stage: string; round: number }>;
      relativeProgress: Map<string, unknown>;
      lastAction: unknown;
    }) => {
      state.sessionCommits.push(commit);
      const events = { ...(record.events as Record<string, unknown>) };
      for (const round of commit.completedRounds) {
        events[`slack:${round.stage}:${round.round}`] = {
          status: "pending",
          at: "",
          kind: "slack",
          stage: round.stage,
          round: round.round,
        };
      }
      return { ...record, events, lastAction: commit.lastAction };
    },
    writeSession: () => {},
    markSessionComplete: (record: Record<string, unknown>) => {
      state.sessionStatus = "complete";
      return { ...record, status: "complete" };
    },
    markSessionExit: (
      record: Record<string, unknown>,
      reason: string,
      _at?: string,
      detail?: unknown,
    ) => {
      state.sessionExitReason = reason;
      state.sessionExitDetail = detail;
      return { ...record, lastExitReason: reason };
    },
    createSessionRecord: () => ({}),
    sessionPath: () => "/ws/.conver/sessions/s-test.json",
    nodeSessionLedgerIo: {},
    SessionLedgerError: MockSessionLedgerError,
  },
});
mock.module("./locks.js", {
  exports: {
    DEFAULT_LOCK_STALE_MS: 600000,
    acquireWorkspaceLock: () => ({ file: "/ws/.conver/workspace.lock", release: () => {} }),
    acquireLock: () => ({ file: "/ws/.conver/workspace.lock", pid: 1, acquired: true }),
    workspaceLockPath: (root: string) => `${root}/.conver/workspace.lock`,
    acquireSessionLock: () => ({ file: "/ws/.conver/sessions/s-test.lock", release: () => {} }),
    releaseLock: () => {},
    touchLock: () => {},
    retryLockOperation: async (operation: () => unknown) => operation(),
    LockError: class extends Error {
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
      constructor(readonly code: string, message: string) {
        super(message);
      }
    },
  },
});
mock.module("./stage-notifier.js", {
  exports: {
    processSessionEvents: async (record: Record<string, unknown>) => record,
    SessionFatalError: class extends Error {
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
      constructor(readonly code: string, message: string) {
        super(message);
      }
    },
    roundEventKey: (stage: string, round: number) => `slack:${stage}:${round}`,
    pushEventKey: (repo: string, stage: string, round: number) => `push:${repo}:${stage}:${round}`,
  },
});
mock.module("./checkpoint-push.js", {
  exports: {
    collectCheckpointRepoRoots: () => ["/ws"],
    runCheckpointPush: () => ({ kind: "nothing", reason: "clean" }),
    CheckpointPushError: class extends Error {
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
      constructor(readonly code: string, message: string) {
        super(message);
      }
    },
  },
});
// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
mock.module("./stage-engine.js", {
  exports: {
    promptOverrideFor: () => undefined,
    defaultAssertPrecondition: () => {},
    defaultAssertArtifact: () => {},
    defaultAssertAcceptance: () => {},
    runSharedStageAttempt: async () => ({ outcome: "accepted", response: "", attempts: 1 }),
    StageEngineError: class extends Error {
      readonly code: string;
// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
      constructor(code: string, message: string) {
        super(message);
        this.name = "StageEngineError";
        this.code = code;
      }
    },
    classifyFailure: (error: unknown, context: { kind: string }) => {
      if (context.kind === "cli") return "INVOCATION_CONTRACT";
      const classified = (error as { classification?: string } | null)?.classification;
      return classified ?? "REPAIRABLE";
    },
    runStagePlan: async (input: {
      plan: { selections: Array<{ name: string; count: number }> };
      workspace?: MockWorkspace;
      options?: { watcherConfig?: unknown };
      deps?: NonNullable<typeof state.stageDeps>;
      onCommandStart?: (activity: { packageName: string; command: string }) => void;
      onCommandEnd?: () => void;
      packageScopeRequest?: unknown;
      resolvedPackageScope?: unknown;
      allowWorkspaceScope?: boolean;
      onPackageScopeResolved?: (scope: unknown) => void;
      initialRelativeProgress?: unknown;
      initialPipelineState?: unknown;
      onActionCommitted?: (record: unknown) => Promise<void>;
      onStageBlocked?: (record: {
        stage: string;
        packageId: string | null;
        round: number;
        code: string;
        evidence: string;
      }) => void;
      initialRepairDirective?: string;
    }) => {
      state.stagePlans.push(input.plan);
      state.stageInitialModels.push(input.workspace);
      state.stageRepairDirectives.push(input.initialRepairDirective);
      for (const record of state.stageBlockedRecords) input.onStageBlocked?.(record);
      state.stageWatcherConfigs.push(input.options?.watcherConfig);
      state.stageDeps = input.deps ?? null;
      state.stageInitialProgress = input.initialRelativeProgress ?? null;
      state.stageInitialPipeline = input.initialPipelineState ?? null;
      state.stageActionCommit = input.onActionCommitted ?? null;
      state.stageScope = {
        request: input.packageScopeRequest,
        resolved: input.resolvedPackageScope,
        allow: input.allowWorkspaceScope,
        ...(input.onPackageScopeResolved === undefined
          ? {}
          : { callback: input.onPackageScopeResolved }),
      };
      state.stageActivityHooks = {
        ...(input.onCommandStart === undefined ? {} : { onCommandStart: input.onCommandStart }),
        ...(input.onCommandEnd === undefined ? {} : { onCommandEnd: input.onCommandEnd }),
      };
      if (state.emitStageActivity) {
        input.onCommandStart?.({ packageName: "ws", command: "/educe-sequences" });
        input.onCommandEnd?.();
      }
      if (state.emittedScope !== null) {
        input.onPackageScopeResolved?.(state.emittedScope);
      }
      if (state.stageErrorSequence !== undefined && state.stageErrorSequence.length > 0) {
        const queuedError = state.stageErrorSequence.shift();
        if (queuedError !== null && queuedError !== undefined) throw queuedError;
      }
      if (state.stageError) throw state.stageError;
      if (state.stageOutcomeSequence !== undefined && state.stageOutcomeSequence.length > 0) {
        return state.stageOutcomeSequence.shift() ?? state.stageOutcome;
      }
      return state.stageOutcome;
    },
  },
});
mock.module("./harness-drift.js", {
  exports: {
    detectHarnessDrift: () => {
      const reading = state.harnessDriftReadings[state.harnessDriftIndex]
        ?? { changed: false, paths: [] };
      state.harnessDriftIndex += 1;
      return reading;
    },
  },
});
mock.module("./cron-scheduler.js", {
  exports: {
    CronScheduler: class {
      start(callback: () => void): void {
        state.schedulerStarted = true;
        state.callback = callback;
      }
      stop(): void {
        state.schedulerStopped = true;
      }
    },
  },
});
mock.module("./termination.js", {
  exports: {
    createTerminationHandle: () => ({
      wait: () => state.termination.promise,
      stop: () => state.termination.resolve(),
    }),
    waitForTerminationSignal: () => state.termination.promise,
  },
});
mock.module("./package-selection.js", {
  exports: {
    resolvePackageSelection: () => state.workspace.packages,
    resolveRequestedPackages: (
      packages: Array<{ id: string; name: string }>,
      requested: string[],
    ) => {
      if (requested.length === 0) return packages;
      const selected = new Set<string>();
      for (const name of requested) {
        const exact = packages.find((pkg) => pkg.name === name);
        if (exact !== undefined) {
          selected.add(exact.id);
          continue;
        }
        const matches = packages.filter((pkg) => pkg.name.includes(name));
        if (matches.length !== 1) {
          throw new MockPackageSelectionError(matches.map((pkg) => pkg.name));
        }
        selected.add(matches[0]!.id);
      }
      return packages.filter((pkg) => selected.has(pkg.id));
    },
    PackageSelectionError: MockPackageSelectionError,
  },
});
mock.module("./tickets.js", {
  exports: {
    pendingTicketsOf: () => [],
    readTicketsJsonWithRetry: () => ({ phases: [] }),
    readTicketsTextWithRetry: () => '{"phases":[]}',
  },
});
// The startup check is the only runtime-dependency behaviour these tests
// exercise. The other exports exist because session.js imports them; keeping
// the whole-module mock free of the real module's evaluation preserves the
// mock registry for the other modules in this file.
mock.module("./runtime-dependencies.js", {
  exports: {
    checkRuntimeDependencies: () => state.runtimeCheck,
    MissingRuntimeDependencyError: class extends Error {},
    buildAcpInstallCommands: () => [],
    resolveAcpBinaryForProcess: () => null,
  },
});

// The stage adapter is the only path that reaches the session; replace it so a
// test can drive runStageCommand without spawning a real ACP child.
// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
mock.module("./session.js", {
  exports: {
    withSession: async <T>(
      _cwd: string,
      _config: unknown,
      run: (session: unknown) => Promise<T>,
    ): Promise<T> => {
      if (state.failFirstSession) {
        state.failFirstSession = false;
        throw new Error("recoverable session failure");
      }
      state.sessionOrder.push("session");
      return run({});
    },
    runCommand: async (
      _session: unknown,
      command: string,
      runOptions: Record<string, unknown>,
    ): Promise<string> => {
      state.sessionOrder.push(`run:${command}`);
      state.sessionCommands.push({ command, runOptions });
      return "";
    },
    setAgentStderrSink: (): void => {},
    drainScopeJournal: (): unknown[] => [],
    clearScopeJournal: (): void => {},
  },
});

// Muse mode spawns the turn-coalescing proxy as a child process; the mock
// records starts/stops so main() wiring (baseUrl rewrite, fail-closed,
// stop on completion) is exercised without a real socket.
mock.module("./meta-proxy.js", {
  exports: {
    startMetaProxy: async (options: { upstream: string; metaApiKey?: string; deepseekUpstream?: string }) => {
      if (state.metaProxyError !== null) throw state.metaProxyError;
      state.metaProxyStarts.push({
        upstream: options.upstream,
        metaApiKey: options.metaApiKey,
        deepseekUpstream: options.deepseekUpstream,
      });
      return {
        port: 54321,
        child: { pid: 424242 },
        stop: () => {
          state.metaProxyStops += 1;
        },
      };
    },
    metaProxyRemedyCommands: () => "remedy commands",
  },
});

const { main, reportFatalError, installCrashHandlers } = await import("./conver.js");

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function mockExit(): void {
  state.exitCalls = [];
  mock.method(process, "exit", (code?: number) => {
    state.exitCalls.push(code ?? 0);
  });
}

// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
function captureStream(stream: NodeJS.WriteStream): { chunks: string[]; restore: () => void } {
  const chunks: string[] = [];
  const originalWrite = stream.write.bind(stream);
  stream.write = ((chunk: string | Uint8Array) => {
    chunks.push(chunk.toString());
    return true;
  }) as typeof stream.write;
  return {
    chunks,
    restore: () => {
      stream.write = originalWrite;
    },
  };
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
beforeEach(() => {
  state.runOptions = null;
  state.runError = null;
  state.gateError = null;
  state.watcherError = null;
  state.watcherRunMode = undefined;
  state.watcherPackages = undefined;
  state.watcherRepairMaxRetries = undefined;
  state.withinWindow = true;
  state.schedulerStarted = false;
  state.schedulerStopped = false;
  state.termination = createDeferred();
  state.callback = null;
  state.cli.watcherConfig = undefined;
  state.cli.tasks = "make,plan,start,review,resolve,consolidate,find";
  state.cli.sessionId = "s-test";
  state.cli.notifyStages = "off";
  state.cli.pushStages = "off";
  state.cli.allowProtectedBranch = false;
  state.cli.packages = [];
  delete state.cli.packageSelectionGiven;
  delete state.cli.packageSelectionRaw;
  delete state.cli.allowWorkspaceScope;
  state.runtimeCheck = { blocked: false, message: "" };
  state.runResult = { processed: 0, allSelectedComplete: false, blocked: [] };
  state.allPackagesEndpoint = false;
  state.readWorkspaceCalls = 0;
  state.readInitialWorkspaceCalls = 0;
  state.initialWorkspaceSequence = [];
  state.stageInitialModels = [];
  state.missingTicketsError = null;
  state.stagePlans = [];
  state.stageOutcome = "workspace-complete";
  state.stageBlockedRecords = [];
  state.stageRepairDirectives = [];
  state.stageError = null;
  state.stageErrorSequence = [];
  state.stageOutcomeSequence = [];
  state.onceRepairDelayMs = undefined;
  state.waitForWindowCalls = 0;
  state.waitGate = null;
  state.waitOrder = [];
  state.sessionOrder = [];
  state.stageWatcherConfigs = [];
  state.stageDeps = null;
  state.stageScope = null;
  state.emittedScope = null;
  state.stageActivityHooks = null;
  state.emitStageActivity = false;
  state.sessionCommands = [];
  state.sessionInitialProgress = null;
  state.sessionPipeline = null;
  state.sessionCommits = [];
  state.sessionStatus = "in_progress";
  state.sessionExitReason = null;
  state.sessionExitDetail = undefined;
  state.sessionResumed = false;
  state.sessionOpenError = null;
  state.stageInitialProgress = null;
  state.stageInitialPipeline = null;
  state.stageActionCommit = null;
  state.harnessDriftReadings = [];
  state.harnessDriftIndex = 0;
  state.metaProxyStarts = [];
  state.metaProxyStops = 0;
  state.metaProxyError = null;
  delete state.cli.mode;
});

// @verifies C003 — endpoint exit and non-endpoint continuation
describe("main", () => {
  it("runs the workspace loop in normal mode", async () => {
    mockExit();
    await main();
    assert.strictEqual(state.exitCalls.length, 0);
    assert.ok(state.runOptions !== null);
    const workspace = state.runOptions?.workspace as MockWorkspace;
    assert.strictEqual(workspace.name, "ws");
  });

  it("@verifies C001 muse mode starts the proxy and rewrites baseUrl for every child", async () => {
    mockExit();
    state.cli.mode = "muse";
    state.cli.baseUrl = "https://api.meta.ai";
    await main();
    assert.deepStrictEqual(state.metaProxyStarts, [{
      upstream: "https://api.meta.ai",
      metaApiKey: "k",
      deepseekUpstream: "https://api.deepseek.com/anthropic",
    }]);
    assert.strictEqual(state.runOptions?.baseUrl, "http://127.0.0.1:54321");
    assert.ok(state.metaProxyStops >= 1, "proxy stop() must run when main() completes");
  });

  it("@verifies C002 muse mode passes an explicit Meta key and the DeepSeek upstream", async () => {
    mockExit();
    state.cli.mode = "muse";
    state.cli.baseUrl = "https://api.meta.ai";
    state.cli.apiKey = "deepseek-key";
    state.cli.metaApiKey = "meta-key";
    await main();
    assert.deepStrictEqual(state.metaProxyStarts, [{
      upstream: "https://api.meta.ai",
      metaApiKey: "meta-key",
      deepseekUpstream: "https://api.deepseek.com/anthropic",
    }]);
  });

  it("@verifies C002 deepseek mode accepts a Meta key but never starts the proxy", async () => {
    mockExit();
    state.cli.mode = "deepseek";
    state.cli.baseUrl = "https://api.deepseek.com/anthropic";
    state.cli.metaApiKey = "meta-key";
    await main();
    assert.deepStrictEqual(state.metaProxyStarts, []);
  });

  it("@verifies C001+C004 deepseek mode never starts the proxy", async () => {
    mockExit();
    state.cli.mode = "deepseek";
    state.cli.baseUrl = "https://api.deepseek.com/anthropic";
    await main();
    assert.deepStrictEqual(state.metaProxyStarts, []);
    assert.strictEqual(state.runOptions?.baseUrl, "https://api.deepseek.com/anthropic");
  });

  it("@verifies C001+C005 proxy start failure fails closed before any loop work", async () => {
    mockExit();
    state.cli.mode = "muse";
    state.cli.baseUrl = "https://api.meta.ai";
    state.metaProxyError = new Error("meta-proxy.js is missing\n  node --version    # Node >= 22 required");
    await main();
    assert.deepStrictEqual(state.exitCalls, [1]);
    assert.strictEqual(state.runOptions, null);
  });

  it("repairs a normal-mode run that introduces .claude drift by retrying with a fresh baseline", async () => {
    mockExit();
    state.onceRepairDelayMs = 0;
    state.harnessDriftReadings = [
      { changed: false, paths: [] },
      { changed: true, paths: [".claude/scripts/x.js"] },
      { changed: true, paths: [".claude/scripts/x.js"] },
      { changed: true, paths: [".claude/scripts/x.js"] },
    ];
    const stdout = captureStream(process.stdout);
    try {
      await main();
    } finally {
      stdout.restore();
    }
    assert.deepStrictEqual(state.exitCalls, []);
    assert.ok(stdout.chunks.join("").includes("HARNESS_DRIFT"));
  });

  it("prints the -P target packages at startup", async () => {
    mockExit();
    state.cli.packages = ["doors-core", "doors-operation"];
    const stdout = captureStream(process.stdout);
    try {
      await main();
    } finally {
      stdout.restore();
    }

    assert.ok(
      stdout.chunks.join("").includes("  targetPackages=doors-core, doors-operation\n"),
    );
  });

  it("prints targetPackages=(all) when -P is omitted", async () => {
    mockExit();
    const stdout = captureStream(process.stdout);
    try {
      await main();
    } finally {
      stdout.restore();
    }

    assert.ok(stdout.chunks.join("").includes("  targetPackages=(all)\n"));
  });

  // [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
  it("C002 paints the fixed header before a workspacify-first run starts", async () => {
    mockExit();
    state.cli.tasks = "workspacify,educe";
    state.workspace = { root: "/ws", name: "ws", packages: [] };
    const saved = {
      isTTY: Object.getOwnPropertyDescriptor(process.stdout, "isTTY"),
      columns: Object.getOwnPropertyDescriptor(process.stdout, "columns"),
      rows: Object.getOwnPropertyDescriptor(process.stdout, "rows"),
    };
    Object.defineProperty(process.stdout, "isTTY", { value: true, configurable: true });
    Object.defineProperty(process.stdout, "columns", { value: 80, configurable: true });
    Object.defineProperty(process.stdout, "rows", { value: 24, configurable: true });
    const stdout = captureStream(process.stdout);
    try {
      await main();
    } finally {
      stdout.restore();
      for (const [key, descriptor] of Object.entries(saved)) {
        if (descriptor === undefined) delete (process.stdout as unknown as Record<string, unknown>)[key];
        else Object.defineProperty(process.stdout, key, descriptor);
      }
    }

    const output = stdout.chunks.join("");
    assert.ok(output.includes("NOW: idle"), "the empty header paints from the first poll");
    assert.ok(output.includes("\x1b[3;24r"), "NOW and the empty navy row reserve two fixed rows");
  });

  it("shows the -S session id on the fixed header", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.sessionId = "S-Test";
    const saved = {
      isTTY: Object.getOwnPropertyDescriptor(process.stdout, "isTTY"),
      columns: Object.getOwnPropertyDescriptor(process.stdout, "columns"),
      rows: Object.getOwnPropertyDescriptor(process.stdout, "rows"),
    };
    Object.defineProperty(process.stdout, "isTTY", { value: true, configurable: true });
    Object.defineProperty(process.stdout, "columns", { value: 80, configurable: true });
    Object.defineProperty(process.stdout, "rows", { value: 24, configurable: true });
    const stdout = captureStream(process.stdout);
    try {
      const running = main();
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.termination.resolve();
      await running;
    } finally {
      stdout.restore();
      for (const [key, descriptor] of Object.entries(saved)) {
        if (descriptor === undefined) delete (process.stdout as unknown as Record<string, unknown>)[key];
        else Object.defineProperty(process.stdout, key, descriptor);
      }
    }

    assert.ok(
      stdout.chunks.join("").includes("SID: s-test, NOW: idle"),
      "the header shows the canonical session id before the NOW label",
    );
  });

  it("C001 forwards stage command activity to the NOW row", async () => {
    mockExit();
    state.cli.tasks = "workspacify,educe";
    state.emitStageActivity = true;
    const saved = {
      isTTY: Object.getOwnPropertyDescriptor(process.stdout, "isTTY"),
      columns: Object.getOwnPropertyDescriptor(process.stdout, "columns"),
      rows: Object.getOwnPropertyDescriptor(process.stdout, "rows"),
    };
    Object.defineProperty(process.stdout, "isTTY", { value: true, configurable: true });
    Object.defineProperty(process.stdout, "columns", { value: 80, configurable: true });
    Object.defineProperty(process.stdout, "rows", { value: 24, configurable: true });
    const stdout = captureStream(process.stdout);
    try {
      await main();
    } finally {
      stdout.restore();
      for (const [key, descriptor] of Object.entries(saved)) {
        if (descriptor === undefined) delete (process.stdout as unknown as Record<string, unknown>)[key];
        else Object.defineProperty(process.stdout, key, descriptor);
      }
    }

    assert.ok(state.stageActivityHooks?.onCommandStart, "the stage engine receives the activity hook");
    assert.ok(state.stageActivityHooks?.onCommandEnd, "the stage engine receives the clear hook");
    assert.ok(
      stdout.chunks.join("").includes("NOW: [ws] /educe-sequences"),
      "a stage command paints its package and command on the NOW row",
    );
  });

  it("C002 highlights only the package -P resolves to, not its prefix siblings", async () => {
    mockExit();
    state.cli.packages = ["crystal"];
    state.workspace = {
      root: "/ws",
      name: "crystal",
      packages: ["crystal", "crystal-websocket"].map((name) => ({
        id: name,
        name,
        path: name === "crystal" ? "." : `crates/${name}`,
        directory: `/ws/${name}`,
        ticketsPath: `/ws/${name}/Tickets.json`,
      })),
    };
    const previousLevel = chalk.level;
    chalk.level = 1;
    const saved = {
      isTTY: Object.getOwnPropertyDescriptor(process.stdout, "isTTY"),
      columns: Object.getOwnPropertyDescriptor(process.stdout, "columns"),
      rows: Object.getOwnPropertyDescriptor(process.stdout, "rows"),
    };
    Object.defineProperty(process.stdout, "isTTY", { value: true, configurable: true });
    Object.defineProperty(process.stdout, "columns", { value: 80, configurable: true });
    Object.defineProperty(process.stdout, "rows", { value: 24, configurable: true });
    // Capture the expected ANSI forms while colour is enabled; the finally
    // below restores the level before these strings are compared.
    const highlightedRoot = chalk.bold.yellow("crystal");
    const highlightedSibling = chalk.bold.yellow("websocket");
    const stdout = captureStream(process.stdout);
    try {
      await main();
    } finally {
      stdout.restore();
      chalk.level = previousLevel;
      for (const [key, descriptor] of Object.entries(saved)) {
        if (descriptor === undefined) delete (process.stdout as unknown as Record<string, unknown>)[key];
        else Object.defineProperty(process.stdout, key, descriptor);
      }
    }

    const output = stdout.chunks.join("");
    assert.ok(output.includes(highlightedRoot), "the resolved root package is highlighted");
    assert.ok(
      !output.includes(highlightedSibling),
      "a prefix-sharing sibling is not highlighted by the same -P name",
    );
  });

  it("C002 highlights every package name when -P is omitted", async () => {
    mockExit();
    const previousWorkspace = state.workspace;
    state.workspace = {
      root: "/ws",
      name: "alpha",
      packages: ["alpha-core", "alpha-adapter"].map((name) => ({
        id: name,
        name,
        path: `crates/${name}`,
        directory: `/ws/crates/${name}`,
        ticketsPath: `/ws/crates/${name}/Tickets.json`,
      })),
    };
    const previousLevel = chalk.level;
    chalk.level = 1;
    const saved = {
      isTTY: Object.getOwnPropertyDescriptor(process.stdout, "isTTY"),
      columns: Object.getOwnPropertyDescriptor(process.stdout, "columns"),
      rows: Object.getOwnPropertyDescriptor(process.stdout, "rows"),
    };
    Object.defineProperty(process.stdout, "isTTY", { value: true, configurable: true });
    Object.defineProperty(process.stdout, "columns", { value: 80, configurable: true });
    Object.defineProperty(process.stdout, "rows", { value: 24, configurable: true });
    // Capture the expected ANSI forms before the finally block restores the
    // colour level; at level 0 these strings would be plain names and the
    // assertion would pass on uncoloured output.
    const highlightedCore = chalk.bold.yellow("core");
    const highlightedAdapter = chalk.bold.yellow("adapter");
    assert.notStrictEqual(highlightedCore, "core", "colour is enabled for this test");
    const stdout = captureStream(process.stdout);
    try {
      await main();
    } finally {
      stdout.restore();
      chalk.level = previousLevel;
      state.workspace = previousWorkspace;
      for (const [key, descriptor] of Object.entries(saved)) {
        if (descriptor === undefined) delete (process.stdout as unknown as Record<string, unknown>)[key];
        else Object.defineProperty(process.stdout, key, descriptor);
      }
    }

    const output = stdout.chunks.join("");
    assert.ok(output.includes(highlightedCore), "the first package is highlighted");
    assert.ok(output.includes(highlightedAdapter), "the second package is highlighted");
  });

  it("exits 1 when the workspace gate fails", async () => {
    mockExit();
    state.gateError = new MockWorkspaceGateError("no manifests");
    await main();
    assert.deepStrictEqual(state.exitCalls, [1]);
    assert.strictEqual(state.runOptions, null);
  });

  it("exits 1 before the loop when required runtime dependencies are missing", async () => {
    mockExit();
    state.runtimeCheck = { blocked: true, message: "missing required\n" };
    const stderr = captureStream(process.stderr);
    try {
      await main();
    } finally {
      stderr.restore();
    }

    assert.deepStrictEqual(state.exitCalls, [1]);
    assert.strictEqual(state.runOptions, null);
    assert.ok(stderr.chunks.join("").includes("missing required"));
  });

  it("reports optional runtime dependencies after starting and still runs the loop", async () => {
    mockExit();
    state.runtimeCheck = { blocked: false, message: "missing optional\n" };
    const stderr = captureStream(process.stderr);
    try {
      await main();
    } finally {
      stderr.restore();
    }

    assert.strictEqual(state.exitCalls.length, 0);
    assert.ok(state.runOptions !== null);
    assert.ok(stderr.chunks.join("").includes("missing optional"));
  });

  it("exits 1 when the workspace loop stops on a hard-stop condition", async () => {
    mockExit();
    state.runError = new MockLoopStoppedError({
      workspace: "ws",
      packageName: "pkg-a",
      phaseId: null,
      ticketKey: null,
      command: null,
      reason: "selection blocked",
      stage: null,
      round: null,
      code: "SELECTION_BLOCKED",
      remedy: "adjust -T",
    });
    await main();
    assert.deepStrictEqual(state.exitCalls, [1]);
  });

  it("keeps the watcher running until a termination signal and then stops the scheduler", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    let settled = false;
    const running = main().then(() => {
      settled = true;
    });

    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.strictEqual(state.schedulerStarted, true);
    assert.strictEqual(
      settled,
      false,
      "watcher mode must not return while cron can still fire; returning stops the dashboard",
    );
    assert.ok(state.callback !== null);
    state.callback?.();
    assert.ok(state.runOptions !== null);
    assert.strictEqual(state.stagePlans.length, 0, "the implementation group keeps the ticket loop");
    assert.strictEqual(state.waitForWindowCalls, 0, "the ticket loop owns its own window wait");

    state.termination.resolve();
    await running;
    assert.strictEqual(state.schedulerStopped, true);
    assert.deepStrictEqual(state.exitCalls, [0]);
  });

  it("exits 0 when every selected package is already endpoint at startup", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.workspace.packages = [
      {
        id: "pkg-a",
        name: "a",
        path: "crates/a",
        directory: "/ws/crates/a",
        ticketsPath: "/ws/crates/a/Tickets.json",
      },
    ];
    state.allPackagesEndpoint = true;

    await main();

    assert.strictEqual(state.schedulerStarted, false);
    assert.deepStrictEqual(state.exitCalls, [0]);
  });

  // @verifies C003
  it("C003 keeps a recurring watcher alive on repair-required instead of stopping immediately", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "smooth";
    state.stageOutcome = "repair-required";
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.strictEqual(state.schedulerStopped, false);
      assert.deepStrictEqual(state.exitCalls, []);
    } finally {
      state.termination.resolve();
      await running;
    }
  });
  // @verifies C003
  it("C003 keeps retrying a repairable failure past the configured retry budget instead of stopping", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "smooth";
    state.stageOutcome = "repair-required";
    state.watcherRepairMaxRetries = 0;
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.strictEqual(state.schedulerStopped, false);
      assert.deepStrictEqual(state.exitCalls, []);
    } finally {
      state.termination.resolve();
      await running;
    }
  });
  // @verifies C003
  it("C003 keeps a recurring watcher running when a tick throws an unknown error", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "smooth";
    state.stageError = new Error("unexpected boom");
    const stdout = captureStream(process.stdout);
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.strictEqual(state.schedulerStopped, false);
      assert.deepStrictEqual(state.exitCalls, []);
    } finally {
      state.termination.resolve();
      stdout.restore();
      await running;
    }
    assert.ok(stdout.chunks.join("").includes("UNKNOWN_INTERNAL"));
  });

  // @verifies C003
  it("C003 routes residue-remaining to repair instead of stopping the watcher", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "smooth";
    state.stageOutcome = "residue-remaining";
    const stdout = captureStream(process.stdout);
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.strictEqual(state.schedulerStopped, false);
      assert.deepStrictEqual(state.exitCalls, []);
    } finally {
      state.termination.resolve();
      stdout.restore();
      await running;
    }
    assert.ok(stdout.chunks.join("").includes("RESIDUE_REMAINING"));
  });

  // @verifies C003
  // @verifies C004
  it("C003 C004 carries the blocked diagnostic code into repair classification and stops explicit stop codes", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "smooth";
    state.stageOutcome = "repair-required";
    state.stageBlockedRecords = [{
      stage: "smooth",
      packageId: null,
      round: 1,
      code: "SELECTION_BLOCKED",
      evidence: "selection blocked",
    }];
    const stdout = captureStream(process.stdout);
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
    } finally {
      state.termination.resolve();
      stdout.restore();
      await running;
    }
    assert.strictEqual(state.schedulerStopped, true);
    assert.deepStrictEqual(state.exitCalls, [1]);
    assert.ok(
      stdout.chunks.join("").includes(
        "[repair] code=SELECTION_BLOCKED classification=stop repair=- attempt=1 result=stopped",
      ),
    );
  });
  // @verifies C003
  it("C003 preserves the full diagnostic in the watcher stop detail", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "smooth";
    state.stageOutcome = "repair-required";
    const diagnostic = {
      code: "SELECTION_BLOCKED",
      problem: "selection blocked by dependency",
      cause: "ticket dependency missing",
      why: "the pipeline cannot advance the blocked package",
      remedy: "resolve the dependency ticket first",
      recheck: "the selection becomes executable",
      evidence: "crates/a/Tickets.json",
    };
    state.stageBlockedRecords = [{
      stage: "smooth",
      packageId: null,
      round: 1,
      code: "SELECTION_BLOCKED",
      evidence: "selection blocked",
      diagnostic,
    }];
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
    } finally {
      state.termination.resolve();
      await running;
    }
    assert.deepStrictEqual(state.exitCalls, [1]);
    const exitDetail = state.sessionExitDetail as { diagnostic?: unknown } | undefined;
    assert.deepStrictEqual(exitDetail?.diagnostic, diagnostic);
  });

  // @verifies C003
  it("C003 keeps a repeated retryable code on the repair path with a structured audit line", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "smooth";
    state.stageOutcome = "repair-required";
    state.stageBlockedRecords = [{
      stage: "smooth",
      packageId: null,
      round: 1,
      code: "STAGE_NOT_ACCEPTED",
      evidence: "smooth incomplete",
    }];
    const stdout = captureStream(process.stdout);
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.strictEqual(state.schedulerStopped, false);
    } finally {
      state.termination.resolve();
      stdout.restore();
      await running;
    }
    assert.ok(
      stdout.chunks.join("").includes(
        "[repair] code=STAGE_NOT_ACCEPTED classification=ai repair=- attempt=1 result=no-op",
      ),
    );
  });
  // @verifies C003
  it("C003 stops immediately for a non-repairable selection-blocked outcome", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "smooth";
    state.watcherRunMode = "once";
    state.stageOutcome = "selection-blocked";
    await main();
    assert.deepStrictEqual(state.exitCalls, [1]);
  });
  it("repairs a repair-required direct stage outcome and reports the retry", async () => {
    mockExit();
    state.cli.tasks = "grill";
    state.stageOutcomeSequence = ["repair-required", "workspace-complete"];
    state.onceRepairDelayMs = 0;
    const diagnostic = {
      code: "STAGE_NOT_ACCEPTED",
      problem: "grill output incomplete",
      cause: "the stage command returned without RFC.md",
      why: "an incomplete upstream artifact must not feed smooth",
      remedy: "rerun grill and complete RFC.md",
      recheck: "the grill acceptance gate accepts RFC.md",
      evidence: "crates/a",
    };
    state.stageBlockedRecords = [{
      stage: "grill",
      packageId: "pkg-a",
      round: 1,
      code: "STAGE_NOT_ACCEPTED",
      evidence: "grill output incomplete",
      diagnostic,
    }];
    const stdout = captureStream(process.stdout);
    try {
      await main();
    } finally {
      stdout.restore();
    }
    assert.ok(!state.exitCalls.includes(1));
    assert.strictEqual(state.stagePlans.length, 2);
    assert.ok(stdout.chunks.join("").includes("STAGE_NOT_ACCEPTED"));
  });

  it("retries a repairable StageEngineError from the direct stage plan instead of stopping", async () => {
    mockExit();
    state.cli.tasks = "grill";
    const { StageEngineError: MockStageEngineError } = await import("./stage-engine.js");
    state.stageErrorSequence = [
      new MockStageEngineError(
        "STAGE_NOT_ADVANCING",
        "stage grill was derived twice",
      ),
      null,
    ];
    state.stageOutcome = "workspace-complete";
    state.onceRepairDelayMs = 0;
    const stdout = captureStream(process.stdout);
    try {
      await main();
    } finally {
      stdout.restore();
    }
    assert.ok(!state.exitCalls.includes(1));
    assert.strictEqual(state.stagePlans.length, 2);
    const text = stdout.chunks.join("");
    assert.ok(text.includes("STAGE_NOT_ADVANCING"), text);
  });

  it("retries an unreadable Tickets snapshot from the direct stage plan instead of stopping", async () => {
    mockExit();
    state.cli.tasks = "grill";
    const { PipelineSnapshotError } = await import("./pipeline-snapshot.js");
    state.stageErrorSequence = [
      new PipelineSnapshotError(
        "TICKETS_UNREADABLE",
        "/ws/crates/a/Tickets.json: malformed JSON",
        "/ws/crates/a/Tickets.json",
      ),
      null,
    ];
    state.stageOutcome = "workspace-complete";
    state.onceRepairDelayMs = 0;
    const stdout = captureStream(process.stdout);
    try {
      await main();
    } finally {
      stdout.restore();
    }
    assert.ok(!state.exitCalls.includes(1));
    assert.strictEqual(state.stagePlans.length, 2);
    assert.ok(stdout.chunks.join("").includes("TICKETS_UNREADABLE"));
  });

  // @verifies C002
  it("C002 refreshes the workspace model before each recurring watcher tick", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "explain,grill,smooth";
    const populated: MockWorkspace = {
      root: "/ws",
      name: "ws",
      packages: [{
        id: "pkg-a",
        name: "a",
        path: "crates/a",
        directory: "/ws/crates/a",
        ticketsPath: "/ws/crates/a/Tickets.json",
      }],
    };
    state.initialWorkspaceSequence = [
      { root: "/ws", name: "ws", packages: [] },
      populated,
      populated,
    ];
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.strictEqual(state.schedulerStarted, true);
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.ok(state.readInitialWorkspaceCalls >= 2, "the tick re-reads the workspace model from disk");
      assert.deepStrictEqual(
        state.stageInitialModels[0]?.packages.map((pkg) => pkg.id),
        ["pkg-a"],
      );
    } finally {
      state.termination.resolve();
      await running;
    }
  });
  // @verifies C002
  it("C002 refreshes the workspace model before the once-mode stage run", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "explain,grill";
    state.watcherRunMode = "once";
    state.initialWorkspaceSequence = [
      { root: "/ws", name: "ws", packages: [] },
      {
        root: "/ws",
        name: "ws",
        packages: [{
          id: "pkg-b",
          name: "b",
          path: "crates/b",
          directory: "/ws/crates/b",
          ticketsPath: "/ws/crates/b/Tickets.json",
        }],
      },
    ];
    await main();
    assert.ok(state.readInitialWorkspaceCalls >= 2);
    assert.deepStrictEqual(state.stageInitialModels[0]?.packages.map((pkg) => pkg.id), ["pkg-b"]);
    assert.deepStrictEqual(state.exitCalls, [0]);
  });
  it("exits 0 when a watcher tick reaches the endpoint", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.runResult = { processed: 0, allSelectedComplete: true, blocked: [] };

    const running = main();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.strictEqual(state.schedulerStarted, true);
    state.callback?.();
    await new Promise<void>((resolve) => setImmediate(resolve));
    await new Promise<void>((resolve) => setImmediate(resolve));
    await running;

    assert.strictEqual(state.schedulerStopped, true);
    assert.deepStrictEqual(state.exitCalls, [0]);
  });

  it("exits 1 when the watcher config cannot be loaded", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.watcherError = new Error("bad config");
    await main();
    assert.deepStrictEqual(state.exitCalls, [1]);
  });

  // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
  it("C001: -w without -T uses the default full plan and the stage engine", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = undefined;
    const stdout = captureStream(process.stdout);
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.deepStrictEqual(state.exitCalls, []);
      assert.strictEqual(state.schedulerStarted, true);
      assert.ok(state.readInitialWorkspaceCalls > 0, "the stage-aware model is read");
      assert.strictEqual(state.readWorkspaceCalls, 0, "the implementation-group model is not read at startup");
      assert.ok(stdout.chunks.join("").includes("tasks=(default)"), "the banner keeps the shared default");
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
    } finally {
      stdout.restore();
      state.termination.resolve();
      await running;
    }

    assert.strictEqual(state.schedulerStopped, true);
    assert.deepStrictEqual(state.exitCalls, [0]);
    assert.strictEqual(state.stagePlans.length, 1);
    assert.strictEqual(state.stagePlans[0]?.selections.length, 17);
    assert.strictEqual(state.stagePlans[0]?.selections[0]?.name, "workspacify");
    assert.strictEqual(state.stagePlans[0]?.selections.at(-1)?.name, "drill");
    assert.ok(state.waitForWindowCalls > 0, "the stage tick waits for the configured window");
    assert.strictEqual(state.stageWatcherConfigs.length, 1);
    assert.ok(
      state.stageWatcherConfigs[0] !== undefined,
      "the implementation loop inside the tick keeps the watcher window config",
    );
  });

  // [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
  // @verifies C002
  it("C002: a stage command opens no session until the window opens", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "graphify+1,boundify+1,split+1";
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      const stageDeps = state.stageDeps;
      assert.ok(stageDeps !== null, "the stage deps are captured by the tick");
      const runStageCommand = stageDeps.runStageCommand;
      assert.ok(runStageCommand !== undefined, "the stage command seam is present");

      state.waitGate = createDeferred();
      state.sessionCommands.length = 0;
      const pending = runStageCommand({
        cwd: "/ws",
        command: "/graphify",
        stage: "graphify",
        round: 1,
        packageId: null,
      });
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.equal(
        state.sessionCommands.length,
        0,
        "no command starts while the window gate is closed",
      );

      state.waitGate.resolve();
      await pending;
      assert.equal(state.sessionCommands.length, 1);
      assert.equal(state.sessionCommands[0]?.command, "/graphify");
      state.waitGate = null;
    } finally {
      state.termination.resolve();
      await running;
    }
  });

  it("C001: -w treats an empty -T as the default full plan", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "   ";
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
    } finally {
      state.termination.resolve();
      await running;
    }

    assert.deepStrictEqual(state.exitCalls, [0]);
    assert.strictEqual(state.stagePlans.length, 1);
    assert.strictEqual(state.stagePlans[0]?.selections.length, 17);
  });

  it("C001: -w accepts an explicit non-implementation plan and runs it", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "workspacify,educe,explain";
    state.stageOutcome = "budget-exhausted";
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.deepStrictEqual(state.exitCalls, []);
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));

      assert.strictEqual(state.stagePlans.length, 1);
      assert.deepStrictEqual(
        state.stagePlans[0]?.selections.map((selection) => selection.name),
        ["workspacify", "educe", "explain"],
      );
    } finally {
      state.termination.resolve();
      await running;
    }
    assert.deepStrictEqual(state.exitCalls, [0]);
  });
// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
  it("C004 forwards packageReference from the stage adapter into the session command", async () => {
    mockExit();
    state.cli.tasks = "educe,explain";

    await main();

    assert.ok(state.stageDeps?.runStageCommand);
    await state.stageDeps.runStageCommand({
      cwd: "/ws/a",
      command: "/make-ticket PX-1",
      stage: "make",
      round: 1,
      packageId: "pkg-a",
      packageReference: "REF: doors-core",
    });

    const sent = state.sessionCommands.at(-1);
    assert.equal(sent?.command, "/make-ticket PX-1");
    assert.equal(sent?.runOptions.packageReference, "REF: doors-core");
  });

  it("C004 forwards isResume from the stage adapter into the session command", async () => {
    mockExit();
    state.cli.tasks = "educe,explain";

    await main();

    assert.ok(state.stageDeps?.runStageCommand);
    await state.stageDeps.runStageCommand({
      cwd: "/ws/a",
      command: "/make-ticket PX-1",
      stage: "make",
      round: 2,
      packageId: "pkg-a",
      isResume: true,
    });

    const sent = state.sessionCommands.at(-1);
    assert.equal(sent?.runOptions.isResume, true);
  });

  it("marks a retried session send as a resume", async () => {
    mockExit();
    state.cli.tasks = "educe";
    state.retryRuns = 1;
    state.failFirstSession = true;

    try {
      await main();

      assert.ok(state.stageDeps?.runStageCommand);
      await state.stageDeps.runStageCommand({
        cwd: "/ws",
        command: "/educe-sequences",
        stage: "educe",
        round: 1,
        packageId: null,
        isResume: false,
      });
    } finally {
      state.retryRuns = 0;
      state.failFirstSession = false;
    }

    const sent = state.sessionCommands.at(-1);
    assert.equal(sent?.runOptions.isResume, true);
  });
});

describe("reportFatalError / installCrashHandlers", () => {
  it("logs the error and does not exit", () => {
    mockExit();
    const messages: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => messages.push(args.join(" "));
    try {
      reportFatalError("fatal", new Error("boom"));
    } finally {
      console.error = originalError;
    }
    assert.strictEqual(state.exitCalls.length, 0);
    assert.ok(messages.join("\n").includes("boom"));
  });

  it("registers both process handlers", () => {
    installCrashHandlers();
    assert.ok(process.listenerCount("uncaughtException") > 0);
    assert.ok(process.listenerCount("unhandledRejection") > 0);
    process.removeAllListeners("uncaughtException");
    process.removeAllListeners("unhandledRejection");
  });
});

// @verifies C006
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
describe("relative -T in watcher mode", () => {
  it("C003: exits 1 before reading the workspace when -S is absent", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "grill+1";
    delete state.cli.sessionId;
    const stderr = captureStream(process.stderr);
    try {
      await main();
    } finally {
      stderr.restore();
    }
    assert.deepStrictEqual(state.exitCalls, [1]);
    const text = stderr.chunks.join("");
    assert.ok(text.includes("-S"), text);
    assert.strictEqual(state.readInitialWorkspaceCalls, 0);
    assert.strictEqual(state.readWorkspaceCalls, 0);
  });
});

// @verifies C001
// @verifies C002
// @verifies C003
// @verifies C004
// [::TICKET::] PX-470 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-470 --for-spec --no-implementation-order`.
describe("watcher runMode", () => {
  it("C009: a relative plan with recurring is accepted when -S is present", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "grill+1";
    state.watcherRunMode = "recurring";
    const running = main();
    for (let attempt = 0; attempt < 20 && !state.schedulerStarted; attempt += 1) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    assert.equal(state.schedulerStarted, true);
    state.termination.resolve();
    await running;
    assert.deepStrictEqual(state.exitCalls, [0]);
    assert.equal(state.readInitialWorkspaceCalls, 1);
  });

  // @verifies C004
  // [::TICKET::] PX-472 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-472 --for-spec --no-implementation-order`.
  it("relays a missing Tickets.json failure for an implementation-group plan", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "make,plan,start,review,resolve,consolidate,find";
    state.watcherRunMode = "once";
    state.workspace = {
      root: "/ws",
      name: "ws",
      packages: [{
        id: "pkg-b",
        name: "pkg-b",
        path: "crates/pkg-b",
        directory: "/ws/crates/pkg-b",
        ticketsPath: "/ws/crates/pkg-b/Tickets.json",
      }],
    };
    state.missingTicketsError = new Error(
      "package pkg-b has no Tickets.json in /ws/crates/pkg-b; run /split-to-tickets for /ws/crates/pkg-b before make",
    );
    const stderr = captureStream(process.stderr);
    try {
      await main();
    } finally {
      stderr.restore();
    }
    assert.deepStrictEqual(state.exitCalls, [1]);
    assert.ok(stderr.chunks.join("").includes("/split-to-tickets"));
  });

  it("C003: once runs exactly one plan and exits 0", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "grill+1";
    state.watcherRunMode = "once";
    state.stageOutcome = "workspace-complete";
    await main();
    assert.deepStrictEqual(state.exitCalls, [0]);
    assert.strictEqual(state.stagePlans.length, 1);
    assert.strictEqual(state.schedulerStarted, false);
    const config = state.stageWatcherConfigs[0] as { runMode?: string } | undefined;
    assert.strictEqual(config?.runMode, "once");
  });

  it("C003: once retries implementation-stopped until the plan settles", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "grill+1";
    state.watcherRunMode = "once";
    state.stageOutcomeSequence = ["implementation-stopped", "workspace-complete"];
    state.onceRepairDelayMs = 0;
    await main();
    assert.deepStrictEqual(state.exitCalls, [0]);
    assert.strictEqual(state.stagePlans.length, 2);
    assert.strictEqual(state.schedulerStarted, false);
  });

  it("C003: once retries a thrown failure until the stage settles", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "grill+1";
    state.watcherRunMode = "once";
    state.stageErrorSequence = [new Error("boom"), null];
    state.stageOutcome = "workspace-complete";
    state.onceRepairDelayMs = 0;
    await main();
    assert.deepStrictEqual(state.exitCalls, [0]);
    assert.strictEqual(state.stagePlans.length, 2);
    assert.strictEqual(state.schedulerStarted, false);
  });

  // @verifies C004
  // @verifies C006
  it("stops a recurring watcher only for an invocation-contract StageEngineError", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "grill";
    const { StageEngineError: MockStageEngineError } = await import("./stage-engine.js");
    const invocation = new MockStageEngineError(
      "STAGE_NOT_ACCEPTED",
      "smooth certificate incomplete",
    );
    (invocation as { classification?: string }).classification = "INVOCATION_CONTRACT";
    state.stageError = invocation;

    const running = main();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.strictEqual(state.schedulerStarted, true);
    state.callback?.();
    await new Promise<void>((resolve) => setImmediate(resolve));
    await new Promise<void>((resolve) => setImmediate(resolve));
    await running;

    assert.strictEqual(state.schedulerStopped, true);
    assert.deepStrictEqual(state.exitCalls, [1]);
  });

// [::TICKET::] PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-493 --for-spec --no-implementation-order`.
  it("continues a recurring watcher after a REPAIRABLE StageEngineError", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "grill";
    const { StageEngineError: MockStageEngineError } = await import("./stage-engine.js");
    state.stageError = new MockStageEngineError(
      "STAGE_NOT_ACCEPTED",
      "smooth certificate incomplete",
    );

    const running = main();
    await new Promise<void>((resolve) => setImmediate(resolve));
    state.callback?.();
    await new Promise<void>((resolve) => setImmediate(resolve));
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.strictEqual(state.schedulerStopped, false, "a repairable failure must not stop the scheduler");
    assert.deepStrictEqual(state.exitCalls, []);

    state.stageError = null;
    state.stageOutcome = "workspace-complete";
    // PX-493: the failed tick deferred the next attempt by one interval; the
    // manual cron fire below simulates that interval having elapsed.
    const realNow = Date.now;
    Date.now = () => realNow() + 10 * 60_000;
    try {
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      await running;
    } finally {
      Date.now = realNow;
    }

    assert.strictEqual(state.schedulerStopped, true);
  });

  it("notifies only the first skipped tick while a tick runs, once per tick", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "grill";
    state.stageOutcome = "budget-exhausted";
    const flush = async (): Promise<void> => {
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
    };
    const countOccurrences = (text: string, needle: string): number =>
      text.split(needle).length - 1;
    const stdout = captureStream(process.stdout);
    const stderr = captureStream(process.stderr);
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.strictEqual(state.schedulerStarted, true);
      assert.ok(state.callback !== null);

      // The first tick stays pending in the window wait, so every later
      // cron fire is a skipped tick.
      state.waitGate = createDeferred();
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      state.callback?.();
      state.callback?.();

      const notice = "[watcher] previous tick still running; skipping this scheduled tick";
      assert.equal(countOccurrences(stdout.chunks.join(""), notice), 1);
      assert.equal(countOccurrences(stderr.chunks.join(""), notice), 0);
      assert.equal(
        countOccurrences(stdout.chunks.join("") + stderr.chunks.join(""), "前回の runLoop"),
        0,
      );

      state.waitGate.resolve();
      state.waitGate = null;
      await flush();

      // The next tick episode notifies again on its first skipped tick.
      state.waitGate = createDeferred();
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      state.callback?.();
      assert.equal(countOccurrences(stdout.chunks.join(""), notice), 2);

      state.waitGate.resolve();
      state.waitGate = null;
      await flush();
    } finally {
      state.waitGate?.resolve();
      state.waitGate = null;
      stdout.restore();
      stderr.restore();
      state.termination.resolve();
      await running;
    }

    assert.deepStrictEqual(state.exitCalls, [0]);
  });

  it("C003: a LoopStoppedError closes the session and prints the full context", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "make,plan,start,review,resolve,consolidate,find";
    state.watcherRunMode = "recurring";
    const { LoopStoppedError: MockLoopStoppedError } = await import("./runner.js");
    state.runError = new MockLoopStoppedError({
      workspace: "ws",
      packageName: "pkg-a",
      phaseId: 0,
      ticketKey: "P0-1",
      command: "/make-ticket",
      reason: "selection blocked",
      stage: "make",
      round: 1,
      code: "SELECTION_BLOCKED",
      remedy: "add make to -T",
    });

    const stderr = captureStream(process.stderr);
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      await running;
    } finally {
      stderr.restore();
    }

    assert.equal(state.sessionExitReason, "stopped");
    assert.deepStrictEqual(state.exitCalls, [1]);
    const text = stderr.chunks.join("");
    assert.match(text, /pkg-a/);
    assert.match(text, /P0-1/);
    assert.match(text, /selection blocked/);
    assert.match(text, /remedy: add make to -T/);
  });

// [::TICKET::] PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-493 --for-spec --no-implementation-order`.
  it("continues a recurring watcher after the run introduces .claude drift", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "grill";
    state.harnessDriftReadings = [
      { changed: false, paths: [] },
      { changed: true, paths: [".claude/scripts/x.js"] },
    ];

    const running = main();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.strictEqual(state.schedulerStarted, true);
    state.callback?.();
    await new Promise<void>((resolve) => setImmediate(resolve));
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.strictEqual(state.schedulerStopped, false, "drift is repairable and must not stop the scheduler");

    // PX-493: simulate the deferred interval elapsing before the manual refire.
    const realNow = Date.now;
    Date.now = () => realNow() + 10 * 60_000;
    try {
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      await running;
    } finally {
      Date.now = realNow;
    }

    assert.strictEqual(state.schedulerStopped, true);
  });

  it("C004: an absolute implementation-group plan with once runs once", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "make,plan,start,review,resolve,consolidate,find";
    state.watcherRunMode = "once";
    state.runResult = { processed: 1, allSelectedComplete: true, blocked: [] };
    const running = main();
    await new Promise<void>((resolve) => setImmediate(resolve));
    if (state.schedulerStarted) {
      state.termination.resolve();
      await running;
      assert.fail("once mode must not start the scheduler");
    }
    await running;
    assert.deepStrictEqual(state.exitCalls, [0]);
    assert.notStrictEqual(state.runOptions, null);
    assert.strictEqual(state.stagePlans.length, 0);
    assert.strictEqual(state.schedulerStarted, false);
  });

  it("C001: an invalid watcher config exits 1 before the workspace read", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.watcherError = new Error('Watcher config validation failed: runMode must be "recurring" or "once"');
    const stderr = captureStream(process.stderr);
    try {
      await main();
    } finally {
      stderr.restore();
    }
    assert.deepStrictEqual(state.exitCalls, [1]);
    assert.ok(stderr.chunks.join("").includes("runMode"));
    assert.strictEqual(state.readInitialWorkspaceCalls, 0);
  });

  it("rejects -P when the plan has no package-scoped stage before reading the workspace", async () => {
    mockExit();
    state.cli.tasks = "workspacify,educe";
    state.cli.packages = ["pkg-b"];
    state.cli.packageSelectionGiven = true;
    state.cli.packageSelectionRaw = ["pkg-b"];
    const stderr = captureStream(process.stderr);
    try {
      await main();
    } finally {
      stderr.restore();
    }

    assert.deepStrictEqual(state.exitCalls, [1]);
    assert.strictEqual(state.readInitialWorkspaceCalls, 0);
    assert.strictEqual(state.stagePlans.length, 0);
    assert.ok(stderr.chunks.join("").includes("no package-scoped stage"));
  });

  it("rejects -P with workspace-scoped stages unless the flag allows them", async () => {
    mockExit();
    state.cli.tasks = "workspacify,educe,explain";
    state.cli.packages = ["pkg-b"];
    state.cli.packageSelectionGiven = true;
    state.cli.packageSelectionRaw = ["pkg-b"];
    state.workspace = {
      root: "/ws",
      name: "ws",
      packages: [{
        id: "pkg-b",
        name: "pkg-b",
        path: "crates/pkg-b",
        directory: "/ws/crates/pkg-b",
        ticketsPath: "/ws/crates/pkg-b/Tickets.json",
      }],
    };
    const stderr = captureStream(process.stderr);
    try {
      await main();
    } finally {
      stderr.restore();
    }

    assert.deepStrictEqual(state.exitCalls, [1]);
    assert.strictEqual(state.stagePlans.length, 0);
    assert.ok(stderr.chunks.join("").includes("workspace-scoped stages"));
  });

  it("allows workspace-scoped stages with -P when the flag is explicit", async () => {
    mockExit();
    state.cli.tasks = "workspacify,educe,explain";
    state.cli.packages = ["pkg-b"];
    state.cli.packageSelectionGiven = true;
    state.cli.packageSelectionRaw = ["pkg-b"];
    state.cli.allowWorkspaceScope = true;
    state.workspace = {
      root: "/ws",
      name: "ws",
      packages: [{
        id: "pkg-b",
        name: "pkg-b",
        path: "crates/pkg-b",
        directory: "/ws/crates/pkg-b",
        ticketsPath: "/ws/crates/pkg-b/Tickets.json",
      }],
    };
    const stderr = captureStream(process.stderr);
    try {
      await main();
    } finally {
      stderr.restore();
    }

    assert.deepStrictEqual(state.exitCalls, []);
    assert.strictEqual(state.stageScope?.allow, true);
    assert.deepStrictEqual(
      (state.stageScope?.request as { names?: string[] } | undefined)?.names,
      ["pkg-b"],
    );
    assert.deepStrictEqual(
      (state.stageScope?.resolved as { names?: string[] } | undefined)?.names,
      ["pkg-b"],
    );
    assert.ok(
      stderr.chunks.join("").includes("not limited by -P"),
      "the override warns that workspace stages stay workspace-wide",
    );
  });

  it("passes the resolved selection to the stage engine", async () => {
    mockExit();
    state.cli.tasks = "graphify+1,boundify+1,split+1";
    state.cli.packages = ["pkg-b"];
    state.cli.packageSelectionGiven = true;
    state.cli.packageSelectionRaw = ["pkg-b"];
    state.workspace = {
      root: "/ws",
      name: "ws",
      packages: ["pkg-a", "pkg-b"].map((name) => ({
        id: name,
        name,
        path: `crates/${name}`,
        directory: `/ws/crates/${name}`,
        ticketsPath: `/ws/crates/${name}/Tickets.json`,
      })),
    };
    await main();

    assert.deepStrictEqual(state.exitCalls, []);
    assert.deepStrictEqual(
      (state.stageScope?.request as { names?: string[] } | undefined)?.names,
      ["pkg-b"],
    );
    assert.deepStrictEqual(
      (state.stageScope?.resolved as { names?: string[] } | undefined)?.names,
      ["pkg-b"],
    );
    assert.strictEqual(state.stageScope?.allow, false);
  });

  it("rejects an unknown package before any stage command", async () => {
    mockExit();
    state.cli.tasks = "graphify+1";
    state.cli.packages = ["missing"];
    state.cli.packageSelectionGiven = true;
    state.cli.packageSelectionRaw = ["missing"];
    state.workspace = {
      root: "/ws",
      name: "ws",
      packages: ["pkg-a"].map((name) => ({
        id: name,
        name,
        path: `crates/${name}`,
        directory: `/ws/crates/${name}`,
        ticketsPath: `/ws/crates/${name}/Tickets.json`,
      })),
    };
    const stderr = captureStream(process.stderr);
    try {
      await main();
    } finally {
      stderr.restore();
    }

    assert.deepStrictEqual(state.exitCalls, [1]);
    assert.strictEqual(state.stagePlans.length, 0);
    assert.ok(stderr.chunks.join("").includes("package selection failed"));
  });

  it("passes resolved full names to the implementation loop", async () => {
    mockExit();
    state.cli.packages = ["b"];
    state.cli.packageSelectionGiven = true;
    state.cli.packageSelectionRaw = ["b"];
    state.workspace = {
      root: "/ws",
      name: "ws",
      packages: ["pkg-a", "pkg-b"].map((name) => ({
        id: name,
        name,
        path: `crates/${name}`,
        directory: `/ws/crates/${name}`,
        ticketsPath: `/ws/crates/${name}/Tickets.json`,
      })),
    };
    await main();

    assert.deepStrictEqual(state.exitCalls, []);
    assert.deepStrictEqual(state.runOptions?.packages, ["pkg-b"]);
  });

  it("uses the watcher config selection when the CLI omits -P", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.watcherRunMode = "once";
    state.watcherPackages = ["pkg-b"];
    state.cli.tasks = "graphify+1,boundify+1,split+1";
    state.workspace = {
      root: "/ws",
      name: "ws",
      packages: ["pkg-a", "pkg-b"].map((name) => ({
        id: name,
        name,
        path: `crates/${name}`,
        directory: `/ws/crates/${name}`,
        ticketsPath: `/ws/crates/${name}/Tickets.json`,
      })),
    };
    await main();

    assert.deepStrictEqual(state.exitCalls, [0]);
    assert.deepStrictEqual(
      (state.stageScope?.request as { names?: string[] } | undefined)?.names,
      ["pkg-b"],
    );
    assert.deepStrictEqual(
      (state.stageScope?.resolved as { names?: string[] } | undefined)?.names,
      ["pkg-b"],
    );
  });

  it("uses the CLI selection for a watcher stage plan", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.watcherRunMode = "once";
    state.cli.tasks = "graphify+1,boundify+1,split+1";
    state.cli.packages = ["pkg-b"];
    state.cli.packageSelectionGiven = true;
    state.cli.packageSelectionRaw = ["pkg-b"];
    state.workspace = {
      root: "/ws",
      name: "ws",
      packages: ["pkg-a", "pkg-b"].map((name) => ({
        id: name,
        name,
        path: `crates/${name}`,
        directory: `/ws/crates/${name}`,
        ticketsPath: `/ws/crates/${name}/Tickets.json`,
      })),
    };
    await main();

    assert.deepStrictEqual(state.exitCalls, [0]);
    assert.deepStrictEqual(
      (state.stageScope?.request as { names?: string[] } | undefined)?.names,
      ["pkg-b"],
    );
    assert.deepStrictEqual(
      (state.stageScope?.resolved as { names?: string[] } | undefined)?.names,
      ["pkg-b"],
    );
  });
});

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
describe("watcher session", () => {
  it("C003: a completed session exits 1 before any stage command", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "grill+1";
    state.watcherRunMode = "once";
    state.sessionOpenError = new MockSessionLedgerError(
      "SESSION_COMPLETE",
      "session s-test is complete; use a new -S value",
    );
    const stderr = captureStream(process.stderr);
    try {
      await main();
    } finally {
      stderr.restore();
    }
    assert.deepStrictEqual(state.exitCalls, [1]);
    assert.equal(state.stagePlans.length, 0);
    assert.ok(stderr.chunks.join("").includes("SESSION_COMPLETE"));
  });
// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.

  it("C004: passes the persisted cursor and commits completed rounds", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "explain+1";
    state.watcherRunMode = "once";
    state.stageOutcome = "workspace-complete";
    state.sessionInitialProgress = new Map([
      ["explain", { targets: ["pkg-a"], attempt: 1, targetIndex: 0 }],
    ]);
    await main();
    assert.equal(state.stageInitialProgress, state.sessionInitialProgress);
    assert.ok(state.stageActionCommit !== null);
    await state.stageActionCommit!({
      relativeProgress: new Map(),
      completedRounds: [
        { stage: "explain", round: 1, totalRounds: 1, targets: ["pkg-a"], ran: 1, skipped: 0 },
      ],
      lastAction: { stage: "explain", packageId: "pkg-a", round: 1 },
      workspace: state.workspace,
      pipelineState: {
        phase: "upstream",
        shipIndex: 0,
        shipRound: 1,
        evolveIndex: 0,
        baseline: new Map(),
        remainingBudget: 10,
        implementationRan: false,
        implementationSettled: false,
        shipSeals: new Map(),
        relativeProgress: new Map(),
      },
    });
    assert.equal(state.sessionCommits.length, 1);
    assert.equal(state.sessionStatus, "complete");
  });

  it("C009: once + -S marks the session complete on a settled run", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "make,plan,start,review,resolve,consolidate,find";
    state.watcherRunMode = "once";
    state.stageOutcome = "workspace-complete";
    state.runResult = { processed: 1, allSelectedComplete: true, blocked: [] };
    await main();
    assert.deepStrictEqual(state.exitCalls, [0]);
    assert.equal(state.sessionStatus, "complete");
  });

  it("a fresh relative plan starts from upstream instead of legacy adoption", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks =
      "make,plan,start,review,resolve,consolidate+1,find+1,crystalize+1,drill+1";
    state.watcherRunMode = "once";
    state.stageOutcome = "workspace-complete";
    await main();
    assert.equal(state.stagePlans.length, 1);
    assert.equal(
      state.stageInitialPipeline,
      null,
      "an explicit relative selection must start at upstream so forced stages are not skipped",
    );
  });

  it("a fresh standalone relative shipping slice starts from upstream", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "crystalize+1,drill+1";
    state.watcherRunMode = "once";
    state.stageOutcome = "workspace-complete";
    await main();
    assert.equal(state.stagePlans.length, 1);
    assert.equal(state.stageInitialPipeline, null);
  });

  it("a fresh absolute shipping plan keeps legacy adoption", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "crystalize,drill";
    state.watcherRunMode = "once";
    state.stageOutcome = "workspace-complete";
    await main();
    assert.equal(state.stagePlans.length, 1);
    assert.notEqual(state.stageInitialPipeline, null);
    assert.equal(
      (state.stageInitialPipeline as { phase?: string }).phase,
      "ship",
    );
  });

  it("legacy adoption does not evolve when a package still has a pending ticket", async () => {
// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
    mockExit();
    const previousWorkspace = state.workspace;
    const root = mkdtempSync(join(tmpdir(), "px536-conver-adopt-"));
    try {
      const packageDirectory = join(root, "pkg-a");
      mkdirSync(packageDirectory, { recursive: true });
      writeFileSync(join(packageDirectory, "README.md"), "# Doc\n", "utf8");
      writeFileSync(
        join(packageDirectory, "CRYSTALIZE-Status.json"),
        JSON.stringify({ steps: { "3": "done" }, completed_at: "2026-12-14T10:00:00Z" }),
        "utf8",
      );
      writeFileSync(
        join(packageDirectory, "Tickets.json"),
        JSON.stringify({ phases: [{ id: 0, tickets: [{ id: 1, status: "todo" }] }] }),
        "utf8",
      );
      const later = new Date("2026-12-14T11:00:00Z");
      utimesSync(join(packageDirectory, "Tickets.json"), later, later);
      state.workspace = {
        root,
        name: "ws",
        packages: [{
          id: "pkg-a",
          name: "pkg-a",
          path: "pkg-a",
          directory: packageDirectory,
          ticketsPath: join(packageDirectory, "Tickets.json"),
        }],
      };
      state.cli.watcherConfig = "/tmp/watcher.json";
      state.cli.tasks = "crystalize,drill";
      state.watcherRunMode = "once";
      state.stageOutcome = "workspace-complete";
      await main();
      assert.equal(state.stagePlans.length, 1);
      assert.notEqual(state.stageInitialPipeline, null);
      assert.equal(
        (state.stageInitialPipeline as { phase?: string }).phase,
        "ship",
      );
    } finally {
      state.workspace = previousWorkspace;
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("a resumed relative plan keeps its persisted pipeline cursor", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks =
      "make,plan,start,review,resolve,consolidate+1,find+1,crystalize+1,drill+1";
    state.watcherRunMode = "once";
    state.stageOutcome = "workspace-complete";
    state.sessionResumed = true;
    state.sessionPipeline = {
      phase: "evolve",
      shipIndex: 0,
      shipRound: 1,
      evolveIndex: 2,
      baseline: {},
      remainingBudget: 10,
      implementationRan: false,
      implementationSettled: false,
      shipSeals: {},
    };
    await main();
    assert.equal(state.stagePlans.length, 1);
    assert.deepEqual(state.stageInitialPipeline, state.sessionPipeline);
  });

  // @verifies C005
  it("C005 classifies an unknown readable failure code as bounded AI repair instead of stopping immediately", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "smooth";
    state.stageOutcome = "repair-required";
    state.stageBlockedRecords = [{
      stage: "smooth",
      packageId: null,
      round: 1,
      code: "UNKNOWN_DIAGNOSTIC",
      evidence: "unknown failure",
    }];
    const stdout = captureStream(process.stdout);
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.strictEqual(state.schedulerStopped, false);
      assert.deepStrictEqual(state.exitCalls, []);
    } finally {
      state.termination.resolve();
      stdout.restore();
      await running;
    }
    assert.ok(stdout.chunks.join("").includes(
      "[repair] code=UNKNOWN_DIAGNOSTIC classification=ai repair=- attempt=1 result=no-op",
    ));
  });

  // @verifies C005
  it("C005 carries the full diagnostic through StopDetail into the next repair directive", async () => {
    mockExit();
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "smooth";
    state.stageOutcome = "repair-required";
    state.stageBlockedRecords = [{
      stage: "smooth",
      packageId: null,
      round: 1,
      code: "ESCALATION_EXHAUSTED",
      evidence: "smooth failed",
      diagnostic: {
        code: "ESCALATION_EXHAUSTED",
        problem: "smooth failed",
        cause: "missing status",
        why: "acceptance needs status",
        remedy: "repair status",
        recheck: "status done",
        evidence: "",
      },
    }];
    const running = main();
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      state.callback?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      const realNow = Date.now;
      Date.now = () => realNow() + 10 * 60_000;
      state.stageOutcome = "workspace-complete";
      state.stageBlockedRecords = [];
      try {
        state.callback?.();
        await new Promise<void>((resolve) => setImmediate(resolve));
        await new Promise<void>((resolve) => setImmediate(resolve));
      } finally {
        Date.now = realNow;
      }
    } finally {
      state.termination.resolve();
      await running;
    }
    const directive = state.stageRepairDirectives[1];
    assert.ok(directive?.includes("Problem: smooth failed"));
    assert.ok(directive?.includes("Cause: missing status"));
    assert.ok(directive?.includes("Why: acceptance needs status"));
    assert.ok(directive?.includes("Remedy: repair status"));
    assert.ok(directive?.includes("Recheck: status done"));
  });

  // @verifies C007
  it("C007 retries a PipelineSnapshotError in once mode until repair succeeds", async () => {
    mockExit();
    const { PipelineSnapshotError } = await import("./pipeline-snapshot.js");
    state.cli.watcherConfig = "/tmp/watcher.json";
    state.cli.tasks = "smooth";
    state.watcherRunMode = "once";
    state.watcherRepairMaxRetries = 0;
    state.stageErrorSequence = [
      new PipelineSnapshotError(
        "TICKETS_UNREADABLE",
        "corrupt Tickets.json",
        "/ws/crates/a/Tickets.json",
      ),
      null,
    ];
    state.stageOutcome = "workspace-complete";
    state.onceRepairDelayMs = 0;
    const stdout = captureStream(process.stdout);
    try {
      await main();
    } finally {
      stdout.restore();
    }
    assert.deepStrictEqual(state.exitCalls, [0]);
    assert.strictEqual(state.stagePlans.length, 2);
    assert.ok(stdout.chunks.join("").includes("TICKETS_UNREADABLE"));
  });

});
