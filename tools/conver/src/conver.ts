// conver.ts — process entry: the 5-layer workspace gate, watcher and loop.
import {
  parseCliOptions,
  validateListModeInvocation,
  validateSessionFlag,
  SessionCliError,
  DEEPSEEK_BASE_URL,
} from "./cli.js";
import { loadListPlan, ListPlanError } from "./list-plan.js";
import type { ListPlan } from "./list-plan.js";
import { runListMode } from "./list-mode.js";
import { validateListPlanDirectories } from "./command-execution.js";
import { DirectoryScopeError } from "./directory-scope.js";
import type { CliOptions } from "./cli.js";
import {
  allPackagesAreEndpoint,
  assertSelectedPackagesHaveTickets,
  isRecoverableError,
  retryPolicy,
  repairCorruptWorkspaceTickets,
  retryWithBackoff,
  runForcedBoundaryCommand,
  runWorkspaceLoop,
} from "./runner.js";
import type {
  SelectionBlockInfo,
  WorkspaceLoopOptions,
  WorkspaceLoopResult,
} from "./runner.js";
import { runCommand, withSession } from "./session.js";
import { runGuardedStageCommand } from "./stage-guard.js";
import {
  CANONICAL_STAGE_DEFINITIONS,
  isImplementationGroupPlan,
  listRelativeStageNames,
  parseStagePlan,
  stageHookEnabled,
  StagePlanError,
} from "./stage-plan.js";
import type { StageName, StagePlan } from "./stage-plan.js";
import { StageEngineError, classifyFailure, runStagePlan } from "./stage-engine.js";
import { adoptLegacyPipelineState, implementationOwed, serializePipelineState } from "./pipeline-action.js";
import { PipelineSnapshotError, readPipelineSnapshot } from "./pipeline-snapshot.js";
import { buildDiagnostic, formatDiagnostic, LoopRepairError } from "./error.js";
import { detectHarnessDrift } from "./harness-drift.js";
import { failureInputOf, resolveFailurePolicy } from "./failure-policy.js";
import type {
  ActionCommitRecord,
  PipelineStepRecord,
  RelativeProgressRecord,
  StageRoundCompletion,
} from "./stage-engine.js";
import type {
  StageBlockedRecord,
  StageCommandActivity,
  StageEngineDeps,
  StageRunRecord,
} from "./stage-engine.js";
import {
  applyActionCommit,
  canonicalizeSessionId,
  computeBatchKey,
  createSessionRecord,
  markSessionComplete,
  markSessionExit,
  openSession,
  toRelativeProgress,
  writeSession,
  SessionLedgerError,
  nodeSessionLedgerIo,
} from "./session-ledger.js";
import type { PersistedRepairState, ScopeEvent, SessionRecord } from "./session-ledger.js";
import { StageEscalationTracker } from "./command-completion.js";
import {
  classifyFailureForRepair,
  computeRepairFingerprint,
  computeRepairStateDigest,
  formatRepairAuditLine,
} from "./repair-policy.js";
import {
  acquireSessionLock,
  acquireWorkspaceLock,
  releaseLock,
  retryLockOperation,
  touchLock,
  DEFAULT_LOCK_STALE_MS,
  LockError,
} from "./locks.js";
import type { LockHandle, LockOptions } from "./locks.js";
import { processSessionEvents, SessionFatalError } from "./stage-notifier.js";
import { startMetaProxy } from "./meta-proxy.js";
import type { StartedMetaProxy } from "./meta-proxy.js";
import type { SessionEventDeps } from "./stage-notifier.js";
import {
  collectCheckpointRepoRoots,
  runCheckpointPush,
  CheckpointPushError,
} from "./checkpoint-push.js";
import {
  formatStopContext,
  sendSlackCheckpointFailure,
  sendSlackStageRoundComplete,
  sendSlackWatcherDegraded,
  sendSlackWatcherRecovered,
} from "./notifier.js";
import type { StopContext, StopDetail } from "./notifier.js";
import {
  computeOnceRepairDelayMs,
  createWatcherBackoffState,
  DEFAULT_WATCHER_RUN_MODE,
  evaluateIdleWatchdog,
  loadWatcherConfig,
  registerTickFailure,
  registerTickSuccess,
  resolveWatcherResilienceConfig,
} from "./watcher.js";
import type { WatcherBackoffState, WatcherConfig } from "./watcher.js";
import { isWithinTimeWindow, waitForWindow } from "./step-timer.js";
import type { PipelineCompletionReason } from "./pipeline-action.js";
import { CronScheduler } from "./cron-scheduler.js";
import { createTerminationHandle } from "./termination.js";
import {
  readInitialWorkspaceForPlan,
  readWorkspace,
  readWorkspaceForStagePlan,
  resolveStageWorkspaceRoot,
  resolveWorkspaceRoot,
  validateImplementationOrder,
  WorkspaceGateError,
} from "./workspace.js";
import type { WorkspaceModel } from "./workspace.js";
import {
  resolvePackageSelection,
  resolveRequestedPackages,
  PackageSelectionError,
} from "./package-selection.js";
import {
  PackageScopeError,
  parsePackageScopeRequest,
  resolvePackageScope,
  selectedPackageNames,
  validatePackageScopeRequest,
  workspaceScopedStageNames,
} from "./package-scope.js";
import type { PackageScope, PackageScopeRequest } from "./package-scope.js";
import { LoopStoppedError } from "./runner.js";
import { pendingTicketsOf, readTicketsJsonWithRetry } from "./tickets.js";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { DisplayRenderer } from "./display/renderer.js";
import { DisplayLifecycle } from "./display/lifecycle.js";
import { toDisplayEvent } from "./display/events.js";
import { ProgressDashboard } from "./progress/dashboard.js";
import { readProgressSnapshot } from "./progress/model.js";
import { createProgressWorkspaceReader } from "./progress/workspace-source.js";
import { setAgentStderrSink } from "./session.js";
import { checkRuntimeDependencies } from "./runtime-dependencies.js";
import type { DisplayHooks } from "./runner.js";
import {
  PICKUP_COMMAND,
  runPickupAtBoundary,
} from "./pickup-at-boundary.js";

/** Fallback width for a TTY whose column count the platform does not report. */
const DEFAULT_TERMINAL_WIDTH = 120;
const DEFAULT_TERMINAL_ROWS = 24;

/**
 * Format the -P selection for the startup banner. An omitted selection runs
 * every package, so it says "(all)" rather than echoing an empty list.
 */
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
function formatTargetPackages(requested: readonly string[]): string {
  const unique = [...new Set(requested)];
  return unique.length === 0 ? "(all)" : unique.join(", ");
}

/**
 * Combine the CLI and watcher-config selections.
 *
 * The CLI wins when it supplied -P at all; otherwise config.packages is the
 * request. The two are parsed by the same function so an empty token cannot
 * become "every package" on one path but not the other.
 */
function effectivePackageScopeRequest(
  cli: CliOptions,
  watcherConfig?: WatcherConfig,
): PackageScopeRequest {
  const cliGiven = cli.packageSelectionGiven === true || cli.packages.length > 0;
  if (cliGiven) {
    const raw = cli.packageSelectionRaw ?? cli.packages;
    return parsePackageScopeRequest(raw, true);
  }
  if (watcherConfig?.packages !== undefined) {
    return parsePackageScopeRequest(watcherConfig.packages, true);
  }
  return { given: false, raw: [], names: [] };
}

/** Report the resolved selection before any package-scoped command runs. */
function reportResolvedScope(scope: PackageScope, total: number): void {
  if (scope.kind !== "selected") return;
  process.stdout.write(
    `[scope] resolved=${scope.names.join(", ")} (${scope.names.length}/${total})\n`,
  );
}

/** Warn that workspace-scoped stages are not covered by -P. */
function reportWorkspaceScopeWarning(plan: StagePlan, request: PackageScopeRequest): void {
  if (!request.given) return;
  const stages = workspaceScopedStageNames(plan);
  if (stages.length === 0) return;
  process.stderr.write(
    `[scope] warning: workspace-scoped stages run once and are not limited by -P: ${stages.join(", ")}\n`,
  );
}

/** Report a scope failure and exit before any command is sent. */
function failPackageScope(error: PackageScopeError | PackageSelectionError): void {
  process.stderr.write(
    `conver.js — package selection failed: ${error.message}` +
      (error instanceof PackageSelectionError && error.candidates.length > 0
        ? ` (candidates: ${error.candidates.join(", ")})\n`
        : "\n"),
  );
  process.exit(1);
}

/** Log a fatal error without a raw trace. */
export function reportFatalError(prefix: string, err: unknown): void {
  console.error(`${prefix}:`, err instanceof Error ? err.message : String(err));
}

/** Install process-level crash handlers that log and continue. */
export function installCrashHandlers(): void {
  process.on("uncaughtException", (err) => {
    reportFatalError("致命的エラー (uncaughtException)", err);
  });
  process.on("unhandledRejection", (reason) => {
    reportFatalError("致命的エラー (unhandledRejection)", reason);
  });
}

// [::TICKET::] PX-403, PX-404, PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-518)' --for-spec --no-implementation-order`.
function hasPendingTickets(ticketsPath: string): boolean {
  return pendingTicketsOf(readTicketsJsonWithRetry(ticketsPath)).length > 0;
}

/** Convert CLI options plus the validated model into loop options. */
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function buildLoopOptions(
  cli: CliOptions,
  model: WorkspaceModel,
  display?: DisplayHooks,
  watcherConfig?: WatcherConfig,
): WorkspaceLoopOptions {
  const { watcherConfig: _ignored, ...loop } = cli;
  return {
    ...loop,
    workspace: model,
    ...(display === undefined ? {} : { display }),
    ...(watcherConfig === undefined ? {} : { watcherConfig }),
  };
}

