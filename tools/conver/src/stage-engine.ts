// [::TICKET::] PX-526 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-526 --for-spec --no-implementation-order`.
// stage-engine.ts — execute the five-loop pipeline one derived action at a time.
//
// The engine holds no command list. Before every command it reads an immutable
// snapshot and asks the pure reducer for exactly one action. Upstream stages use
// their recorded counters; the implementation phase delegates to the unchanged
// runner; shipping and evolution run for every package in proved order, and the
// cycle returns to implementation only when a drill changed a ticket-set digest.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { SPLIT_STATUS_SUFFIX } from "../.claude/scripts/workspacify-order/lib/counters.mjs";
import { buildDiagnostic, formatDiagnostic } from "./error.js";
import type { Diagnostic, FailureClass } from "./error.js";
import { restoreBackupRoot } from "./advisor/diff.js";
import { classifyFailureForRepair, formatRepairAuditLine } from "./repair-policy.js";
import { defaultRepairRegistry, WORK_PROGRESS_REPAIR_ID } from "./repair-registry.js";
import type { MechanicalRepairResult } from "./repair-registry.js";
import {
  acceptanceDiagnostic,
  artifactDiagnostic,
  evidenceDiagnostic,
  formatStageAcceptanceError,
  formatStageArtifactError,
  formatStageCommandRefusal,
  isCommandRefusal,
  preconditionDiagnostic,
  readStageAcceptance,
  refusalDiagnostic,
} from "./stage-acceptance.js";
import {
  DRILL_OVERRIDE,
  EDUCE_FIXED_SPEC_OVERRIDE,
  EXPLAIN_OVERRIDE,
  GRILL_OVERRIDE,
  MAX_ESCALATIONS,
  NON_INTERACTIVE_OVERRIDE,
} from "./command-history.js";
import {
  advanceAfterImplementation,
  captureStageTargets,
  createInitialPipelineState,
  deriveNextPipelineStep,
  isForcedBoundaryStage,
  recordCrystalizeSeal,
  workProgressFingerprint,
} from "./pipeline-action.js";
import type {
  InitialPipelineState,
  PipelineAction,
  PipelineCompletionReason,
  PipelinePhase,
  PipelineRunState,
  PipelineSkip,
  RelativeStageProgress,
} from "./pipeline-action.js";
import { PipelineSnapshotError, readPipelineSnapshot } from "./pipeline-snapshot.js";
import type { PipelineSnapshot } from "./pipeline-snapshot.js";
import type {
  SelectionBlockInfo,
  WorkspaceLoopOptions,
  WorkspaceLoopResult,
} from "./runner.js";
import { IMPLEMENTATION_STAGES, isRelativeSelection, stageDefinition } from "./stage-plan.js";
import type { StageName, StagePlan } from "./stage-plan.js";
import {
  assertScopeStillPresent,
  filterSnapshotToScope,
  resolvePackageScope,
  unresolvedSelectionError,
  validatePackageScopeRequest,
} from "./package-scope.js";
import type { PackageScope, PackageScopeRequest } from "./package-scope.js";
import { readStageProgress } from "./stage-progress.js";
import type { StageProgressInput } from "./stage-progress.js";
import { EMPTY_FAMILY_INDEX, renderPackageReference } from "./package-relationship.js";
import { defaultEscalationTracker, stageIdentity } from "./command-completion.js";
import type { CompletionRequest, CompletionTarget, CompletionVerdict, EscalationDecision, StageEscalationTracker } from "./command-completion.js";
import type { CommandCompletionOracle } from "./command-completion-oracles.js";
import { captureCompletionSnapshot, defaultCompletionOracle } from "./command-completion-oracles.js";
import type { WorkspaceModel, WorkspacePackage } from "./workspace.js";

const IMPLEMENTATION_STAGE_SET = new Set<StageName>(IMPLEMENTATION_STAGES);

// [::TICKET::] PX-455, PX-456, PX-469, PX-472, PX-475, PX-478, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-456|PX-469|PX-472|PX-475|PX-478|PX-484) --for-spec --no-implementation-order`.
export type StageEngineErrorCode =
  | "MISSING_STAGE_INPUT"
  | "MISSING_STAGE_ARTIFACT"
  | "STAGE_NOT_ADVANCING"
  | "STAGE_NOT_ACCEPTED"
  | "STAGE_COMMAND_REFUSED"
  | "HARNESS_DRIFT";

/**
 * True only for a stage failure the loop cannot repair.
 *
 * Every post-start failure repairs in the loop; the invocation and external
 * classes stop with their corrective diagnostic.
 */
export function isFatalStageEngineErrorCode(code: StageEngineErrorCode): boolean {
  void code;
  return false;
}

/** Classify one failure for the watcher: stop only when it cannot repair. */
export function classifyFailure(
  error: unknown,
  context: { readonly kind: "cli" | "stage" | "session" },
): FailureClass {
  if (context.kind === "cli") return "INVOCATION_CONTRACT";
  if (error instanceof StageEngineError) return error.classification;
  return "REPAIRABLE";
}

/** The stage action a failure belonged to, for the stop surface. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
export interface StageErrorContext {
  stage: StageName;
  packageId: string | null;
  round: number;
  cwd: string;
}

// [::TICKET::] PX-478, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478|PX-484) --for-spec --no-implementation-order`.
export class StageEngineError extends Error {
  constructor(
    readonly code: StageEngineErrorCode,
    message: string,
    readonly detail?: StageErrorContext,
    readonly diagnostic?: Diagnostic,
    readonly classification: FailureClass = "REPAIRABLE",
  ) {
    super(message);
    this.name = "StageEngineError";
  }
}

export interface StageRunRecord {
  stage: StageName;
  cwd: string;
  round: number;
  packageId: string | null;
}

// [::TICKET::] PX-466, PX-484, PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-466|PX-484|PX-524)' --for-spec --no-implementation-order`.
export interface StageCommandInput {
  cwd: string;
  command: string;
  stage: StageName;
  round: number;
  packageId: string | null;
  promptOverride?: string;
  packageReference?: string;
  /** The repair instruction appended after a REPAIRABLE failure. */
  repairDirective?: string;
  /** Escalation level appended by composePrompt (0 = first send). */
  escalationLevel?: number;
  /** True for the second and later rounds of a stage. */
  isResume?: boolean;
}

/** One relative attempt's observed progress, emitted after the commands ran. */
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
export interface RelativeProgressRecord {
  readonly stage: StageName;
  readonly packageId: string | null;
  readonly round: number;
  readonly changed: boolean;
}

// [::TICKET::] PX-455, PX-474, PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-474|PX-475) --for-spec --no-implementation-order`.
export type StageCommandRunner = (input: StageCommandInput) => Promise<string | void>;

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
export interface StageCheckInput {
  stage: StageName;
  cwd: string;
  pkg: WorkspacePackage | null;
  workspace: WorkspaceModel;
  /** The stage command's final response, bounded when it reaches an error. */
  lastCommandResponse?: string;
}

// [::TICKET::] PX-455, PX-469, PX-475, PX-478, PX-519, PX-524, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-469|PX-475|PX-478|PX-519|PX-524|PX-537)' --for-spec --no-implementation-order`.
export interface StageEngineDeps {
  /** One command execution seam; the production adapter uses withSession/runCommand. */
  runStageCommand: StageCommandRunner;
  /** The existing implementation loop, called once per implementation phase entry. */
  runImplementationLoop: (options: WorkspaceLoopOptions) => Promise<WorkspaceLoopResult>;
  /** One explicit relative boundary round for consolidate or find. */
  runBoundaryStage?: (input: {
    pkg: WorkspacePackage;
    stage: "consolidate" | "find";
    round: number;
    options: WorkspaceLoopOptions;
  }) => Promise<void>;
  /**
   * Runs at the workspace root immediately before the implementation loop.
   * The adapter is responsible for making this non-throwing: a reflection step
   * must never block the loop it observes.
   */
  beforeImplementation?: (input: { root: string }) => Promise<void>;
  /** Re-read the model after workspacify, split or drill. */
  readWorkspace: (plan: StagePlan, orderStartStage: StageName) => WorkspaceModel;
  /** Optional snapshot seam; omitted means the real artifact reader runs. */
  readSnapshot?: (input: {
    root: string;
    plan: StagePlan;
    workspace: WorkspaceModel;
  }) => PipelineSnapshot;
  /** Optional fail-fast gates; omitted means the defaults below run. */
  assertPrecondition?: (input: StageCheckInput) => void;
  assertArtifact?: (input: StageCheckInput) => void;
  /** Optional terminal acceptance gate; omitted means the default below runs. */
  assertAcceptance?: (input: StageCheckInput) => void;
  /** Optional progress reader; omitted means the real artifact/counter reader runs. */
  readProgress?: (input: StageProgressInput) => string;
  /** Optional completion oracle seam; the default is the read-only registry. */
  completionOracle?: CommandCompletionOracle;
  /** Optional escalation tracker seam; the default is process-wide. */
  escalationTracker?: StageEscalationTracker;
  /** Optional repeated-work repair seam; the default runs the registered repair. */
  repairWorkProgress?: (input: {
    readonly root: string;
    readonly packageDirectories: readonly string[];
    readonly backupRoot?: string;
    readonly nowMs?: number;
  }) => MechanicalRepairResult;
  /**
   * Enforce the evidence-freshness check. Defaults to true in production; a
   * test double that does not write files sets it false.
   */
  // [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
  checkEvidence?: boolean;
}

