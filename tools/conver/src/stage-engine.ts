// stage-engine.ts — execute the five-loop pipeline one derived action at a time.
//
// The engine holds no command list. Before every command it reads an immutable
// snapshot and asks the pure reducer for exactly one action. Upstream stages use
// their recorded counters; the implementation phase delegates to the unchanged
// runner; shipping and evolution run for every package in proved order, and the
// cycle returns to implementation only when a drill changed a ticket-set digest.
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import { SPLIT_STATUS_SUFFIX } from "../.claude/scripts/workspacify-order/lib/counters.mjs";
import {
  artifactMessage,
  formatStageAcceptanceError,
  preconditionMessage,
  readStageAcceptance,
} from "./stage-acceptance.js";
import {
  DRILL_OVERRIDE,
  EDUCE_FIXED_SPEC_OVERRIDE,
  EXPLAIN_OVERRIDE,
  GRILL_OVERRIDE,
} from "./command-history.js";
import {
  advanceAfterImplementation,
  captureStageTargets,
  createInitialPipelineState,
  deriveNextPipelineStep,
} from "./pipeline-action.js";
import type {
  PipelineAction,
  PipelineCompletionReason,
  PipelinePhase,
  PipelineSkip,
  RelativeStageProgress,
} from "./pipeline-action.js";
import { readPipelineSnapshot } from "./pipeline-snapshot.js";
import type { PipelineSnapshot } from "./pipeline-snapshot.js";
import type { WorkspaceLoopOptions, WorkspaceLoopResult } from "./runner.js";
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
import type { WorkspaceModel, WorkspacePackage } from "./workspace.js";

const IMPLEMENTATION_STAGE_SET = new Set<StageName>(IMPLEMENTATION_STAGES);

// [::TICKET::] PX-455, PX-456, PX-469, PX-472, PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-456|PX-469|PX-472|PX-475) --for-spec --no-implementation-order`.
export type StageEngineErrorCode =
  | "MISSING_STAGE_INPUT"
  | "MISSING_STAGE_ARTIFACT"
  | "STAGE_NOT_ADVANCING"
  | "STAGE_NOT_ACCEPTED"
  | "HARNESS_DRIFT";

const FATAL_STAGE_ERROR_CODES = new Set<StageEngineErrorCode>([
  "MISSING_STAGE_INPUT",
  "MISSING_STAGE_ARTIFACT",
  "STAGE_NOT_ACCEPTED",
  "STAGE_NOT_ADVANCING",
  "HARNESS_DRIFT",
]);

/** True for stage failures that cannot be repaired by running the same tick again. */
export function isFatalStageEngineErrorCode(code: StageEngineErrorCode): boolean {
  return FATAL_STAGE_ERROR_CODES.has(code);
}

