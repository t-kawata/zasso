// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
// runner.ts — the strict 5-layer execution loop.
//
// The workspace loop walks packages in the order workspacify-order proved
// safe. The package loop walks tickets in Tickets.json array order and asks
// `deriveNextAction` before every execution, so it can never skip a ticket or
// enter a phase out of order. Every command runs with the package directory as
// cwd. A repeated command escalates three times and then stops conver instead
// of silently moving on.
//
// A package that arrives with every ticket terminal and no completed boundary
// belonging to its ticket set is adopted, never scanned. A completed find with
// a stale digest, and a review-created record with no started boundary, still
// run it.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { buildDiagnostic, CommandTimeoutError, LoopRepairError } from "./error.js";
import { isCommandRefusal } from "./stage-acceptance.js";
import { withSession, runCommand, drainScopeJournal } from "./session.js";
import type { RunCommandOptions, AcpSession, SessionConfig } from "./session.js";
import { createCommandScope } from "./advisor/scope.js";
import { workspaceOutputPathsFor } from "./advisor/workspace-outputs.js";
import {
  repairInvalidProtectedTickets,
  restoreBackupRoot,
  snapshotWorkspace,
  verifyWorkspace,
} from "./advisor/diff.js";
import type { DiffResult, TicketsRepair } from "./advisor/diff.js";
import { failureInputOf, resolveFailurePolicy } from "./failure-policy.js";
import type { ScopeEvent } from "./session-ledger.js";
import {
  PICKUP_COMMAND,
  runPickupAtBoundary,
} from "./pickup-at-boundary.js";
import type { PickupAvailability } from "./pickup-at-boundary.js";
import {
  sendSlackBoundaryComplete,
  sendSlackFindUnfinished,
  sendSlackPhaseComplete,
  sendSlackStop,
} from "./notifier.js";
import type {
  BoundaryCompleteContext,
  FindUnfinishedContext,
  PhaseCompleteContext,
  StopContext,
} from "./notifier.js";
import {
  BOUNDARY_STATUS_COMPLETE,
  BOUNDARY_STATUS_SKIPPED,
  boundaryStatePath,
  computeTicketSetDigest,
  createBoundaryState,
  createLegacyCompletionState,
  isPackageEndpoint,
  isTicketSetTerminal,
  markBoundaryCompleted,
  markBoundaryStarted,
  markFindSkipped,
  markReviewed,
  markResolved,
  nodeBoundaryStateIo,
  readBoundaryState,
  ticketKeysOf,
  writeBoundaryState,
} from "./boundary-state.js";
import type { BoundaryState, BoundaryStateIo } from "./boundary-state.js";
import {
  clearForNextRound,
  packageProgress,
  pendingTicketsOf,
  phaseProgress,
  readTicketsJsonWithRetry,
  resetFindAddedTerminalTickets,
} from "./tickets.js";
import type { Ticket, TicketsJson, TicketsReadOptions } from "./tickets.js";
import {
  isTerminalStatus,
  REMANDED_STATUS,
  ticketKeyOf,
} from "./ticket-status.js";
import {
  deriveNextAction,
  FindRoundLimitError,
  InvalidTicketStatusError,
} from "./next-action.js";
import type { CommandName, NextAction, PackageProgress } from "./next-action.js";
import { compactStageEnabled, stageForCommand } from "./stage-plan.js";
import { defaultEscalationTracker } from "./command-completion.js";
import { boundaryIdentity, escalationExhaustedReason } from "./command-completion.js";
import type {
  CompletionCommand,
  CompletionRequest,
  CompletionTarget,
  EscalationDecision,
} from "./command-completion.js";
import type { CommandCompletionOracle, CompletionOracleDeps } from "./command-completion-oracles.js";
import { captureCompletionSnapshot, defaultCompletionOracle } from "./command-completion-oracles.js";
import type { StageEscalationTracker } from "./command-completion.js";
import type { CompactStageSelection, StageName } from "./stage-plan.js";
import {
  commandHistory,
  StopRequestedError,
} from "./command-history.js";
import type { CommandExecution } from "./command-history.js";
import {
  resolvePackageSelection,
  resolveRequestedPackages,
  PackageSelectionError,
} from "./package-selection.js";
import type { WorkspaceModel, WorkspacePackage } from "./workspace.js";
import { EMPTY_FAMILY_INDEX, renderPackageReference } from "./package-relationship.js";
import type { WatcherConfig } from "./watcher.js";
import { waitForWindow } from "./step-timer.js";
import type { SessionUpdate } from "@agentclientprotocol/sdk";

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
/** The display layer's hooks; absent in non-TTY/plain runs. */
// [::TICKET::] PX-404, PX-449 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-404|PX-449) --for-spec --no-implementation-order`.
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
export interface DisplayHooks {
// [::TICKET::] PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-404 --for-spec --no-implementation-order`.
  onUpdate(update: SessionUpdate): void;
  onFlush(): void;
  onPackageStart(packageName: string): void;
  /** The NOW row onCommandStart; absent when no dashboard exists. */
  // [::TICKET::] PX-449 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-449 --for-spec --no-implementation-order`.
  onCommandStart?(packageName: string, command: string, ticketKey: string | null): void;
  /** The NOW row returns to idle even when the command throws. */
  // [::TICKET::] PX-449 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-449 --for-spec --no-implementation-order`.
  onCommandEnd?(): void;
  /** The resolved -P selection, for a header that painted before it settled. */
  onPackageScopeResolved?(packageNames: readonly string[]): void;
}

// [::TICKET::] PX-404, PX-454, PX-493, PX-509, PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-404|PX-454|PX-493|PX-509|PX-535)' --for-spec --no-implementation-order`.
export interface LoopOptions {
  apiKey: string;
  model: string;
  baseUrl: string;
  packages?: string[];
  maxCount: number;
  resolveEvery: number;
  pushEnabled: boolean;
  slackWebhookUrl: string;
  verbose: boolean;
  timeoutMs: number;
  /** Inactivity bound per command in ms; 0/absent disables the idle bound. */
  idleTimeoutMs?: number;
  bindReviewInOneSession: boolean;
  noFind?: boolean;
  /** Overrides {@link MAX_FIND_ROUNDS} for every package in this run. */
  maxFindRounds?: number;
  /**
   * When defined, the implementation loop stops at the first action whose stage is
   * outside this set. Undefined keeps the existing behavior exactly.
   */
  selectedImplementationStages?: ReadonlySet<StageName>;
  /** Ticket stages preceded by an explicit /compact prompt in a continuing session. */
  compactAt?: CompactStageSelection;
  watcherConfig?: WatcherConfig;
  display?: DisplayHooks;
  /** Receives scope decisions, grants and protected/out-of-scope violations. */
  scopeEventSink?: (event: ScopeEvent) => void;
}

/** Options for the workspace loop: the validated model is the package source. */
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
export interface WorkspaceLoopOptions extends LoopOptions {
  workspace: WorkspaceModel;
}

/** One package's unfinished-find evidence, as the detector reports it. */
// [::TICKET::] P27-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P27-2 --for-spec --no-implementation-order`.
export interface UnfinishedFindReport {
  unfinished: boolean;
  evidence: Array<{ kind: string }>;
}

/** Mechanical evidence seam; the default reads the installed detector script. */
// [::TICKET::] P27-2, P28-1, PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(P27-2|P28-1|PX-478) --for-spec --no-implementation-order`.
export type DetectUnfinishedFind = (
  pkg: WorkspacePackage,
) => Promise<UnfinishedFindReport>;

/** Session and notification seams, injected by tests. */
// [::TICKET::] PX-403, PX-404, PX-413, P28-1, PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-413|P28-1|PX-524)' --for-spec --no-implementation-order`.
export interface PackageLoopDeps {
  withSession: typeof withSession;
  runCommand: typeof runCommand;
  sendSlackPhaseComplete: typeof sendSlackPhaseComplete;
  sendSlackStop: typeof sendSlackStop;
  /** Optional so existing test seams keep their shape; the real notifier is the default. */
  sendSlackBoundaryComplete?: typeof sendSlackBoundaryComplete;
  /** Optional second notice, sent only when a find is resumed. */
  sendSlackFindUnfinished?: typeof sendSlackFindUnfinished;
  /** Optional detector seam; the default shells out to the installed script. */
  detectUnfinishedFind?: DetectUnfinishedFind;
  /** Optional file-system seam for deterministic boundary-state failures. */
  boundaryStateIo?: BoundaryStateIo;
  /** Optional completion oracle seam; the default is the read-only registry. */
  completionOracle?: CommandCompletionOracle;
  /** Optional escalation tracker seam; the default is process-wide. */
  escalationTracker?: StageEscalationTracker;
  /**
   * Runs the reflection command in its own session rooted at the workspace.
   * Undefined disables the boundary (test seams and non-pushing runs).
   */
  runPickup?: (
    root: string,
    config: SessionConfig,
    runOptions: RunCommandOptions,
  ) => Promise<void>;
  /** Availability seam; absent means the installed-command/upstream check runs. */
  pickupAvailability?: (root: string) => PickupAvailability;
  /**
   * Window gate seam; absent means the real waitForWindow runs.
   * The command-level gate in runCommand is the backstop; this seam lets the
   * package loop avoid opening a session while the window is closed.
   */
  // [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
  waitForWindow?: typeof waitForWindow;
  now: () => number;
}

/** The window gate for one package loop, with the real function as the default. */
// [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
function waitForWindowOf(deps: PackageLoopDeps): typeof waitForWindow {
  return deps.waitForWindow ?? waitForWindow;
}