/** One scheduler decision, emitted before the command it describes. */
// [::TICKET::] PX-455, PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-469) --for-spec --no-implementation-order`.
export interface PipelineStepRecord {
  readonly phase: PipelinePhase;
  readonly stage: StageName | null;
  readonly packageId: string | null;
  readonly command: string | null;
  readonly decision: "run" | "skip" | "delegate" | "complete";
  readonly round?: number;
  readonly reason?: string;
  readonly runs: number;
  readonly skips: number;
  readonly cycles: number;
  /** Present only on the first action of a relative stage. */
  readonly relative?: { readonly targets: number; readonly attempts: number };
}

/** One stage command about to run, with the display name of its owner. */
export interface StageCommandActivity {
  readonly packageName: string;
  readonly command: string;
}

// [::TICKET::] PX-455, PX-469, PX-474, PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-469|PX-474|PX-478) --for-spec --no-implementation-order`.
/** One stage action that exhausted its repairs and cannot advance this run. */
// [::TICKET::] PX-512, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-512|PX-528)' --for-spec --no-implementation-order`.
export interface StageBlockedRecord {
  readonly stage: StageName;
  readonly packageId: string | null;
  readonly round: number;
  readonly code: string;
  readonly evidence: string;
  readonly diagnostic?: Diagnostic;
}

// [::TICKET::] PX-512, PX-515, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-512|PX-515|PX-527)' --for-spec --no-implementation-order`.
export interface RunStagePlanInput {
  plan: StagePlan;
  workspace: WorkspaceModel;
  options: WorkspaceLoopOptions;
  deps: StageEngineDeps;
  onStageStart?: (record: StageRunRecord) => void;
  onStageEnd?: (record: StageRunRecord) => void;
  onPipelineStep?: (record: PipelineStepRecord) => void;
  /** Called after every relative attempt with the observed progress. */
  onRelativeProgress?: (record: RelativeProgressRecord) => void;
  /** The NOW row's command start: fired after the precondition passes. */
  onCommandStart?: (activity: StageCommandActivity) => void;
  /** The NOW row returns to idle in a finally, even when the command throws. */
  onCommandEnd?: () => void;
  /** Effective -P/config.packages request; omitted means every package. */
  packageScopeRequest?: PackageScopeRequest;
  /** Already-resolved scope when the initial workspace carried packages. */
  resolvedPackageScope?: PackageScope;
  /** Permit workspace-scoped stages to run once despite a package selection. */
  allowWorkspaceScope?: boolean;
  /** Fires once when a deferred package selection resolves. */
  onPackageScopeResolved?: (scope: PackageScope) => void;
  /** Persisted relative cursors from an earlier tick or process. */
  initialRelativeProgress?: ReadonlyMap<StageName, RelativeStageProgress>;
  /** Persisted pipeline cursor and seals from an earlier tick or process. */
  initialPipelineState?: InitialPipelineState;
  /** Called after every successful action with the cursor and any closed rounds. */
  onActionCommitted?: (record: ActionCommitRecord) => Promise<void>;
  /** Called once when the implementation loop reports selection-blocked packages. */
  // [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
  onPipelineBlocked?: (blocked: readonly SelectionBlockInfo[]) => void;
  /** Called once for every action isolated after its repair loop was spent. */
  onStageBlocked?: (record: StageBlockedRecord) => void;
  /** Diagnostic directive carried from a previous repair cycle into the first send. */
  initialRepairDirective?: string;
}

/** One upstream round that finished; emitted after its last target action. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface StageRoundCompletion {
  readonly stage: StageName;
  readonly round: number;
  readonly totalRounds: number;
  readonly targets: readonly (string | null)[];
  readonly ran: number;
  readonly skipped: number;
}

/** The durable facts one successful action adds to the session. */
// [::TICKET::] PX-474, PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-474|PX-515)' --for-spec --no-implementation-order`.
export interface ActionCommitRecord {
  readonly relativeProgress: ReadonlyMap<StageName, RelativeStageProgress>;
  readonly completedRounds: readonly StageRoundCompletion[];
  readonly lastAction: { stage: StageName; packageId: string | null; round: number } | null;
  /** The workspace as the action saw it, including packages created upstream. */
  readonly workspace: WorkspaceModel;
  /** The scheduler state after the committed step. */
  readonly pipelineState: PipelineRunState;
}

/** The in-run round cursor: one active round plus skips attributed to a round. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
interface ActiveRound {
  readonly stage: StageName;
  readonly round: number;
  readonly targets: readonly (string | null)[];
  readonly ran: Set<string | null>;
  readonly skipped: Set<string | null>;
}

/** A pure helper so round boundaries are unit-tested without a stage command. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface RoundTracker {
  recordSkips(skips: readonly PipelineSkip[]): void;
  flushBefore(
    action: PipelineAction,
    snapshot: PipelineSnapshot,
  ): readonly StageRoundCompletion[];
  recordRun(
    action: Extract<PipelineAction, { kind: "stage" }>,
    relativeProgress: ReadonlyMap<StageName, RelativeStageProgress>,
    snapshot: PipelineSnapshot,
  ): readonly StageRoundCompletion[];
  flushAll(snapshot: PipelineSnapshot): readonly StageRoundCompletion[];
}

/** Track the active (stage, round) and emit one event when its targets finish. */
export function createRoundTracker(plan: StagePlan): RoundTracker {
  let active: ActiveRound | null = null;
  const skippedByRound = new Map<string, Set<string | null>>();

  const totalRoundsOf = (stage: StageName): number =>
    plan.selections.find((selection) => selection.name === stage)?.count ?? 1;

  const targetsOf = (
    stage: StageName,
    relativeProgress: ReadonlyMap<StageName, RelativeStageProgress>,
    snapshot: PipelineSnapshot,
  ): readonly (string | null)[] =>
    relativeProgress.get(stage)?.targets ?? captureStageTargets(stage, snapshot);

  const roundKey = (stage: StageName, round: number): string => `${stage}:${round}`;

  const skippedFor = (stage: StageName, round: number): Set<string | null> => {
    const key = roundKey(stage, round);
    const existing = skippedByRound.get(key);
    if (existing !== undefined) return existing;
    const created = new Set<string | null>();
    skippedByRound.set(key, created);
    return created;
  };

  const completionOf = (round: ActiveRound): StageRoundCompletion => ({
    stage: round.stage,
    round: round.round,
    totalRounds: totalRoundsOf(round.stage),
    targets: [...round.targets],
    ran: round.ran.size,
    skipped: round.skipped.size,
  });

  const isComplete = (round: ActiveRound): boolean =>
    round.targets.every((target) => round.ran.has(target) || round.skipped.has(target));

  const close = (): readonly StageRoundCompletion[] => {
    if (active === null) return [];
    const finished = active.ran.size > 0 ? [completionOf(active)] : [];
    active = null;
    return finished;
  };

  return {
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
    recordSkips(skips) {
      for (const skip of skips) {
        skippedFor(skip.stage, skip.round).add(skip.packageId);
        if (active !== null && active.stage === skip.stage && active.round === skip.round) {
          active.skipped.add(skip.packageId);
        }
      }
    },
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
    flushBefore(action, _snapshot) {
      if (active === null) return [];
      if (action.kind === "stage" && action.stage === active.stage && action.round === active.round) {
        return [];
      }
      return close();
    },
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
    recordRun(action, relativeProgress, snapshot) {
      const completed: StageRoundCompletion[] = [];
      if (active === null || active.stage !== action.stage || active.round !== action.round) {
        completed.push(...close());
        active = {
          stage: action.stage,
          round: action.round,
          targets: targetsOf(action.stage, relativeProgress, snapshot),
          ran: new Set(),
          skipped: new Set(skippedFor(action.stage, action.round)),
        };
      }
      active.ran.add(action.packageId);
      if (isComplete(active)) completed.push(...close());
      return completed;
    },
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
    flushAll(snapshot) {
      void snapshot;
      return close();
    },
  };
}

/** Programmatic non-interactive overrides for stages whose command docs alone are not the guarantee. */
const STAGE_NON_INTERACTIVE_OVERRIDES: Partial<Record<StageName, string>> = Object.freeze({
  workspacify: NON_INTERACTIVE_OVERRIDE,
  educe: [EDUCE_FIXED_SPEC_OVERRIDE, NON_INTERACTIVE_OVERRIDE].join("\n\n"),
  smooth: NON_INTERACTIVE_OVERRIDE,
  graphify: NON_INTERACTIVE_OVERRIDE,
  boundify: NON_INTERACTIVE_OVERRIDE,
  split: NON_INTERACTIVE_OVERRIDE,
});
/** The override a stage appends to the shared prompt, or undefined. */
export function promptOverrideFor(stage: StageName): string | undefined {
  if (stage === "explain") return EXPLAIN_OVERRIDE;
  if (stage === "grill") return GRILL_OVERRIDE;
  if (stage === "drill") return DRILL_OVERRIDE;
  return STAGE_NON_INTERACTIVE_OVERRIDES[stage];
}

/** True for a package that owes the seed-reading stages. */
function owesSeed(pkg: WorkspacePackage): boolean {
  return pkg.seedRequired !== false;
}