export class StageEngineError extends Error {
  constructor(
    readonly code: StageEngineErrorCode,
    message: string,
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

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
export interface StageCommandInput {
  cwd: string;
  command: string;
  stage: StageName;
  round: number;
  packageId: string | null;
  promptOverride?: string;
  packageReference?: string;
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

// [::TICKET::] PX-455, PX-469, PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-469|PX-475) --for-spec --no-implementation-order`.
export interface StageEngineDeps {
  /** One command execution seam; the production adapter uses withSession/runCommand. */
  runStageCommand: StageCommandRunner;
  /** The existing implementation loop, called once per implementation phase entry. */
  runImplementationLoop: (options: WorkspaceLoopOptions) => Promise<WorkspaceLoopResult>;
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

// [::TICKET::] PX-455, PX-469, PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-469|PX-474) --for-spec --no-implementation-order`.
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
  /** Called after every successful action with the cursor and any closed rounds. */
  onActionCommitted?: (record: ActionCommitRecord) => Promise<void>;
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
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface ActionCommitRecord {
  readonly relativeProgress: ReadonlyMap<StageName, RelativeStageProgress>;
  readonly completedRounds: readonly StageRoundCompletion[];
  readonly lastAction: { stage: StageName; packageId: string | null; round: number } | null;
  /** The workspace as the action saw it, including packages created upstream. */
  readonly workspace: WorkspaceModel;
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

/** The override a stage appends to the shared prompt, or undefined. */
export function promptOverrideFor(stage: StageName): string | undefined {
  if (stage === "educe") return EDUCE_FIXED_SPEC_OVERRIDE;
  if (stage === "explain") return EXPLAIN_OVERRIDE;
  if (stage === "grill") return GRILL_OVERRIDE;
  if (stage === "drill") return DRILL_OVERRIDE;
  return undefined;
}

/** True for a package that owes the seed-reading stages. */
function owesSeed(pkg: WorkspacePackage): boolean {
  return pkg.seedRequired !== false;
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function requirePreconditionFile(file: string, stage: StageName): void {
  if (!existsSync(file)) {
    throw new StageEngineError("MISSING_STAGE_INPUT", preconditionMessage(stage, file));
  }
}

// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-475) --for-spec --no-implementation-order`.
function requireArtifactFile(file: string, stage: StageName): void {
  if (!existsSync(file)) {
    throw new StageEngineError("MISSING_STAGE_ARTIFACT", artifactMessage(stage, file));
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
export function defaultAssertArtifact({ stage, cwd, pkg }: StageCheckInput): void {
  if (stage === "workspacify") {
    requireArtifactFile(path.join(cwd, "WORKSPACIFY-TREE-MANIFEST.json"), stage);
    requireArtifactFile(path.join(cwd, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), stage);
    return;
  }
  if (stage === "educe") {
    const artifact = readdirSync(cwd).find((name) => name.endsWith("-sequences.json"));
    if (artifact === undefined) {
      throw new StageEngineError(
        "MISSING_STAGE_ARTIFACT",
        `stage educe ran but did not produce a root *-sequences.json in ${cwd}`,
      );
    }
    return;
  }
  if (stage === "smooth") {
    requireArtifactFile(path.join(cwd, "smooth-sequences", "status.json"), stage);
    return;
  }
  if (pkg === null) return;
  if (stage === "explain") {
    requireArtifactFile(path.join(pkg.directory, "EXPLAIN-RFC-SEED.md"), stage);
    return;
  }
  if (stage === "grill") {
    requireArtifactFile(path.join(pkg.directory, "RFC.md"), stage);
    return;
  }
  if (stage === "graphify") {
    requireArtifactFile(path.join(pkg.directory, "RFC-GRAPH.json"), stage);
    return;
  }
  if (stage === "boundify") {
    requireArtifactFile(path.join(pkg.directory, "RFC-Dirs-Tree.json"), stage);
    return;
  }
  if (stage === "split") {
    if (findSplitEvidence(pkg.directory) === null) {
      throw new StageEngineError(
        "MISSING_STAGE_ARTIFACT",
        `stage split ran but did not produce a *-SPLIT-Status.json record or Tickets.json in ${pkg.directory}`,
      );
    }
    return;
  }
  if (stage === "crystalize") {
    requireArtifactFile(path.join(pkg.directory, "README.md"), stage);
    return;
  }
  if (stage === "drill") {
    requireArtifactFile(path.join(pkg.directory, "Tickets.json"), stage);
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
  throw new StageEngineError(
    "STAGE_NOT_ACCEPTED",
    formatStageAcceptanceError(stage, cwd, acceptance, lastCommandResponse),
  );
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

// [::TICKET::] PX-455, PX-469, PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-469|PX-475) --for-spec --no-implementation-order`.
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
  readProgress?: (input: StageProgressInput) => string;
  onRelativeProgress?: (record: RelativeProgressRecord) => void;
}

// [::TICKET::] PX-455, PX-466, PX-469, PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-466|PX-469|PX-475) --for-spec --no-implementation-order`.
async function runStageAction(input: StageActionInput): Promise<void> {
  const { action } = input;
  const definition = stageDefinition(action.stage);
  const pkg = action.packageId === null
    ? null
    : input.workspace.packages.find((candidate) => candidate.id === action.packageId) ?? null;
  if (action.packageId !== null && pkg === null) {
    throw new StageEngineError(
      "MISSING_STAGE_INPUT",
      `stage ${action.stage} names package ${action.packageId}, which is absent from the workspace model`,
    );
  }
  const cwd = pkg === null ? input.workspace.root : pkg.directory;
  const record: StageRunRecord = {
    stage: action.stage,
    cwd,
    round: action.round,
    packageId: action.packageId,
  };

  const progressInput: StageProgressInput = {
    stage: action.stage,
    root: input.workspace.root,
    ...(pkg === null ? {} : { packagePath: pkg.path, directory: pkg.directory }),
    cwd,
    packageId: action.packageId,
  };
  const progressBefore = input.isRelative
    ? input.readProgress?.(progressInput) ?? null
    : null;

  input.onStageStart?.(record);
  input.checkPrecondition({ stage: action.stage, cwd, pkg, workspace: input.workspace });
  let lastCommandResponse = "";
  for (const command of definition.commands) {
    const packageReference = renderPackageReference({
      command,
      cwd,
      workspaceRoot: input.workspace.root,
      pkg,
      familyIndex: input.workspace.familyIndex ?? EMPTY_FAMILY_INDEX,
    });
    // A workspace-scoped stage has no package row to name, so the workspace
    // itself owns the command on the NOW row.
    const packageName = pkg?.name ?? input.workspace.name;
    input.onCommandStart?.({ packageName, command });
    try {
      const response = await input.runStageCommand({
        cwd,
        command,
        stage: action.stage,
        round: action.round,
        packageId: action.packageId,
        promptOverride: promptOverrideFor(action.stage),
        isResume: action.round > 1,
        ...(packageReference === undefined ? {} : { packageReference }),
      });
      if (typeof response === "string") lastCommandResponse = response;
    } finally {
      input.onCommandEnd?.();
    }
  }
  input.checkArtifact({ stage: action.stage, cwd, pkg, workspace: input.workspace });
  input.checkAcceptance({
    stage: action.stage,
    cwd,
    pkg,
    workspace: input.workspace,
    lastCommandResponse,
  });
  input.onStageEnd?.(record);

  if (progressBefore !== null) {
    const progressAfter = input.readProgress?.(progressInput) ?? null;
    input.onRelativeProgress?.({
      stage: action.stage,
      packageId: action.packageId,
      round: action.round,
      changed: progressBefore !== progressAfter,
    });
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
  );
  const roundTracker = createRoundTracker(input.plan);
  let committedProgress: ReadonlyMap<StageName, RelativeStageProgress> = new Map(
    input.initialRelativeProgress ?? [],
  );
  const commitAction = async (
    completedRounds: readonly StageRoundCompletion[],
    lastAction: ActionCommitRecord["lastAction"],
  ): Promise<void> => {
    if (input.onActionCommitted === undefined) return;
    if (completedRounds.length === 0 && lastAction === null) return;
    await input.onActionCommitted({
      relativeProgress: committedProgress,
      completedRounds,
      lastAction,
      workspace: model,
    });
  };
  let runs = 0;
  let skips = 0;
  let cycles = 0;
  let lastStageSignature: string | null = null;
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
      const rawSnapshot = readSnapshot({ root: model.root, plan: input.plan, workspace: model });
      const snapshot = scope === null
        ? rawSnapshot
        : filterSnapshotToScope(rawSnapshot, scope);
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

      if (step.action.kind === "complete") {
        if (scope === null && scopeRequest.given) {
          throw unresolvedSelectionError("the plan");
        }
        await commitAction(roundTracker.flushAll(snapshot), null);
        input.onPipelineStep?.({
          phase: "complete",
          stage: null,
          packageId: null,
          command: null,
          decision: "complete",
          reason: step.action.reason,
          runs,
          skips,
          cycles,
        });
        return step.action.reason;
      }

      if (phase === "evolve" && step.nextState.phase === "implement") cycles += 1;
      state = step.nextState;

      await commitAction(roundTracker.flushBefore(step.action, snapshot), null);

      if (step.action.kind === "implement") {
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
        state = advanceAfterImplementation(state, outcome);
        continue;
      }

      // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
      const stageSignature = stageActionSignature(step.action);
      if (stageSignature === lastStageSignature) {
        throw new StageEngineError(
          "STAGE_NOT_ADVANCING",
          `stage ${step.action.stage} (package ${step.action.packageId ?? "-"}, round ${step.action.round}) was derived again without its counter advancing`,
        );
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

      await runStageAction({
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
        readProgress,
        onRelativeProgress: input.onRelativeProgress,
      });

      committedProgress = state.relativeProgress;
      await commitAction(
        roundTracker.recordRun(step.action, state.relativeProgress, snapshot),
        {
          stage: step.action.stage,
          packageId: step.action.packageId,
          round: step.action.round,
        },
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