/**
 * Record scope decisions in the durable session record, or in a JSONL audit
 * file when the run has no session. The sink must never fail a command.
 */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function attachScopeEventSink(
  options: WorkspaceLoopOptions,
  root: string,
  sessionRuntime?: SessionRuntime,
): void {
  if (sessionRuntime !== undefined) {
    options.scopeEventSink = (event: ScopeEvent) => {
      const record = sessionRuntime.record;
      sessionRuntime.persist({
        ...record,
        scopeEvents: [...(record.scopeEvents ?? []), event],
        updatedAt: new Date().toISOString(),
      });
    };
    return;
  }
  options.scopeEventSink = (event: ScopeEvent) => {
    const directory = path.join(root, ".conver", "advisories");
    try {
      mkdirSync(directory, { recursive: true });
      appendFileSync(
        path.join(directory, "scope-events.jsonl"),
        JSON.stringify(event) + "\n",
        "utf8",
      );
    } catch (error) {
      process.stderr.write(
        `[scope] cannot record event: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
  };
}

// [::TICKET::] PX-403, PX-404, PX-475, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-475|PX-509)' --for-spec --no-implementation-order`.
async function runNormalMode(
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-475 --for-spec --no-implementation-order`.
  cli: CliOptions,
  model: WorkspaceModel,
  display?: DisplayHooks,
  scope?: PackageScope,
  sessionRuntime?: SessionRuntime,
): Promise<void> {
  const options = buildLoopOptions(cli, model, display);
  attachScopeEventSink(options, model.root, sessionRuntime);
  if (scope !== undefined && scope.kind === "selected") {
    options.packages = [...scope.names];
  }
  let repairRetries = 0;
  for (;;) {
    try {
      const driftBefore = detectHarnessDrift({ root: model.root });
      await runWorkspaceLoop(options);
      const driftAfter = detectHarnessDrift({ root: model.root });
      const introducedPaths = driftAfter.paths.filter(
        (driftPath) => !driftBefore.paths.includes(driftPath),
      );
      if (introducedPaths.length > 0) {
        throw new StageEngineError(
          "HARNESS_DRIFT",
          `workspace .claude changed during the run: ${introducedPaths.join(", ")}`,
        );
      }
      return;
    } catch (error) {
      const detail = stopDetailFromThrown(error);
      const classification = classifyFailureForRepair({
        code: detail.code,
        message: detail.reason,
        stage: detail.stage,
        packageId: detail.packageId,
      });
      if (classification.kind === "stop") throw error;
      repairRetries += 1;
      process.stdout.write(`${formatRepairAuditLine({
        code: detail.code,
        classification: classification.kind,
        repairId: classification.repairId,
        attempt: repairRetries,
        result: "no-op",
      })}\n`);
      if (detail.diagnostic !== undefined) {
        process.stdout.write(`${formatDiagnostic(detail.diagnostic)}\n`);
      }
      const delayMs = computeOnceRepairDelayMs(repairRetries, Math.random());
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

/** The canonical index of make; every stage before it is an upstream stage. */
const MAKE_STAGE_INDEX = CANONICAL_STAGE_DEFINITIONS.findIndex(
  (definition) => definition.name === "make",
);

/** True when the plan selects a stage that runs before the implementation group. */
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
function hasUpstreamStage(plan: StagePlan): boolean {
  return plan.selections.some(
    (selection) =>
      CANONICAL_STAGE_DEFINITIONS.findIndex(
        (definition) => definition.name === selection.name,
      ) < MAKE_STAGE_INDEX,
  );
}

/**
 * Run a non-default -T plan.
 *
 * The implementation group is delegated to the existing loop through the stage
 * engine, so the make..find path itself is unchanged. The model is re-read after
 * workspacify and split because those stages create the inputs the next stage
 * reads.
 */
// [::TICKET::] PX-474, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-474|PX-527)' --for-spec --no-implementation-order`.
interface StageModeInput {
  readonly cli: CliOptions;
  readonly plan: StagePlan;
  readonly root: string;
  readonly initialModel: WorkspaceModel;
  readonly display?: DisplayHooks;
  readonly watcherConfig?: WatcherConfig;
  readonly packageScopeRequest: PackageScopeRequest;
  readonly resolvedPackageScope?: PackageScope;
  readonly onPackageScopeResolved?: (scope: PackageScope) => void;
  readonly sessionRuntime?: SessionRuntime;
  readonly initialRepairDirective?: string;
}

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
function hasShippingSelection(plan: StagePlan): boolean {
  return plan.selections.some((selection) => selection.name === "crystalize" || selection.name === "drill");
}

// [::TICKET::] PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-519 --for-spec --no-implementation-order`.
function hasRelativeSelection(plan: StagePlan): boolean {
  return listRelativeStageNames(plan).length > 0;
}

// [::TICKET::] PX-515, PX-519, PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-515|PX-519|PX-536)' --for-spec --no-implementation-order`.
function resolveInitialPipelineState(
  sessionRuntime: SessionRuntime | undefined,
  initialModel: WorkspaceModel,
  plan: StagePlan,
  cli: CliOptions,
) {
  if (sessionRuntime === undefined) return undefined;
  if (sessionRuntime.record.pipeline !== undefined) {
    process.stdout.write(
      `[pipeline-state] resume phase=${sessionRuntime.record.pipeline.phase} shipIndex=${sessionRuntime.record.pipeline.shipIndex} evolveIndex=${sessionRuntime.record.pipeline.evolveIndex}\n`,
    );
    return sessionRuntime.record.pipeline;
  }
  if (!hasShippingSelection(plan)) return undefined;
  // A relative selection requests those stages from the current workspace state.
  // Legacy freshness adoption would replace that starting phase and silently skip
  // the forced rounds before shipping.
  if (hasRelativeSelection(plan)) return undefined;
  const snapshot = readPipelineSnapshot({ root: initialModel.root, plan, workspace: initialModel });
  // Adoption requires both axes: endpoint READY and fresh crystal COMPLETE per package.
  // Pending tickets or stale README artifacts keep the run on the work path.
  const adopted = adoptLegacyPipelineState({ snapshot, budget: cli.maxCount });
  const pendingImplementation = snapshot.packages.filter(implementationOwed).length;
  process.stdout.write(
    `[pipeline-state] legacy-adoption phase=${adopted.phase} seals=${adopted.shipSeals.size} pending=${pendingImplementation}\n`,
  );
  return serializePipelineState(adopted);
}

// [::TICKET::] PX-454, PX-455, PX-456, PX-466, PX-469, PX-474, PX-475, P28-1, PX-478, PX-484, PX-493, PX-512, PX-515, PX-519, PX-524, PX-526, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-454|PX-455|PX-456|PX-466|PX-469|PX-474|PX-475|P28-1|PX-478|PX-484|PX-493|PX-512|PX-515|PX-519|PX-524|PX-526|PX-527)' --for-spec --no-implementation-order`.
/** Read the fresh workspace model a single watcher tick must derive from. */
function refreshWatcherWorkspace(root: string, plan: StagePlan): WorkspaceModel {
  return readInitialWorkspaceForPlan(root, plan);
}

// [::TICKET::] PX-526, PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-526|PX-527|PX-528)' --for-spec --no-implementation-order`.
async function runStageMode(input: StageModeInput): Promise<StageModeOutcome> {
  const {
    cli,
    plan,
    root,
    initialModel,
    display,
    watcherConfig,
    packageScopeRequest,
    resolvedPackageScope,
    onPackageScopeResolved,
    sessionRuntime,
  } = input;
  let blocked: readonly SelectionBlockInfo[] = [];
  let stageBlocked: readonly StageBlockedRecord[] = [];
  let lastPipelineStep: PipelineStepRecord | null = null;
  const sessionConfig = { apiKey: cli.apiKey, model: cli.model, baseUrl: cli.baseUrl };
  const runOptions = {
    timeoutMs: cli.timeoutMs,
    idleTimeoutMs: cli.idleTimeoutMs,
    verbose: cli.verbose,
    model: cli.model,
    ...(display === undefined
      ? {}
      : { onUpdate: display.onUpdate, onFlush: display.onFlush }),
    ...(watcherConfig === undefined ? {} : { watcherConfig }),
  };
  const runSessionCommand = async (
    cwd: string,
    command: string,
    promptOverride?: string,
    packageReference?: string,
    isResume = false,
    repairDirective?: string,
    escalationLevel = 0,
  ): Promise<string> =>
    runGuardedStageCommand({
      cwd,
      command,
      ...(promptOverride === undefined ? {} : { promptOverride }),
      ...(repairDirective === undefined ? {} : { repairDirective }),
      nowMs: Date.now,
      execute: async (effectiveOverride) => {
        let responseText = "";
        let attempt = 0;
        await retryWithBackoff(
          async () => {
            // Gate before the session exists: a long off-window wait must not
            // hold an idle ACP child. The command-level gate in runCommand
            // stays as the backstop for a window that closes between this
            // check and the prompt.
            // [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
            await waitForWindow(watcherConfig);
            attempt += 1;
            return withSession(cwd, sessionConfig, async (session) => {
              responseText = await runCommand(session, command, {
                ...runOptions,
                ...(effectiveOverride === "" ? {} : { promptOverride: effectiveOverride }),
                packageReference,
                escalationLevel,
                isResume: isResume || attempt > 1 || escalationLevel > 0,
              });
            }, { command });
          },
          {
            maxAttempts: retryPolicy.maxAttempts,
            baseDelayMs: retryPolicy.baseDelayMs,
            maxDelayMs: retryPolicy.maxDelayMs,
            jitterMs: retryPolicy.jitterMs,
            isRetryable: isRecoverableError,
          },
        );
        return responseText;
      },
    });
  const deps: StageEngineDeps = {
    runStageCommand: (input) =>
      runSessionCommand(
        input.cwd,
        input.command,
        input.promptOverride,
        input.packageReference,
        input.isResume,
        input.repairDirective,
        input.escalationLevel ?? 0,
      ),
    runImplementationLoop: (options) => runWorkspaceLoop(options),
    runBoundaryStage: ({ pkg, stage, round, options }) =>
      runForcedBoundaryCommand(pkg, options, stage, round),
    beforeImplementation: ({ root }) =>
      runPickupAtBoundary({
        root,
        execute: async (cwd) => {
          await runSessionCommand(cwd, PICKUP_COMMAND);
        },
      }),
    readWorkspace: (planToRead, orderStartStage) => {
      // The implementation group is entered with the published order, so the
      // same sidecar gate the default path runs applies here too.
      if (orderStartStage === "make") validateImplementationOrder(root);
      return readWorkspaceForStagePlan(root, planToRead, undefined, orderStartStage);
    },
    escalationTracker: new StageEscalationTracker(),
  };
  const stageHooks = {
    onStageStart: (record: StageRunRecord) => {
      const target = record.packageId === null ? record.cwd : `${record.cwd} package=${record.packageId}`;
      process.stdout.write(`[stage] ${record.stage} round=${record.round} ${target}\n`);
    },
    // Stage commands never pass through the runner's displayed-command helper,
    // so they reach the NOW row through the same display hooks from here.
    onCommandStart: (activity: StageCommandActivity) => {
      display?.onCommandStart?.(activity.packageName, activity.command, null);
    },
    onCommandEnd: () => display?.onCommandEnd?.(),
    onPackageScopeResolved: (scope: PackageScope) => {
      if (scope.kind === "selected") {
        process.stdout.write(`[scope] resolved=${selectedPackageNames(scope).join(", ")}\n`);
      }
      display?.onPackageScopeResolved?.(selectedPackageNames(scope));
      onPackageScopeResolved?.(scope);
    },
    onPipelineStep: (record: PipelineStepRecord) => {
      lastPipelineStep = record;
      if (record.relative !== undefined) {
        process.stdout.write(
          `[plan] relative stage=${record.stage ?? "-"} targets=${record.relative.targets} attempts=${record.relative.attempts} total=${record.relative.targets * record.relative.attempts}\n`,
        );
      }
      const detail = record.decision === "complete"
        ? `reason=${record.reason ?? "-"} runs=${record.runs} skips=${record.skips} cycles=${record.cycles}`
        : `command=${record.command ?? "-"} round=${record.round ?? "-"}`;
      process.stdout.write(
        `[pipeline] phase=${record.phase} stage=${record.stage ?? "-"} package=${record.packageId ?? "-"} decision=${record.decision} ${detail}\n`,
      );
    },
    onRelativeProgress: (record: RelativeProgressRecord) => {
      process.stdout.write(
        `[relative] stage=${record.stage} package=${record.packageId ?? "-"} attempt=${record.round} progress=${record.changed ? "advanced" : "unchanged"}\n`,
      );
    },
  };

  // The scheduler re-reads the workspace after workspacify, split and drill, so a
  // plan that starts at workspacify is one call like every other plan.
  const driftBefore = detectHarnessDrift({ root: initialModel.root });
  const initialPipelineState = resolveInitialPipelineState(sessionRuntime, initialModel, plan, cli);
  let reason: PipelineCompletionReason;
  try {
    reason = await runStagePlan({
      plan,
      workspace: initialModel,
      options: buildLoopOptions(cli, initialModel, display, watcherConfig),
      deps,
      packageScopeRequest,
      ...(resolvedPackageScope === undefined ? {} : { resolvedPackageScope }),
      allowWorkspaceScope: cli.allowWorkspaceScope === true,
      ...(input.initialRepairDirective === undefined
        ? {}
        : { initialRepairDirective: input.initialRepairDirective }),
      ...(sessionRuntime === undefined
        ? {}
        : {
            initialRelativeProgress: toRelativeProgress(sessionRuntime.record),
            ...(initialPipelineState === undefined ? {} : { initialPipelineState }),
            onActionCommitted: (record: ActionCommitRecord) =>
              handleActionCommit(sessionRuntime, cli, record),
          }),
      onPipelineBlocked: (entries) => {
        blocked = entries;
      },
      onStageBlocked: (record) => {
        stageBlocked = [...stageBlocked, record];
        process.stdout.write(
          `[stage-blocked] stage=${record.stage} package=${record.packageId ?? "-"} ` +
            `round=${record.round} code=${record.code} (${record.evidence})\n`,
        );
      },
      ...stageHooks,
    });
  } catch (error) {
    if (error instanceof PipelineSnapshotError && error.code === "TICKETS_UNREADABLE") {
      const diagnostic = buildDiagnostic({
        code: error.code,
        problem: error.message,
        cause: "Tickets.json unreadable; no mechanical recovery source",
        why: "pipeline snapshot requires readable ticket state",
        remedy: "restore valid Tickets.json from git or restore backup, or rerun documented producer",
        recheck: "Tickets.json parses with phases array; snapshot read succeeds",
        evidence: error.ticketsPath ?? "",
      });
      const packageEntry = error.ticketsPath === undefined
        ? undefined
        : initialModel.packages.find((pkg) => pkg.ticketsPath === error.ticketsPath);
      const snapshotStep = lastPipelineStep as PipelineStepRecord | null;
      return {
        reason: "repair-required",
        detail: {
          code: error.code,
          stage: snapshotStep?.stage ?? null,
          packageId: packageEntry?.id ?? null,
          packageName: packageEntry?.name ?? null,
          ticketKey: null,
          command: snapshotStep?.command ?? null,
          round: snapshotStep?.round ?? null,
          reason: diagnostic.problem,
          remedy: diagnostic.remedy,
          diagnostic,
        },
      };
    }
    if (error instanceof StageEngineError && classifyFailure(error, { kind: "stage" }) === "REPAIRABLE") {
      return { reason: "repair-required", detail: stopDetailFromStageError(error) };
    }
    throw error;
  }
  // A pre-existing local harness edit is the operator's work, not this run's.
  // Only a path that became dirty during the run is attributed to the run.
  const driftAfter = detectHarnessDrift({ root: initialModel.root });
  const introducedPaths = driftAfter.paths.filter(
    (driftPath) => !driftBefore.paths.includes(driftPath),
  );
  if (introducedPaths.length > 0) {
    const lastStep = lastPipelineStep as PipelineStepRecord | null;
    const lastStage = lastStep?.stage ?? null;
    const lastRound = lastStep?.round ?? null;
    throw new StageEngineError(
      "HARNESS_DRIFT",
      `workspace .claude changed during the run: ${introducedPaths.join(", ")}; ` +
        `last stage=${lastStage ?? "-"} round=${lastRound ?? "-"}`,
      lastStage === null
        ? undefined
        : {
            stage: lastStage,
            packageId: lastStep?.packageId ?? null,
            round: lastRound ?? 0,
            cwd: initialModel.root,
          },
    );
  }
  const lastStep = lastPipelineStep as PipelineStepRecord | null;
  const detail = blocked.length > 0
    ? selectionBlockedDetail(blocked)
    : reason === "repair-required"
      ? {
          code: stageBlocked[0]?.code ?? "WORKSPACE_BLOCKED",
          stage: stageBlocked[0]?.stage ?? lastStep?.stage ?? null,
          packageId: stageBlocked[0]?.packageId ?? lastStep?.packageId ?? null,
          packageName: null,
          ticketKey: null,
          command: lastStep?.command ?? null,
          round: stageBlocked[0]?.round ?? lastStep?.round ?? null,
          reason: stageBlocked.length > 0
            ? `workspace blocked: ${stageBlocked
                .map((entry) => `${entry.packageId ?? "-"}:${entry.code}`)
                .join(", ")}`
            : "endpoint still not READY after implementation settled",
          remedy: stageBlocked[0]?.diagnostic?.remedy
            ?? "inspect named action; repair restored state instead of inventing it",
          ...(stageBlocked[0]?.diagnostic === undefined
            ? {}
            : { diagnostic: stageBlocked[0].diagnostic }),
        }
      : reason === "implementation-stopped"
      ? {
          code: "IMPLEMENTATION_STOPPED",
          stage: lastStep?.stage ?? null,
          packageId: lastStep?.packageId ?? null,
          packageName: null,
          ticketKey: null,
          command: lastStep?.command ?? null,
          round: lastStep?.round ?? null,
          reason: "implementation loop stopped without progress",
          remedy: "inspect package/ticket named by last pipeline step",
        }
      : reason === "residue-remaining"
      ? {
          code: "RESIDUE_REMAINING",
          stage: lastStep?.stage ?? null,
          packageId: lastStep?.packageId ?? null,
          packageName: null,
          ticketKey: null,
          command: lastStep?.command ?? null,
          round: lastStep?.round ?? null,
          reason: "RESIDUE persists after drill with unchanged ticket set",
          remedy: "inspect package README residue; ticketize it before rerunning",
        }
      : undefined;
  return { reason, ...(detail === undefined ? {} : { detail }) };
}

// [::TICKET::] PX-403, PX-404, PX-408, PX-413, PX-449, PX-454, PX-456, PX-469, PX-470, PX-471, PX-472, PX-474, PX-478, PX-494, PX-497, PX-498, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-408|PX-413|PX-449|PX-454|PX-456|PX-469|PX-470|PX-471|PX-472|PX-474|PX-478|PX-494|PX-497|PX-498|PX-500)' --for-spec --no-implementation-order`.
type WatcherModeResult = "terminated" | "endpoint" | "stopped" | "config-error";

/** What one stage-mode call completed with, plus the stop detail when stopped. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
interface StageModeOutcome {
  readonly reason: PipelineCompletionReason;
  readonly detail?: StopDetail;
}

/** What one watcher tick did, plus the stop detail when it stopped. */
// [::TICKET::] PX-478, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-478|PX-527)' --for-spec --no-implementation-order`.
interface WatcherTickOutcome {
  readonly outcome: "continue" | "repair" | "settled" | "stopped";
  readonly detail?: StopDetail;
}

/** What the whole watcher mode returned, plus the stop detail. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
interface WatcherModeOutcome {
  readonly outcome: WatcherModeResult;
  readonly detail?: StopDetail;
}

/** Build the shared stop detail from a blocked-package list. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
function selectionBlockedDetail(
  blocked: readonly SelectionBlockInfo[],
): StopDetail {
  const first = blocked[0]!;
  const stages = [...new Set(blocked.map((entry) => entry.requiredStage))].join(", ");
  return {
    code: "SELECTION_BLOCKED",
    stage: first.requiredStage,
    packageId: first.packageId,
    packageName: first.packageName,
    ticketKey: first.ticketKey,
    command: first.command,
    round: null,
    reason: blocked
      .map((entry) =>
        `package ${entry.packageName} ticket ${entry.ticketKey ?? "-"} ` +
        `status ${entry.status ?? "-"} requires ${entry.requiredStage} (${entry.command ?? "-"})`)
      .join("; "),
    remedy: `add ${stages} to -T or exclude blocked packages with -P`,
  };
}

/** Build the shared stop detail from a LoopStoppedError context. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
function stopDetailFromContext(context: StopContext): StopDetail {
  return {
    code: context.code ?? "STOPPED",
    stage: context.stage ?? null,
    packageId: null,
    packageName: context.packageName,
    ticketKey: context.ticketKey,
    command: context.command,
    round: context.round ?? null,
    reason: context.reason,
    remedy: context.remedy ?? null,
  };
}

/** Build the shared stop detail from a fatal stage error. */
// [::TICKET::] PX-478, PX-484, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-478|PX-484|PX-528)' --for-spec --no-implementation-order`.
function stopDetailFromStageError(error: StageEngineError): StopDetail {
  return {
    code: error.code,
    stage: error.detail?.stage ?? null,
    packageId: error.detail?.packageId ?? null,
    packageName: null,
    ticketKey: null,
    command: null,
    round: error.detail?.round ?? null,
    reason: error.message,
    remedy: error.diagnostic?.remedy ?? null,
    ...(error.diagnostic === undefined ? {} : { diagnostic: error.diagnostic }),
  };
}

/** Build a repair detail from any thrown failure so repair-first loops can classify it. */
function stopDetailFromThrown(error: unknown): StopDetail {
  if (error instanceof StageEngineError) return stopDetailFromStageError(error);
  if (error instanceof LoopStoppedError) return stopDetailFromContext(error.context);
  const input = failureInputOf(error);
  const code = input.code ?? "UNKNOWN_INTERNAL";
  const diagnostic = error instanceof LoopRepairError
    ? error.diagnostic
    : buildDiagnostic({
        code,
        problem: input.message !== "" ? input.message : code,
        cause: "internal failure escaped stage/package repair layer",
        why: "repair-first policy keeps recoverable failures in the repair loop",
        remedy: internalFailureRemedy(code),
        recheck: "next tick no longer reports the same failure",
      });
  return {
    code,
    stage: error instanceof LoopRepairError && error.stage !== null
      ? (error.stage as StageName)
      : null,
    packageId: error instanceof LoopRepairError ? error.packageId : null,
    packageName: null,
    ticketKey: null,
    command: null,
    round: error instanceof LoopRepairError ? error.round : null,
    reason: diagnostic.problem,
    remedy: diagnostic.remedy,
    diagnostic,
  };
}

/** True when one stage-mode outcome is a repairable non-settled outcome. */
function outcomeNeedsRepairLoop(reason: PipelineCompletionReason): boolean {
  return reason === "repair-required"
    || reason === "implementation-stopped"
    || reason === "residue-remaining"
    || reason === "selection-blocked";
}

/** The operator action for an internal failure that could not be repaired. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
function internalFailureRemedy(code: string): string {
  switch (code) {
    case "MISSING_RUNTIME_DEPENDENCY":
      return "install missing claude-agent-acp binary; rerun with same session id";
    case "STALE_SCOPE":
      return "re-read workspace; selected package disappeared during the run";
    case "ESCALATION_EXHAUSTED":
      return "inspect repeated command/input; same command did not advance";
    case "FIND_ROUND_LIMIT":
      return "repair find input or classify remaining omissions; rerun";
    case "STAGE_NOT_ADVANCING":
      return "inspect stage counter/artifact; derived action did not advance";
    default:
      return "inspect named failure; repair restored state instead of inventing it";
  }
}

/** Build the repair directive carried from one failed repair cycle to the next attempt. */
// [::TICKET::] PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-527|PX-528)' --for-spec --no-implementation-order`.
function repairDirectiveFromStopDetail(detail: StopDetail | undefined): string | null {
  if (detail === undefined) return null;
  const diagnostic = detail.diagnostic;
  const lines = ["# Stage repair"];
  if (diagnostic === undefined) {
    lines.push(
      `Problem: ${detail.reason}`,
      `Remedy: ${detail.remedy ?? "inspect diagnostic; repair reported state"}`,
    );
  } else {
    lines.push(
      `Code: ${diagnostic.code}`,
      `Problem: ${diagnostic.problem}`,
      `Cause: ${diagnostic.cause}`,
      `Why: ${diagnostic.why}`,
      `Remedy: ${diagnostic.remedy}`,
      `Recheck: ${diagnostic.recheck}`,
    );
  }
  lines.push("Apply remedy; verify Recheck; then report completion.");
  return lines.join("\n");
}

/** Format a persisted detail as one console line. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
function formatStopDetail(detail: StopDetail, workspace = "-"): string {
  return formatStopContext({
    workspace,
    packageName: detail.packageName ?? "-",
    phaseId: null,
    ticketKey: detail.ticketKey,
    command: detail.command,
    stage: detail.stage,
    round: detail.round,
    code: detail.code,
    reason: detail.reason,
    remedy: detail.remedy,
  });
}

/** A completion reason that lets the watcher stop without another tick. */
// [::TICKET::] PX-470 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-470 --for-spec --no-implementation-order`.
function isSettledReason(reason: PipelineCompletionReason): boolean {
  return reason === "workspace-complete"
    || reason === "no-selected-work"
    || reason === "implementation-not-selected";
}

/**
 * Run the selected plan once inside the watcher window.
 *
 * A relative (+M) plan is a batch, not a recurring job: re-applying it on every
 * tick would add M executions each minute. The one-shot path waits for the
 * window, runs the plan, and repairs repairable failures with exponential
 * backoff until the plan settles or a hard-stop condition ends the run.
 */
// [::TICKET::] PX-470, PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-470|PX-474) --for-spec --no-implementation-order`.
interface WatcherOnceInput {
  readonly cli: CliOptions;
  readonly plan: StagePlan;
  readonly model: WorkspaceModel;
  readonly config: WatcherConfig;
  readonly loopOptions: WorkspaceLoopOptions;
  readonly display?: DisplayHooks;
  readonly packageScopeRequest: PackageScopeRequest;
  readonly resolvedPackageScope?: PackageScope;
  readonly onPackageScopeResolved?: (scope: PackageScope) => void;
  readonly sessionRuntime?: SessionRuntime;
}

// [::TICKET::] PX-470, PX-474, PX-478, PX-484, PX-493, PX-526, PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-470|PX-474|PX-478|PX-484|PX-493|PX-526|PX-527|PX-528)' --for-spec --no-implementation-order`.
async function runWatcherOnce(input: WatcherOnceInput): Promise<WatcherModeOutcome> {
  const {
    cli,
    plan,
    model,
    config,
    loopOptions,
    display,
    packageScopeRequest,
    resolvedPackageScope,
    onPackageScopeResolved,
    sessionRuntime,
  } = input;
  const terminationHandle = createTerminationHandle();
  const stages = plan.selections.map((selection) => selection.name).join(",");
  process.stdout.write(`Watcher mode: runMode=once plan=${stages}\n`);
  try {
    await waitForWindow(config);
    if (isImplementationGroupPlan(plan)) {
      let implementationRepairRetries = 0;
      for (;;) {
        let result: WorkspaceLoopResult;
        try {
          result = await runWorkspaceLoop(loopOptions);
        } catch (error) {
          const detail = stopDetailFromThrown(error);
          const classification = classifyFailureForRepair({
            code: detail.code,
            message: detail.reason,
            stage: detail.stage,
            packageId: detail.packageId,
          });
          if (classification.kind === "stop") {
            process.stdout.write(`${formatRepairAuditLine({
              code: detail.code,
              classification: classification.kind,
              repairId: classification.repairId,
              attempt: implementationRepairRetries + 1,
              result: "stopped",
            })}\n`);
            process.stderr.write(`${formatStopDetail(detail, model.name)}\n`);
            return { outcome: "stopped", detail };
          }
          implementationRepairRetries += 1;
          process.stdout.write(`${formatRepairAuditLine({
            code: detail.code,
            classification: classification.kind,
            repairId: classification.repairId,
            attempt: implementationRepairRetries,
            result: "no-op",
          })}\n`);
          if (detail.diagnostic !== undefined) {
            process.stdout.write(`${formatDiagnostic(detail.diagnostic)}\n`);
          }
          await new Promise((resolve) =>
            setTimeout(resolve, computeOnceRepairDelayMs(implementationRepairRetries, Math.random())));
          continue;
        }
        const workspaceBlocked = result.blocked ?? [];
        const blockedDetail = workspaceBlocked.length > 0
          ? selectionBlockedDetail(workspaceBlocked)
          : undefined;
        if (blockedDetail !== undefined) {
          process.stdout.write("Watcher mode: once completed reason=selection-blocked\n");
          process.stderr.write(`${formatStopDetail(blockedDetail, model.name)}\n`);
          return { outcome: "stopped", detail: blockedDetail };
        }
        if (result.allSelectedComplete) {
          process.stdout.write("Watcher mode: once completed reason=workspace-complete\n");
          return { outcome: "endpoint" };
        }
        const detail: StopDetail = {
          code: "IMPLEMENTATION_STOPPED",
          stage: null,
          packageId: null,
          packageName: null,
          ticketKey: null,
          command: null,
          round: null,
          reason: result.blockedActions !== undefined && result.blockedActions.length > 0
            ? `workspace blocked: ${result.blockedActions.map((action) => `${action.packageName}:${action.code}`).join(", ")}`
            : "implementation loop stopped without completing selected packages",
          remedy: "inspect package/ticket named by last pipeline step; continue loop",
        };
        implementationRepairRetries += 1;
        process.stdout.write(`${formatRepairAuditLine({
          code: detail.code,
          classification: "ai",
          repairId: null,
          attempt: implementationRepairRetries,
          result: "no-op",
        })}\n`);
        await new Promise((resolve) =>
          setTimeout(resolve, computeOnceRepairDelayMs(implementationRepairRetries, Math.random())));
      }
    }
    const restoredDirective = sessionRuntime?.record.repair?.lastDirective ?? null;
    let onceRepairDirective: string | undefined = restoredDirective ?? undefined;
    const runStageOnce = async (): Promise<StageModeOutcome> => {
      try {
        return await runStageMode({
          cli,
          plan,
          root: model.root,
          initialModel: refreshWatcherWorkspace(model.root, plan),
          display,
          watcherConfig: config,
          packageScopeRequest,
          ...(resolvedPackageScope === undefined ? {} : { resolvedPackageScope }),
          ...(onPackageScopeResolved === undefined ? {} : { onPackageScopeResolved }),
          ...(onceRepairDirective === undefined ? {} : { initialRepairDirective: onceRepairDirective }),
          ...(sessionRuntime === undefined ? {} : { sessionRuntime }),
        });
      } catch (error) {
        return { reason: "repair-required", detail: stopDetailFromThrown(error) };
      }
    };
    let outcome = await runStageOnce();
    let repairRetries = 0;
    const persistOnceRepair = (
      attempts: number,
      fingerprint: string | null,
      detail: StopDetail | undefined,
    ): void => {
      if (sessionRuntime === undefined) return;
      try {
        sessionRuntime.persist({
          ...sessionRuntime.record,
          repair: {
            attempts,
            fingerprint,
            lastDirective: repairDirectiveFromStopDetail(detail),
          },
          updatedAt: new Date().toISOString(),
        });
      } catch (error) {
        process.stderr.write(
          `[watcher] failed to persist once repair state: ${error instanceof Error ? error.message : String(error)}\n`,
        );
      }
    };
    while (outcomeNeedsRepairLoop(outcome.reason)) {
      const detail = outcome.detail;
      const failureCode = detail?.code ?? outcome.reason;
      const classification = classifyFailureForRepair({
        code: failureCode,
        message: detail?.reason ?? "repair-required",
        stage: detail?.stage ?? null,
        packageId: detail?.packageId ?? null,
      });
      if (classification.kind === "stop") {
        process.stdout.write(`${formatRepairAuditLine({
          code: failureCode,
          classification: classification.kind,
          repairId: classification.repairId,
          attempt: repairRetries + 1,
          result: "stopped",
        })}\n`);
        persistOnceRepair(repairRetries + 1, null, detail);
        if (detail !== undefined) process.stderr.write(`${formatStopDetail(detail, model.name)}\n`);
        return { outcome: "stopped", ...(detail === undefined ? {} : { detail }) };
      }
      repairRetries += 1;
      const fingerprint = computeRepairFingerprint({
        code: failureCode,
        stage: detail?.stage ?? null,
        packageId: detail?.packageId ?? null,
        stateDigest: computeRepairStateDigest(model.root),
      });
      process.stdout.write(`${formatRepairAuditLine({
        code: failureCode,
        classification: classification.kind,
        repairId: classification.repairId,
        attempt: repairRetries,
        result: "no-op",
      })}\n`);
      persistOnceRepair(repairRetries, fingerprint, detail);
      const repairDelayMs = computeOnceRepairDelayMs(repairRetries, Math.random());
      process.stdout.write("Watcher mode: once repair required; retrying the plan\n");
      await new Promise((resolve) => setTimeout(resolve, repairDelayMs));
      onceRepairDirective = repairDirectiveFromStopDetail(detail) ?? onceRepairDirective;
      outcome = await runStageOnce();
    }
    if (sessionRuntime?.record.repair !== undefined) {
      persistOnceRepair(0, null, undefined);
    }
    process.stdout.write(`Watcher mode: once completed reason=${outcome.reason}\n`);
    return {
      outcome: isSettledReason(outcome.reason) ? "endpoint" : "stopped",
      ...(outcome.detail === undefined ? {} : { detail: outcome.detail }),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Watcher mode: one-shot failed: ${message}\n`);
    return {
      outcome: "stopped",
      detail: error instanceof StageEngineError
        ? stopDetailFromStageError(error)
        : error instanceof LoopStoppedError
          ? stopDetailFromContext(error.context)
          : {
              code: "ONE_SHOT_FAILED",
              stage: null,
              packageId: null,
              packageName: null,
              ticketKey: null,
              command: null,
              round: null,
              reason: message,
              remedy: null,
            },
    };
  } finally {
    terminationHandle.stop();
  }
}

/** The durable session a watcher or a volatile non-watcher run writes. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
interface SessionRuntime {
  record: SessionRecord;
  persist(record: SessionRecord): void;
  readonly root: string;
  readonly sessionId: string;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
interface WatcherSessionRuntime extends SessionRuntime {
  readonly locks: readonly LockHandle[];
  readonly lockOptions: LockOptions;
  heartbeat: ReturnType<typeof setInterval>;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
interface OpenWatcherSessionInput {
  readonly root: string;
  readonly workspaceName: string;
  readonly sessionId: string;
  readonly plan: StagePlan;
  readonly packageScope: PackageScopeRequest;
  readonly allowWorkspaceScope: boolean;
}

/** Acquire the workspace and session locks with bounded backoff on contention. */
// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
async function openWatcherSessionWithRetry(input: OpenWatcherSessionInput): Promise<WatcherSessionRuntime> {
  return retryLockOperation(() => openWatcherSession(input));
}

/** Acquire the workspace and session locks, then create or resume the record. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function openWatcherSession(input: OpenWatcherSessionInput): WatcherSessionRuntime {
  const sessionId = canonicalizeSessionId(input.sessionId);
  const lockOptions: LockOptions = {
    pid: process.pid,
    now: () => new Date(),
    isAlive: isProcessAlive,
  };
  const workspaceLock = acquireWorkspaceLock(input.root, lockOptions);
  let sessionLock: LockHandle;
  try {
    sessionLock = acquireSessionLock(input.root, sessionId, lockOptions);
  } catch (error) {
    releaseLock(workspaceLock);
    throw error;
  }
  try {
    const batchKey = computeBatchKey({
      plan: input.plan,
      packageScope: input.packageScope,
      allowWorkspaceScope: input.allowWorkspaceScope,
      workspaceRoot: input.root,
    });
    const opened = openSession({
      root: input.root,
      sessionId,
      workspaceName: input.workspaceName,
      batchKey,
      plan: input.plan,
      packageScope: input.packageScope,
      allowWorkspaceScope: input.allowWorkspaceScope,
      at: new Date().toISOString(),
      io: nodeSessionLedgerIo,
    });
    process.stdout.write(
      `[session] id=${sessionId} event=${opened.resumed ? "resume" : "create"} ` +
        `workspace=${input.workspaceName}\n`,
    );
    const runtime: WatcherSessionRuntime = {
      record: opened.record,
      root: input.root,
      sessionId,
      locks: [workspaceLock, sessionLock],
      lockOptions,
      heartbeat: setInterval(() => {}, DEFAULT_LOCK_STALE_MS),
      persist: (record) => {
        writeSession(input.root, record, nodeSessionLedgerIo);
        touchLock(sessionLock, lockOptions);
        runtime.record = record;
      },
    };
    clearInterval(runtime.heartbeat);
    runtime.heartbeat = setInterval(() => {
      touchLock(workspaceLock, lockOptions);
      touchLock(sessionLock, lockOptions);
    }, Math.max(1000, Math.floor(DEFAULT_LOCK_STALE_MS / 2)));
    runtime.heartbeat.unref?.();
    return runtime;
  } catch (error) {
    releaseLock(sessionLock);
    releaseLock(workspaceLock);
    throw error;
  }
}

/** Persist the terminal status and release the locks in acquisition order. */
// [::TICKET::] PX-474, PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-474|PX-478) --for-spec --no-implementation-order`.
function closeWatcherSession(
  runtime: WatcherSessionRuntime,
  outcome: WatcherModeResult | "error",
  detail?: StopDetail,
): void {
  clearInterval(runtime.heartbeat);
  const at = new Date().toISOString();
  const next = outcome === "endpoint"
    ? markSessionComplete(runtime.record, at)
    : markSessionExit(runtime.record, outcome, at, detail);
  try {
    runtime.persist(next);
  } catch (error) {
    process.stderr.write(
      `[session] cannot persist ${runtime.sessionId}: ${error instanceof Error ? error.message : String(error)}\n`,
    );
  }
  for (const lock of [...runtime.locks].reverse()) {
    releaseLock(lock);
  }
  const detailText = detail === undefined
    ? ""
    : ` code=${detail.code} stage=${detail.stage ?? "-"} package=${detail.packageName ?? "-"} ` +
      `ticket=${detail.ticketKey ?? "-"} round=${detail.round ?? "-"}`;
  process.stdout.write(
    `[session] id=${runtime.sessionId} event=${outcome === "endpoint" ? "complete" : "exit"} ` +
      `reason=${outcome}${detailText}\n`,
  );
}

/** A non-watcher run keeps the same event logic without a file or a lock. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function createVolatileSession(
  root: string,
  workspaceName: string,
  plan: StagePlan,
  packageScope: PackageScopeRequest,
  allowWorkspaceScope: boolean,
): SessionRuntime {
  const runtime: SessionRuntime = {
    record: createSessionRecord({
      sessionId: "volatile",
      workspaceRoot: root,
      workspaceName,
      batchKey: "volatile",
      plan: plan.selections,
      packageScope,
      allowWorkspaceScope,
      at: new Date().toISOString(),
    }),
    root,
    sessionId: "volatile",
    persist: (record) => {
      runtime.record = record;
    },
  };
  return runtime;
}

/** Commit one successful action and deliver its round events. */
// [::TICKET::] PX-474, PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-474|PX-515)' --for-spec --no-implementation-order`.
async function handleActionCommit(
  runtime: SessionRuntime,
  cli: CliOptions,
  commit: ActionCommitRecord,
): Promise<void> {
  const repoRootsByRound = new Map<string, readonly string[]>();
  for (const round of commit.completedRounds) {
    if (!stageHookEnabled(cli.pushStages, round.stage)) continue;
    try {
      repoRootsByRound.set(
        `${round.stage}:${round.round}`,
        collectCheckpointRepoRoots(
          round.targets,
          commit.workspace.root,
          commit.workspace.packages,
        ),
      );
    } catch (error) {
      if (error instanceof CheckpointPushError) {
        throw new SessionFatalError("CHECKPOINT_PUSH_FAILED", error.message);
      }
      throw error;
    }
  }

  const next = applyActionCommit(runtime.record, {
    at: new Date().toISOString(),
    phase: commit.pipelineState.phase,
    pipeline: serializePipelineState(commit.pipelineState),
    relativeProgress: commit.relativeProgress,
    completedRounds: commit.completedRounds,
    lastAction: commit.lastAction,
    repoRootsByRound,
    notifyStages: cli.notifyStages,
    pushStages: cli.pushStages,
  });
  runtime.persist(next);

  const processed = await processSessionEvents(next, buildSessionEventDeps(runtime, cli));
  runtime.record = processed;
}

/** The side-effect adapter shared by an action commit and startup recovery. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function buildSessionEventDeps(runtime: SessionRuntime, cli: CliOptions): SessionEventDeps {
  return {
    now: () => new Date(),
    write: (record) => runtime.persist(record),
    sendSlack: (context) => sendSlackStageRoundComplete(cli.slackWebhookUrl, context),
    sendCheckpointFailure: (context) =>
      sendSlackCheckpointFailure(cli.slackWebhookUrl, context),
    checkpoint: async (event) =>
      runCheckpointPush({
        repoRoot: event.repoRoot ?? runtime.root,
        sessionId: runtime.sessionId,
        stage: event.stage,
        round: event.round,
        allowProtectedBranch: cli.allowProtectedBranch,
      }),
  };
}

/** Deliver pending/failed events before a resumed run issues the next command. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
async function deliverPendingEvents(runtime: SessionRuntime, cli: CliOptions): Promise<void> {
  const processed = await processSessionEvents(runtime.record, buildSessionEventDeps(runtime, cli));
  runtime.record = processed;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

// [::TICKET::] PX-413, PX-470, PX-472, PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-413|PX-470|PX-472|PX-474) --for-spec --no-implementation-order`.
interface WatcherModeInput {
  readonly cli: CliOptions;
  readonly plan: StagePlan;
  readonly model: WorkspaceModel;
  readonly display: DisplayHooks | undefined;
  readonly config: WatcherConfig;
  readonly packageScopeRequest: PackageScopeRequest;
  readonly resolvedPackageScope?: PackageScope;
  readonly sessionRuntime?: SessionRuntime;
}

// [::TICKET::] PX-472, PX-474, PX-475, PX-478, PX-484, PX-493, PX-506, PX-509, PX-512, PX-515, PX-521, PX-526, PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-472|PX-474|PX-475|PX-478|PX-484|PX-493|PX-506|PX-509|PX-512|PX-515|PX-521|PX-526|PX-527|PX-528)' --for-spec --no-implementation-order`.
async function runWatcherMode(input: WatcherModeInput): Promise<WatcherModeOutcome> {
  const { cli, plan, model, display, config, packageScopeRequest, resolvedPackageScope, sessionRuntime } = input;
  const requested = packageScopeRequest.names;

  // Only the implementation group has a ticket-boundary endpoint that can be
  // decided before a tick. A plan that includes upstream, shipping or evolution
  // stages is complete only when the stage engine says so after a tick.
  // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
  const usesImplementationGroupPlan = isImplementationGroupPlan(plan);
  // A plan that starts at workspacify has no packages yet; resolving a package
  // selection against that empty model would refuse a valid request before the
  // workspace exists. The implementation loop validates the selection when it
  // starts, so only the implementation-group startup shortcut resolves it here.
  const selectedPackages = resolvedPackageScope?.kind === "selected"
    ? model.packages.filter((pkg) => resolvedPackageScope.ids.has(pkg.id))
    : usesImplementationGroupPlan
      ? resolveRequestedPackages(model.packages, requested)
      : [];
  if (usesImplementationGroupPlan && selectedPackages.length > 0) {
    repairCorruptWorkspaceTickets(model.root, Date.now());
    assertSelectedPackagesHaveTickets(selectedPackages);
    if (allPackagesAreEndpoint(selectedPackages)) {
      process.stdout.write("Watcher mode: endpoint reached; exiting\n");
      return { outcome: "endpoint" };
    }
  }

  // The ticket selection only decides which packages the implementation loop
  // processes. Upstream stages are workspace-scoped, so their selection rule
  // does not apply to a plan that starts before make.
  if (usesImplementationGroupPlan) {
    resolvePackageSelection({
      packages: model.packages,
      requested,
      hasPending: (pkg) => hasPendingTickets(pkg.ticketsPath),
    });
  }

  if (!isWithinTimeWindow(config)) {
    process.stdout.write(
      "Watcher mode: 現在時刻は時間枠外です。枠内に戻るまで待機します（cron 発火時に waitForWindow が再判定）\n",
    );
  }

  const loopOptions = buildLoopOptions(cli, model, display);
  if (resolvedPackageScope?.kind === "selected") {
    loopOptions.packages = [...resolvedPackageScope.names];
  }
  loopOptions.watcherConfig = config;
  attachScopeEventSink(loopOptions, model.root, sessionRuntime);

  let scope = resolvedPackageScope;
  const recordResolvedScope = (next: PackageScope): void => {
    scope = next;
  };

  if ((config.runMode ?? DEFAULT_WATCHER_RUN_MODE) === "once") {
    return runWatcherOnce({
      cli,
      plan,
      model,
      config,
      loopOptions,
      display,
      packageScopeRequest,
      ...(scope === undefined ? {} : { resolvedPackageScope: scope }),
      onPackageScopeResolved: recordResolvedScope,
      ...(sessionRuntime === undefined ? {} : { sessionRuntime }),
    });
  }

  let isLoopRunning = false;
  // Only the first skipped fire of each tick episode is announced; repeating
  // the same notice every interval hides real failures without adding facts.
  let hasNotifiedSkippedTick = false;
  let exitReason: "terminated" | "endpoint" | "stopped" = "terminated";
  let stopDetail: StopDetail | undefined;
  const terminationHandle = createTerminationHandle();

  // Tick-failure pacing and inactivity watchdog state (PX-493). The backoff
  // state resumes from the durable session record; the watchdog is a backstop
  // for ticks that never settle, which the per-command deadline cannot reach.
  const resilience = resolveWatcherResilienceConfig(config);
  const restoredBackoff = sessionRuntime?.record.watcherBackoff;
  let backoffState: WatcherBackoffState = createWatcherBackoffState(
    restoredBackoff === undefined
      ? null
      : {
          consecutiveFailures: restoredBackoff.consecutiveFailures,
          nextTickNotBeforeMs: restoredBackoff.nextTickNotBefore === null
            ? null
            : (Number.isFinite(Date.parse(restoredBackoff.nextTickNotBefore))
                ? Date.parse(restoredBackoff.nextTickNotBefore)
                : null),
          degradedNotified: restoredBackoff.degradedNotified,
        },
  );
  let repairState: PersistedRepairState = {
    attempts: 0,
    fingerprint: null,
    lastDirective: sessionRuntime?.record.repair?.lastDirective ?? null,
  };
  let lastActivityMs = Date.now();
  let watchdogNotified = false;
  const registerWatcherActivity = (): void => {
    lastActivityMs = Date.now();
  };
  const activityDisplay = display === undefined
    ? undefined
    : {
        ...display,
        onUpdate: (update: Parameters<NonNullable<typeof display.onUpdate>>[0]) => {
          registerWatcherActivity();
          display.onUpdate?.(update);
        },
      };
  if (loopOptions.display !== undefined) {
    loopOptions.display = activityDisplay;
  }
  const persistBackoffState = (): void => {
    if (sessionRuntime === undefined) return;
    try {
      sessionRuntime.persist({
        ...sessionRuntime.record,
        watcherBackoff: {
          consecutiveFailures: backoffState.consecutiveFailures,
          nextTickNotBefore: backoffState.nextTickNotBeforeMs === null
            ? null
            : new Date(backoffState.nextTickNotBeforeMs).toISOString(),
          degradedNotified: backoffState.degradedNotified,
        },
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      process.stderr.write(
        `[watcher] failed to persist tick backoff state: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
  };
  const persistRepairState = (): void => {
    if (sessionRuntime === undefined) return;
    try {
      sessionRuntime.persist({
        ...sessionRuntime.record,
        repair: { ...repairState },
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      process.stderr.write(
        `[watcher] failed to persist repair state: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
  };
  const stopForRepair = (code: string, detail: StopDetail | undefined): void => {
    const stopReason = code === "NO_REPAIR_PROGRESS"
      ? `no progress repairing ${detail?.code ?? "WORKSPACE_BLOCKED"}: ${detail?.reason ?? code}`
      : code === "REPAIR_REQUIRED_EXHAUSTED"
        ? `repair retries exhausted: ${detail?.reason ?? code}`
        : detail?.reason ?? code;
    const nextDetail: StopDetail = {
      code,
      stage: detail?.stage ?? null,
      packageId: detail?.packageId ?? null,
      packageName: detail?.packageName ?? null,
      ticketKey: detail?.ticketKey ?? null,
      command: detail?.command ?? null,
      round: detail?.round ?? null,
      reason: stopReason,
      remedy: detail?.remedy ?? "inspect diagnostic; repair reported state; rerun with same session id",
      ...(detail?.diagnostic === undefined ? {} : { diagnostic: detail.diagnostic }),
    };
    process.stderr.write(`${formatStopDetail(nextDetail, model.name)}\n`);
    exitReason = "stopped";
    stopDetail = nextDetail;
    scheduler.stop();
    terminationHandle.stop();
  };
  const recordRepairOutcome = (detail: StopDetail | undefined): void => {
    const failureCode = detail?.code ?? "WORKSPACE_BLOCKED";
    const classification = classifyFailureForRepair({
      code: failureCode,
      message: detail?.reason ?? "repair-required",
      stage: detail?.stage ?? null,
      packageId: detail?.packageId ?? null,
    });
    const fingerprint = computeRepairFingerprint({
      code: failureCode,
      stage: detail?.stage ?? null,
      packageId: detail?.packageId ?? null,
      stateDigest: computeRepairStateDigest(model.root),
    });
    repairState = {
      attempts: repairState.attempts + 1,
      fingerprint,
      lastDirective: repairDirectiveFromStopDetail(detail),
    };
    persistRepairState();
    const result = registerTickFailure(backoffState, Date.now(), config);
    backoffState = result.state;
    persistBackoffState();
    if (result.shouldNotifyDegraded) {
      sendDegradedNotice(detail?.reason ?? "repair-required");
    }
    const auditResult = (outcome: "no-op" | "stopped"): void => {
      process.stdout.write(`${formatRepairAuditLine({
        code: failureCode,
        classification: classification.kind,
        repairId: classification.repairId,
        attempt: repairState.attempts,
        result: outcome,
      })}\n`);
    };
    if (classification.kind === "stop") {
      auditResult("stopped");
      stopForRepair(failureCode, detail);
      return;
    }
    // Repair-first: an attempt budget or repeated fingerprint is a signal to
    // widen the backoff, never a reason to end a repairable run.
    auditResult("no-op");
  };
  const clearRepairState = (): void => {
    if (repairState.attempts === 0 && repairState.fingerprint === null && repairState.lastDirective === null) return;
    repairState = { attempts: 0, fingerprint: null, lastDirective: null };
    persistRepairState();
  };
  const sendDegradedNotice = (lastError: string): void => {
    void sendSlackWatcherDegraded(cli.slackWebhookUrl, {
      workspace: model.name,
      consecutiveFailures: backoffState.consecutiveFailures,
      lastError,
      nextRetryAtIso: backoffState.nextTickNotBeforeMs === null
        ? new Date().toISOString()
        : new Date(backoffState.nextTickNotBeforeMs).toISOString(),
      remedy: "wait for the provider window; inspect the package state if failures persist past it",
    }).catch((error: unknown) => {
      process.stderr.write(
        `[watcher] degraded notice failed: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    });
  };
  const recordTickFailure = (err: unknown): void => {
    const failure = resolveFailurePolicy(failureInputOf(err));
    if (!failure.wait) {
      process.stdout.write(
        `[watcher] internal failure: code=${failure.code} repair=${failure.repair} wait=false (${failure.evidence})\n`,
      );
      // Only impossible-and-dangerous conditions leave the repair path.
      if (failure.repair === "isolate") {
        const detail = stopDetailFromThrown(err);
        stopForRepair(failure.code, {
          ...detail,
          code: failure.code,
          reason: detail.reason || failure.evidence,
          remedy: detail.remedy ?? internalFailureRemedy(failure.code),
        });
        return;
      }
      // Every other internal failure re-enters the repair loop with its
      // diagnostic and backoff instead of ending the watcher.
      recordRepairOutcome(stopDetailFromThrown(err));
      return;
    }
    const result = registerTickFailure(backoffState, Date.now(), config);
    backoffState = result.state;
    persistBackoffState();
    process.stdout.write(
      `[watcher] tick deferred until ${backoffState.nextTickNotBeforeMs === null ? "now" : new Date(backoffState.nextTickNotBeforeMs).toISOString()} after ${backoffState.consecutiveFailures} consecutive failures (last error: ${failure.evidence})\n`,
    );
    if (result.shouldNotifyDegraded) {
      sendDegradedNotice(failure.evidence);
    }
  };
  const recordTickSuccess = (): void => {
    const previousFailures = backoffState.consecutiveFailures;
    const result = registerTickSuccess(backoffState);
    backoffState = result.state;
    if (previousFailures > 0) {
      persistBackoffState();
    }
    if (result.shouldNotifyRecovery) {
      void sendSlackWatcherRecovered(cli.slackWebhookUrl, {
        workspace: model.name,
        consecutiveFailures: previousFailures,
      }).catch((error: unknown) => {
        process.stderr.write(
          `[watcher] recovery notice failed: ${error instanceof Error ? error.message : String(error)}\n`,
        );
      });
    }
  };
  const WATCHDOG_CHECK_INTERVAL_MS = 60_000;
  const watchdogTimer = setInterval(() => {
    const decision = evaluateIdleWatchdog({
      nowMs: Date.now(),
      lastActivityMs,
      tickRunning: isLoopRunning,
      isWithinWindow: isWithinTimeWindow(config),
      idleTimeoutMinutes: resilience.idleTimeoutMinutes,
      alreadyNotified: watchdogNotified,
    });
    if (decision === "notify") {
      watchdogNotified = true;
      process.stderr.write("[watcher] watchdog: no tick activity past the idle threshold\n");
      sendDegradedNotice("watchdog: no tick activity past the idle threshold");
    } else if (decision === "stop") {
      process.stderr.write("[watcher] watchdog: inactivity grace exhausted; stopping\n");
      exitReason = "stopped";
      stopDetail = {
        code: "WATCHDOG_IDLE_TIMEOUT",
        stage: null,
        packageId: null,
        packageName: null,
        ticketKey: null,
        command: null,
        round: null,
        reason: `no tick activity for over ${resilience.idleTimeoutMinutes} minutes`,
        remedy: "inspect stuck command/session state; rerun with same session id",
      };
      scheduler.stop();
      terminationHandle.stop();
    }
  }, WATCHDOG_CHECK_INTERVAL_MS);
  watchdogTimer.unref?.();

  // One tick runs the selected plan: the implementation group keeps its ticket
  // loop, and every other plan runs the stage engine from upstream to evolution.
  // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
  const runTick = async (): Promise<WatcherTickOutcome> => {
    if (usesImplementationGroupPlan) {
      const result: WorkspaceLoopResult = await runWorkspaceLoop(loopOptions);
      const workspaceBlocked = result.blocked ?? [];
      if (workspaceBlocked.length > 0) {
        const detail = selectionBlockedDetail(workspaceBlocked);
        process.stdout.write(`${formatStopDetail(detail, model.name)}\n`);
        // The unaffected packages already ran; the blocked action is an
        // invocation-contract mismatch and the next tick retries it.
        return { outcome: "continue", detail };
      }
      return { outcome: result.allSelectedComplete ? "settled" : "continue" };
    }
    await waitForWindow(config);
    const outcome = await runStageMode({
      cli,
      plan,
      root: model.root,
      initialModel: refreshWatcherWorkspace(model.root, plan),
      display: activityDisplay,
      watcherConfig: config,
      packageScopeRequest,
      ...(scope === undefined ? {} : { resolvedPackageScope: scope }),
      onPackageScopeResolved: recordResolvedScope,
      ...(repairState.lastDirective === null ? {} : { initialRepairDirective: repairState.lastDirective }),
      ...(sessionRuntime === undefined ? {} : { sessionRuntime }),
    });
    if (isSettledReason(outcome.reason)) {
      return {
        outcome: "settled",
        ...(outcome.detail === undefined ? {} : { detail: outcome.detail }),
      };
    }
    if (outcome.reason === "repair-required") {
      const detail = outcome.detail;
      const classification = classifyFailureForRepair({
        code: detail?.code ?? "WORKSPACE_BLOCKED",
        message: detail?.reason ?? "repair-required",
        stage: detail?.stage ?? null,
        packageId: detail?.packageId ?? null,
      });
      if (classification.kind === "stop") {
        process.stdout.write(`${formatRepairAuditLine({
          code: detail?.code ?? "WORKSPACE_BLOCKED",
          classification: classification.kind,
          repairId: classification.repairId,
          attempt: repairState.attempts + 1,
          result: "stopped",
        })}\n`);
        if (detail !== undefined) {
          process.stderr.write(`${formatStopDetail(detail, model.name)}\n`);
        }
        return {
          outcome: "stopped",
          ...(detail === undefined ? {} : { detail }),
        };
      }
      return {
        outcome: "repair",
        ...(detail === undefined ? {} : { detail }),
      };
    }
    if (outcomeNeedsRepairLoop(outcome.reason)) {
      const detail = outcome.detail;
      const classification = classifyFailureForRepair({
        code: detail?.code ?? outcome.reason,
        message: detail?.reason ?? outcome.reason,
        stage: detail?.stage ?? null,
        packageId: detail?.packageId ?? null,
      });
      if (classification.kind === "stop") {
        if (detail !== undefined) {
          process.stderr.write(`${formatStopDetail(detail, model.name)}\n`);
        }
        return {
          outcome: "stopped",
          ...(detail === undefined ? {} : { detail }),
        };
      }
      return {
        outcome: "repair",
        ...(detail === undefined ? {} : { detail }),
      };
    }
    return {
      outcome: "continue",
      ...(outcome.detail === undefined ? {} : { detail: outcome.detail }),
    };
  };

  const scheduler = new CronScheduler(config);
  scheduler.start(() => {
    if (isLoopRunning) {
      if (!hasNotifiedSkippedTick) {
        hasNotifiedSkippedTick = true;
        process.stdout.write(
          "[watcher] previous tick still running; skipping this scheduled tick\n",
        );
      }
      return;
    }
    if (
      backoffState.nextTickNotBeforeMs !== null
      && Date.now() < backoffState.nextTickNotBeforeMs
    ) {
      process.stdout.write(
        `[watcher] tick deferred until ${new Date(backoffState.nextTickNotBeforeMs).toISOString()} after ${backoffState.consecutiveFailures} consecutive failures\n`,
      );
      return;
    }
    isLoopRunning = true;
    hasNotifiedSkippedTick = false;
    registerWatcherActivity();
    runTick()
      .then((tick) => {
        if (tick.outcome === "settled") {
          clearRepairState();
          recordTickSuccess();
          exitReason = "endpoint";
          scheduler.stop();
          terminationHandle.stop();
        } else if (tick.outcome === "stopped") {
          exitReason = "stopped";
          stopDetail = tick.detail;
          scheduler.stop();
          terminationHandle.stop();
        } else if (tick.outcome === "repair") {
          recordRepairOutcome(tick.detail);
        } else {
          clearRepairState();
          recordTickSuccess();
        }
      })
      .catch((err) => {
        if (err instanceof LoopStoppedError) {
          const detail = stopDetailFromContext(err.context);
          const classification = classifyFailureForRepair({
            code: detail.code,
            message: detail.reason,
            stage: detail.stage,
            packageId: detail.packageId,
          });
          if (classification.kind === "stop") {
            process.stderr.write(`${formatStopContext(err.context)}\n`);
            exitReason = "stopped";
            stopDetail = detail;
            scheduler.stop();
            terminationHandle.stop();
          } else {
            recordRepairOutcome(detail);
          }
        } else if (err instanceof LoopRepairError) {
          process.stdout.write(`${formatDiagnostic(err.diagnostic)}\n`);
          recordTickFailure(err);
          // A repairable package failure is retried on the next tick.
        } else if (err instanceof StageEngineError) {
          if (classifyFailure(err, { kind: "stage" }) === "REPAIRABLE") {
            const diagnostic = err.diagnostic;
            process.stdout.write(
              `${diagnostic === undefined ? err.message : formatDiagnostic(diagnostic)}\n`,
            );
            recordRepairOutcome(stopDetailFromStageError(err));
          } else {
            const detail = stopDetailFromStageError(err);
            process.stderr.write(`Watcher stopped: ${formatStopDetail(detail, model.name)}\n`);
            exitReason = "stopped";
            stopDetail = detail;
            scheduler.stop();
            terminationHandle.stop();
          }
        } else if (err instanceof SessionFatalError) {
          const diagnostic = buildDiagnostic({
            code: err.code,
            problem: err.message,
            cause: "session-level side effect incomplete",
            why: "checkpoint carries progress for next tick resume",
            remedy: "retry push; if it keeps failing, repair reported git state",
            recheck: "checkpoint push succeeds; session record advances",
          });
          process.stdout.write(`${formatDiagnostic(diagnostic)}\n`);
          recordTickFailure(err);
          // A transient push failure repairs on the next tick; it does not stop.
        } else {
          const message = err instanceof Error ? err.message : String(err);
          const stack = err instanceof Error ? err.stack ?? "" : "";
          process.stderr.write(`Watcher tick error: ${message}\n${stack}\n`);
          recordTickFailure(err);
        }
      })
      .finally(() => {
        isLoopRunning = false;
        registerWatcherActivity();
      });
  });

  const windows = config.filters
    .map((filter) => `${filter.startTime}-${filter.endTime}`)
    .join(", ");
  process.stdout.write(
    `Watcher mode started: interval=${config.intervalMinutes}min, ` +
      `filters=${windows}, tz=${config.timezone}\n`,
  );

  // The wait ends on a signal or when a tick proves every selected package is
  // endpoint. Returning early without this wait would stop the dashboard while
  // cron still fires.
  await terminationHandle.wait();
  clearInterval(watchdogTimer);
  scheduler.stop();
  return {
    outcome: exitReason,
    ...(stopDetail === undefined ? {} : { detail: stopDetail }),
  };
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export async function main(): Promise<void> {
// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
  let options: CliOptions;
  try {
    options = parseCliOptions(process.argv);
    validateSessionFlag({
      ...(options.watcherConfig === undefined ? {} : { watcherConfig: options.watcherConfig }),
      ...(options.sessionId === undefined ? {} : { sessionId: options.sessionId }),
    });
    validateListModeInvocation({
      ...(options.listPath === undefined ? {} : { listPath: options.listPath }),
      ...(options.watcherConfig === undefined ? {} : { watcherConfig: options.watcherConfig }),
      ...(options.sessionId === undefined ? {} : { sessionId: options.sessionId }),
      mode: options.mode,
      argv: process.argv.slice(2),
    });
  } catch (error) {
    if (error instanceof SessionCliError) {
      process.stderr.write(`conver.js — ${error.message}\n`);
      process.exit(1);
      return;
    }
    throw error;
  }

  if (options.listPath !== undefined) {
    let listWatcherConfig: WatcherConfig;
    try {
      listWatcherConfig = loadWatcherConfig(options.watcherConfig ?? "");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`conver.js — watcher config error: ${message}\n`);
      process.exit(1);
      return;
    }
    let listPlan: ListPlan;
    try {
      listPlan = loadListPlan(options.listPath);
    } catch (error) {
      if (error instanceof ListPlanError) {
        process.stderr.write(`conver.js — list error [${error.code}]: ${error.message}\n`);
        process.exit(1);
        return;
      }
      throw error;
    }
    try {
      validateListPlanDirectories(listPlan);
    } catch (error) {
      if (error instanceof DirectoryScopeError) {
        process.stderr.write(`conver.js — list directory error [${error.code}]: ${error.message}\n`);
        process.exit(1);
        return;
      }
      throw error;
    }
    const runtimeDependencies = checkRuntimeDependencies();
    if (runtimeDependencies.blocked) {
      process.stderr.write(runtimeDependencies.message);
      process.exit(1);
      return;
    }
    if (runtimeDependencies.message !== "") process.stderr.write(runtimeDependencies.message);
    process.stdout.write("conver.js — リスト実行を開始します\n");
    process.stdout.write(`  list=${listPlan.sourcePath}\n`);
    process.stdout.write(`  entries=${listPlan.entries.length}\n`);
    process.stdout.write(`  session=${options.sessionId ?? ""}\n`);
    process.stdout.write(`  watcherConfig=${options.watcherConfig ?? ""}\n`);
    let result: Awaited<ReturnType<typeof runListMode>>;
    try {
      result = await runListMode({
        plan: listPlan,
        config: listWatcherConfig,
        sessionId: options.sessionId ?? "",
        cli: options,
        root: process.cwd(),
      });
    } catch (error) {
      const code = error !== null && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "LIST_SESSION_ERROR")
        : "LIST_SESSION_ERROR";
      process.stderr.write(
        `conver.js — list session error [${code}]: ${error instanceof Error ? error.message : String(error)}\n`,
      );
      process.exit(1);
      return;
    }
    if (result.outcome === "stopped") {
      if (result.detail !== undefined) {
        process.stderr.write(`${formatStopDetail(result.detail, listPlan.sourcePath)}\n`);
      }
      process.exit(1);
      return;
    }
    process.exit(0);
    return;
  }

  // -T has one initial value in every mode: the pipeline's full canonical plan.
  // Watcher mode runs the same plan on each tick; it does not substitute a
  // narrower default.
  let plan: StagePlan;
  try {
    plan = parseStagePlan(options.tasks);
  } catch (error) {
    if (error instanceof StagePlanError) {
      process.stderr.write(`conver.js — invalid -T plan: ${error.message}\n`);
      process.exit(1);
      return;
    }
    throw error;
  }

  // A watcher reuses this plan on every tick, so a relative count would add M
  // executions per tick. The config states the launch count explicitly; refuse
  // the unsafe combination before reading the workspace or starting cron.
  let watcherConfig: WatcherConfig | undefined;
  if (options.watcherConfig !== undefined) {
    try {
      watcherConfig = loadWatcherConfig(options.watcherConfig);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`conver.js — watcher config error: ${message}\n`);
      process.exit(1);
      return;
    }
  }

  const usesImplementationGroupPlan = isImplementationGroupPlan(plan);

  // -P is validated before the workspace read: EMPTY/UNUSED/WORKSPACE_STAGE are
  // plan- and argument-level mistakes that do not need package data to detect.
  let packageScopeRequest: PackageScopeRequest;
  try {
    packageScopeRequest = effectivePackageScopeRequest(options, watcherConfig);
    validatePackageScopeRequest({
      plan,
      request: packageScopeRequest,
      allowWorkspaceScope: options.allowWorkspaceScope === true,
    });
  } catch (error) {
    if (error instanceof PackageScopeError || error instanceof PackageSelectionError) {
      failPackageScope(error);
      return;
    }
    throw error;
  }
  if (packageScopeRequest.given && options.allowWorkspaceScope === true) {
    reportWorkspaceScopeWarning(plan, packageScopeRequest);
  }

  if (options.apiKey === "") {
    process.stderr.write(
      "警告: -k/--api-key が未指定です（keyless プロバイダー向け）。認証が必要なプロバイダーでは指定してください。\n",
    );
  }

  let model!: WorkspaceModel;
  try {
    if (usesImplementationGroupPlan) {
      const root = resolveWorkspaceRoot(process.cwd());
      validateImplementationOrder(root);
      model = readWorkspace(root);
    } else {
      const root = resolveStageWorkspaceRoot(process.cwd(), plan);
      model = readInitialWorkspaceForPlan(root, plan);
    }
  } catch (error) {
    if (!(error instanceof WorkspaceGateError)) {
      throw error;
    }
    process.stderr.write(`conver.js — workspace gate failed: ${error.message}\n`);
    process.exit(1);
    return;
  }

  // Resolve the selection as soon as the package list exists. A workspacify-first
  // run has none yet and defers this to the stage engine, which resolves before
  // the first package-scoped command.
  let resolvedPackageScope: PackageScope | undefined;
  if (packageScopeRequest.given && model.packages.length > 0) {
    try {
      resolvedPackageScope = resolvePackageScope(model.packages, packageScopeRequest);
    } catch (error) {
      if (error instanceof PackageSelectionError || error instanceof PackageScopeError) {
        failPackageScope(error);
        return;
      }
      throw error;
    }
    reportResolvedScope(resolvedPackageScope, model.packages.length);
  }

  // The session must be open before the first stage command: a missing, corrupt
  // or mismatched record exits here rather than after partial work.
  let sessionRuntime: SessionRuntime | undefined;
  let watcherSession: WatcherSessionRuntime | undefined;
  let volatileSession: SessionRuntime | undefined;
  try {
    if (options.watcherConfig !== undefined) {
      watcherSession = await openWatcherSessionWithRetry({
        root: model.root,
        workspaceName: model.name,
        sessionId: options.sessionId ?? "",
        plan,
        packageScope: packageScopeRequest,
        allowWorkspaceScope: options.allowWorkspaceScope === true,
      });
      sessionRuntime = watcherSession;
    } else if (options.notifyStages !== "off" || options.pushStages !== "off") {
      volatileSession = createVolatileSession(
        model.root,
        model.name,
        plan,
        packageScopeRequest,
        options.allowWorkspaceScope === true,
      );
      sessionRuntime = volatileSession;
    }
  } catch (error) {
    if (error instanceof SessionLedgerError || error instanceof LockError) {
      process.stderr.write(`conver.js — session error [${error.code}]: ${error.message}\n`);
      process.exit(1);
      return;
    }
    throw error;
  }

  // A resumed run retries a push or Slack event that was pending when the
  // previous process stopped, before issuing the next stage command.
  if (watcherSession !== undefined) {
    try {
      await deliverPendingEvents(watcherSession, options);
    } catch (error) {
      if (error instanceof SessionFatalError) {
        if (error.message.includes("PUSH_FAILED")) {
          process.stderr.write(
            `[watcher] pending checkpoint push deferred until the next retry: ${error.message}\n`,
          );
        } else {
          process.stderr.write(`conver.js — session event failed: ${error.message}\n`);
          closeWatcherSession(watcherSession, "error");
          process.exit(1);
          return;
        }
      } else {
        throw error;
      }
    }
  }

  // Required packages or a too-old Node stop the run here, before the fixed
  // header can overwrite the remedy. Optional packages are reported after the
  // header starts so the command list scrolls into the log instead of being
  // erased by the first redraw.
  const runtimeDependencies = checkRuntimeDependencies();
  if (runtimeDependencies.blocked) {
    process.stderr.write(runtimeDependencies.message);
    process.exit(1);
    return;
  }

  // Muse mode routes every Claude Code child through the turn-coalescing
  // meta proxy: without it, Meta's Anthropic-compatible endpoint flattens
  // muse's commentary-only Responses items into a mid-work "end_turn" and
  // the turn stops before the required status transition. The proxy is a
  // loopback child owned by this process — exit/signal handlers stop it,
  // and the child also watches this pid so even SIGKILL cannot orphan it.
  // CONVER_META_PROXY=0 opts out (direct upstream; premature turns return).
  let metaProxy: StartedMetaProxy | undefined;
  if (options.mode === "muse" && process.env.CONVER_META_PROXY !== "0") {
    const upstreamBaseUrl = options.baseUrl;
    try {
      // PX-498: hand the proxy the same effort intent the Claude children
      // receive (session spawn defaults to high), so effort resolution at
      // the proxy matches the operator's configured intent (R18).
      metaProxy = await startMetaProxy({
        upstream: upstreamBaseUrl,
        effortLevel: process.env.CLAUDE_CODE_EFFORT_LEVEL ?? "high",
        // PX-500: the Meta key is proxy-only; without one, the legacy -k
        // credential is the Meta fallback. DeepSeek models pass through raw.
        metaApiKey: options.metaApiKey.length > 0 ? options.metaApiKey : options.apiKey,
        deepseekUpstream: DEEPSEEK_BASE_URL,
      });
    } catch (error) {
      process.stderr.write(
        `conver.js — meta proxy failed to start; refusing to run muse mode unproxied:\n${error instanceof Error ? error.message : String(error)}\n`,
      );
      process.exit(1);
      return;
    }
    options.baseUrl = `http://127.0.0.1:${metaProxy.port}`;
    process.stderr.write(
      `conver.js — meta proxy listening on ${options.baseUrl} (upstream ${upstreamBaseUrl})\n`,
    );
    const stopMetaProxy = (): void => metaProxy?.stop();
    process.once("exit", stopMetaProxy);
    for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]] as const) {
      process.once(signal, () => {
        stopMetaProxy();
        process.exit(code);
      });
    }
  }

  const richDisplay = process.stdout.isTTY === true;
  const dashboardEnabled = richDisplay && !options.noDashboard;
  const renderer = richDisplay
    ? new DisplayRenderer({
        width: process.stdout.columns ?? DEFAULT_TERMINAL_WIDTH,
        color: true,
        write: (chunk) => process.stdout.write(chunk),
      })
    : null;
  const dashboard = dashboardEnabled && renderer !== null
    ? new ProgressDashboard({
        workspace: model,
        intervalMs: options.dashboardIntervalSeconds * 1000,
        isTty: true,
        write: (chunk) => process.stdout.write(chunk),
        // The dashboard owns which model is current: it refreshes the reader and
        // hands that same model to the snapshot, so rows and tokens cannot disagree.
        // [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
        readWorkspace: createProgressWorkspaceReader(model, plan),
        readSnapshot: (currentWorkspace) => readProgressSnapshot(currentWorkspace),
        terminalSize: () => ({
          columns: process.stdout.columns ?? DEFAULT_TERMINAL_WIDTH,
          rows: process.stdout.rows ?? DEFAULT_TERMINAL_ROWS,
        }),
        now: Date.now,
        setRawMode: (enabled) => process.stdin.setRawMode?.(enabled),
        // The header highlights exactly the set the run may execute. Omitting
        // -P targets every package, so every row is a target; an explicit
        // selection is resolved here or, for a workspacify-first run, through
        // the display callback once the stage publishes packages.
        highlightAllPackages: !packageScopeRequest.given,
        highlightPackages: resolvedPackageScope?.kind === "selected"
          ? resolvedPackageScope.names
          : [],
        // Only the watcher has a durable -S identity; a volatile run omits SID.
        ...(watcherSession === undefined ? {} : { sessionId: watcherSession.sessionId }),
      })
    : null;
  if (renderer !== null) setAgentStderrSink((text) => renderer.writeStderr(text));

  let keypressHandler: ((text: string, key: readline.Key) => void) | null = null;
// [::TICKET::] PX-408 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-408 --for-spec --no-implementation-order`.
  function onResize(): void {
    lifecycle.resize();
  }
  // [::TICKET::] PX-408 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-408 --for-spec --no-implementation-order`.
  const lifecycle = new DisplayLifecycle({
    renderer,
    dashboard,
    detachInput: () => {
      if (keypressHandler !== null) process.stdin.off("keypress", keypressHandler);
      process.removeListener("SIGWINCH", onResize);
    },
    terminalWidth: () => process.stdout.columns ?? DEFAULT_TERMINAL_WIDTH,
    exit: (code) => process.exit(code) as never,
  });
  if (dashboard !== null && process.stdin.isTTY === true) {
    readline.emitKeypressEvents(process.stdin);
    keypressHandler = (_text, key) => {
      dashboard.handleKeypress(key?.name ?? "", key?.ctrl === true);
      if (key?.ctrl === true && key.name === "c") lifecycle.shutdown(0);
    };
    process.stdin.on("keypress", keypressHandler);
    process.on("SIGWINCH", onResize);
  }
  process.once("exit", () => lifecycle.stop());

  const display: DisplayHooks | undefined = renderer === null
    ? undefined
    : {
        onUpdate: (update) => renderer.handle(toDisplayEvent(update)),
        onFlush: () => renderer.flush(),
        onPackageStart: (packageName) => dashboard?.follow(packageName),
        // [::TICKET::] PX-449 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-449 --for-spec --no-implementation-order`.
        onCommandStart: (packageName, command, ticketKey) =>
          dashboard?.setActivity({ packageName, command, ticketKey }),
        // [::TICKET::] PX-449 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-449 --for-spec --no-implementation-order`.
        onCommandEnd: () => dashboard?.setActivity(null),
        onPackageScopeResolved: (packageNames) =>
          dashboard?.setHighlightPackages(packageNames),
      };
  dashboard?.start();
  if (runtimeDependencies.message !== "") {
    process.stderr.write(runtimeDependencies.message);
  }

  process.stdout.write("conver.js — ワークスペース処理を開始します\n");
  process.stdout.write(`  workspace=${model.name}\n`);
  process.stdout.write(`  packages=${model.packages.length}\n`);
  process.stdout.write(`  targetPackages=${formatTargetPackages(options.packages)}\n`);
  process.stdout.write(`  mode=${options.mode}\n`);
  process.stdout.write(`  model=${options.model}\n`);
  process.stdout.write(`  baseUrl=${options.baseUrl}\n`);
  process.stdout.write(`  maxCount=${options.maxCount}\n`);
  process.stdout.write(`  resolveEvery=${options.resolveEvery}\n`);
  process.stdout.write(`  pushEnabled=${options.pushEnabled}\n`);
  process.stdout.write(`  timeoutMs=${options.timeoutMs}\n`);
  process.stdout.write(`  noFind=${options.noFind}\n`);
  process.stdout.write(`  maxFindRounds=${options.maxFindRounds}\n`);
  process.stdout.write(`  tasks=${options.tasks ?? "(default)"}\n`);
  process.stdout.write(`  watcherConfig=${options.watcherConfig}\n`);

  try {
    if (options.watcherConfig) {
      if (watcherConfig === undefined) {
        process.stderr.write("conver.js — watcher config was not loaded\n");
        lifecycle.shutdown(1);
        return;
      }
      let result: WatcherModeOutcome | undefined;
      let threw = false;
      try {
        result = await runWatcherMode({
          cli: options,
          plan,
          model,
          display,
          config: watcherConfig,
          packageScopeRequest,
          ...(resolvedPackageScope === undefined ? {} : { resolvedPackageScope }),
          ...(watcherSession === undefined ? {} : { sessionRuntime: watcherSession }),
        });
      } catch (error) {
        threw = true;
        throw error;
      } finally {
        if (watcherSession !== undefined) {
          closeWatcherSession(
            watcherSession,
            threw ? "error" : result?.outcome ?? "terminated",
            result?.detail,
          );
        }
      }
      // The scheduler and dashboard have already been released; exit through
      // the shared shutdown path so stdin listeners do not keep the process up.
      // A config error already exited with 1 and must not be re-exited as 0
      // when process.exit is replaced by a test double.
      if (result?.outcome === "terminated" || result?.outcome === "endpoint") lifecycle.shutdown(0);
      else if (result?.outcome === "stopped") lifecycle.shutdown(1);
    } else if (usesImplementationGroupPlan) {
      await runNormalMode(options, model, display, resolvedPackageScope, volatileSession);
    } else {
      let directRepairRetries = 0;
      let directRepairDirective: string | undefined;
      for (;;) {
        let outcome: StageModeOutcome;
        try {
          outcome = await runStageMode({
            cli: options,
            plan,
            root: model.root,
            initialModel: model,
            display,
            packageScopeRequest,
            ...(resolvedPackageScope === undefined ? {} : { resolvedPackageScope }),
            ...(directRepairDirective === undefined ? {} : { initialRepairDirective: directRepairDirective }),
            ...(volatileSession === undefined ? {} : { sessionRuntime: volatileSession }),
          });
        } catch (error) {
          outcome = { reason: "repair-required", detail: stopDetailFromThrown(error) };
        }
        if (outcomeNeedsRepairLoop(outcome.reason)) {
          const detail = outcome.detail;
          const failureCode = detail?.code ?? outcome.reason;
          const classification = classifyFailureForRepair({
            code: failureCode,
            message: detail?.reason ?? outcome.reason,
            stage: detail?.stage ?? null,
            packageId: detail?.packageId ?? null,
          });
          if (classification.kind === "stop") {
            process.stdout.write(`${formatRepairAuditLine({
              code: failureCode,
              classification: classification.kind,
              repairId: classification.repairId,
              attempt: directRepairRetries + 1,
              result: "stopped",
            })}\n`);
            if (detail !== undefined) {
              if (detail.diagnostic !== undefined) {
                process.stderr.write(`${formatDiagnostic(detail.diagnostic)}\n`);
              }
              process.stderr.write(`${formatStopDetail(detail, model.name)}\n`);
            } else {
              process.stderr.write(`conver.js — stage stopped: ${outcome.reason}\n`);
            }
            lifecycle.shutdown(1);
            break;
          }
          directRepairRetries += 1;
          process.stdout.write(`${formatRepairAuditLine({
            code: failureCode,
            classification: classification.kind,
            repairId: classification.repairId,
            attempt: directRepairRetries,
            result: "no-op",
          })}\n`);
          if (detail?.diagnostic !== undefined) {
            process.stdout.write(`${formatDiagnostic(detail.diagnostic)}\n`);
          }
          directRepairDirective = repairDirectiveFromStopDetail(detail) ?? directRepairDirective;
          const delayMs = computeOnceRepairDelayMs(directRepairRetries, Math.random());
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          continue;
        }
        if (!isSettledReason(outcome.reason)) {
          if (outcome.detail !== undefined) {
            if (outcome.detail.diagnostic !== undefined) {
              process.stderr.write(`${formatDiagnostic(outcome.detail.diagnostic)}\n`);
            }
            process.stderr.write(`${formatStopDetail(outcome.detail, model.name)}\n`);
          } else {
            process.stderr.write(`conver.js — stage stopped: ${outcome.reason}\n`);
          }
          lifecycle.shutdown(1);
        }
        break;
      }
    }
  } catch (error) {
    if (error instanceof LoopStoppedError) {
      process.stderr.write(`conver.js — ${formatStopContext(error.context)}\n`);
      lifecycle.shutdown(1);
    } else if (error instanceof StageEngineError) {
      const detail = stopDetailFromStageError(error);
      process.stderr.write(
        `conver.js — stage error [${error.code}]: ${formatStopDetail(detail, model.name)}\n`,
      );
      lifecycle.shutdown(1);
    } else if (error instanceof SessionFatalError) {
      process.stderr.write(
        `conver.js — session fatal [${error.code}]: ${error.message}\n`,
      );
      lifecycle.shutdown(1);
    } else if (error instanceof PackageSelectionError || error instanceof PackageScopeError) {
      process.stderr.write(
        `conver.js — package selection failed: ${error.message}` +
          (error instanceof PackageSelectionError && error.candidates.length > 0
            ? ` (candidates: ${error.candidates.join(", ")})\n`
            : "\n"),
      );
      lifecycle.shutdown(1);
    } else {
      process.stderr.write(
        `conver.js — fatal: ${error instanceof Error ? error.message : String(error)}\n`,
      );
      lifecycle.shutdown(1);
    }
  } finally {
    // Normal completion must release the poll timer; watcher mode exits via
    // shutdown(), whose exit handler also stops the dashboard. The proxy
    // stops here on every return path and again on process exit (idempotent).
    metaProxy?.stop();
    lifecycle.stop();
  }
}

// main() の実行は entry.ts が行う（esbuild バンドル用エントリポイント）