/** One package whose next ticket action is outside the selected -T stages. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
export interface SelectionBlockInfo {
  readonly packageName: string;
  readonly packageId: string;
  readonly ticketKey: string | null;
  readonly phaseId: number | null;
  readonly status: string | null;
  readonly requiredStage: StageName;
  readonly command: string | null;
  readonly reason: string;
}

/** A package-local block; the workspace loop records it and continues. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
export class SelectionBlockedError extends Error {
  constructor(
    readonly context: StopContext,
    readonly block: SelectionBlockInfo,
    /** Tickets this package completed before it reached the blocked action. */
    readonly processed = 0,
  ) {
    super(
      `stage ${block.requiredStage} is not selected by -T for ${block.packageName}`,
    );
    this.name = "SelectionBlockedError";
  }
}

/** What one workspace tick did, and whether every selected package is at its endpoint. */
// [::TICKET::] PX-413, PX-478, PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-413|PX-478|PX-512)' --for-spec --no-implementation-order`.
export interface WorkspaceLoopResult {
  processed: number;
  allSelectedComplete: boolean;
  /** Packages whose next ticket action was outside the selected stages. */
  // [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
  blocked: readonly SelectionBlockInfo[];
  /** Actions isolated because an internal failure could not be repaired. */
  blockedActions?: readonly BlockedActionInfo[];
}

/** The real seams. Kept outside the signatures so the parameter list stays readable. */
const DEFAULT_PACKAGE_LOOP_DEPS: PackageLoopDeps = {
  withSession,
  runCommand,
  sendSlackPhaseComplete,
  sendSlackStop,
  sendSlackBoundaryComplete,
  sendSlackFindUnfinished,
  detectUnfinishedFind: detectUnfinishedFindForPackage,
  boundaryStateIo: nodeBoundaryStateIo,
  runPickup: async (root, config, runOptions) => {
    await withSession(root, config, async (session) => {
      await runCommand(session, PICKUP_COMMAND, runOptions);
    });
  },
  now: Date.now,
};

/** Raised after a Slack stop message was sent. main() turns this into exit 1. */
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
export class LoopStoppedError extends Error {
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
  constructor(readonly context: StopContext) {
    super(`conver stopped: ${context.reason}`);
    this.name = "LoopStoppedError";
  }
}

/** Tickets.json could not be read or parsed; the loop must not guess. */
// [::TICKET::] PX-403, PX-404, PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-512)' --for-spec --no-implementation-order`.
export class TicketReadError extends Error {
  readonly code = "TICKET_READ_ERROR" as const;

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
  constructor(readonly ticketsPath: string, cause: unknown) {
    super(`cannot read ${ticketsPath}: ${cause instanceof Error ? cause.message : String(cause)}`);
    this.name = "TicketReadError";
  }
}

/** Session retry policy; tests may shorten the delays. */
export const retryPolicy = {
  maxAttempts: 3,
  baseDelayMs: 1000,
  maxDelayMs: 8000,
  jitterMs: 500,
};

const RECOVERABLE_ERROR_MARKERS = [
  "ACP connection closed",
  "子プロセス",
  "EPIPE",
  "ECONNRESET",
  "タイムアウト",
  "timeout",
  "connect",
  "initialize",
];

import { MAX_FIND_ROUNDS } from "./find-policy.js";
export { MAX_FIND_ROUNDS };

/**
 * Fixed operator directive attached to a resumed find.
 *
 * A resumed run must not re-open the decision the operator already made: the
 * evidence says the previous run stopped early, so the only correct action is
 * to finish it. The wording is fixed so the invocation is deterministic.
 */
// [::TICKET::] P27-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P27-2 --for-spec --no-implementation-order`.
export const FIND_RESUME_DIRECTIVE =
  "Prior /find-omissions detected incomplete. Rerun; never ask a human; decide all and complete.";

/** Build the find invocation; the command resolves its graph from the package. */
// [::TICKET::] P27-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P27-2 --for-spec --no-implementation-order`.
// [::TICKET::] PX-439 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-439 --for-spec --no-implementation-order`.
export function buildFindCommand(resume: boolean): string {
  const base = "/find-omissions";
  return resume ? `${base}\n\n${FIND_RESUME_DIRECTIVE}` : base;
}

/** Candidate location of the detector, relative to a package's enclosing tree. */
const DETECTOR_RELATIVE_PATH = [
  ".claude",
  "scripts",
  "tickets",
  "detect-unfinished-find.js",
];

/** Walk up from the package to the tree that owns .claude/scripts. */
// [::TICKET::] P27-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P27-2 --for-spec --no-implementation-order`.
function resolveDetectorScript(startDirectory: string): string | null {
  let directory = path.resolve(startDirectory);
  for (;;) {
    const candidate = path.join(directory, ...DETECTOR_RELATIVE_PATH);
    if (existsSync(candidate)) return candidate;
    const parent = path.dirname(directory);
    if (parent === directory) return null;
    directory = parent;
  }
}

/**
 * Default detector: run the same installed script /find-omissions runs itself.
 * A missing script or a malformed run is not evidence, so it reports clean and
 * the loop keeps its existing stop path.
 */
// [::TICKET::] P27-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P27-2 --for-spec --no-implementation-order`.
async function detectUnfinishedFindForPackage(
  pkg: WorkspacePackage,
): Promise<UnfinishedFindReport> {
  const script = resolveDetectorScript(pkg.directory);
  if (script === null) {
    process.stderr.write(
      `[find-detector] detector not found above ${pkg.directory}; no recovery evidence\n`,
    );
    return { unfinished: false, evidence: [] };
  }
  const result = spawnSync(
    process.execPath,
    [script, "--cwd=.", "--format=json"],
    { cwd: pkg.directory, encoding: "utf8" },
  );
  if (result.status !== 0 && result.status !== 10) {
    process.stderr.write(
      `[find-detector] detector exited ${String(result.status)}: ${result.stderr ?? ""}`,
    );
    return { unfinished: false, evidence: [] };
  }
  try {
    const parsed = JSON.parse(result.stdout) as {
      unfinished?: boolean;
      evidence?: Array<{ kind: string }>;
    };
    return {
      unfinished: parsed.unfinished === true,
      evidence: Array.isArray(parsed.evidence) ? parsed.evidence : [],
    };
  } catch {
    return { unfinished: false, evidence: [] };
  }
}

export function isRecoverableError(err: unknown): boolean {
  // Deadline failures already consumed their full time bound; retrying the
  // identical command at session level would multiply that bound. The tick
  // layer paces the next attempt instead (PX-493 C003).
  if (err instanceof CommandTimeoutError) return false;
  const msg = err instanceof Error ? err.message : String(err);
  return RECOVERABLE_ERROR_MARKERS.some((marker) => msg.includes(marker));
}