// [::TICKET::] PX-475, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475|PX-484) --for-spec --no-implementation-order`.
function requirePreconditionFile(file: string, stage: StageName): void {
  if (!existsSync(file)) {
    const diagnostic = preconditionDiagnostic(stage, file);
    throw new StageEngineError("MISSING_STAGE_INPUT", diagnostic.problem, undefined, diagnostic, "REPAIRABLE");
  }
}

// [::TICKET::] PX-475, PX-478, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475|PX-478|PX-484) --for-spec --no-implementation-order`.
function requireArtifactFile(
  file: string,
  stage: StageName,
  cwd: string,
  lastCommandResponse?: string,
): void {
  if (!existsSync(file)) {
    const diagnostic = artifactDiagnostic(stage, file, lastCommandResponse);
    throw new StageEngineError(
      "MISSING_STAGE_ARTIFACT",
      formatStageArtifactError(stage, cwd, diagnostic.problem, lastCommandResponse),
      undefined,
      diagnostic,
      "REPAIRABLE",
    );
  }
}

/**
 * The split stage's own evidence: a tickets file or the run record it writes.
 *
 * Tickets.json is make's input, not split's proof of work. The run record is the
 * split status the counters already read, so it is evidence whether or not the
 * package produced tickets.
 */
// [::TICKET::] PX-472 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-472 --for-spec --no-implementation-order`.
function findSplitEvidence(directory: string): string | null {
  if (existsSync(path.join(directory, "Tickets.json"))) return "Tickets.json";
  if (!existsSync(directory)) return null;
  return readdirSync(directory).find((name) => name.endsWith(SPLIT_STATUS_SUFFIX)) ?? null;
}

/** The default fail-fast input gate. The command preflight remains the authority. */
export function defaultAssertPrecondition({ stage, cwd, pkg }: StageCheckInput): void {
  if (stage === "workspacify" || stage === "educe") {
    requirePreconditionFile(path.join(cwd, "SYSTEM-DESIGN.md"), stage);
    return;
  }
  if (stage === "smooth") {
    return;
  }
  if (pkg === null) return;
  if (stage === "explain" || stage === "grill") {
    if (owesSeed(pkg)) requirePreconditionFile(path.join(pkg.directory, "RFC-SEED.md"), stage);
    return;
  }
  if (stage === "graphify") {
    requirePreconditionFile(path.join(pkg.directory, "RFC.md"), stage);
    return;
  }
  if (stage === "boundify") {
    requirePreconditionFile(path.join(pkg.directory, "RFC-GRAPH.json"), stage);
    return;
  }
  if (stage === "split") {
    requirePreconditionFile(path.join(pkg.directory, "RFC.md"), stage);
    requirePreconditionFile(path.join(pkg.directory, "RFC-GRAPH.json"), stage);
    return;
  }
  if (stage === "crystalize") {
    requirePreconditionFile(path.join(pkg.directory, "Tickets.json"), stage);
    return;
  }
  if (stage === "drill") {
    requirePreconditionFile(path.join(pkg.directory, "RFC.md"), stage);
    requirePreconditionFile(path.join(pkg.directory, "RFC-GRAPH.json"), stage);
    requirePreconditionFile(path.join(pkg.directory, "RFC-Dirs-Tree.json"), stage);
  }
}

/** The default post-stage evidence gate: existence, not freshness. */
export function defaultAssertArtifact({
  stage,
  cwd,
  pkg,
  lastCommandResponse,
}: StageCheckInput): void {
  // A command can return a contract refusal and still leave an artifact from an
  // earlier run. The refusal is the cause; report it instead of the existence.
  // [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
  if (isCommandRefusal(lastCommandResponse)) {
    const diagnostic = refusalDiagnostic(stage, cwd, lastCommandResponse);
    throw new StageEngineError(
      "STAGE_COMMAND_REFUSED",
      formatStageCommandRefusal(stage, cwd, lastCommandResponse),
      undefined,
      diagnostic,
      "REPAIRABLE",
    );
  }
  if (stage === "workspacify") {
    requireArtifactFile(path.join(cwd, "WORKSPACIFY-TREE-MANIFEST.json"), stage, cwd, lastCommandResponse);
    requireArtifactFile(path.join(cwd, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), stage, cwd, lastCommandResponse);
    return;
  }
  if (stage === "educe") {
    const artifact = readdirSync(cwd).find((name) => name.endsWith("-sequences.json"));
    if (artifact === undefined) {
      const diagnostic = artifactDiagnostic(stage, `root *-sequences.json in ${cwd}`, lastCommandResponse);
      throw new StageEngineError(
        "MISSING_STAGE_ARTIFACT",
        formatStageArtifactError(stage, cwd, diagnostic.problem, lastCommandResponse),
        undefined,
        diagnostic,
        "REPAIRABLE",
      );
    }
    return;
  }
  if (stage === "smooth") {
    requireArtifactFile(path.join(cwd, "smooth-sequences", "status.json"), stage, cwd, lastCommandResponse);
    return;
  }
  if (pkg === null) return;
  if (stage === "explain") {
    requireArtifactFile(path.join(pkg.directory, "EXPLAIN-RFC-SEED.md"), stage, cwd, lastCommandResponse);
    return;
  }
  if (stage === "grill") {
    requireArtifactFile(path.join(pkg.directory, "RFC.md"), stage, cwd, lastCommandResponse);
    return;
  }
  if (stage === "graphify") {
    requireArtifactFile(path.join(pkg.directory, "RFC-GRAPH.json"), stage, cwd, lastCommandResponse);
    return;
  }
  if (stage === "boundify") {
    requireArtifactFile(path.join(pkg.directory, "RFC-Dirs-Tree.json"), stage, cwd, lastCommandResponse);
    return;
  }
  if (stage === "split") {
    if (findSplitEvidence(pkg.directory) === null) {
      const diagnostic = artifactDiagnostic(
        stage,
        `*-SPLIT-Status.json record or Tickets.json in ${pkg.directory}`,
        lastCommandResponse,
      );
      throw new StageEngineError(
        "MISSING_STAGE_ARTIFACT",
        formatStageArtifactError(stage, cwd, diagnostic.problem, lastCommandResponse),
        undefined,
        diagnostic,
        "REPAIRABLE",
      );
    }
    return;
  }
  if (stage === "crystalize") {
    requireArtifactFile(path.join(pkg.directory, "README.md"), stage, cwd, lastCommandResponse);
    return;
  }
  if (stage === "drill") {
    requireArtifactFile(path.join(pkg.directory, "Tickets.json"), stage, cwd, lastCommandResponse);
  }
}

/**
 * The default terminal acceptance gate.
 *
 * Artifact existence proves the command wrote something; this gate proves the
 * stage reached the state its own status, verdict or certificate records. The
 * reader is read-only and runs after the artifact gate and before stage end.
 */
export function defaultAssertAcceptance(input: StageCheckInput): void {
  const { stage, cwd, pkg, workspace, lastCommandResponse } = input;
  const acceptance = readStageAcceptance(stage, {
    root: workspace.root,
    ...(pkg === null ? {} : { packagePath: pkg.path, directory: pkg.directory }),
  });
  if (acceptance.accepted) return;
  const diagnostic = acceptance.diagnostic ?? acceptanceDiagnostic(stage, acceptance.code, acceptance.reason);
  throw new StageEngineError(
    "STAGE_NOT_ACCEPTED",
    formatStageAcceptanceError(stage, cwd, acceptance, lastCommandResponse),
    undefined,
    diagnostic,
    "REPAIRABLE",
  );
}

/** True when a completion carries a state the next run must restore. */
// [::TICKET::] PX-516, PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-516|PX-529)' --for-spec --no-implementation-order`.
function shouldPersistCompletionState(reason: PipelineCompletionReason): boolean {
  return reason === "residue-remaining" || reason === "residue-resolution-required";
}

/** True for the stages whose execution changes the workspace the next step reads. */
// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function createsWorkspaceInputs(stage: StageName): boolean {
  return stage === "workspacify" || stage === "split" || stage === "drill";
}

/**
 * The stage whose gate governs the re-read after a structural stage.
 *
 * split re-reads with its own gate: it is the per-package producer of
 * Tickets.json, so applying the implementation gate here would demand every
 * package's tickets after the first package split and stop the stage. The
 * implement action applies the make gate itself before it delegates.
 */
// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function reReadStartStage(plan: StagePlan, stage: StageName): StageName {
  if (stage === "workspacify") return "educe";
  if (stage === "split") return "split";
  if (stage === "drill") return "make";
  return plan.selections[0]?.name ?? "make";
}

/**
 * The files whose change proves a stage executed.
 *
 * Only stages with a written evidence file take part in the freshness check.
 * A null result means the stage has no mechanical evidence and its acceptance
 * gate remains the authority.
 */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
const STAGE_EVIDENCE_FILES: Partial<Record<StageName, readonly string[]>> = {
  workspacify: ["WORKSPACIFY-TREE-MANIFEST.json", "WORKSPACIFY-ALLOCATE-MANIFEST.json"],
  smooth: [path.join("smooth-sequences", "status.json")],
  graphify: ["RFC-GRAPH.json", "RFC-GRAPHIFY-Status.json"],
  boundify: ["RFC-Dirs-Tree.json", "RFC-BOUNDIFY-Status.json"],
  split: ["Tickets.json", "RFC-SPLIT-Status.json"],
};

/** Stages whose recorded progress must differ after an absolute action. */
const STAGES_WITH_RECORDED_COUNTERS: ReadonlySet<StageName> = new Set([
  "workspacify",
  "educe",
  "smooth",
  "explain",
  "grill",
  "graphify",
  "boundify",
  "split",
]);

/** The safe reconciler command offered to Claude Code for a stale stage counter. */
function counterRepairCommand(stage: StageName, packageDirectory: string, round: number): string {
  return `node .claude/scripts/conver/repair-stage-counter.js --package="${packageDirectory}" --stage="${stage}" --round="${round}" --apply`;
}

/** The diagnostic for a stage whose recorded counter did not advance. */
// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
interface CounterNotAdvancingInput {
  readonly stage: StageName;
  readonly packageId: string | null;
  readonly round: number;
  readonly before: string;
  readonly after: string;
  readonly packageDirectory: string;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function counterNotAdvancingDiagnostic(input: CounterNotAdvancingInput): Diagnostic {
  const { stage, packageId, round, before, after, packageDirectory } = input;
  return buildDiagnostic({
    code: "STAGE_NOT_ADVANCING",
    problem: `stage ${stage} (package ${packageId ?? "-"}, round ${round}) completed without recorded progress advancing (${after})`,
    cause: `recorded progress stayed ${before}, not advancing to round ${round}`,
    why: "unchanged counter re-derives the stage and loops without progress",
    remedy: `run safe reconciler (${counterRepairCommand(stage, packageDirectory, round)}; dry-run omits --apply) or documented begin-run writer for ${stage} to advance counter to round ${round}; then complete the stage`,
    recheck: `recorded progress after ${stage} differs from ${before} and reaches round ${round}`,
    evidence: after,
  });
}

/** The diagnostic for an action derived twice because its counter did not advance. */
function repeatedDerivationDiagnostic(
  stage: StageName,
  packageId: string | null,
  round: number,
  packageDirectory: string,
): Diagnostic {
  return buildDiagnostic({
    code: "STAGE_NOT_ADVANCING",
    problem: `stage ${stage} (package ${packageId ?? "-"}, round ${round}) again derived with counter unchanged`,
    cause: `command returned; recorded counter stayed below round ${round}`,
    why: "repeating an action cannot advance a frozen counter",
    remedy: `run safe reconciler (${counterRepairCommand(stage, packageDirectory, round)}; dry-run omits --apply) or documented begin-run writer for ${stage} to reach round ${round}; then rerun the stage`,
    recheck: `next derivation selects a later round or action for package ${packageId ?? "-"}`,
    evidence: `stage=${stage} package=${packageId ?? "-"} round=${round}`,
  });
}

/** The evidence paths for one stage action, or null when it has none. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
function evidencePathsFor(
  stage: StageName,
  cwd: string,
  pkg: WorkspacePackage | null,
): readonly string[] | null {
  // educe is repeatable and may legitimately reproduce identical sequences, so
  // its counter (not a content digest) remains the progress authority.
  const names = STAGE_EVIDENCE_FILES[stage];
  if (names === undefined) return null;
  const base = pkg === null ? cwd : pkg.directory;
  return names.map((name) => path.join(base, name));
}

/** A digest over the evidence names and their contents; absent is a value. */
export function digestStageEvidence(
  stage: StageName,
  cwd: string,
  pkg: WorkspacePackage | null,
): string | null {
  const paths = evidencePathsFor(stage, cwd, pkg);
  if (paths === null) return null;
  const hash = createHash("sha256");
  for (const file of paths) {
    hash.update(path.basename(file));
    hash.update("\0");
    hash.update(existsSync(file) ? readFileSync(file) : "absent");
    hash.update("\0");
  }
  return `sha256:${hash.digest("hex")}`;
}

/** Require a stage with evidence to have changed at least one evidence file. */
export function assertStageEvidenceAdvanced(
  stage: StageName,
  cwd: string,
  pkg: WorkspacePackage | null,
  before: string | null,
  lastCommandResponse?: string,
): void {
  if (before === null) return;
  const after = digestStageEvidence(stage, cwd, pkg);
  if (after !== before) return;
  if (isCommandRefusal(lastCommandResponse)) {
    const diagnostic = refusalDiagnostic(stage, cwd, lastCommandResponse);
    throw new StageEngineError(
      "STAGE_COMMAND_REFUSED",
      `${formatStageCommandRefusal(stage, cwd, lastCommandResponse)}\n` +
        `evidence digest unchanged: ${after}`,
      undefined,
      diagnostic,
      "REPAIRABLE",
    );
  }
  const diagnostic = evidenceDiagnostic(stage, after);
  throw new StageEngineError(
    "STAGE_NOT_ADVANCING",
    diagnostic.problem,
    undefined,
    diagnostic,
    "REPAIRABLE",
  );
}

/**
 * The identity of one stage action.
 *
 * Two consecutive derivations of the same identity mean the counter did not
 * advance: the stage would run forever otherwise.
 */
// [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
function stageActionSignature(action: {
  layer: string;
  stage: StageName;
  packageId: string | null;
  round: number;
}): string {
  return `${action.layer}:${action.stage}:${action.packageId ?? ""}:${action.round}`;
}

/** Work stages whose unchanged repetition means the loop is not advancing. */
const WORK_PROGRESS_GUARDED_STAGES: ReadonlySet<StageName> = new Set(["crystalize", "drill"]);
/** A work action may execute once per snapshot fingerprint before repairs run. */
const MAX_SAME_WORK_ACTION_EXECUTIONS = 1;
/** A repeated action gets a bounded number of registered repair attempts. */
const MAX_WORK_REPAIR_ATTEMPTS = 2;
/** The diagnostic a repeated action carries after its repair budget is spent. */
const STAGE_ACTION_ISOLATED = "STAGE_ACTION_ISOLATED";

/**
 * Return the guard signature for an action that must change snapshot work, or
 * null when the action is outside the guard or a relative forced rerun.
 */
// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
function guardedWorkActionSignature(
  action: PipelineAction,
  plan: StagePlan,
): string | null {
  if (action.kind === "implement") return "implement";
  if (action.kind !== "stage") return null;
  if (!WORK_PROGRESS_GUARDED_STAGES.has(action.stage)) return null;
  if (isRelativeSelection(plan, action.stage)) return null;
  return stageActionSignature(action);
}

// [::TICKET::] PX-536, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-536|PX-537)' --for-spec --no-implementation-order`.
function stageActionIsolatedDiagnostic(
  signature: string,
  fingerprint: string,
  packageIds: readonly string[],
): Diagnostic {
  return buildDiagnostic({
    code: STAGE_ACTION_ISOLATED,
    problem: `action ${signature} repeated with unchanged work state after bounded repairs (${packageIds.join(", ") || "no packages"})`,
    cause: `work fingerprint ${fingerprint} did not change after the action or registered repairs`,
    why: "repeating an unchanged action would reproduce the same no-progress cycle",
    remedy: "inspect the isolated action and package evidence, remove the blocking condition, then rerun",
    recheck: "the next derivation sees a changed ticketSetDigest, endpointCondition, crystal token, crystalFresh or residue fingerprint",
    evidence: `signature=${signature} fingerprint=${fingerprint}`,
  });
}

/** Drop seals whose ticket-set digest no longer matches the current package. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function pruneStaleShipSeals(
  state: PipelineRunState,
  snapshot: PipelineSnapshot,
): PipelineRunState {
  const digestById = new Map(snapshot.packages.map((pkg) => [pkg.id, pkg.ticketSetDigest] as const));
  const nextSeals = new Map(
    [...state.shipSeals].filter(([packageId, seal]) => digestById.get(packageId) === seal.ticketSetDigest),
  );
  return nextSeals.size === state.shipSeals.size ? state : { ...state, shipSeals: nextSeals };
}

// [::TICKET::] PX-455, PX-469, PX-475, PX-478, PX-524, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-469|PX-475|PX-478|PX-524|PX-527)' --for-spec --no-implementation-order`.
interface StageActionInput {
  action: Extract<PipelineAction, { kind: "stage" }>;
  workspace: WorkspaceModel;
  checkPrecondition: (input: StageCheckInput) => void;
  checkArtifact: (input: StageCheckInput) => void;
  checkAcceptance: (input: StageCheckInput) => void;
  runStageCommand: StageCommandRunner;
  onStageStart?: (record: StageRunRecord) => void;
  onStageEnd?: (record: StageRunRecord) => void;
  onCommandStart?: (activity: StageCommandActivity) => void;
  onCommandEnd?: () => void;
  /** True when the plan selected this stage with a relative count. */
  isRelative: boolean;
  /** True in production; false for a test double that does not write files. */
  checkEvidence: boolean;
  readProgress?: (input: StageProgressInput) => string;
  onRelativeProgress?: (record: RelativeProgressRecord) => void;
  completionOracle?: CommandCompletionOracle;
  escalationTracker?: StageEscalationTracker;
  initialRepairDirective?: string;
}

/** Attach the stage action to a StageEngineError exactly once. */
// [::TICKET::] PX-478, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478|PX-484) --for-spec --no-implementation-order`.
function annotateStageError(
  error: unknown,
  action: Extract<PipelineAction, { kind: "stage" }>,
  cwd: string,
): unknown {
  if (error instanceof StageEngineError && error.detail === undefined) {
    return new StageEngineError(
      error.code,
      error.message,
      {
        stage: action.stage,
        packageId: action.packageId,
        round: action.round,
        cwd,
      },
      error.diagnostic,
      error.classification,
    );
  }
  return error;
}