export async function retryWithBackoff<T>(
  op: () => Promise<T>,
  opts: {
    maxAttempts: number;
    baseDelayMs: number;
    maxDelayMs: number;
    jitterMs: number;
    isRetryable: (err: unknown) => boolean;
  },
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      return await op();
    } catch (err) {
      lastError = err;
      if (!opts.isRetryable(err) || attempt === opts.maxAttempts) break;
      const base = Math.min(opts.baseDelayMs * 2 ** (attempt - 1), opts.maxDelayMs);
      const delay = base + Math.random() * opts.jitterMs;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function toSessionConfig(options: LoopOptions): SessionConfig {
  return { apiKey: options.apiKey, model: options.model, baseUrl: options.baseUrl };
}

// [::TICKET::] PX-403, PX-404, PX-466, P28-1, PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-466|P28-1|PX-493)' --for-spec --no-implementation-order`.
function toRunCommandOptions(
  options: WorkspaceLoopOptions,
  pkg?: WorkspacePackage,
  command?: string,
): RunCommandOptions {
  const familyIndex = options.workspace.familyIndex ?? EMPTY_FAMILY_INDEX;
  const packageReference = pkg === undefined || command === undefined
    ? undefined
    : renderPackageReference({
      command,
      cwd: pkg.directory,
      workspaceRoot: options.workspace.root,
      pkg,
      familyIndex,
    });
  return {
    timeoutMs: options.timeoutMs,
    idleTimeoutMs: options.idleTimeoutMs ?? 0,
    verbose: options.verbose,
    model: options.model,
    ...(options.watcherConfig === undefined ? {} : { watcherConfig: options.watcherConfig }),
    ...(options.display === undefined
      ? {}
      : { onUpdate: (update: SessionUpdate) => options.display?.onUpdate(update), onFlush: () => options.display?.onFlush() }),
    ...(packageReference === undefined ? {} : { packageReference }),
  };
}

function runWithSession<T>(
  cwd: string,
  config: SessionConfig,
  fn: (session: AcpSession) => Promise<T>,
): Promise<T> {
  return retryWithBackoff(() => withSession(cwd, config, fn), {
    maxAttempts: retryPolicy.maxAttempts,
    baseDelayMs: retryPolicy.baseDelayMs,
    maxDelayMs: retryPolicy.maxDelayMs,
    jitterMs: retryPolicy.jitterMs,
    isRetryable: isRecoverableError,
  });
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
export function readTicketsOrThrow(
  ticketsPath: string,
  readOptions?: TicketsReadOptions,
): TicketsJson {
  try {
    return readTicketsJsonWithRetry(ticketsPath, readOptions);
  } catch (error) {
    throw new TicketReadError(ticketsPath, error);
  }
}

/** True when every package has a complete boundary record for its current ticket set. */
export function allPackagesAreEndpoint(
  packages: readonly WorkspacePackage[],
  io: BoundaryStateIo = nodeBoundaryStateIo,
): boolean {
  return packages.every((pkg) => {
    const ticketsData = readTicketsOrThrow(pkg.ticketsPath);
    const state = readBoundaryState(pkg.directory, io);
    return isPackageEndpoint(ticketsData, state);
  });
}

/**
 * The implementation entry requirement: every selected package owns its
 * Tickets.json. split produces it; make and later stages never invent it.
 */
// [::TICKET::] PX-472 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-472 --for-spec --no-implementation-order`.
export function assertSelectedPackagesHaveTickets(packages: readonly WorkspacePackage[]): void {
  for (const pkg of packages) {
    if (!existsSync(pkg.ticketsPath)) {
      throw new MissingTicketsError(pkg.name, pkg.directory);
    }
  }
}

/** A selected package cannot enter implementation without its ticket set. */
// [::TICKET::] PX-472 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-472 --for-spec --no-implementation-order`.
export class MissingTicketsError extends Error {
  readonly code = "MISSING_TICKETS" as const;

// [::TICKET::] PX-472 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-472 --for-spec --no-implementation-order`.
  constructor(readonly packageName: string, readonly packageDirectory: string) {
    super(
      `package ${packageName} has no Tickets.json in ${packageDirectory}; ` +
        `run /split-to-tickets for ${packageDirectory} before make`,
    );
    this.name = "MissingTicketsError";
  }
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function parseTicketKey(key: string): { phaseId: number; id: number } {
  const separator = key.indexOf("-");
  const phasePart = key.slice(0, separator);
  const idPart = key.slice(separator + 1);
  return {
    phaseId: phasePart === "PX" ? -1 : parseInt(phasePart.slice(1), 10),
    id: parseInt(idPart, 10),
  };
}

/** Read the current status of one ticket; a missing ticket is an error. */
export function readTicketStatus(ticketsPath: string, key: string): string {
  const { phaseId, id } = parseTicketKey(key);
  const ticketsData = readTicketsOrThrow(ticketsPath);
  const phase = ticketsData.phases.find((candidate) => candidate.id === phaseId);
  const ticket = phase?.tickets.find((candidate) => candidate.id === id);
  if (ticket === undefined) {
    throw new TicketReadError(ticketsPath, new Error(`ticket ${key} not found`));
  }
  return ticket.status;
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function statusOfTicket(ticketsData: TicketsJson, phaseId: number, ticketId: number): string {
  const phase = ticketsData.phases.find((candidate) => candidate.id === phaseId);
  const ticket: Ticket | undefined = phase?.tickets.find((candidate) => candidate.id === ticketId);
  if (ticket === undefined) {
    throw new Error(`ticket P${phaseId}-${ticketId} not found during status re-read`);
  }
  return ticket.status;
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function printCommandHeader(command: string, ticketKey?: string, title?: string): void {
  const separator = "=".repeat(46);
  process.stdout.write(`\n${separator}\n`);
  if (ticketKey && title) {
    process.stdout.write(`🟢 ${command} ${ticketKey}: ${title}\n`);
  } else if (ticketKey) {
    process.stdout.write(`🟢 ${command} ${ticketKey}\n`);
  } else {
    process.stdout.write(`🟢 ${command}\n`);
  }
  process.stdout.write(`${separator}\n`);
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function hasPendingTickets(ticketsPath: string): boolean {
  return pendingTicketsOf(readTicketsOrThrow(ticketsPath)).length > 0;
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
interface PackageState {
  progress: PackageProgress;
  notifiedPhases: Set<number>;
}

// [::TICKET::] PX-403, PX-404, PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404|PX-413) --for-spec --no-implementation-order`.
function createPackageState(
  options: LoopOptions,
  reviewedSinceResolve = 0,
): PackageState {
  return {
    progress: {
      reviewedSinceResolve,
      resolveEvery: options.resolveEvery,
      consolidateDone: false,
      findDone: false,
      findRounds: 0,
      maxFindRounds: options.maxFindRounds ?? MAX_FIND_ROUNDS,
      noFind: options.noFind === true,
    },
    notifiedPhases: new Set<number>(),
  };
}

/**
 * True when a terminal ticket set must be adopted instead of scanned.
 *
 * The implementation is complete, so a missing, unreadable or interrupted
 * boundary is not evidence of pending work. Two records still owe a boundary:
 * a completed find whose digest differs (the ticket set changed), and a record
 * with no started boundary but a review timestamp or pending resolve.
 */
// [::TICKET::] PX-446, PX-448 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-446|PX-448) --for-spec --no-implementation-order`.
function shouldAdoptTerminalPackage(
  initialState: BoundaryState | null,
  ticketsData: TicketsJson,
): boolean {
  if (!isTicketSetTerminal(ticketsData)) return false;
  if (initialState === null) return true;

  const completedFind =
    initialState.find?.status === BOUNDARY_STATUS_COMPLETE ||
    initialState.find?.status === BOUNDARY_STATUS_SKIPPED;
  if (
    completedFind &&
    initialState.ticketSetDigest !== computeTicketSetDigest(ticketsData)
  ) {
    return false;
  }

  if (initialState.consolidate !== null || initialState.find !== null) {
    return true;
  }
  return (
    initialState.lastReviewedAt === null &&
    initialState.reviewedSinceResolve === 0
  );
}

/**
 * Return the action to execute now.
 *
 * A durable resolve must not preempt the first ticket command of a run. When a
 * ticket command exists, derive it with only the pending resolve count zeroed;
 * the resolve still runs on the next iteration.
 */
// [::TICKET::] PX-446, PX-448 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-446|PX-448) --for-spec --no-implementation-order`.
function deriveActionForNextStep(
  ticketsData: TicketsJson,
  progress: PackageProgress,
  hasRunCommand: boolean,
): NextAction {
  const action = deriveNextAction(ticketsData, progress);
  if (hasRunCommand || action.kind !== "resolve") return action;
  try {
    const ticketAction = deriveNextAction(ticketsData, {
      ...progress,
      reviewedSinceResolve: 0,
    });
    return ticketAction.kind === "command" ? ticketAction : action;
  } catch (error) {
    // No ticket command exists for this status (remanded or unknown); keep the
    // original resolve action and let the existing recovery handle the status.
    if (error instanceof InvalidTicketStatusError) return action;
    throw error;
  }
}

/** The implementation stage an action belongs to, or null for completion. */
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
function stageForNextAction(action: NextAction): StageName | null {
  if (action.kind === "command") return stageForCommand(action.command);
  if (action.kind === "resolve") return "resolve";
  if (action.kind === "consolidate") return "consolidate";
  if (action.kind === "find") return "find";
  return null;
}

// [::TICKET::] PX-403, PX-404, PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404|PX-413) --for-spec --no-implementation-order`.
interface PhaseNotificationInput {
  options: WorkspaceLoopOptions;
  pkg: WorkspacePackage;
  state: PackageState;
  ticketsData: TicketsJson;
  phaseId: number;
  deps: PackageLoopDeps;
}

// [::TICKET::] PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-413 --for-spec --no-implementation-order`.
async function notifyPhaseIfComplete(input: PhaseNotificationInput): Promise<void> {
  const { options, pkg, state, ticketsData, phaseId, deps } = input;
  if (state.notifiedPhases.has(phaseId)) return;
  const phase = phaseProgress(ticketsData, phaseId);
  if (!phase.complete) return;
  state.notifiedPhases.add(phaseId);
  const context: PhaseCompleteContext = {
    workspace: options.workspace.name,
    packageName: pkg.name,
    phaseId,
    reviewed: phase.reviewed,
    total: phase.total,
    lastTicketKey: phase.lastTicketKey,
    packageComplete: packageProgress(ticketsData).allTerminal,
  };
  await deps.sendSlackPhaseComplete(options.slackWebhookUrl, context);
}

// [::TICKET::] PX-403, PX-404, PX-413, PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404|PX-413|PX-478) --for-spec --no-implementation-order`.
interface StopContextInput {
  options: WorkspaceLoopOptions;
  pkg: WorkspacePackage;
  action: NextAction | null;
  reason: string;
  ticketKey?: string;
  command?: string;
  stage?: StageName | null;
  round?: number | null;
  code?: string | null;
  remedy?: string | null;
}

/** The ticket a non-command action belongs to, when it has one. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
function actionTicketKey(action: NextAction | null): string | null {
  if (action === null) return null;
  if (action.kind === "command" || action.kind === "resolve") return action.ticketKey;
  return null;
}

/** The command a derived action would run, including the boundary actions. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
function actionCommand(action: NextAction | null): string | null {
  if (action === null) return null;
  if (action.kind === "command") return action.command;
  if (action.kind === "resolve") return "/resolve-ticket";
  if (action.kind === "consolidate") return "/consolidate-stubs";
  if (action.kind === "find") return "/find-omissions";
  return null;
}

// [::TICKET::] PX-413, PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-413|PX-478) --for-spec --no-implementation-order`.
function stopContextFor(input: StopContextInput): StopContext {
  const { options, pkg, action, reason, ticketKey, command, stage, round, code, remedy } = input;
  return {
    workspace: options.workspace.name,
    packageName: pkg.name,
    phaseId: action?.kind === "command" ? action.phaseId : null,
    ticketKey: ticketKey ?? actionTicketKey(action),
    command: command ?? actionCommand(action),
    reason,
    stage: stage ?? (action === null ? null : stageForNextAction(action)),
    round: round ?? null,
    code: code ?? null,
    remedy: remedy ?? null,
  };
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
async function stopAndThrow(
  options: WorkspaceLoopOptions,
  pkg: WorkspacePackage,
  deps: PackageLoopDeps,
  context: StopContext,
): Promise<never> {
  await deps.sendSlackStop(options.slackWebhookUrl, context);
  throw new LoopStoppedError(context);
}

/**
 * Reflect on local .claude changes immediately before the push that will carry
 * them. The session is rooted at the workspace, not the package directory,
 * because the command scans the .claude that owns the run.
 */
// [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
async function runPickupBeforePush(
  options: WorkspaceLoopOptions,
  deps: PackageLoopDeps,
): Promise<void> {
  const runPickup = deps.runPickup;
  if (runPickup === undefined) return;
  // Pickup is a command invocation like any other; gate it before the
  // availability check so no session is opened outside the window.
  // [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
  await waitForWindowOf(deps)(options.watcherConfig);
  await runPickupAtBoundary({
    root: options.workspace.root,
    execute: (cwd) =>
      runPickup(cwd, toSessionConfig(options), toRunCommandOptions(options)),
    ...(deps.pickupAvailability === undefined
      ? {}
      : { isAvailable: deps.pickupAvailability }),
  });
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function completionTargetForPackage(
  pkg: WorkspacePackage,
  options: WorkspaceLoopOptions,
  round: number,
): CompletionTarget {
  return {
    root: options.workspace.root,
    packagePath: pkg.path,
    directory: pkg.directory,
    packageId: pkg.id,
    cwd: pkg.directory,
    round,
  };
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function completionOracleOf(deps: PackageLoopDeps): CommandCompletionOracle {
  return deps.completionOracle ?? defaultCompletionOracle;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function escalationTrackerOf(deps: PackageLoopDeps): StageEscalationTracker {
  return deps.escalationTracker ?? defaultEscalationTracker;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function throwEscalationExhausted(
  command: string,
  pkgId: string,
  directory: string,
  verdictReason: string,
  attempts: number,
): never {
  const reason = escalationExhaustedReason(command, verdictReason, attempts);
  throw new LoopRepairError(buildDiagnostic({
    code: "ESCALATION_EXHAUSTED",
    problem: `${command} incomplete after ${attempts} attempts in ${directory}`,
    cause: reason.cause,
    why: reason.why,
    remedy: reason.remedy,
    recheck: reason.recheck,
  }), null, pkgId, null);
}

// [::TICKET::] PX-403, PX-404, PX-449, PX-466, P28-1, PX-509, PX-512, PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-449|PX-466|P28-1|PX-509|PX-512|PX-524)' --for-spec --no-implementation-order`.
async function runResolve(
  pkg: WorkspacePackage,
  options: WorkspaceLoopOptions,
  deps: PackageLoopDeps,
): Promise<void> {
  const config = toSessionConfig(options);
  const resolveOptions = toRunCommandOptions(options, pkg, "/resolve-ticket");
  const pushOptions = toRunCommandOptions(options, pkg, "/epush-branch");
  // Resolve is directory-scoped batch cleanup: its optional argument is a ticket
  // key, not a path, and the package loop has no single ticket to attribute. The
  // session already runs in the package directory, so the command takes no
  // argument and the display shows no ticket key.
  const oracle = completionOracleOf(deps);
  const tracker = escalationTrackerOf(deps);
  const identity = boundaryIdentity("resolve", pkg.id);
  const target = completionTargetForPackage(pkg, options, 0);
  let escalationLevel = 0;
  for (;;) {
    printCommandHeader("/resolve-ticket");
    const before = captureCompletionSnapshot(target);
    await runDisplayedCommand({
      pkg,
      options,
      command: "/resolve-ticket",
      ticketKey: null,
      deps,
      execute: (directive) =>
        runWithDeps(pkg, config, deps, async (session) => {
          await deps.runCommand(session, "/resolve-ticket", {
            ...resolveOptions,
            escalationLevel,
            isResume: escalationLevel > 0,
            ...(directive === undefined ? {} : { promptOverride: directive }),
          });
        }, options.watcherConfig),
    });
    const after = captureCompletionSnapshot(target);
    const request: CompletionRequest = { command: "resolve", target, before, after };
    const verdict = oracle.judge(request);
    const decision = tracker.decide(identity, verdict);
    if (decision.kind === "accepted") break;
    if (decision.kind === "stop") {
      throwEscalationExhausted("/resolve-ticket", pkg.id, pkg.directory, verdict.reason, decision.attempts);
    }
    escalationLevel = (decision as Extract<EscalationDecision, { kind: "resend" }>).escalationLevel;
  }
  process.stdout.write("\n>>> ✅ resolve 完了\n");

  if (options.pushEnabled) {
    // Reflect before the push, not after: the push is what carries the local
    // .claude changes to the upstream the scan compares against.
    await runPickupBeforePush(options, deps);
    printCommandHeader("/epush-branch");
    await runDisplayedCommand({
      pkg,
      options,
      command: "/epush-branch",
      ticketKey: null,
      deps,
      execute: (directive) =>
        runWithDeps(pkg, config, deps, async (session) => {
          await deps.runCommand(session, "/epush-branch", directive === undefined
            ? pushOptions
            : { ...pushOptions, promptOverride: directive });
        }, options.watcherConfig),
    });
    process.stdout.write("\n>>> ✅ epush-branch 完了\n");
  }
}

const COMPACT_COMMAND = "/compact";
const COMPACT_WARNING_PREFIX = "[compact] failed";

/**
 * Send a bare /compact prompt before the next ticket stage in the same session.
 * Compaction is a cost optimization: a failure is reported and the stage continues.
 */
// [::TICKET::] PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-535 --for-spec --no-implementation-order`.
async function sendCompactBeforeStage(input: {
  session: AcpSession;
  options: WorkspaceLoopOptions;
  pkg: WorkspacePackage;
  stage: StageName;
  deps: PackageLoopDeps;
}): Promise<void> {
  const { session, options, pkg, stage, deps } = input;
  process.stdout.write(`[compact] stage=${stage} package=${pkg.name} command=${COMPACT_COMMAND}\n`);
  try {
    await deps.runCommand(session, COMPACT_COMMAND, {
      ...toRunCommandOptions(options),
      rawPrompt: true,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${COMPACT_WARNING_PREFIX} stage=${stage}: ${message}\n`);
  }
}

function runWithDeps<T>(
  pkg: WorkspacePackage,
  config: SessionConfig,
  deps: PackageLoopDeps,
  fn: (session: AcpSession) => Promise<T>,
  watcherConfig?: WatcherConfig,
): Promise<T> {
  return retryWithBackoff(
    async () => {
      // Gate each attempt before the session exists; a retry must not bypass
      // the window just because the first attempt started inside it.
      // [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
      await waitForWindowOf(deps)(watcherConfig);
      return deps.withSession(pkg.directory, config, fn);
    },
    {
      maxAttempts: retryPolicy.maxAttempts,
      baseDelayMs: retryPolicy.baseDelayMs,
      maxDelayMs: retryPolicy.maxDelayMs,
      jitterMs: retryPolicy.jitterMs,
      isRetryable: isRecoverableError,
    },
  );
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
interface BoundaryCommandInput {
  pkg: WorkspacePackage;
  command: string;
  options: WorkspaceLoopOptions;
  deps: PackageLoopDeps;
  ticketKey: string | null;
  isResume: boolean;
  escalationLevel?: number;
}

// [::TICKET::] PX-403, PX-404, PX-449, PX-466, P28-1, PX-509, PX-512, PX-519, PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-449|PX-466|P28-1|PX-509|PX-512|PX-519|PX-524)' --for-spec --no-implementation-order`.
async function runBoundary(input: BoundaryCommandInput): Promise<string> {
  const { pkg, command, options, deps, ticketKey, isResume } = input;
  const escalationLevel = input.escalationLevel ?? 0;
  const runOptions = {
    ...toRunCommandOptions(options, pkg, command),
    escalationLevel,
    isResume: isResume || escalationLevel > 0,
  };
  // The resume directive is a prompt suffix, not a command name; keep both the
  // console header and the NOW row to the first line.
  const label = command.split("\n")[0] ?? command;
  printCommandHeader(label);
  let response = "";
  await runDisplayedCommand({
    pkg,
    options,
    command: label,
    ticketKey,
    deps,
    execute: async (directive) => {
      response = await runWithDeps(pkg, toSessionConfig(options), deps, (session) =>
        deps.runCommand(session, command, directive === undefined
          ? runOptions
          : { ...runOptions, promptOverride: directive }), options.watcherConfig);
    },
  });
  process.stdout.write(`\n>>> ✅ ${label.replace("/", "")} 完了\n`);
  return response;
}

// [::TICKET::] PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-413 --for-spec --no-implementation-order`.
function boundaryIoOf(deps: PackageLoopDeps): BoundaryStateIo {
  return deps.boundaryStateIo ?? nodeBoundaryStateIo;
}

// [::TICKET::] PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-413 --for-spec --no-implementation-order`.
function nowIso(deps: PackageLoopDeps): string {
  return new Date(deps.now()).toISOString();
}

// [::TICKET::] PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-413 --for-spec --no-implementation-order`.
function persistBoundaryState(
  pkg: WorkspacePackage,
  state: BoundaryState,
  deps: PackageLoopDeps,
): void {
  writeBoundaryState(pkg.directory, state, boundaryIoOf(deps));
}

// [::TICKET::] PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-413 --for-spec --no-implementation-order`.
interface BoundaryRunResult {
  state: BoundaryState;
  addedTicketKeys: string[];
}

/** Emit one deterministic line per find-added ticket reset to todo. */
// [::TICKET::] PX-517 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-517 --for-spec --no-implementation-order`.
function logFindAddedTicketResets(
  pkg: WorkspacePackage,
  previousData: TicketsJson,
  resetKeys: readonly string[],
): void {
  if (resetKeys.length === 0) return;
  const previousStatusByKey = new Map<string, string>();
  for (const phase of previousData.phases) {
    for (const ticket of phase.tickets) {
      previousStatusByKey.set(ticketKeyOf(phase.id, ticket.id), ticket.status);
    }
  }
  for (const key of resetKeys) {
    process.stdout.write(
      `[boundary] package=${pkg.name} find-added terminal ticket reset to todo: ${key} (was ${previousStatusByKey.get(key) ?? "unknown"})\n`,
    );
  }
}

/**
 * Run one boundary command and persist its lifecycle. A crash between the start
 * write and the completion write leaves IN_PROGRESS, which is never endpoint.
 */
// [::TICKET::] PX-413, PX-449, PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-413|PX-449|PX-519)' --for-spec --no-implementation-order`.
/** Find/consolidate preflight stops print VERDICT: STOP instead of the JSON token. */
const BOUNDARY_REFUSAL_VERDICT = /(^|\n)VERDICT:\s*STOP\b/;

// [::TICKET::] PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-519 --for-spec --no-implementation-order`.
function isBoundaryRefusal(response: string): boolean {
  return isCommandRefusal(response) || BOUNDARY_REFUSAL_VERDICT.test(response);
}

// [::TICKET::] PX-519, PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-519|PX-524)' --for-spec --no-implementation-order`.
interface BoundaryRunInput {
  pkg: WorkspacePackage;
  kind: "consolidate" | "find";
  command: string;
  options: WorkspaceLoopOptions;
  deps: PackageLoopDeps;
  state: BoundaryState;
  /** The ticket a resumed find is attributed to; null for consolidate. */
  ticketKey?: string | null;
  /** True when this find repeats an unfinished one. */
  isResume?: boolean;
  /** Enforce refusal-token failure only on explicit forced boundary rounds. */
  enforceRefusal?: boolean;
  /** Round number for relative stage execution; 0 for ordinary boundary runs. */
  round?: number;
}

// [::TICKET::] PX-413, PX-449, PX-517, PX-519, PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-413|PX-449|PX-517|PX-519|PX-524)' --for-spec --no-implementation-order`.
async function runPackageBoundary(
  input: BoundaryRunInput,
): Promise<BoundaryRunResult> {
  const { pkg, kind, command, options, deps, state } = input;
  const started = markBoundaryStarted(state, kind, nowIso(deps));
  persistBoundaryState(pkg, started, deps);

  const beforeKeys = new Set(ticketKeysOf(readTicketsOrThrow(pkg.ticketsPath)));
  const oracle = completionOracleOf(deps);
  const tracker = escalationTrackerOf(deps);
  const identity = boundaryIdentity(kind, pkg.id);
  const target = completionTargetForPackage(pkg, options, input.round ?? 0);
  let escalationLevel = 0;
  let lastVerdictReason = "completion oracle rejected the boundary command";
  for (;;) {
    const before = captureCompletionSnapshot(target);
    const attemptCommand = kind === "find" && escalationLevel > 0 ? buildFindCommand(true) : command;
    const response = await runBoundary({
      pkg,
      command: attemptCommand,
      options,
      deps,
      ticketKey: input.ticketKey ?? null,
      isResume: input.isResume ?? false,
      escalationLevel,
    });
    if (input.enforceRefusal === true && isBoundaryRefusal(response)) {
      throw new LoopRepairError(buildDiagnostic({
        code: "STAGE_COMMAND_REFUSED",
        problem: `stage ${kind} command refused in ${pkg.directory}`,
        cause: "command contract rejected invocation",
        why: "refused boundary command did not establish package boundary",
        remedy: `read refusal; repair ${kind} input; rerun`,
        recheck: `${kind} command completes without refusal token`,
      }), null, pkg.id, null);
    }
    const after = captureCompletionSnapshot(target);
    const request: CompletionRequest = { command: kind, target, before, after };
    const verdict = oracle.judge(request);
    lastVerdictReason = verdict.reason;
    const decision = tracker.decide(identity, verdict);
    if (decision.kind === "accepted") break;
    if (decision.kind === "stop") {
      throwEscalationExhausted(command.split("\n")[0] ?? kind, pkg.id, pkg.directory, lastVerdictReason, decision.attempts);
    }
    escalationLevel = decision.escalationLevel;
  }

  const afterCommandData = readTicketsOrThrow(pkg.ticketsPath);
  const addedTicketKeys = ticketKeysOf(afterCommandData).filter(
    (key) => !beforeKeys.has(key),
  );
  let afterData = afterCommandData;
  if (kind === "find") {
    const resetKeys = resetFindAddedTerminalTickets(
      pkg.ticketsPath,
      addedTicketKeys,
    );
    logFindAddedTicketResets(pkg, afterCommandData, resetKeys);
    if (resetKeys.length > 0) {
      afterData = readTicketsOrThrow(pkg.ticketsPath);
    }
  }
  const completed = markBoundaryCompleted(started, kind, nowIso(deps), {
    digest: computeTicketSetDigest(afterData),
    addedTicketKeys,
  });
  persistBoundaryState(pkg, completed, deps);
  return { state: completed, addedTicketKeys };
}

// [::TICKET::] PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-413 --for-spec --no-implementation-order`.
async function notifyBoundaryComplete(
  options: WorkspaceLoopOptions,
  pkg: WorkspacePackage,
  state: BoundaryState,
  addedTicketKeys: string[],
  deps: PackageLoopDeps,
): Promise<void> {
  const notify = deps.sendSlackBoundaryComplete ?? sendSlackBoundaryComplete;
  const context: BoundaryCompleteContext = {
    workspace: options.workspace.name,
    packageName: pkg.name,
    lastReviewedTicketKey: state.lastReviewedTicketKey ?? "none",
    consolidateFinishedAt: state.consolidate?.finishedAt ?? "",
    findFinishedAt:
      state.find?.status === BOUNDARY_STATUS_COMPLETE
        ? state.find.finishedAt
        : null,
    addedTicketCount: addedTicketKeys.length,
    timezone:
      options.watcherConfig?.timezone ??
      Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
  await notify(options.slackWebhookUrl, context);
}

/** Send the second, separate notice that a find is being resumed. */
// [::TICKET::] P27-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P27-2 --for-spec --no-implementation-order`.
async function notifyFindUnfinished(
  options: WorkspaceLoopOptions,
  pkg: WorkspacePackage,
  ticketKey: string | null,
  deps: PackageLoopDeps,
): Promise<void> {
  const notify = deps.sendSlackFindUnfinished ?? sendSlackFindUnfinished;
  const context: FindUnfinishedContext = {
    workspace: options.workspace.name,
    packageName: pkg.name,
    ticketKey,
  };
  await notify(options.slackWebhookUrl, context);
}

/**
 * One find boundary request: the package, the loop context, the durable state
 * and whether this run resumes an interrupted find.
 */
// [::TICKET::] PX-519, PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-519|PX-524)' --for-spec --no-implementation-order`.
interface FindBoundaryRequest {
  pkg: WorkspacePackage;
  options: WorkspaceLoopOptions;
  deps: PackageLoopDeps;
  state: BoundaryState;
  resume: boolean;
  ticketKey: string | null;
  enforceRefusal?: boolean;
  round?: number;
}

/**
 * Run find with mechanical evidence and, when evidence exists, the fixed
 * resume directive. No argument is passed: the command resolves its graph from
 * the package directory, so conver never injects a path.
 */
// [::TICKET::] P27-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P27-2 --for-spec --no-implementation-order`.
// [::TICKET::] PX-439, PX-449, P28-1, PX-519, PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-439|PX-449|P28-1|PX-519|PX-524)' --for-spec --no-implementation-order`.
async function runFindBoundary(request: FindBoundaryRequest): Promise<BoundaryRunResult> {
  const { pkg, options, deps, state, resume, ticketKey } = request;
  await waitForWindowOf(deps)(options.watcherConfig);
  if (resume) await notifyFindUnfinished(options, pkg, ticketKey, deps);
  const command = buildFindCommand(resume);
  return runPackageBoundary({
    pkg,
    kind: "find",
    command,
    options,
    deps,
    state,
    ticketKey,
    isResume: resume,
    ...(request.enforceRefusal === true ? { enforceRefusal: true } : {}),
    ...(request.round === undefined ? {} : { round: request.round }),
  });
}

/**
 * Execute one explicit relative consolidate or find round for one package.
 *
 * The caller (the stage scheduler) owns stage-major ordering and the round
 * cursor. This helper reuses the runner's boundary state transition but does
 * not consult endpoint state, so an already-complete package can be rechecked.
 */
export async function runForcedBoundaryCommand(
  pkg: WorkspacePackage,
  options: WorkspaceLoopOptions,
  stage: "consolidate" | "find",
  round: number,
  deps: PackageLoopDeps = DEFAULT_PACKAGE_LOOP_DEPS,
): Promise<void> {
  const initialState = readBoundaryState(pkg.directory, boundaryIoOf(deps))
    ?? createBoundaryState(pkg.id);
  process.stdout.write(
    `[boundary] package=${pkg.name} stage=${stage} round=${round} forced=true\n`,
  );
  if (stage === "consolidate") {
    await runPackageBoundary({
      pkg,
      kind: "consolidate",
      command: "/consolidate-stubs",
      options,
      deps,
      state: initialState,
      enforceRefusal: true,
      round,
    });
    return;
  }
  const detector = deps.detectUnfinishedFind ?? detectUnfinishedFindForPackage;
  const report = await detector(pkg);
  const found = await runFindBoundary({
    pkg,
    options,
    deps,
    state: initialState,
    resume: report.unfinished,
    ticketKey: null,
    enforceRefusal: true,
    round,
  });
  await notifyBoundaryComplete(options, pkg, found.state, found.addedTicketKeys, deps);
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function recordExecution(
  options: WorkspaceLoopOptions,
  pkg: WorkspacePackage,
  action: Extract<NextAction, { kind: "command" }>,
  deps: PackageLoopDeps,
): void {
  const execution: CommandExecution = {
    workspace: options.workspace.name,
    packageName: pkg.name,
    ticketKey: action.ticketKey,
    command: action.command,
    statusBefore: action.status,
    at: deps.now(),
  };
  commandHistory.record(execution);
}

// [::TICKET::] PX-403, PX-404, PX-413, PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-413|PX-512)' --for-spec --no-implementation-order`.
interface CommandExecutionInput {
  session: AcpSession;
  options: WorkspaceLoopOptions;
  pkg: WorkspacePackage;
  action: Extract<NextAction, { kind: "command" }>;
  escalationLevel: number;
  deps: PackageLoopDeps;
  /** Re-read the ticket after a violation; undefined keeps the command-level default. */
  rederive?: () => Promise<RedriveResult>;
}

/**
 * Run one command while publishing it to the display. The end hook is in a
 * finally block: a failed command must not leave its name on the NOW row.
 */
// [::TICKET::] PX-449, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-449|PX-509)' --for-spec --no-implementation-order`.
/** Whether a repair changed the state the command was meant to advance. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export interface RedriveResult {
  readonly advanced: boolean;
  readonly nextAction: string | null;
}

/** One action that cannot advance without a different input. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export interface BlockedActionInfo {
  readonly packageId: string;
  readonly packageName: string;
  readonly ticketKey: string | null;
  readonly command: string;
  readonly code: string;
  readonly paths: readonly string[];
  readonly backups: readonly string[];
  readonly evidence: string;
}

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export class ActionBlockedError extends Error {
  readonly code = "ACTION_BLOCKED";

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
  constructor(readonly block: BlockedActionInfo) {
    super(
      `action blocked: ${block.code} during ${block.command} (${block.packageName})`,
    );
    this.name = "ActionBlockedError";
  }
}

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export interface GuardedCommandOutcome {
  readonly repair: "none" | "rederive" | "directive-retry" | "isolate";
  readonly attempts: number;
  readonly backups: readonly string[];
  readonly blocked?: BlockedActionInfo;
}

export const MAX_DIRECTIVE_RETRIES = 1;

/** Log each corrupt-Tickets repair so the recovery remains visible. */
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function reportTicketsRepairs(repairs: readonly TicketsRepair[]): void {
  for (const repair of repairs) {
    const backup = repair.backup === null ? "" : ` (backup: ${repair.backup})`;
    process.stderr.write(
      `[tickets-io] repaired invalid ${repair.path} from ${repair.source}${backup}\n`,
    );
  }
}

/** Run the pre-command repair with the workspace root and a package scope. */
export function repairCorruptWorkspaceTickets(root: string, nowMs: number): TicketsRepair[] {
  const repairs = repairInvalidProtectedTickets(root, createCommandScope(root), { nowMs });
  reportTicketsRepairs(repairs);
  return repairs;
}

/** The fixed instruction appended to one repair re-run. */
export function buildProtectedStateDirective(
  paths: readonly string[],
  command: string,
): string {
  return [
    "# Protected state repair",
    `Command ${command} modified protected orchestration state: ${paths.join(", ")}.`,
    "Restored every listed path to pre-command bytes.",
    "Do not edit .conver/**, any Tickets.json or any .conver-history.jsonl directly.",
    "Use the documented writer for this command; continue from restored state.",
  ].join("\n");
}

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export interface DisplayedCommandInput {
  pkg: WorkspacePackage;
  options: WorkspaceLoopOptions;
  command: string;
  ticketKey: string | null;
  deps: PackageLoopDeps;
  execute: (directive: string | undefined) => Promise<void>;
  /** Read the state after a violation; the default treats a completed command as advanced. */
  rederive?: () => Promise<RedriveResult>;
}

/** Protected state changed during a command; the command layer repairs it. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export class ScopeViolationError extends Error {
  readonly code = "SCOPE_VIOLATION";

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
  constructor(packageName: string, paths: readonly string[]) {
    super(
      `protected state was modified during a ${packageName} command and restored: ${paths.join(", ")}`,
    );
    this.name = "ScopeViolationError";
  }
}

/**
 * Run one guarded command: snapshot, execute, verify, repair, rederive.
 *
 * A violation is never a sleep. The command layer restores the protected bytes
 * with a recovery copy, asks the caller whether the action advanced, and only
 * re-runs once when it did not. A second violation isolates the action so other
 * packages can progress.
 */
// [::TICKET::] PX-449, PX-509, PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-449|PX-509|PX-512) --for-spec --no-implementation-order`.
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
export async function runDisplayedCommand(input: DisplayedCommandInput): Promise<GuardedCommandOutcome> {
  const root = input.options.workspace.root;
  const scope = createCommandScope(input.pkg.directory, input.command);
  const contractPaths = new Set(workspaceOutputPathsFor(input.command));
  const backupRoot = restoreBackupRoot(root, input.deps.now());
  reportTicketsRepairs(repairInvalidProtectedTickets(root, scope, { backupRoot }));
  const snapshot = snapshotWorkspace(root, scope);
  const collected: ReturnType<typeof drainScopeJournal> = [];
  let repair: GuardedCommandOutcome["repair"] = "none";
  let attempts = 0;
  let directive: string | undefined;
  let backups: string[] = [];
  let blocked: BlockedActionInfo | undefined;
  let failure: unknown;
  let diff: DiffResult = { violations: [], restored: [] };

  input.options.display?.onCommandStart?.(input.pkg.name, input.command, input.ticketKey);
  try {
    for (;;) {
      attempts += 1;
      failure = undefined;
      try {
        await input.execute(directive);
      } catch (error) {
        failure = error;
      }
      collected.push(...drainScopeJournal());
      const journalPaths = collected
        .filter((event) => event.verdict === "allow" && event.path !== null)
        .map((event) => event.path as string);
      diff = verifyWorkspace(snapshot, root, scope, {
        command: input.command,
        backupRoot,
        journalPaths,
      });
      for (const accepted of diff.acceptedProtectedChanges ?? []) {
        process.stdout.write(
          `[guard] accepted phase-order-only protected change path=${accepted.path} ` +
            `backup=${accepted.backup ?? "-"} digest=${accepted.digestBefore ?? "-"}->${accepted.digestAfter}\n`,
        );
      }
      const protectedViolations = diff.violations.filter(
        (violation) => violation.reason === "PROTECTED_STATE" || contractPaths.has(violation.path),
      );
      if (protectedViolations.length === 0) break;
      backups = diff.violations
        .map((violation) => violation.backup)
        .filter((entry): entry is string => typeof entry === "string");
      const redrive = input.rederive === undefined
        ? { advanced: failure === undefined, nextAction: null }
        : await input.rederive();
      if (redrive.advanced) {
        repair = "rederive";
        break;
      }
      if (attempts <= MAX_DIRECTIVE_RETRIES) {
        directive = buildProtectedStateDirective(
          protectedViolations.map((violation) => violation.path),
          input.command,
        );
        repair = "directive-retry";
        continue;
      }
      repair = "isolate";
      blocked = {
        packageId: input.pkg.id,
        packageName: input.pkg.name,
        ticketKey: input.ticketKey,
        command: input.command,
        code: "SCOPE_VIOLATION",
        paths: protectedViolations.map((violation) => violation.path),
        backups,
        evidence: protectedViolations
          .map((violation) => `${violation.path}:${violation.provenance ?? "unproven"}`)
          .join(", "),
      };
      break;
    }
  } finally {
    input.options.display?.onCommandEnd?.();
  }

  const sink = input.options.scopeEventSink;
  if (sink !== undefined) {
    for (const decision of collected) {
      sink({
        at: decision.at,
        packageId: input.pkg.id,
        command: input.command,
        tool: decision.tool,
        path: decision.path,
        verdict: decision.verdict,
        reason: decision.reason,
        ...(decision.grantKind === undefined ? {} : { grantKind: decision.grantKind }),
      });
    }
    for (const violation of diff.violations) {
      sink({
        at: new Date(input.deps.now()).toISOString(),
        packageId: input.pkg.id,
        command: input.command,
        tool: null,
        path: violation.path,
        verdict: violation.reason === "PROTECTED_STATE" || contractPaths.has(violation.path) ? "reject" : "allow",
        reason: violation.reason,
      });
    }
  }

  if (blocked !== undefined) throw new ActionBlockedError(blocked);
  const lastProtected = diff.violations.some(
    (violation) => violation.reason === "PROTECTED_STATE" || contractPaths.has(violation.path),
  );
  if (failure !== undefined && !lastProtected) throw failure;
  return { repair, attempts, backups };
}

// [::TICKET::] PX-413, PX-449, PX-466, PX-509, PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-413|PX-449|PX-466|PX-509|PX-512)' --for-spec --no-implementation-order`.
async function executeCommand(input: CommandExecutionInput): Promise<void> {
  const { session, options, pkg, action, escalationLevel, deps, rederive } = input;
  printCommandHeader(action.command, action.ticketKey);
  await runDisplayedCommand({
    pkg,
    options,
    command: action.command,
    ticketKey: action.ticketKey,
    deps,
    ...(rederive === undefined ? {} : { rederive }),
    execute: async (directive) => {
      await deps.runCommand(session, `${action.command} ${action.ticketKey}`, {
        ...toRunCommandOptions(options, pkg, `${action.command} ${action.ticketKey}`),
        escalationLevel,
        isResume: escalationLevel > 0,
        ...(directive === undefined ? {} : { promptOverride: directive }),
      });
    },
  });
  recordExecution(options, pkg, action, deps);
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function escalationLevelFor(action: Extract<NextAction, { kind: "command" }>): number {
  if (!commandHistory.hasRepeated(action.ticketKey, action.command)) return 0;
  return commandHistory.nextEscalation(action.ticketKey, action.command);
}

/** Run one derived ticket command, optionally binding the whole pipeline to one session. */
// [::TICKET::] PX-403, PX-404, PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404|PX-413) --for-spec --no-implementation-order`.
interface TicketStepInput {
  pkg: WorkspacePackage;
  options: WorkspaceLoopOptions;
  action: Extract<NextAction, { kind: "command" }>;
  state: PackageState;
  deps: PackageLoopDeps;
}

// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
// [::TICKET::] PX-413, P28-1, PX-512, PX-530, PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-413|P28-1|PX-512|PX-530|PX-535)' --for-spec --no-implementation-order`.
async function runTicketStep(input: TicketStepInput): Promise<void> {
  const { pkg, options, action, state, deps } = input;
  await waitForWindowOf(deps)(options.watcherConfig);
  const config = toSessionConfig(options);
  const firstLevel = escalationLevelFor(action);

  /** Compare the ticket after a violation with the action this command ran. */
  const rederiveFor = (
    target: Extract<NextAction, { kind: "command" }>,
  ): (() => Promise<RedriveResult>) => async () => {
    const ticketsDocument = readTicketsOrThrow(pkg.ticketsPath);
    const next = deriveNextAction(ticketsDocument, state.progress);
    const advanced = next.kind !== "command"
      || next.ticketKey !== target.ticketKey
      || next.status !== target.status;
    return {
      advanced,
      nextAction: next.kind === "command"
        ? `${next.command} ${next.ticketKey}`
        : next.kind,
    };
  };

  if (!options.bindReviewInOneSession) {
    await runWithDeps(pkg, config, deps, async (session) => {
      await executeCommand({
        session,
        options,
        pkg,
        action,
        escalationLevel: firstLevel,
        deps,
        rederive: rederiveFor(action),
      });
    }, options.watcherConfig);
    return;
  }

  await runWithDeps(pkg, config, deps, async (session) => {
    let currentAction = action;
    let currentLevel = firstLevel;
    let hasRunCommandInSession = false;
    for (;;) {
      // One session may carry several commands; each start is gated again so a
      // window that closes mid-session stops the next command, not the one in
      // flight.
      // [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
      await waitForWindowOf(deps)(options.watcherConfig);
      if (hasRunCommandInSession) {
        const stage = stageForCommand(currentAction.command);
        if (stage !== null && compactStageEnabled(options.compactAt, stage)) {
          await sendCompactBeforeStage({ session, options, pkg, stage, deps });
        }
      }
      await executeCommand({
        session,
        options,
        pkg,
        action: currentAction,
        escalationLevel: currentLevel,
        deps,
        rederive: rederiveFor(currentAction),
      });
      hasRunCommandInSession = true;
      const ticketsData = readTicketsOrThrow(pkg.ticketsPath);
      const next = deriveNextAction(ticketsData, state.progress);
      if (next.kind !== "command" || next.ticketKey !== action.ticketKey) {
        return;
      }
      currentAction = next;
      currentLevel = escalationLevelFor(next);
    }
  }, options.watcherConfig);
}

/**
 * Run one package to completion and return the number of tickets that reached
 * a terminal status during this call.
 */
export async function runPackageLoop(
  pkg: WorkspacePackage,
  options: WorkspaceLoopOptions,
  deps: PackageLoopDeps = DEFAULT_PACKAGE_LOOP_DEPS,
  budget: number = options.maxCount,
): Promise<number> {
  const previousCwd = process.cwd();
  process.chdir(pkg.directory);
  options.display?.onPackageStart(pkg.name);
  try {
    repairCorruptWorkspaceTickets(options.workspace.root, deps.now());
    const initialState = readBoundaryState(pkg.directory, boundaryIoOf(deps));
    let currentData = readTicketsOrThrow(pkg.ticketsPath);
    const persistedFindAddedKeys = initialState?.find?.addedTicketKeys ?? [];
    if (persistedFindAddedKeys.length > 0) {
      const resetKeys = resetFindAddedTerminalTickets(
        pkg.ticketsPath,
        persistedFindAddedKeys,
      );
      if (resetKeys.length > 0) {
        logFindAddedTicketResets(pkg, currentData, resetKeys);
        currentData = readTicketsOrThrow(pkg.ticketsPath);
      }
    }
    if (isPackageEndpoint(currentData, initialState)) {
      process.stdout.write(
        `[boundary] package=${pkg.name} endpoint=true reason=digest-match\n`,
      );
      return 0;
    }

    // A terminal ticket set whose boundary did not complete for it is adopted,
    // never scanned. A started-but-incomplete boundary is not evidence of
    // pending implementation; the written record also lets the watcher terminate.
    // [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
    if (shouldAdoptTerminalPackage(initialState, currentData)) {
      if (initialState === null && existsSync(boundaryStatePath(pkg.directory))) {
        process.stderr.write(
          `[boundary] package=${pkg.name} unreadable boundary state; adopting the completed ticket set\n`,
        );
      } else if (initialState !== null) {
        process.stderr.write(
          `[boundary] package=${pkg.name} incomplete boundary abandoned; adopting the terminal ticket set\n`,
        );
      }
      const adopted = createLegacyCompletionState(pkg.id, currentData, nowIso(deps));
      persistBoundaryState(pkg, adopted, deps);
      process.stdout.write(
        `[boundary] package=${pkg.name} endpoint=true reason=legacy-adoption\n`,
      );
      return 0;
    }

    let boundaryState = initialState ?? createBoundaryState(pkg.id);
    // A readable record can predate the review bookkeeping. When the ticket set
    // is already terminal and the record carries no review time, seed it now so
    // the completed boundary can prove it belongs to this ticket set.
    // [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
    if (boundaryState.lastReviewedAt === null && isTicketSetTerminal(currentData)) {
      const keys = ticketKeysOf(currentData);
      const lastKey = keys[keys.length - 1];
      if (lastKey !== undefined) {
        boundaryState = {
          ...boundaryState,
          lastReviewedTicketKey: lastKey,
          lastReviewedAt: nowIso(deps),
        };
      }
    }

    clearForNextRound(pkg.ticketsPath);
    const state = createPackageState(
      options,
      initialState?.reviewedSinceResolve ?? 0,
    );
    let processed = 0;
    let hasRunCommand = false;

    while (processed < budget) {
      const ticketsData = readTicketsOrThrow(pkg.ticketsPath);
      let action: NextAction;
      try {
        action = deriveActionForNextStep(ticketsData, state.progress, hasRunCommand);
      } catch (error) {
        if (error instanceof InvalidTicketStatusError) {
          const stopContext = stopContextFor({
            options,
            pkg,
            action: null,
            reason: `invalid status ${error.status} on ${error.ticketKey}`,
            ticketKey: error.ticketKey,
          });

          // `remanded` is owned by the find stage, not by the per-ticket
          // command table. Positive mechanical evidence turns it into a
          // resume; anything else keeps the existing stop.
          if (error.status !== REMANDED_STATUS || options.noFind === true) {
            throw new LoopRepairError(buildDiagnostic({
              code: "INVALID_TICKET_STATUS",
              problem: `ticket ${error.ticketKey} status "${error.status}" has no next command`,
              cause: "status is outside the command table",
              why: "loop cannot derive next action for this status",
              remedy: "repair ticket status to a command-table status, or run /find-omissions to classify it",
              recheck: "next derivation returns a command; ticket advances",
            }), null, pkg.id, null);
          }
          if (state.progress.findRounds >= state.progress.maxFindRounds) {
            throw new LoopRepairError(buildDiagnostic({
              code: "FIND_ROUND_LIMIT",
              problem: `find ran ${state.progress.findRounds} times, reaching the limit of ${state.progress.maxFindRounds}`,
              cause: "find round bound spent without terminal ticket set",
              why: "loop must not repeat a find round without new input",
              remedy: "repair find input or classify remaining omissions; rerun /find-omissions",
              recheck: "new find round produces a changed ticket set",
            }), null, pkg.id, null);
          }

          await deps.sendSlackStop(options.slackWebhookUrl, stopContext);
          const detector = deps.detectUnfinishedFind ?? detectUnfinishedFindForPackage;
          const report = await detector(pkg);
          if (!report.unfinished) throw new LoopStoppedError(stopContext);

          const found = await runFindBoundary({
            pkg,
            options,
            deps,
            state: boundaryState,
            resume: true,
            ticketKey: error.ticketKey,
          });
          boundaryState = found.state;
          state.progress.findRounds++;
          state.progress.findDone = true;
          const afterFind = readTicketsOrThrow(pkg.ticketsPath);
          await notifyBoundaryComplete(
            options,
            pkg,
            boundaryState,
            found.addedTicketKeys,
            deps,
          );
          if (!isTicketSetTerminal(afterFind)) {
            state.progress.consolidateDone = false;
            state.progress.findDone = false;
            state.notifiedPhases.clear();
          }
          continue;
        }
        if (error instanceof FindRoundLimitError) {
          throw new LoopRepairError(buildDiagnostic({
            code: "FIND_ROUND_LIMIT",
            problem: error.message,
            cause: "find round bound spent",
            why: "unchanged ticket set across find rounds cannot converge",
            remedy: "repair find input; rerun /find-omissions",
            recheck: "find round changes ticket set",
          }), null, pkg.id, null);
        }
        throw error;
      }

      if (action.kind === "complete") break;

      // A -T block that starts inside the implementation group must not skip an
      // unselected stage: skipping would advance the ticket out of order. The
      // default path passes no set, so this branch is unreachable there.
      const selectedStage = stageForNextAction(action);
      if (
        selectedStage !== null &&
        options.selectedImplementationStages !== undefined &&
        !options.selectedImplementationStages.has(selectedStage)
      ) {
        // A valid slice may start after make. The package is blocked, not
        // broken: record it and let the workspace loop try the other packages.
        // [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
        const reason = `stage ${selectedStage} is not selected by -T`;
        const block: SelectionBlockInfo = {
          packageName: pkg.name,
          packageId: pkg.id,
          ticketKey: actionTicketKey(action),
          phaseId: action.kind === "command" ? action.phaseId : null,
          status: action.kind === "command" ? action.status : null,
          requiredStage: selectedStage,
          command: actionCommand(action),
          reason,
        };
        throw new SelectionBlockedError(
          stopContextFor({
            options,
            pkg,
            action,
            reason,
            stage: selectedStage,
            code: "SELECTION_BLOCKED",
            remedy:
              `add stage ${selectedStage} to -T (and the later implementation stages the ticket needs) ` +
              `or exclude package ${pkg.name} with -P`,
          }),
          block,
          processed,
        );
      }

      if (action.kind === "command") {
        await runTicketStep({ pkg, options, action, state, deps });
        hasRunCommand = true;
        const afterData = readTicketsOrThrow(pkg.ticketsPath);
        const { phaseId, id } = parseTicketKey(action.ticketKey);
        const afterStatus = statusOfTicket(afterData, phaseId, id);
        if (afterStatus !== action.status) {
          commandHistory.resetTicket(action.ticketKey);
          if (isTerminalStatus(afterStatus)) {
            processed++;
            state.progress.reviewedSinceResolve++;
            boundaryState = markReviewed(
              boundaryState,
              action.ticketKey,
              nowIso(deps),
            );
            persistBoundaryState(pkg, boundaryState, deps);
            await notifyPhaseIfComplete({
              options,
              pkg,
              state,
              ticketsData: afterData,
              phaseId,
              deps,
            });
          }
        }
        continue;
      }

      if (action.kind === "resolve") {
        await waitForWindowOf(deps)(options.watcherConfig);
        await runResolve(pkg, options, deps);
        state.progress.reviewedSinceResolve = 0;
        boundaryState = markResolved(boundaryState);
        persistBoundaryState(pkg, boundaryState, deps);
        continue;
      }

      if (action.kind === "consolidate") {
        await waitForWindowOf(deps)(options.watcherConfig);
        const consolidated = await runPackageBoundary({
          pkg,
          kind: "consolidate",
          command: "/consolidate-stubs",
          options,
          deps,
          state: boundaryState,
        });
        boundaryState = consolidated.state;
        state.progress.consolidateDone = true;

        if (options.noFind === true) {
          const afterConsolidate = readTicketsOrThrow(pkg.ticketsPath);
          boundaryState = markFindSkipped(
            boundaryState,
            nowIso(deps),
            computeTicketSetDigest(afterConsolidate),
          );
          persistBoundaryState(pkg, boundaryState, deps);
          state.progress.findDone = true;
          await notifyBoundaryComplete(options, pkg, boundaryState, [], deps);
        }
        continue;
      }

      const detector = deps.detectUnfinishedFind ?? detectUnfinishedFindForPackage;
      const report = await detector(pkg);
      const found = await runFindBoundary({
        pkg,
        options,
        deps,
        state: boundaryState,
        resume: report.unfinished,
        ticketKey: null,
      });
      boundaryState = found.state;
      state.progress.findRounds++;
      state.progress.findDone = true;
      const afterFind = readTicketsOrThrow(pkg.ticketsPath);
      await notifyBoundaryComplete(
        options,
        pkg,
        boundaryState,
        found.addedTicketKeys,
        deps,
      );
      if (!isTicketSetTerminal(afterFind)) {
        state.progress.consolidateDone = false;
        state.progress.findDone = false;
        state.notifiedPhases.clear();
      }
    }

    return processed;
  } catch (error) {
    if (error instanceof LoopStoppedError) throw error;
    // A diagnostic already built at the failure site keeps its specific code;
    // re-wrapping it as PACKAGE_LOOP_FAILED would erase the actionable cause.
    if (error instanceof LoopRepairError) throw error;
    // A selection block is a package-local result, not a stop reason; the
    // workspace loop must see the typed error to aggregate it.
    // [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
    if (error instanceof SelectionBlockedError) throw error;
    if (error instanceof StopRequestedError) {
      throw new LoopRepairError(buildDiagnostic({
        code: "ESCALATION_EXHAUSTED",
        problem: `command exhausted three escalations (${error.ticketKey} ${error.command})`,
        cause: "same command repeated without ticket advance",
        why: "repeated command needs a different repair, not an identical resend",
        remedy: "inspect ticket; run alternative repair named by last diagnostic",
        recheck: "ticket status changes after repaired command",
      }), null, pkg.id, null);
    }
    if (error instanceof PackageSelectionError) throw error;
    throw new LoopRepairError(buildDiagnostic({
      code: "PACKAGE_LOOP_FAILED",
      problem: error instanceof Error ? error.message : String(error),
      cause: "unclassified package loop failure",
      why: "unclassified package failures are repairable by default",
      remedy: "inspect package state named in message; apply its repair",
      recheck: "same package loop advances on next tick",
    }), null, pkg.id, null);
  } finally {
    process.chdir(previousCwd);
  }
}

/** One workspace-level context that names every package a selection blocked. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
function selectionBlockedContext(
  workspace: string,
  blocked: readonly SelectionBlockInfo[],
): StopContext {
  const first = blocked[0]!;
  const locations = blocked
    .map((block) =>
      `package ${block.packageName} ticket ${block.ticketKey ?? "-"} ` +
      `status ${block.status ?? "-"} requires ${block.requiredStage} (${block.command ?? "-"})`,
    )
    .join("; ");
  const stages = [...new Set(blocked.map((block) => block.requiredStage))].join(", ");
  return {
    workspace,
    packageName: first.packageName,
    phaseId: first.phaseId,
    ticketKey: first.ticketKey,
    command: first.command,
    reason: `selection blocked: ${locations}`,
    stage: first.requiredStage,
    round: null,
    code: "SELECTION_BLOCKED",
    remedy: `add ${stages} to -T or exclude blocked packages with -P`,
  };
}

/**
 * Run the selected packages in implementation order. A selection block is
 * recorded and the remaining packages still run; a fatal stop still propagates.
 */
export async function runWorkspaceLoop(
  options: WorkspaceLoopOptions,
  deps: PackageLoopDeps = DEFAULT_PACKAGE_LOOP_DEPS,
): Promise<WorkspaceLoopResult> {
  const cliPackages = options.packages ?? [];
  const requested = cliPackages.length > 0
    ? cliPackages
    : options.watcherConfig?.packages ?? [];
  const boundaryIo = boundaryIoOf(deps);
  const requestedPackages = resolveRequestedPackages(
    options.workspace.packages,
    requested,
  );
  repairCorruptWorkspaceTickets(options.workspace.root, deps.now());
  assertSelectedPackagesHaveTickets(requestedPackages);

  if (requestedPackages.length > 0 && allPackagesAreEndpoint(requestedPackages, boundaryIo)) {
    process.stdout.write(
      `\n✅ ワークスペース ${options.workspace.name} の処理が完了しました。\n`,
    );
    return { processed: 0, allSelectedComplete: true, blocked: [], blockedActions: [] };
  }

  const selected = resolvePackageSelection({
    packages: options.workspace.packages,
    requested,
    hasPending: (pkg) => hasPendingTickets(pkg.ticketsPath),
  });

  let budget = options.maxCount;
  let processed = 0;
  const blocked: SelectionBlockInfo[] = [];
  const blockedActions: BlockedActionInfo[] = [];
  for (const pkg of selected) {
    if (budget <= 0) break;
    try {
      const packageProcessed = await runPackageLoop(pkg, options, deps, budget);
      processed += packageProcessed;
      budget -= packageProcessed;
    } catch (error) {
      if (error instanceof SelectionBlockedError) {
        processed += error.processed;
        budget -= error.processed;
        blocked.push(error.block);
        continue;
      }
      if (error instanceof ActionBlockedError) {
        blockedActions.push(error.block);
        continue;
      }
      const policy = resolveFailurePolicy(failureInputOf(error));
      if (!policy.wait) {
        blockedActions.push({
          packageId: pkg.id,
          packageName: pkg.name,
          ticketKey: null,
          command: "-",
          code: policy.code,
          paths: [],
          backups: [],
          evidence: policy.evidence,
        });
        continue;
      }
      throw error;
    }
  }

  if (blocked.length > 0) {
    const context = selectionBlockedContext(options.workspace.name, blocked);
    await deps.sendSlackStop(options.slackWebhookUrl, context);
    if (processed === 0) throw new LoopStoppedError(context);
  } else if (blockedActions.length > 0 && processed === 0) {
    const first = blockedActions[0];
    const context: StopContext = {
      workspace: options.workspace.name,
      packageName: first.packageName,
      phaseId: null,
      ticketKey: first.ticketKey,
      command: first.command,
      stage: null,
      round: null,
      code: "WORKSPACE_BLOCKED",
      reason: `workspace blocked: ${blockedActions
        .map((action) => `${action.packageName}:${action.code}`)
        .join(", ")}`,
      remedy: "inspect named actions; repair restored state instead of inventing it",
    };
    await deps.sendSlackStop(options.slackWebhookUrl, context);
    throw new LoopStoppedError(context);
  } else if (blockedActions.length === 0) {
    process.stdout.write(
      `\n✅ ワークスペース ${options.workspace.name} の処理が完了しました。\n`,
    );
  }
  return {
    processed,
    allSelectedComplete: allPackagesAreEndpoint(selected, boundaryIo),
    blocked,
    blockedActions,
  };
}