/** The result of one stage action: done, or repair required. */
// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
export type StageActionOutcome =
  | { readonly outcome: "completed" }
  | { readonly outcome: "repair-required"; readonly diagnostic: Diagnostic };

/** True for a failure the loop can repair. */
// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
function isRepairableFailure(error: unknown): error is StageEngineError & { diagnostic: Diagnostic } {
  return error instanceof StageEngineError
    && error.classification === "REPAIRABLE"
    && error.diagnostic !== undefined;
}

/** The repair instruction appended to the re-invocation. */
export function buildRepairDirective(stage: StageName, diagnostic: Diagnostic): string {
  return [
    `# Stage repair — ${stage}`,
    `Problem: ${diagnostic.problem}`,
    `Cause: ${diagnostic.cause}`,
    `Why: ${diagnostic.why}`,
    `Remedy: ${diagnostic.remedy}`,
    `Recheck: ${diagnostic.recheck}`,
    "Apply remedy; verify Recheck; then report completion.",
  ].join("\n");
}

// [::TICKET::] PX-455, PX-466, PX-469, PX-475, PX-478, PX-484, PX-524, PX-527, PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-466|PX-469|PX-475|PX-478|PX-484|PX-524|PX-527|PX-532)' --for-spec --no-implementation-order`.
export interface SharedStageAttemptCommand {
  readonly command: string;
  readonly commandName?: string;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
export interface SharedStageAttemptInput {
  readonly stage: StageName;
  readonly round: number;
  readonly packageId: string | null;
  readonly cwd: string;
  readonly workspace: WorkspaceModel;
  readonly pkg: WorkspacePackage | null;
  readonly commands: readonly SharedStageAttemptCommand[];
  readonly checkPrecondition?: (input: StageCheckInput) => void;
  readonly assertPrecondition?: (input: StageCheckInput) => void;
  readonly checkArtifact?: (input: StageCheckInput) => void;
  readonly assertArtifact?: (input: StageCheckInput) => void;
  readonly checkAcceptance?: (input: StageCheckInput) => void;
  readonly assertAcceptance?: (input: StageCheckInput) => void;
  readonly runStageCommand?: StageCommandRunner;
  readonly runCommand?: StageCommandRunner;
  readonly onCommandStart?: (activity: StageCommandActivity) => void;
  readonly onCommandEnd?: () => void;
  readonly isRelative: boolean;
  readonly checkEvidence: boolean;
  readonly readProgress?: (input: StageProgressInput) => string;
  readonly onRelativeProgress?: (record: RelativeProgressRecord) => void;
  readonly completionOracle?: CommandCompletionOracle;
  readonly escalationTracker?: StageEscalationTracker;
  readonly initialRepairDirective?: string;
  readonly promptOverride?: string | null;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
export type SharedStageAttemptResult =
  | { readonly outcome: "accepted"; readonly response: string; readonly attempts: number }
  | {
    readonly outcome: "repair-required";
    readonly diagnostic: Diagnostic;
    readonly response: string;
    readonly attempts: number;
  };

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function annotateSharedStageError(
  error: unknown,
  stage: StageName,
  packageId: string | null,
  round: number,
  cwd: string,
): unknown {
  if (error instanceof StageEngineError && error.detail === undefined) {
    return new StageEngineError(
      error.code,
      error.message,
      { stage, packageId, round, cwd },
      error.diagnostic,
      error.classification,
    );
  }
  return error;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function escalationExhaustedDiagnostic(
  stage: StageName,
  code: string,
  reason: string,
  attempts: number,
): Diagnostic {
  return buildDiagnostic({
    code: "ESCALATION_EXHAUSTED",
    problem: `stage ${stage} remained incomplete after ${attempts} attempts: ${code}`,
    cause: reason,
    why: "fourth consecutive incomplete send cannot converge; must not advance the pipeline",
    remedy: `inspect the ${stage} result; repair input; rerun stage`,
    recheck: `completion oracle accepts ${stage} within ${MAX_ESCALATIONS + 1} attempts`,
  });
}

/**
 * Execute one stage attempt sequence with shared enforcement: precondition,
 * evidence, artifact, acceptance, repair directives, progress repair and the
 * completion oracle/escalation tracker. Stage-engine and list-mode both call
 * this function so their enforcement cannot diverge.
 */
export async function runSharedStageAttempt(input: SharedStageAttemptInput): Promise<SharedStageAttemptResult> {
  const checkPrecondition = input.checkPrecondition ?? input.assertPrecondition ?? defaultAssertPrecondition;
  const checkArtifact = input.checkArtifact ?? input.assertArtifact ?? defaultAssertArtifact;
  const checkAcceptance = input.checkAcceptance ?? input.assertAcceptance ?? defaultAssertAcceptance;
  const runStageCommand = input.runStageCommand ?? input.runCommand;
  if (runStageCommand === undefined) {
    throw new StageEngineError("HARNESS_DRIFT", "runSharedStageAttempt requires runStageCommand or runCommand");
  }
  const progressInput: StageProgressInput = {
    stage: input.stage,
    root: input.workspace.root,
    ...(input.pkg === null ? {} : { packagePath: input.pkg.path, directory: input.pkg.directory }),
    cwd: input.cwd,
    packageId: input.packageId,
  };
  const progressReader = input.readProgress ?? readStageProgress;
  const progressAtStart = progressReader(progressInput);
  const progressBefore = input.isRelative ? progressAtStart : null;
  try {
    checkPrecondition({
      stage: input.stage,
      cwd: input.cwd,
      pkg: input.pkg,
      workspace: input.workspace,
    });
  } catch (error) {
    const annotated = annotateSharedStageError(error, input.stage, input.packageId, input.round, input.cwd);
    if (isRepairableFailure(annotated)) {
      process.stdout.write(`${formatDiagnostic(annotated.diagnostic)}\n`);
      return { outcome: "repair-required", diagnostic: annotated.diagnostic, response: "", attempts: 0 };
    }
    throw annotated;
  }
  const evidenceBefore = digestStageEvidence(input.stage, input.cwd, input.pkg);
  const oracle = input.completionOracle ?? defaultCompletionOracle;
  const tracker = input.escalationTracker ?? defaultEscalationTracker;
  const identity = stageIdentity(input.stage, input.packageId, input.round);
  const target: CompletionTarget = {
    root: input.workspace.root,
    ...(input.pkg === null ? {} : { packagePath: input.pkg.path, directory: input.pkg.directory }),
    packageId: input.packageId,
    cwd: input.cwd,
    round: input.round,
  };
  let repairDirective: string | undefined = input.initialRepairDirective;
  let escalationLevel = 0;
  let attempts = 0;
  for (;;) {
    attempts += 1;
    let lastCommandResponse = "";
    const snapshotBefore = captureCompletionSnapshot(target);
    for (const command of input.commands) {
      const referenceCommand = command.commandName ?? command.command;
      const packageReference = renderPackageReference({
        command: referenceCommand,
        cwd: input.cwd,
        workspaceRoot: input.workspace.root,
        pkg: input.pkg,
        familyIndex: input.workspace.familyIndex ?? EMPTY_FAMILY_INDEX,
      });
      const packageName = input.pkg?.name ?? input.workspace.name;
      input.onCommandStart?.({ packageName, command: referenceCommand });
      try {
        const response = await runStageCommand({
          cwd: input.cwd,
          command: command.command,
          stage: input.stage,
          round: input.round,
          packageId: input.packageId,
          promptOverride: input.promptOverride ?? promptOverrideFor(input.stage),
          ...(repairDirective === undefined ? {} : { repairDirective }),
          escalationLevel,
          isResume: input.round > 1 || escalationLevel > 0,
          ...(packageReference === undefined ? {} : { packageReference }),
        });
        if (typeof response === "string") lastCommandResponse = response;
      } finally {
        input.onCommandEnd?.();
      }
    }
    try {
      if (input.checkEvidence) {
        assertStageEvidenceAdvanced(input.stage, input.cwd, input.pkg, evidenceBefore, lastCommandResponse);
      }
      checkArtifact({
        stage: input.stage,
        cwd: input.cwd,
        pkg: input.pkg,
        workspace: input.workspace,
        lastCommandResponse,
      });
      checkAcceptance({
        stage: input.stage,
        cwd: input.cwd,
        pkg: input.pkg,
        workspace: input.workspace,
        lastCommandResponse,
      });
      if (input.checkEvidence && !input.isRelative && STAGES_WITH_RECORDED_COUNTERS.has(input.stage)) {
        let progressAfter = progressReader(progressInput);
        if (progressAfter === progressAtStart) {
          const repairResult = defaultRepairRegistry.run("STAGE_NOT_ADVANCING", {
            root: input.workspace.root,
            packageDirectory: input.cwd,
            stage: input.stage,
            round: input.round,
            stageActionAccepted: true,
            backupRoot: restoreBackupRoot(input.workspace.root, Date.now()),
            nowMs: Date.now(),
          });
          process.stdout.write(`${formatRepairAuditLine({
            code: "STAGE_NOT_ADVANCING",
            classification: "mechanical",
            repairId: repairResult.repairId || "reconcile-stage-counter",
            attempt: 1,
            result: !repairResult.ok ? "rolled-back" : repairResult.applied ? "applied" : "no-op",
          })}\n`);
          if (repairResult.applied) progressAfter = progressReader(progressInput);
        }
        if (progressAfter === progressAtStart) {
          const diagnostic = counterNotAdvancingDiagnostic({
            stage: input.stage,
            packageId: input.packageId,
            round: input.round,
            before: progressAtStart,
            after: progressAfter,
            packageDirectory: input.cwd,
          });
          throw new StageEngineError(
            "STAGE_NOT_ADVANCING",
            diagnostic.problem,
            undefined,
            diagnostic,
            "REPAIRABLE",
          );
        }
      }
    } catch (error) {
      const annotated = annotateSharedStageError(error, input.stage, input.packageId, input.round, input.cwd);
      if (!isRepairableFailure(annotated)) throw annotated;
      process.stdout.write(`${formatDiagnostic(annotated.diagnostic)}\n`);
      const verdict: CompletionVerdict = {
        accepted: false,
        verified: true,
        code: annotated.diagnostic.code,
        reason: annotated.diagnostic.problem,
        diagnostic: annotated.diagnostic,
      };
      const decision = tracker.decide(identity, verdict);
      if (decision.kind === "stop") {
        const diagnostic = escalationExhaustedDiagnostic(input.stage, verdict.code, verdict.reason, decision.attempts);
        process.stdout.write(`${formatDiagnostic(diagnostic)}\n`);
        return { outcome: "repair-required", diagnostic, response: lastCommandResponse, attempts };
      }
      if (decision.kind === "resend") escalationLevel = decision.escalationLevel;
      repairDirective = buildRepairDirective(input.stage, annotated.diagnostic);
      continue;
    }
    const snapshotAfter = captureCompletionSnapshot(target);
    const verdict = oracle.judge({
      command: input.stage,
      target,
      before: snapshotBefore,
      after: snapshotAfter,
    });
    const decision: EscalationDecision = tracker.decide(identity, verdict);
    if (decision.kind === "accepted") {
      if (progressBefore !== null) {
        const progressAfter = input.readProgress?.(progressInput) ?? progressReader(progressInput);
        input.onRelativeProgress?.({
          stage: input.stage,
          packageId: input.packageId,
          round: input.round,
          changed: progressBefore !== progressAfter,
        });
      }
      return { outcome: "accepted", response: lastCommandResponse, attempts };
    }
    if (decision.kind === "stop") {
      const diagnostic = escalationExhaustedDiagnostic(input.stage, verdict.code, verdict.reason, decision.attempts);
      process.stdout.write(`${formatDiagnostic(diagnostic)}\n`);
      return { outcome: "repair-required", diagnostic, response: lastCommandResponse, attempts };
    }
    escalationLevel = decision.escalationLevel;
    repairDirective = buildRepairDirective(
      input.stage,
      buildDiagnostic({
        code: verdict.code,
        problem: `stage ${input.stage} missed terminal state: ${verdict.reason}`,
        cause: verdict.reason,
        why: "conver must resend incomplete stages before advancing",
        remedy: `complete ${input.stage} to its declared terminal state`,
        recheck: `completion oracle accepts ${input.stage}`,
      }),
    );
  }
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
async function runStageAction(input: StageActionInput): Promise<StageActionOutcome> {
  const { action } = input;
  const definition = stageDefinition(action.stage);
  const pkg = action.packageId === null
    ? null
    : input.workspace.packages.find((candidate) => candidate.id === action.packageId) ?? null;
  if (action.packageId !== null && pkg === null) {
    throw new StageEngineError(
      "MISSING_STAGE_INPUT",
      `stage ${action.stage} names package ${action.packageId}, which is absent from the workspace model`,
      {
        stage: action.stage,
        packageId: action.packageId,
        round: action.round,
        cwd: input.workspace.root,
      },
    );
  }
  const cwd = pkg === null ? input.workspace.root : pkg.directory;
  const record: StageRunRecord = {
    stage: action.stage,
    cwd,
    round: action.round,
    packageId: action.packageId,
  };
  input.onStageStart?.(record);
  try {
    const result = await runSharedStageAttempt({
      stage: action.stage,
      round: action.round,
      packageId: action.packageId,
      cwd,
      workspace: input.workspace,
      pkg,
      commands: definition.commands.map((command) => ({ command, commandName: command })),
      checkPrecondition: input.checkPrecondition,
      checkArtifact: input.checkArtifact,
      checkAcceptance: input.checkAcceptance,
      runStageCommand: input.runStageCommand,
      onCommandStart: input.onCommandStart,
      onCommandEnd: input.onCommandEnd,
      isRelative: input.isRelative,
      checkEvidence: input.checkEvidence,
      readProgress: input.readProgress,
      onRelativeProgress: input.onRelativeProgress,
      completionOracle: input.completionOracle,
      escalationTracker: input.escalationTracker,
      initialRepairDirective: input.initialRepairDirective,
    });
    if (result.outcome === "repair-required") {
      return { outcome: "repair-required", diagnostic: result.diagnostic };
    }
    input.onStageEnd?.(record);
    return { outcome: "completed" };
  } catch (error) {
    const annotated = annotateStageError(error, action, cwd);
    if (isRepairableFailure(annotated)) {
      process.stdout.write(`${formatDiagnostic(annotated.diagnostic)}\n`);
      return { outcome: "repair-required", diagnostic: annotated.diagnostic };
    }
    throw annotated;
  }
}

/**
 * The initial scope for a run.
 *
 * A workspacify-first plan has no packages yet, so its selection is deferred
 * until the stage publishes the manifests. Every other entry either has a
 * package set to resolve against or cannot resolve the request at all.
 */
function initialPackageScope(
  model: WorkspaceModel,
  plan: StagePlan,
  request: PackageScopeRequest,
): PackageScope | null {
  if (!request.given) return { kind: "all" };
  if (model.packages.length > 0) return resolvePackageScope(model.packages, request);
  const first = plan.selections[0]?.name;
  if (first === "workspacify") return null;
  throw unresolvedSelectionError("the initial workspace read");
}

/**
 * Execute a plan until the reducer returns complete.
 *
 * A phase transition is a state change, not a remembered command: the next
 * iteration re-reads the snapshot before it sends anything.
 */
export async function runStagePlan(input: RunStagePlanInput): Promise<PipelineCompletionReason> {
  const previousCwd = process.cwd();
  const checkPrecondition = input.deps.assertPrecondition ?? defaultAssertPrecondition;
  const checkArtifact = input.deps.assertArtifact ?? defaultAssertArtifact;
  const checkAcceptance = input.deps.assertAcceptance ?? defaultAssertAcceptance;
  const readSnapshot = input.deps.readSnapshot ?? readPipelineSnapshot;
  const readProgress = input.deps.readProgress ?? readStageProgress;
  const repairWorkProgress = input.deps.repairWorkProgress ?? ((repairInput: {
    readonly root: string;
    readonly packageDirectories: readonly string[];
    readonly backupRoot?: string;
    readonly nowMs?: number;
  }): MechanicalRepairResult => defaultRepairRegistry.run("WORK_NO_PROGRESS", {
    root: repairInput.root,
    packageDirectory: repairInput.root,
    packageDirectories: repairInput.packageDirectories,
    backupRoot: repairInput.backupRoot,
    nowMs: repairInput.nowMs,
  }));
  const scopeRequest = input.packageScopeRequest
    ?? { given: false, raw: [], names: [] };
  validatePackageScopeRequest({
    plan: input.plan,
    request: scopeRequest,
    allowWorkspaceScope: input.allowWorkspaceScope ?? false,
  });

  const implementationSelections = input.plan.selections.filter((selection) =>
    IMPLEMENTATION_STAGE_SET.has(selection.name),
  );
  const selectedImplementationStages = implementationSelections.length === IMPLEMENTATION_STAGES.length
    ? undefined
    : new Set(implementationSelections.map((selection) => selection.name));

  let model = input.workspace;
  let scope: PackageScope | null = input.resolvedPackageScope
    ?? initialPackageScope(model, input.plan, scopeRequest);
  let state = createInitialPipelineState(
    input.plan,
    input.options.maxCount,
    input.initialRelativeProgress,
    input.initialPipelineState,
  );
  const roundTracker = createRoundTracker(input.plan);
  let committedProgress: ReadonlyMap<StageName, RelativeStageProgress> = new Map(
    input.initialRelativeProgress ?? [],
  );
  const commitAction = async (
    completedRounds: readonly StageRoundCompletion[],
    lastAction: ActionCommitRecord["lastAction"],
    pipelineState: PipelineRunState,
    forceStateOnly = false,
  ): Promise<void> => {
    if (input.onActionCommitted === undefined) return;
    if (!forceStateOnly && completedRounds.length === 0 && lastAction === null) return;
    await input.onActionCommitted({
      relativeProgress: committedProgress,
      completedRounds,
      lastAction,
      workspace: model,
      pipelineState,
    });
  };
  let runs = 0;
  let skips = 0;
  let cycles = 0;
  const blockedActions: StageBlockedRecord[] = [];
  const blockedStageActionKeys = new Set<string>();
  const mechanicalRepairAttempts = new Set<string>();
  let pendingRepairDirective: string | undefined = input.initialRepairDirective;
  let lastStageSignature: string | null = null;
  const workActionFingerprints = new Map<string, { fingerprint: string; executions: number }>();
  const workRepairAttempts = new Map<string, number>();
  const ranPairs = new Set<string>();
  const skippedPairs = new Set<string>();

  try {
    for (;;) {
      const phase = state.phase;
      if (scope === null && model.packages.length > 0) {
        scope = resolvePackageScope(model.packages, scopeRequest);
        input.onPackageScopeResolved?.(scope);
      }
      if (scope !== null) assertScopeStillPresent(model.packages, scope);
      let rawSnapshot: PipelineSnapshot;
      try {
        rawSnapshot = readSnapshot({ root: model.root, plan: input.plan, workspace: model });
      } catch (error) {
        if (error instanceof PipelineSnapshotError && error.code === "TICKETS_UNREADABLE") {
          const classification = classifyFailureForRepair({
            code: error.code,
            message: error.message,
          });
          const repairKey = `snapshot:${error.code}:${error.ticketsPath ?? model.root}`;
          if (
            classification.kind === "mechanical"
            && classification.repairId !== null
            && !mechanicalRepairAttempts.has(repairKey)
          ) {
            mechanicalRepairAttempts.add(repairKey);
            const packageDirectory = error.ticketsPath === undefined
              ? model.root
              : path.dirname(error.ticketsPath);
            const repairResult = defaultRepairRegistry.run(error.code, {
              root: model.root,
              packageDirectory,
              backupRoot: restoreBackupRoot(model.root, Date.now()),
              nowMs: Date.now(),
            });
            process.stdout.write(`${formatRepairAuditLine({
              code: error.code,
              classification: "mechanical",
              repairId: repairResult.repairId || classification.repairId,
              attempt: 1,
              result: !repairResult.ok ? "rolled-back" : repairResult.applied ? "applied" : "no-op",
            })}\n`);
            if (repairResult.applied) {
              lastStageSignature = null;
              continue;
            }
          }
        }
        throw error;
      }
      const scopedSnapshot = scope === null
        ? rawSnapshot
        : filterSnapshotToScope(rawSnapshot, scope);
      const snapshot = blockedStageActionKeys.size === 0
        ? scopedSnapshot
        : { ...scopedSnapshot, blockedActions: blockedStageActionKeys };
      const step = deriveNextPipelineStep(snapshot, state);
      roundTracker.recordSkips(step.skipped);

      for (const skipped of step.skipped) {
        const pair = `${skipped.stage}:${skipped.packageId ?? ""}`;
        if (ranPairs.has(pair) || skippedPairs.has(pair)) continue;
        skippedPairs.add(pair);
        skips += 1;
        input.onPipelineStep?.({
          phase,
          stage: skipped.stage,
          packageId: skipped.packageId,
          command: null,
          decision: "skip",
          runs,
          skips,
          cycles,
        });
      }

      const workSignature = guardedWorkActionSignature(step.action, input.plan);
      if (workSignature !== null) {
        const fingerprint = workProgressFingerprint(snapshot);
        const previous = workActionFingerprints.get(workSignature);
        if (previous !== undefined
          && previous.fingerprint === fingerprint
          && previous.executions >= MAX_SAME_WORK_ACTION_EXECUTIONS) {
          state = pruneStaleShipSeals(state, snapshot);
          const repairAttempts = workRepairAttempts.get(workSignature) ?? 0;
          if (repairAttempts < MAX_WORK_REPAIR_ATTEMPTS) {
            workRepairAttempts.set(workSignature, repairAttempts + 1);
            const repairResult = repairWorkProgress({
              root: model.root,
              packageDirectories: model.packages.map((pkg) => pkg.directory),
              backupRoot: restoreBackupRoot(model.root, Date.now()),
              nowMs: Date.now(),
            });
            process.stdout.write(
              `[work-repair] signature=${workSignature} repair=${repairResult.repairId || WORK_PROGRESS_REPAIR_ID} ` +
                `attempt=${repairAttempts + 1} applied=${repairResult.applied} reason=${repairResult.reason}\n`,
            );
            if (repairResult.applied) {
              workActionFingerprints.set(workSignature, { fingerprint, executions: 0 });
              continue;
            }
          }
          const diagnostic = stageActionIsolatedDiagnostic(
            workSignature,
            fingerprint,
            snapshot.packages.map((pkg) => pkg.id),
          );
          process.stdout.write(`${formatDiagnostic(diagnostic)}\n`);
          const record: StageBlockedRecord = {
            stage: step.action.kind === "stage" ? step.action.stage : "make",
            packageId: step.action.kind === "stage" ? step.action.packageId : null,
            round: step.action.kind === "stage" ? step.action.round : 0,
            code: diagnostic.code,
            evidence: diagnostic.problem,
            diagnostic,
          };
          blockedActions.push(record);
          input.onStageBlocked?.(record);
          if (step.action.kind === "stage" && step.action.packageId !== null) {
            blockedStageActionKeys.add(`${step.action.stage}:${step.action.packageId}`);
            lastStageSignature = null;
            continue;
          }
          const completedRounds = roundTracker.flushAll(snapshot);
          await commitAction(completedRounds, null, state, true);
          input.onPipelineStep?.({
            phase,
            stage: null,
            packageId: null,
            command: null,
            decision: "complete",
            reason: "repair-required",
            runs,
            skips,
            cycles,
          });
          return "repair-required";
        }
        workActionFingerprints.set(workSignature, {
          fingerprint,
          executions: previous?.fingerprint === fingerprint ? previous.executions + 1 : 1,
        });
      }

      if (step.action.kind === "complete") {
        if (scope === null && scopeRequest.given) {
          throw unresolvedSelectionError("the plan");
        }
        if (step.action.reason === "residue-resolution-required") {
          const issues = step.residueResolutionIssues ?? [];
          for (const issue of issues) {
            const stateSummary = Object.entries(issue.states)
              .map(([residueId, state]) => `${residueId}:${state}`)
              .join(", ");
            const diagnostic = buildDiagnostic({
              code: "RESIDUE_RESOLUTION_REQUIRED",
              problem: `package ${issue.packageId} residue unresolved: ${issue.activeIds.join(", ") || stateSummary}`,
              cause: `no open valid removal/retirement resolution (${stateSummary || "no active state"})`,
              why: "closed attempt/carrier cannot cover persisting residue; repeating the loop cannot converge",
              remedy: "run /drill-rfc-down to create a removal resolution ticket or record validated requirement retirement",
              recheck: "open valid resolution ticket or validated retirement record exists; README marker cleared",
              evidence: issue.activeIds.join(",") || stateSummary,
            });
            const record: StageBlockedRecord = {
              stage: "drill",
              packageId: issue.packageId,
              round: 0,
              code: diagnostic.code,
              evidence: diagnostic.problem,
              diagnostic,
            };
            input.onStageBlocked?.(record);
          }
          const completedRounds = roundTracker.flushAll(snapshot);
          await commitAction(completedRounds, null, step.nextState, true);
          input.onPipelineStep?.({
            phase: "complete",
            stage: null,
            packageId: null,
            command: null,
            decision: "complete",
            reason: "repair-required",
            runs,
            skips,
            cycles,
          });
          return "repair-required";
        }
        // Blocked actions make the run incomplete even when the reducer has no
        // further action to derive. The watcher stops with the named evidence;
        // it does not wait for a condition that cannot change by itself.
        const reason = blockedActions.length > 0
          ? "repair-required"
          : step.action.reason;
        const completedRounds = roundTracker.flushAll(snapshot);
        if (shouldPersistCompletionState(reason)) {
          await commitAction(completedRounds, null, step.nextState, true);
        } else {
          await commitAction(completedRounds, null, state);
        }
        input.onPipelineStep?.({
          phase: "complete",
          stage: null,
          packageId: null,
          command: null,
          decision: "complete",
          reason,
          runs,
          skips,
          cycles,
        });
        return reason;
      }

      if (phase === "evolve" && step.nextState.phase === "implement") cycles += 1;
      state = step.nextState;

      await commitAction(roundTracker.flushBefore(step.action, snapshot), null, state);

      if (step.action.kind === "implement") {
        if (input.onActionCommitted !== undefined) {
          await commitAction([], null, state, true);
        }
        // The implementation loop must see the published implementation order.
        // Re-reading here covers a skipped split, whose own re-read never runs.
        // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
        model = input.deps.readWorkspace(input.plan, "make");
        if (scope !== null) assertScopeStillPresent(model.packages, scope);
        if (scope === null && scopeRequest.given && model.packages.length === 0) {
          throw unresolvedSelectionError("the implementation re-read");
        }
        lastStageSignature = null;
        input.onPipelineStep?.({
          phase: "implement",
          stage: null,
          packageId: null,
          command: null,
          decision: "delegate",
          runs,
          skips,
          cycles,
        });
        // The boundary sits below every upstream stage, so all split rounds have
        // completed before this reflection runs.
        await input.deps.beforeImplementation?.({ root: model.root });
        const loopOptions = scope !== null && scope.kind === "selected"
          ? { ...input.options, packages: [...scope.names] }
          : input.options;
        const outcome = await input.deps.runImplementationLoop({
          ...loopOptions,
          workspace: model,
          ...(selectedImplementationStages === undefined
            ? {}
            : { selectedImplementationStages }),
        });
        if ((outcome.blocked?.length ?? 0) > 0) {
          input.onPipelineBlocked?.(outcome.blocked);
        }
        state = advanceAfterImplementation(state, outcome);
        await commitAction([], null, state, true);
        continue;
      }

      // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
      const stageAction = step.action as Extract<PipelineAction, { kind: "stage" }>;
      const stageSignature = stageActionSignature(stageAction);
      if (stageSignature === lastStageSignature) {
        const advancingPackage = stageAction.packageId === null
          ? null
          : model.packages.find((pkg) => pkg.id === stageAction.packageId) ?? null;
        const advancingDirectory = advancingPackage?.directory ?? model.root;
        const derivationRepairKey = `derivation:${stageSignature}`;
        if (!mechanicalRepairAttempts.has(derivationRepairKey)) {
          mechanicalRepairAttempts.add(derivationRepairKey);
          const repairResult = defaultRepairRegistry.run("STAGE_NOT_ADVANCING", {
            root: model.root,
            packageDirectory: advancingDirectory,
            stage: stageAction.stage,
            round: stageAction.round,
            stageActionAccepted: true,
            backupRoot: restoreBackupRoot(model.root, Date.now()),
            nowMs: Date.now(),
          });
          process.stdout.write(`${formatRepairAuditLine({
            code: "STAGE_NOT_ADVANCING",
            classification: "mechanical",
            repairId: repairResult.repairId || "reconcile-stage-counter",
            attempt: 1,
            result: !repairResult.ok ? "rolled-back" : repairResult.applied ? "applied" : "no-op",
          })}\n`);
          if (repairResult.applied) {
            lastStageSignature = null;
            continue;
          }
        }
        const diagnostic = repeatedDerivationDiagnostic(
          stageAction.stage,
          stageAction.packageId,
          stageAction.round,
          advancingDirectory,
        );
        process.stdout.write(`${formatDiagnostic(diagnostic)}\n`);
        const record: StageBlockedRecord = {
          stage: stageAction.stage,
          packageId: stageAction.packageId,
          round: stageAction.round,
          code: diagnostic.code,
          evidence: diagnostic.problem,
          diagnostic,
        };
        blockedActions.push(record);
        input.onStageBlocked?.(record);
        const relativeAction = isRelativeSelection(input.plan, stageAction.stage);
        if (
          stageDefinition(stageAction.stage).scope === "workspace"
          || stageAction.packageId === null
          || relativeAction
        ) {
          const completedRounds = roundTracker.flushAll(snapshot);
          await commitAction(completedRounds, null, state, true);
          input.onPipelineStep?.({
            phase,
            stage: null,
            packageId: null,
            command: null,
            decision: "complete",
            reason: "repair-required",
            runs,
            skips,
            cycles,
          });
          return "repair-required";
        }
        blockedStageActionKeys.add(`${stageAction.stage}:${stageAction.packageId}`);
        lastStageSignature = null;
        continue;
      }
      lastStageSignature = stageSignature;

      runs += 1;
      ranPairs.add(`${step.action.stage}:${step.action.packageId ?? ""}`);
      input.onPipelineStep?.({
        phase: step.action.layer,
        stage: step.action.stage,
        packageId: step.action.packageId,
        command: stageDefinition(step.action.stage).commands.join(","),
        decision: "run",
        round: step.action.round,
        runs,
        skips,
        cycles,
        ...(step.relative === undefined ? {} : { relative: step.relative }),
      });

      const forcedBoundaryStage = isForcedBoundaryStage(stageAction.stage)
        && isRelativeSelection(input.plan, stageAction.stage);
      if (forcedBoundaryStage) {
        const boundaryPackage = stageAction.packageId === null
          ? null
          : model.packages.find((pkg) => pkg.id === stageAction.packageId) ?? null;
        if (boundaryPackage === null || input.deps.runBoundaryStage === undefined) {
          throw new StageEngineError(
            "MISSING_STAGE_INPUT",
            `stage ${stageAction.stage} requires runBoundaryStage for package ${stageAction.packageId ?? "-"}`,
            {
              stage: stageAction.stage,
              packageId: stageAction.packageId,
              round: stageAction.round,
              cwd: boundaryPackage?.directory ?? model.root,
            },
          );
        }
        const record: StageRunRecord = {
          stage: stageAction.stage,
          cwd: boundaryPackage.directory,
          round: stageAction.round,
          packageId: stageAction.packageId,
        };
        input.onStageStart?.(record);
        await input.deps.runBoundaryStage({
          pkg: boundaryPackage,
          stage: stageAction.stage as "consolidate" | "find",
          round: stageAction.round,
          options: { ...input.options, workspace: model },
        });
        input.onStageEnd?.(record);
        committedProgress = state.relativeProgress;
        await commitAction(
          roundTracker.recordRun(step.action, state.relativeProgress, snapshot),
          {
            stage: stageAction.stage,
            packageId: stageAction.packageId,
            round: stageAction.round,
          },
          state,
        );
        continue;
      }

      const actionOutcome = await runStageAction({
        action: step.action,
        workspace: model,
        checkPrecondition,
        checkArtifact,
        checkAcceptance,
        runStageCommand: input.deps.runStageCommand,
        onStageStart: input.onStageStart,
        onStageEnd: input.onStageEnd,
        onCommandStart: input.onCommandStart,
        onCommandEnd: input.onCommandEnd,
        isRelative: isRelativeSelection(input.plan, step.action.stage),
        checkEvidence: input.deps.checkEvidence !== false,
        readProgress,
        onRelativeProgress: input.onRelativeProgress,
        completionOracle: input.deps.completionOracle,
        escalationTracker: input.deps.escalationTracker,
        ...(pendingRepairDirective === undefined
          ? {}
          : { initialRepairDirective: pendingRepairDirective }),
      });
      if (actionOutcome.outcome === "repair-required") {
        const actionCwd = stageAction.packageId === null
          ? model.root
          : model.packages.find((pkg) => pkg.id === stageAction.packageId)?.directory ?? model.root;
        const repairClassification = classifyFailureForRepair({
          code: actionOutcome.diagnostic.code,
          message: actionOutcome.diagnostic.problem,
          stage: stageAction.stage,
          packageId: stageAction.packageId,
        });
        const repairKey = `${stageAction.stage}:${stageAction.packageId ?? ""}:${actionOutcome.diagnostic.code}`;
        if (
          repairClassification.kind === "mechanical"
          && repairClassification.repairId !== null
          && !mechanicalRepairAttempts.has(repairKey)
        ) {
          mechanicalRepairAttempts.add(repairKey);
          const repairResult = defaultRepairRegistry.run(actionOutcome.diagnostic.code, {
            root: model.root,
            packageDirectory: actionCwd,
            stage: stageAction.stage,
            round: stageAction.round,
            backupRoot: restoreBackupRoot(model.root, Date.now()),
            nowMs: Date.now(),
          });
          process.stdout.write(`${formatRepairAuditLine({
            code: actionOutcome.diagnostic.code,
            classification: "mechanical",
            repairId: repairResult.repairId || repairClassification.repairId,
            attempt: 1,
            result: !repairResult.ok ? "rolled-back" : repairResult.applied ? "applied" : "no-op",
          })}\n`);
          if (repairResult.applied) {
            const tracker = input.deps.escalationTracker ?? defaultEscalationTracker;
            tracker.reset(stageIdentity(
              stageAction.stage,
              stageAction.packageId,
              stageAction.round,
            ));
            pendingRepairDirective = buildRepairDirective(stageAction.stage, actionOutcome.diagnostic);
            lastStageSignature = null;
            continue;
          }
        }
        // Record the blocked action. Absolute package-scoped stages skip the
        // blocked package for the rest of this tick so other packages run;
        // workspace and relative stages stop this tick for a bounded retry.
        const record: StageBlockedRecord = {
          stage: stageAction.stage,
          packageId: stageAction.packageId,
          round: stageAction.round,
          code: actionOutcome.diagnostic.code,
          evidence: actionOutcome.diagnostic.problem,
          diagnostic: actionOutcome.diagnostic,
        };
        blockedActions.push(record);
        input.onStageBlocked?.(record);
        const relativeAction = isRelativeSelection(input.plan, stageAction.stage);
        if (
          stageDefinition(stageAction.stage).scope === "workspace"
          || stageAction.packageId === null
          || relativeAction
        ) {
          return "repair-required";
        }
        blockedStageActionKeys.add(`${stageAction.stage}:${stageAction.packageId}`);
        continue;
      }

      pendingRepairDirective = undefined;
      if (stageAction.stage === "crystalize" && stageAction.packageId !== null) {
        const crystalized = snapshot.packages.find((pkg) => pkg.id === stageAction.packageId);
        state = recordCrystalizeSeal(
          state,
          stageAction.packageId,
          crystalized?.ticketSetDigest ?? "",
          stageAction.round,
        );
      }
      committedProgress = state.relativeProgress;
      await commitAction(
        roundTracker.recordRun(step.action, state.relativeProgress, snapshot),
        {
          stage: step.action.stage,
          packageId: step.action.packageId,
          round: step.action.round,
        },
        state,
      );

      if (createsWorkspaceInputs(step.action.stage)) {
        model = input.deps.readWorkspace(input.plan, reReadStartStage(input.plan, step.action.stage));
        if (scope === null && scopeRequest.given && model.packages.length === 0) {
          throw unresolvedSelectionError(step.action.stage);
        }
      }
    }
  } finally {
    process.chdir(previousCwd);
  }
}
