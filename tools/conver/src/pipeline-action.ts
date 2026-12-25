// pipeline-action.ts — the pure phase reducer that decides one command at a time.
//
// The scheduler never keeps a command list. Every step asks this reducer for one
// action and the state after it. A phase transition happens only when the cursor
// has passed the last package, so the next step re-reads the workspace before any
// command of the next phase is sent.
import { createHash } from "node:crypto";

import type { EndpointCondition } from "./boundary-state.js";
import { CRYSTAL_TOKEN_COMPLETE } from "./pipeline-snapshot.js";
import type { PipelinePackageSnapshot, PipelineSnapshot } from "./pipeline-snapshot.js";
import { decideStageRun } from "./stage-counters.js";
import {
  IMPLEMENTATION_STAGES,
  UPSTREAM_STAGE_NAMES,
  stageDefinition,
} from "./stage-plan.js";
import type { StageName, StagePlan, StageSelection } from "./stage-plan.js";
import { isKnownTicketStatus, isTerminalStatus, ticketKeyOf } from "./ticket-status.js";
import type { SelectionBlockInfo } from "./runner.js";

/** The workspace-wide loops in execution order. */
// [::TICKET::] PX-455, PX-483 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-483) --for-spec --no-implementation-order`.
export type PipelinePhase = "upstream" | "implement" | "ship" | "evolve" | "complete";

// [::TICKET::] PX-455, PX-478, PX-515, PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-478|PX-515|PX-529)' --for-spec --no-implementation-order`.
export type PipelineStopReason =
  | "budget-exhausted"
  | "implementation-stopped"
  | "selection-blocked";

// [::TICKET::] PX-455, PX-469, PX-478, PX-484, PX-512, PX-515, PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-469|PX-478|PX-484|PX-512|PX-515|PX-529)' --for-spec --no-implementation-order`.
export type PipelineCompletionReason =
  | "workspace-complete"
  | "no-selected-work"
  | "implementation-not-selected"
  | "repair-required"
  | "residue-remaining"
  | "residue-resolution-required"
  | PipelineStopReason;

/**
 * The round-major cursor of one relative stage.
 *
 * The target list is captured at the stage's first derivation and never grows
 * during the stage, so a relative run is bounded even if the workspace changes.
 */
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
export interface RelativeStageProgress {
  readonly targets: readonly (string | null)[];
  readonly attempt: number;
  readonly targetIndex: number;
}

/** The minimal in-run state; every other fact is re-read from the snapshot. */
// [::TICKET::] PX-455, PX-469, PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-469|PX-515)' --for-spec --no-implementation-order`.
export interface ShipSeal {
  readonly ticketSetDigest: string;
  readonly shipRound: number;
}

// [::TICKET::] PX-515, PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-515|PX-529)' --for-spec --no-implementation-order`.
export interface PersistedPipelineState {
  readonly phase: PipelinePhase;
  readonly shipIndex: number;
  readonly shipRound: number;
  readonly evolveIndex: number;
  readonly baseline: Readonly<Record<string, string>>;
  readonly residueBaseline?: Readonly<Record<string, string>>;
  readonly remainingBudget: number;
  readonly implementationRan: boolean;
  readonly implementationSettled: boolean;
  readonly shipSeals: Readonly<Record<string, ShipSeal>>;
  readonly stopReason?: PipelineStopReason;
}

// [::TICKET::] PX-515, PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-515|PX-529)' --for-spec --no-implementation-order`.
export interface PipelineRunState {
  readonly phase: PipelinePhase;
  readonly shipIndex: number;
  readonly shipRound: number;
  readonly evolveIndex: number;
  readonly baseline: ReadonlyMap<string, string>;
  readonly residueBaseline?: ReadonlyMap<string, string>;
  readonly remainingBudget: number;
  readonly implementationRan: boolean;
  readonly implementationSettled: boolean;
  readonly shipSeals: ReadonlyMap<string, ShipSeal>;
  readonly relativeProgress: ReadonlyMap<StageName, RelativeStageProgress>;
  readonly stopReason?: PipelineStopReason;
}

// [::TICKET::] PX-455, PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-474) --for-spec --no-implementation-order`.
export type PipelineStageLayer = "upstream" | "ship" | "evolve";

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
export type PipelineAction =
  | {
      readonly kind: "stage";
      readonly layer: PipelineStageLayer;
      readonly stage: StageName;
      readonly packageId: string | null;
      readonly round: number;
    }
  | { readonly kind: "implement" }
  | { readonly kind: "complete"; readonly reason: PipelineCompletionReason };

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
/** One upstream (stage, package) pair that the count already satisfied. */
// [::TICKET::] PX-455, PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-474) --for-spec --no-implementation-order`.
export interface PipelineSkip {
  readonly stage: StageName;
  readonly packageId: string | null;
  readonly round: number;
}

// [::TICKET::] PX-455, PX-469, PX-512, PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-469|PX-512|PX-529)' --for-spec --no-implementation-order`.
export interface PipelineStep {
  readonly action: PipelineAction;
  readonly nextState: PipelineRunState;
  readonly skipped: readonly PipelineSkip[];
  /** Present only on the first action of a relative stage. */
  readonly relative?: { readonly targets: number; readonly attempts: number };
  /** Endpoint conditions that keep the ship barrier closed, when any. */
  readonly endpointIssues?: readonly EndpointIssue[];
  readonly residueResolutionIssues?: readonly ResidueResolutionIssue[];
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
export interface ResidueResolutionIssue {
  readonly packageId: string;
  readonly activeIds: readonly string[];
  readonly states: Readonly<Record<string, string>>;
}

/** One package that is not READY and the condition that blocks it. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export interface EndpointIssue {
  readonly packageId: string;
  readonly condition: EndpointCondition;
  readonly route: "implement" | "resolve" | "consolidate" | "find" | "adopt";
}

// [::TICKET::] PX-455, PX-469, PX-474, PX-526, PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-469|PX-474|PX-526|PX-527|PX-528)' --for-spec --no-implementation-order`.
export type PipelineActionErrorCode =
  | "IMPLEMENTATION_NOT_SETTLED"
  | "INVALID_TICKET_STATUS"
  | "DRILL_WITHOUT_CRYSTALIZE"
  | "EMPTY_WORKSPACE_FOR_PACKAGE_STAGE";

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
export class PipelineActionError extends Error {
  constructor(
    readonly code: PipelineActionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PipelineActionError";
  }
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function selectedCounts(plan: StagePlan): Map<StageName, number> {
  return new Map(plan.selections.map((selection) => [selection.name, selection.count]));
}

/** The same selections, kept whole so a relative stage can read its mode. */
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
function indexSelectionsByName(plan: StagePlan): Map<StageName, StageSelection> {
  return new Map(plan.selections.map((selection) => [selection.name, selection]));
}

/** False only for a package that explicitly owes no seed. */
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
function owesSeed(pkg: PipelinePackageSnapshot): boolean {
  return pkg.seedRequired !== false;
}

/** Package ids with any blocked upstream action key (`stage:packageId`). */
// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
function blockedPackageIds(snapshot: PipelineSnapshot): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const key of snapshot.blockedActions ?? []) {
    const separator = key.indexOf(":");
    if (separator === -1) continue;
    const packageId = key.slice(separator + 1);
    if (packageId !== "") ids.add(packageId);
  }
  return ids;
}

/** The targets a relative stage must execute, in implementation order. */
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
export function captureStageTargets(
  stage: StageName,
  snapshot: PipelineSnapshot,
): readonly (string | null)[] {
  if (stageDefinition(stage).scope === "workspace") return [null];
  return snapshot.packages
    .filter((pkg) => (stage === "explain" || stage === "grill" ? owesSeed(pkg) : true))
    .map((pkg) => pkg.id);
}

const PIPELINE_PHASES: readonly PipelinePhase[] = [
  "upstream",
  "implement",
  "ship",
  "evolve",
  "complete",
];
const PIPELINE_STOP_REASONS: readonly PipelineStopReason[] = [
  "budget-exhausted",
  "implementation-stopped",
  "selection-blocked",
];

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
function isRecordValue(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** Validate the optional persisted pipeline state read from a session record. */
export function isPersistedPipelineState(value: unknown): value is PersistedPipelineState {
  if (!isRecordValue(value)) return false;
  if (typeof value.phase !== "string" || !PIPELINE_PHASES.includes(value.phase as PipelinePhase)) return false;
  if (!isNonNegativeInteger(value.shipIndex)) return false;
  if (!isNonNegativeInteger(value.shipRound) || value.shipRound < 1) return false;
  if (!isNonNegativeInteger(value.evolveIndex)) return false;
  if (!isNonNegativeInteger(value.remainingBudget)) return false;
  if (typeof value.implementationRan !== "boolean" || typeof value.implementationSettled !== "boolean") return false;
  if (!isRecordValue(value.baseline)) return false;
  if (!Object.values(value.baseline).every((entry) => typeof entry === "string")) return false;
  if (value.residueBaseline !== undefined) {
    if (!isRecordValue(value.residueBaseline)) return false;
    if (!Object.values(value.residueBaseline).every((entry) => typeof entry === "string")) return false;
  }
  if (!isRecordValue(value.shipSeals)) return false;
  for (const [packageId, seal] of Object.entries(value.shipSeals)) {
    if (packageId.length === 0 || !isRecordValue(seal)) return false;
    if (typeof seal.ticketSetDigest !== "string") return false;
    if (!isNonNegativeInteger(seal.shipRound) || seal.shipRound < 1) return false;
  }
  if (value.stopReason !== undefined) {
    if (typeof value.stopReason !== "string" || !PIPELINE_STOP_REASONS.includes(value.stopReason as PipelineStopReason)) {
      return false;
    }
  }
  return true;
}

export function serializePipelineState(state: PipelineRunState): PersistedPipelineState {
  return {
    phase: state.phase,
    shipIndex: state.shipIndex,
    shipRound: state.shipRound,
    evolveIndex: state.evolveIndex,
    baseline: Object.fromEntries(state.baseline),
    ...(state.residueBaseline === undefined || state.residueBaseline.size === 0
      ? {}
      : { residueBaseline: Object.fromEntries(state.residueBaseline) }),
    remainingBudget: state.remainingBudget,
    implementationRan: state.implementationRan,
    implementationSettled: state.implementationSettled,
    shipSeals: Object.fromEntries(state.shipSeals),
    ...(state.stopReason === undefined ? {} : { stopReason: state.stopReason }),
  };
}

export function deserializePipelineState(persisted: PersistedPipelineState): PipelineRunState {
  return {
    phase: persisted.phase,
    shipIndex: persisted.shipIndex,
    shipRound: persisted.shipRound,
    evolveIndex: persisted.evolveIndex,
    baseline: new Map(Object.entries(persisted.baseline)),
    ...(persisted.residueBaseline === undefined
      ? {}
      : { residueBaseline: new Map(Object.entries(persisted.residueBaseline)) }),
    remainingBudget: persisted.remainingBudget,
    implementationRan: persisted.implementationRan,
    implementationSettled: persisted.implementationSettled,
    shipSeals: new Map(Object.entries(persisted.shipSeals)),
    relativeProgress: new Map(),
    ...(persisted.stopReason === undefined ? {} : { stopReason: persisted.stopReason }),
  };
}

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
export type InitialPipelineState = PersistedPipelineState | PipelineRunState;

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
function isPipelineRunState(value: InitialPipelineState): value is PipelineRunState {
  return value.baseline instanceof Map;
}

export function createInitialPipelineState(
  plan: StagePlan,
  budget: number,
  initialRelativeProgress: ReadonlyMap<StageName, RelativeStageProgress> = new Map(),
  initialPipeline?: InitialPipelineState,
): PipelineRunState {
  void plan;
  if (initialPipeline !== undefined) {
    const restored = isPipelineRunState(initialPipeline)
      ? { ...initialPipeline }
      : deserializePipelineState(initialPipeline);
    return {
      ...restored,
      ...(restored.residueBaseline === undefined ? {} : { residueBaseline: restored.residueBaseline }),
      relativeProgress: new Map(initialRelativeProgress),
    };
  }
  return {
    phase: "upstream",
    shipIndex: 0,
    shipRound: 1,
    evolveIndex: 0,
    baseline: new Map(),
    remainingBudget: budget,
    implementationRan: false,
    implementationSettled: false,
    shipSeals: new Map(),
    relativeProgress: new Map(initialRelativeProgress),
  };
}

export function recordCrystalizeSeal(
  state: PipelineRunState,
  packageId: string,
  ticketSetDigest: string,
  shipRound: number,
): PipelineRunState {
  const shipSeals = new Map(state.shipSeals);
  shipSeals.set(packageId, { ticketSetDigest, shipRound });
  return { ...state, shipSeals };
}

// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
function hasNonTerminalTicket(pkg: PipelinePackageSnapshot): boolean {
  if (pkg.tickets === null) return false;
  return pkg.tickets.phases.some((phase) =>
    phase.tickets.some((ticket) => !isTerminalStatus(ticket.status)),
  );
}

/** True when the package still needs the ticket loop or boundary repair. */
export function implementationOwed(pkg: PipelinePackageSnapshot): boolean {
  return !pkg.endpoint || hasNonTerminalTicket(pkg);
}

// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
function isCrystalFreshComplete(pkg: PipelinePackageSnapshot): boolean {
  return pkg.crystalToken === CRYSTAL_TOKEN_COMPLETE && pkg.crystalFresh === true;
}

// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
function isStaleCompleteCrystal(pkg: PipelinePackageSnapshot): boolean {
  return pkg.crystalToken === CRYSTAL_TOKEN_COMPLETE && pkg.crystalFresh !== true;
}

// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
function hasActiveCrystalResidue(pkg: PipelinePackageSnapshot): boolean {
  if ((pkg.residueLifecycle?.activeIds.length ?? 0) > 0) return true;
  return /^C[1-9]\d*$/.test(pkg.crystalToken ?? "");
}

// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
function allPackagesFreshComplete(snapshot: PipelineSnapshot): boolean {
  return snapshot.packages.every((pkg) => !implementationOwed(pkg) && isCrystalFreshComplete(pkg));
}

// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
function planHasMakeEntry(plan: StagePlan): boolean {
  return plan.selections.some((selection) => selection.name === "make");
}

// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
function planHasCrystalizeEntry(plan: StagePlan): boolean {
  return plan.selections.some((selection) => selection.name === "crystalize");
}

/**
 * Drop the forced drill cursor when entering a fresh work cycle.
 *
 * A relative drill selection counts executions for the current cycle. Returning
 * to implementation (or re-crystalizing) starts a new cycle, so the old cursor
 * must not suppress the drill that follows the new crystalize pass.
 */
// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
function clearDrillProgress(
  progress: ReadonlyMap<StageName, RelativeStageProgress>,
): Map<StageName, RelativeStageProgress> {
  const next = new Map(progress);
  next.delete("drill");
  return next;
}

// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
function enterImplementationForPendingWork(
  snapshot: PipelineSnapshot,
  state: PipelineRunState,
): PipelineStep {
  const issues = collectEndpointIssues(snapshot);
  return {
    action: { kind: "implement" },
    nextState: {
      ...state,
      phase: "implement",
      shipIndex: 0,
      shipRound: 1,
      evolveIndex: 0,
      baseline: new Map(),
      relativeProgress: clearDrillProgress(state.relativeProgress),
      implementationRan: false,
      implementationSettled: false,
      stopReason: undefined,
    },
    skipped: [],
    ...(issues.length === 0 ? {} : { endpointIssues: issues }),
  };
}

/**
 * Stable digest of the work state a pipeline action is expected to advance.
 *
 * Stage counters and cursors are deliberately absent: the guard needs to see
 * whether the pending work changed, not whether a command was merely issued.
 */
export function workProgressFingerprint(snapshot: PipelineSnapshot): string {
  const rows = snapshot.packages.map((pkg) => [
    pkg.id,
    pkg.ticketSetDigest,
    pkg.endpoint ? "1" : "0",
    pkg.endpointCondition ?? "",
    pkg.crystalToken ?? "",
    pkg.crystalFresh === true ? "1" : pkg.crystalFresh === false ? "0" : "-",
    pkg.residueLifecycle?.fingerprint ?? "",
  ].join("|"));
  return createHash("sha256").update(rows.join("\n")).digest("hex");
}

export function adoptLegacyPipelineState(input: {
  readonly snapshot: PipelineSnapshot;
  readonly budget: number;
}): PipelineRunState {
  const { snapshot, budget } = input;
  const implementationPending = snapshot.packages.some(implementationOwed);
  const baseline = implementationPending
    ? new Map<string, string>()
    : new Map(snapshot.packages.map((pkg) => [pkg.id, pkg.ticketSetDigest]));
  const residueBaseline = takeResidueBaseline(snapshot);
  const shipSeals = new Map<string, ShipSeal>();
  for (const pkg of snapshot.packages) {
    if (pkg.crystalFresh === true) {
      shipSeals.set(pkg.id, { ticketSetDigest: pkg.ticketSetDigest, shipRound: 1 });
    }
  }
  const allFresh = snapshot.packages.length > 0
    && snapshot.packages.every((pkg) => !implementationOwed(pkg) && isCrystalFreshComplete(pkg));
  const base = createInitialPipelineState(snapshot.plan, budget);
  if (allFresh) {
    return {
      ...base,
      phase: "evolve",
      evolveIndex: 0,
      baseline,
      ...(residueBaseline === undefined ? {} : { residueBaseline }),
      shipSeals,
    };
  }
  return {
    ...base,
    phase: "ship",
    shipIndex: 0,
    shipRound: 1,
    evolveIndex: 0,
    baseline,
    ...(residueBaseline === undefined ? {} : { residueBaseline }),
    shipSeals,
  };
}

/**
 * Fold one implementation-loop outcome into the run state.
 *
 * The budget is cumulative across cycles. A round that processed nothing while the
 * workspace is still unfinished must stop: repeating it would recreate the same
 * snapshot forever.
 */
export function advanceAfterImplementation(
  state: PipelineRunState,
  outcome: {
    readonly processed: number;
    readonly allSelectedComplete: boolean;
    readonly blocked?: readonly SelectionBlockInfo[];
  },
): PipelineRunState {
  const remaining = state.remainingBudget - Math.max(0, outcome.processed);
  if ((outcome.blocked?.length ?? 0) > 0) {
    return {
      ...state,
      remainingBudget: remaining,
      implementationRan: true,
      implementationSettled: false,
      stopReason: "selection-blocked",
    };
  }
  if (outcome.allSelectedComplete) {
    return { ...state, remainingBudget: remaining, implementationRan: true, implementationSettled: true };
  }
  if (remaining <= 0) {
    return { ...state, remainingBudget: 0, implementationRan: true, implementationSettled: false, stopReason: "budget-exhausted" };
  }
  if (outcome.processed <= 0) {
    return { ...state, remainingBudget: remaining, implementationRan: true, implementationSettled: false, stopReason: "implementation-stopped" };
  }
  return { ...state, remainingBudget: remaining, implementationRan: true, implementationSettled: false };
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function takeBaseline(snapshot: PipelineSnapshot): Map<string, string> {
  return new Map(snapshot.packages.map((pkg) => [pkg.id, pkg.ticketSetDigest]));
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function takeResidueBaseline(snapshot: PipelineSnapshot): Map<string, string> | undefined {
  const entries: Array<[string, string]> = [];
  for (const pkg of snapshot.packages) {
    if (pkg.residueLifecycle === undefined) continue;
    entries.push([pkg.id, pkg.residueLifecycle.fingerprint]);
  }
  return entries.length === 0 ? undefined : new Map(entries);
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function residueResolutionIssues(snapshot: PipelineSnapshot): ResidueResolutionIssue[] {
  const issues: ResidueResolutionIssue[] = [];
  for (const pkg of snapshot.packages) {
    const lifecycle = pkg.residueLifecycle;
    if (lifecycle === undefined || lifecycle.needsResolution !== true) continue;
    issues.push({
      packageId: pkg.id,
      activeIds: [...lifecycle.activeIds],
      states: { ...lifecycle.states },
    });
  }
  return issues;
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function digestChanged(snapshot: PipelineSnapshot, baseline: ReadonlyMap<string, string>): boolean {
  if (snapshot.packages.length !== baseline.size) return true;
  return snapshot.packages.some((pkg) => baseline.get(pkg.id) !== pkg.ticketSetDigest);
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
/**
 * The stage that repairs one endpoint condition.
 *
 * A digest mismatch, a missing or in-progress boundary and a stale review are
 * all repaired by the implementation loop, which derives consolidate and find
 * from its own progress. A pending resolve is the one condition the ship phase
 * cannot reach by itself.
 */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export function routeUnsettledPackage(
  condition: EndpointCondition,
): EndpointIssue["route"] {
  switch (condition) {
    case "REVIEWED_SINCE_RESOLVE":
      return "resolve";
    case "TERMINAL_MISSING":
    case "DIGEST_MISMATCH":
    case "BOUNDARY_MISSING":
    case "BOUNDARY_IN_PROGRESS":
    case "STALE_REVIEW":
    case "LEGACY_NOT_ADOPTED":
    case "READY":
      return "implement";
  }
}

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
function collectEndpointIssues(snapshot: PipelineSnapshot): EndpointIssue[] {
  return snapshot.packages
    .filter((pkg) => !pkg.endpoint)
    .map((pkg) => {
      const condition = pkg.endpointCondition ?? "TERMINAL_MISSING";
      return { packageId: pkg.id, condition, route: routeUnsettledPackage(condition) };
    });
}

/**
 * Route an unsettled package instead of failing the run.
 *
 * The first pass returns implement so the package loop can run resolve,
 * consolidate or find. If implementation already ran and settled while a
 * package is still not READY, the snapshot changed under the run; the step
 * completes with repair-required and the named condition instead of looping.
 */
// [::TICKET::] PX-512, PX-519, PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-512|PX-519|PX-536)' --for-spec --no-implementation-order`.
function settleOrRoute(
  snapshot: PipelineSnapshot,
  state: PipelineRunState,
): PipelineStep | null {
  const issues = collectEndpointIssues(snapshot);
  if (issues.length === 0) return null;
  if ((state.implementationRan && state.implementationSettled)
    || (hasDownstreamRelativeSelection(snapshot.plan) && !planSelectsImplementationLoop(snapshot.plan))) {
    return { ...complete("repair-required", state), endpointIssues: issues };
  }
  return {
    action: { kind: "implement" },
    nextState: {
      ...state,
      phase: "implement",
      shipIndex: 0,
      shipRound: 1,
      evolveIndex: 0,
      baseline: new Map(),
      relativeProgress: clearDrillProgress(state.relativeProgress),
      implementationRan: false,
      implementationSettled: false,
      stopReason: undefined,
    },
    skipped: [],
    endpointIssues: issues,
  };
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function assertKnownTicketStatuses(snapshot: PipelineSnapshot): void {
  for (const pkg of snapshot.packages) {
    if (pkg.tickets === null) continue;
    for (const phase of pkg.tickets.phases) {
      for (const ticket of phase.tickets) {
        if (!isKnownTicketStatus(ticket.status)) {
          throw new PipelineActionError(
            "INVALID_TICKET_STATUS",
            `${ticketKeyOf(phase.id, ticket.id)} has status ${ticket.status}`,
          );
        }
      }
    }
  }
}

/** The first upstream (stage, package) that still owes a run, plus the pairs already satisfied. */
// [::TICKET::] PX-455, PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-469) --for-spec --no-implementation-order`.
interface UpstreamDecision {
  readonly action: PipelineAction | null;
  readonly skipped: readonly PipelineSkip[];
  readonly relativeProgress: ReadonlyMap<StageName, RelativeStageProgress>;
  readonly relative?: { readonly targets: number; readonly attempts: number };
}

/**
 * Derive the next relative action, or null when the stage has run M times.
 *
 * The recorded counter is deliberately not consulted. A relative selection is
 * an execution request from the current state, not an absolute generation
 * target; consulting the counter is what makes the old `:N` form skip an
 * advanced workspace.
 */
// [::TICKET::] PX-469, PX-474, PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-469|PX-474|PX-519)' --for-spec --no-implementation-order`.
function deriveRelativeAction(
  stage: StageName,
  selection: StageSelection,
  snapshot: PipelineSnapshot,
  progress: RelativeStageProgress | undefined,
  layer: PipelineStageLayer = "upstream",
): { action: PipelineAction; progress: RelativeStageProgress } | null {
  const targets = progress?.targets ?? captureStageTargets(stage, snapshot);
  if (targets.length === 0) return null;
  const current = progress ?? { targets, attempt: 1, targetIndex: 0 };
  if (current.attempt > selection.count) return null;
  const packageId = current.targets[current.targetIndex] ?? null;
  const nextIndex = current.targetIndex + 1;
  const wrapped = nextIndex >= current.targets.length;
  return {
    action: { kind: "stage", layer, stage, packageId, round: current.attempt },
    progress: {
      targets: current.targets,
      attempt: wrapped ? current.attempt + 1 : current.attempt,
      targetIndex: wrapped ? 0 : nextIndex,
    },
  };
}

const FORCED_BOUNDARY_STAGES: readonly StageName[] = ["consolidate", "find"];

/** True for a stage whose relative selection is handled by the boundary executor. */
export function isForcedBoundaryStage(stage: StageName): boolean {
  return FORCED_BOUNDARY_STAGES.includes(stage);
}

/**
 * Derive the next forced consolidate/find action before implementation.
 *
 * Both stages are stage-major: every package receives round r before any
 * package receives round r+1, and all consolidate rounds finish before find
 * begins. The recorded boundary state never suppresses this explicit rerun.
 */
// [::TICKET::] PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-519 --for-spec --no-implementation-order`.
function deriveForcedBoundaryAction(
  snapshot: PipelineSnapshot,
  selections: ReadonlyMap<StageName, StageSelection>,
  relativeProgress: ReadonlyMap<StageName, RelativeStageProgress>,
): UpstreamDecision {
  for (const stage of FORCED_BOUNDARY_STAGES) {
    const selection = selections.get(stage);
    if (selection?.mode !== "relative") continue;
    const wasCaptured = relativeProgress.has(stage);
    const derived = deriveRelativeAction(stage, selection, snapshot, relativeProgress.get(stage));
    if (derived === null) continue;
    const nextProgress = new Map(relativeProgress);
    nextProgress.set(stage, derived.progress);
    return {
      action: derived.action,
      skipped: [],
      relativeProgress: nextProgress,
      ...(wasCaptured
        ? {}
        : { relative: { targets: derived.progress.targets.length, attempts: selection.count } }),
    };
  }
  return { action: null, skipped: [], relativeProgress };
}

/**
 * True when the plan selects a stage the implementation loop can execute.
 *
 * Relative consolidate/find selections are forced boundary rounds handled before
 * the loop; they do not by themselves request the implementation loop.
 */
// [::TICKET::] PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-519 --for-spec --no-implementation-order`.
function planSelectsImplementationLoop(plan: StagePlan): boolean {
  return plan.selections.some((selection) =>
    IMPLEMENTATION_STAGES.includes(selection.name)
    && !(isForcedBoundaryStage(selection.name) && selection.mode === "relative"),
  );
}

/** True when any selected downstream stage uses explicit relative rounds. */
// [::TICKET::] PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-519 --for-spec --no-implementation-order`.
function hasDownstreamRelativeSelection(plan: StagePlan): boolean {
  return plan.selections.some((selection) =>
    (isForcedBoundaryStage(selection.name) || selection.name === "crystalize" || selection.name === "drill")
    && selection.mode === "relative",
  );
}

// [::TICKET::] PX-455, PX-469, PX-474, PX-526, PX-527, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-469|PX-474|PX-526|PX-527|PX-528)' --for-spec --no-implementation-order`.
function deriveUpstreamAction(
  snapshot: PipelineSnapshot,
  selections: ReadonlyMap<StageName, StageSelection>,
  relativeProgress: ReadonlyMap<StageName, RelativeStageProgress>,
): UpstreamDecision {
  const skipped: PipelineSkip[] = [];
  const recorded = new Set<string>();
  const recordSkip = (stage: StageName, packageId: string | null, round: number): void => {
    const key = `${stage}:${packageId ?? ""}`;
    if (recorded.has(key)) return;
    recorded.add(key);
    skipped.push({ stage, packageId, round });
  };
  const packageStageSelected = UPSTREAM_STAGE_NAMES.some((stage) =>
    selections.has(stage) && stageDefinition(stage).scope === "package",
  );
  const blockedPackages = blockedPackageIds(snapshot);
  const workspacifySelection = selections.get("workspacify");
  const workspacifyOwesRun = workspacifySelection !== undefined
    && decideStageRun({
      count: snapshot.rootCounts.get("workspacify") ?? null,
      target: workspacifySelection.count,
    }) === "run";
  if (packageStageSelected && snapshot.packages.length === 0 && !workspacifyOwesRun) {
    throw new PipelineActionError(
      "EMPTY_WORKSPACE_FOR_PACKAGE_STAGE",
      "package-scoped upstream stages were selected but the workspace snapshot contains no packages",
    );
  }

  for (const stage of UPSTREAM_STAGE_NAMES) {
    const selection = selections.get(stage);
    if (selection === undefined) continue;
    if (selection.mode === "relative") {
      const wasCaptured = relativeProgress.has(stage);
      const derived = deriveRelativeAction(stage, selection, snapshot, relativeProgress.get(stage));
      if (derived === null) continue;
      const nextProgress = new Map(relativeProgress);
      nextProgress.set(stage, derived.progress);
      return {
        action: derived.action,
        skipped,
        relativeProgress: nextProgress,
        ...(wasCaptured
          ? {}
          : { relative: { targets: derived.progress.targets.length, attempts: selection.count } }),
      };
    }

    // The target is cumulative, but the existing pipeline's round shape is kept:
    // every package receives round r before any package receives round r+1.
    for (let round = 1; round <= selection.count; round++) {
      if (stageDefinition(stage).scope === "workspace") {
        const count = snapshot.rootCounts.get(stage) ?? null;
        if (decideStageRun({ count, target: round }) === "run") {
          return { action: { kind: "stage", layer: "upstream", stage, packageId: null, round }, skipped, relativeProgress };
        }
        recordSkip(stage, null, round);
        continue;
      }

      for (const pkg of snapshot.packages) {
        if ((stage === "explain" || stage === "grill") && !owesSeed(pkg)) continue;
        if (blockedPackages.has(pkg.id)) continue;
        if (snapshot.blockedActions?.has(`${stage}:${pkg.id}`)) continue;
        const count = pkg.counts.get(stage) ?? null;
        if (decideStageRun({ count, target: round }) === "run") {
          return { action: { kind: "stage", layer: "upstream", stage, packageId: pkg.id, round }, skipped, relativeProgress };
        }
        recordSkip(stage, pkg.id, round);
      }
    }
  }
  return { action: null, skipped, relativeProgress };
}

// [::TICKET::] PX-455, PX-483 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-483) --for-spec --no-implementation-order`.
function complete(
  reason: PipelineCompletionReason,
  state: PipelineRunState,
  skipped: readonly PipelineSkip[] = [],
): PipelineStep {
  return { action: { kind: "complete", reason }, nextState: { ...state, phase: "complete" }, skipped };
}

/**
 * Return the evolve cursor to the first package so a retry reaches drill.
 *
 * A no-progress drill pass stops with residue remaining; keeping its exhausted
 * cursor would make every rerun skip the non-COMPLETE packages and stop again.
 */
// [::TICKET::] PX-516, PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-516|PX-519)' --for-spec --no-implementation-order`.
function resetEvolveCursorForRetry(state: PipelineRunState): PipelineRunState {
  const relativeProgress = new Map(state.relativeProgress);
  relativeProgress.delete("drill");
  return { ...state, phase: "evolve", evolveIndex: 0, relativeProgress };
}

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
function hasMatchingShipSeal(
  pkg: PipelinePackageSnapshot,
  seals: ReadonlyMap<string, ShipSeal> | undefined,
  round: number,
): boolean {
  const seal = seals?.get(pkg.id);
  return seal !== undefined && seal.shipRound === round && seal.ticketSetDigest === pkg.ticketSetDigest;
}

/** The next package that still needs the stage, plus the packages passed over. */
// [::TICKET::] PX-483 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-483 --for-spec --no-implementation-order`.
interface NextStageTarget {
  readonly index: number;
  readonly skipped: readonly PipelineSkip[];
}

/**
 * Advance past packages already completed for this stage or ship round.
 *
 * A complete package already received this stage in an earlier cycle, and a
 * crystalize seal matching the current ticket-set digest and ship round proves
 * this cycle already crystalized it. Issuing the command again would rewrite the
 * README, so the scan returns the next package that still needs the stage.
 */
// [::TICKET::] PX-483, PX-515, PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-483|PX-515|PX-536)' --for-spec --no-implementation-order`.
function advancePastCompletePackages(input: {
  readonly stage: StageName;
  readonly packages: readonly PipelinePackageSnapshot[];
  readonly startIndex: number;
  readonly round: number;
  readonly shipSeals?: ReadonlyMap<string, ShipSeal>;
}): NextStageTarget {
  const { stage, packages, startIndex, round, shipSeals } = input;
  const skipped: PipelineSkip[] = [];
  let index = startIndex;
  for (; index < packages.length; index += 1) {
    const pkg = packages[index]!;
    // A stale COMPLETE artifact no longer satisfies the documentation axis, so
    // a same-round seal cannot suppress re-crystalizing it.
    const sealed = stage === "crystalize"
      && !isStaleCompleteCrystal(pkg)
      && hasMatchingShipSeal(pkg, shipSeals, round);
    if (!isCrystalFreshComplete(pkg) && !sealed) break;
    skipped.push({ stage, packageId: pkg.id, round });
  }
  return { index, skipped };
}

/** The shipping passes the selected crystalize count asks for, at least one. */
// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function shipPassesOf(counts: ReadonlyMap<StageName, number>): number {
  return Math.max(1, counts.get("crystalize") ?? 1);
}

// [::TICKET::] PX-455, PX-483, PX-512, PX-515, PX-519, PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-483|PX-512|PX-515|PX-519|PX-536)' --for-spec --no-implementation-order`.
function stepThroughShip(
  snapshot: PipelineSnapshot,
  state: PipelineRunState,
  hasDrill: boolean,
  shipPasses: number,
  carriedSkips: readonly PipelineSkip[] = [],
): PipelineStep {
  const route = settleOrRoute(snapshot, state);
  if (route !== null) return { ...route, skipped: [...carriedSkips, ...route.skipped] };
  const relativeCrystalize = snapshot.plan.selections.some(
    (selection) => selection.name === "crystalize" && selection.mode === "relative",
  );
  const target = relativeCrystalize
    ? { index: state.shipIndex, skipped: [] as PipelineSkip[] }
    : advancePastCompletePackages({
      stage: "crystalize",
      packages: snapshot.packages,
      startIndex: state.shipIndex,
      round: state.shipRound,
      shipSeals: state.shipSeals,
    });
  const skipped = [...carriedSkips, ...target.skipped];
  if (target.index >= snapshot.packages.length) {
    if (state.shipRound < shipPasses) {
      return stepThroughShip(
        snapshot,
        { ...state, shipRound: state.shipRound + 1, shipIndex: 0 },
        hasDrill,
        shipPasses,
        skipped,
      );
    }
    if (!hasDrill) {
      if (snapshot.packages.some(hasActiveCrystalResidue) || !allPackagesFreshComplete(snapshot)) {
        return complete("residue-remaining", state, skipped);
      }
      return complete("workspace-complete", state, skipped);
    }
    return stepThroughEvolve(
      snapshot,
      { ...state, phase: "evolve", evolveIndex: 0 },
      planSelectsImplementationLoop(snapshot.plan),
      skipped,
    );
  }
  const pkg = snapshot.packages[target.index]!;
  return {
    action: { kind: "stage", layer: "ship", stage: "crystalize", packageId: pkg.id, round: state.shipRound },
    nextState: { ...state, shipIndex: target.index + 1 },
    skipped,
  };
}

// [::TICKET::] PX-455, PX-478, PX-483, PX-515, PX-516, PX-519, PX-529, PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-478|PX-483|PX-515|PX-516|PX-519|PX-529|PX-536)' --for-spec --no-implementation-order`.
function stepThroughEvolve(
  snapshot: PipelineSnapshot,
  state: PipelineRunState,
  hasImplementation: boolean,
  carriedSkips: readonly PipelineSkip[] = [],
): PipelineStep {
  let skipped = [...carriedSkips];
  if (planHasMakeEntry(snapshot.plan)) {
    const route = settleOrRoute(snapshot, state);
    if (route !== null) return { ...route, skipped: [...carriedSkips, ...route.skipped] };
  }
  const staleIndex = planHasCrystalizeEntry(snapshot.plan)
    ? snapshot.packages.findIndex(isStaleCompleteCrystal)
    : -1;
  if (staleIndex >= 0) {
    const stalePackage = snapshot.packages[staleIndex]!;
    return {
      action: { kind: "stage", layer: "ship", stage: "crystalize", packageId: stalePackage.id, round: state.shipRound },
      nextState: {
        ...state,
        phase: "ship",
        shipIndex: staleIndex + 1,
        relativeProgress: clearDrillProgress(state.relativeProgress),
      },
      skipped,
    };
  }
  const drillSelection = snapshot.plan.selections.find((selection) => selection.name === "drill");
  if (drillSelection?.mode === "relative") {
    const wasCaptured = state.relativeProgress.has("drill");
    const derived = deriveRelativeAction(
      "drill",
      drillSelection,
      snapshot,
      state.relativeProgress.get("drill"),
      "evolve",
    );
    if (derived !== null) {
      const nextProgress = new Map(state.relativeProgress);
      nextProgress.set("drill", derived.progress);
      return {
        action: derived.action,
        nextState: { ...state, relativeProgress: nextProgress },
        skipped,
        ...(wasCaptured
          ? {}
          : { relative: { targets: derived.progress.targets.length, attempts: drillSelection.count } }),
      };
    }
  } else {
    const target = advancePastCompletePackages({
      stage: "drill",
      packages: snapshot.packages,
      startIndex: state.evolveIndex,
      round: 1,
    });
    skipped = [...skipped, ...target.skipped];
    if (target.index < snapshot.packages.length) {
      const pkg = snapshot.packages[target.index]!;
      return {
        action: { kind: "stage", layer: "evolve", stage: "drill", packageId: pkg.id, round: 1 },
        nextState: { ...state, evolveIndex: target.index + 1 },
        skipped,
      };
    }
  }

  const residueIssues = residueResolutionIssues(snapshot);
  if (residueIssues.length > 0) {
    return {
      action: { kind: "complete", reason: "residue-resolution-required" },
      nextState: resetEvolveCursorForRetry(state),
      skipped,
      residueResolutionIssues: residueIssues,
    };
  }
  if (!digestChanged(snapshot, state.baseline)) {
    if (snapshot.packages.some(hasActiveCrystalResidue) || !allPackagesFreshComplete(snapshot)) {
      return {
        action: { kind: "complete", reason: "residue-remaining" },
        nextState: resetEvolveCursorForRetry(state),
        skipped,
      };
    }
    return complete("workspace-complete", state, skipped);
  }
  // A slice that starts after make can still run the boundary stages when every
  // package is already at its endpoint. It cannot re-enter the ticket loop to
  // create work it did not select.
  // [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
  const canImplement = hasImplementation
    && (planHasMakeEntry(snapshot.plan) || snapshot.packages.every((pkg) => pkg.endpoint));
  if (!canImplement) {
    return complete("implementation-not-selected", state, skipped);
  }
  return {
    action: { kind: "implement" },
    nextState: {
      ...state,
      relativeProgress: clearDrillProgress(state.relativeProgress),
      phase: "implement",
      shipIndex: 0,
      shipRound: 1,
      evolveIndex: 0,
      baseline: new Map(),
      implementationRan: false,
      implementationSettled: false,
      stopReason: undefined,
    },
    skipped,
  };
}

/** The shipping plan the transition needs, grouped so the call stays readable. */
// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
interface ShippingPlan {
  readonly hasCrystalize: boolean;
  readonly hasDrill: boolean;
  readonly shipPasses: number;
  readonly completionReason: PipelineCompletionReason;
}

/** Enter shipping when crystalize is selected, otherwise finish the run. */
// [::TICKET::] PX-455, PX-512, PX-519, PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-512|PX-519|PX-529)' --for-spec --no-implementation-order`.
function enterShippingOrComplete(
  snapshot: PipelineSnapshot,
  state: PipelineRunState,
  shipping: ShippingPlan,
): PipelineStep {
  if (!shipping.hasCrystalize) {
    if (shipping.hasDrill) {
      const relativeDrill = snapshot.plan.selections.some(
        (selection) => selection.name === "drill" && selection.mode === "relative",
      );
      if (!relativeDrill) {
        throw new PipelineActionError(
          "DRILL_WITHOUT_CRYSTALIZE",
          "drill cannot run without crystalize in the selected slice",
        );
      }
      return stepThroughEvolve(
        snapshot,
        {
          ...state,
          phase: "evolve",
          evolveIndex: 0,
          baseline: takeBaseline(snapshot),
        },
        planSelectsImplementationLoop(snapshot.plan),
      );
    }
    return complete(shipping.completionReason, state);
  }
  const route = settleOrRoute(snapshot, state);
  if (route !== null) return route;
  const residueBaseline = takeResidueBaseline(snapshot);
  const shipState: PipelineRunState = {
    ...state,
    phase: "ship",
    shipIndex: 0,
    shipRound: 1,
    evolveIndex: 0,
    baseline: takeBaseline(snapshot),
    ...(residueBaseline === undefined ? {} : { residueBaseline }),
  };
  return stepThroughShip(snapshot, shipState, shipping.hasDrill, shipping.shipPasses);
}

export function deriveNextPipelineStep(
  snapshot: PipelineSnapshot,
  state: PipelineRunState,
): PipelineStep {
  if (state.stopReason !== undefined) {
    return complete(state.stopReason, state);
  }

  const counts = selectedCounts(snapshot.plan);
  const selections = indexSelectionsByName(snapshot.plan);
  const hasImplementation = planSelectsImplementationLoop(snapshot.plan);
  const hasCrystalize = counts.has("crystalize");
  const hasDrill = counts.has("drill");
  const shipPasses = shipPassesOf(counts);

  if (state.phase !== "upstream"
    && state.phase !== "implement"
    && hasImplementation
    && planHasMakeEntry(snapshot.plan)
    && snapshot.packages.some(implementationOwed)) {
    return enterImplementationForPendingWork(snapshot, state);
  }

  if (state.phase === "upstream") {
    const upstream = deriveUpstreamAction(snapshot, selections, state.relativeProgress);
    if (upstream.action !== null) {
      return {
        action: upstream.action,
        nextState: { ...state, relativeProgress: upstream.relativeProgress },
        skipped: upstream.skipped,
        ...(upstream.relative === undefined ? {} : { relative: upstream.relative }),
      };
    }
    if ((snapshot.blockedActions?.size ?? 0) > 0) {
      return complete("repair-required", state, [...upstream.skipped]);
    }
    const forcedBoundary = deriveForcedBoundaryAction(
      snapshot,
      selections,
      upstream.relativeProgress,
    );
    if (forcedBoundary.action !== null) {
      return {
        action: forcedBoundary.action,
        nextState: { ...state, relativeProgress: forcedBoundary.relativeProgress },
        skipped: [...upstream.skipped, ...forcedBoundary.skipped],
        ...(forcedBoundary.relative === undefined ? {} : { relative: forcedBoundary.relative }),
      };
    }
    if (hasImplementation) {
      return {
        action: { kind: "implement" },
        nextState: { ...state, phase: "implement", implementationRan: false, implementationSettled: false },
        skipped: [...upstream.skipped, ...forcedBoundary.skipped],
      };
    }
    const entered = enterShippingOrComplete(snapshot, state, {
      hasCrystalize,
      hasDrill,
      shipPasses,
      completionReason: "no-selected-work",
    });
    return {
      ...entered,
      skipped: [...upstream.skipped, ...forcedBoundary.skipped, ...entered.skipped],
    };
  }

  if (state.phase === "implement") {
    if (!hasImplementation) {
      return enterShippingOrComplete(snapshot, state, { hasCrystalize, hasDrill, shipPasses, completionReason: "no-selected-work" });
    }
    assertKnownTicketStatuses(snapshot);
    if (state.implementationRan
      && (state.implementationSettled || snapshot.packages.every((pkg) => pkg.endpoint))) {
      if (snapshot.packages.some(hasNonTerminalTicket)) {
        return enterImplementationForPendingWork(snapshot, state);
      }
      return enterShippingOrComplete(snapshot, state, { hasCrystalize, hasDrill, shipPasses, completionReason: "workspace-complete" });
    }
    return { action: { kind: "implement" }, nextState: state, skipped: [] };
  }

  if (state.phase === "ship") {
    if (!hasCrystalize) {
      if (hasDrill) {
        throw new PipelineActionError(
          "DRILL_WITHOUT_CRYSTALIZE",
          "drill cannot run without crystalize in the selected slice",
        );
      }
      return complete("workspace-complete", state);
    }
    return stepThroughShip(snapshot, state, hasDrill, shipPasses);
  }

  if (state.phase === "evolve") {
    if (!hasDrill) {
      if (snapshot.packages.some(hasActiveCrystalResidue) || !allPackagesFreshComplete(snapshot)) {
        return complete("residue-remaining", state);
      }
      return complete("workspace-complete", state);
    }
    return stepThroughEvolve(snapshot, state, hasImplementation);
  }

  if (state.phase === "complete") {
    const residueIssues = residueResolutionIssues(snapshot);
    if (residueIssues.length > 0) {
      return {
        action: { kind: "complete", reason: "residue-resolution-required" },
        nextState: state,
        skipped: [],
        residueResolutionIssues: residueIssues,
      };
    }
    if (snapshot.packages.some(hasActiveCrystalResidue)) {
      return {
        action: { kind: "complete", reason: "residue-remaining" },
        nextState: state,
        skipped: [],
      };
    }
    if (allPackagesFreshComplete(snapshot)) {
      return complete("workspace-complete", state);
    }
    if (!hasCrystalize) {
      const route = settleOrRoute(snapshot, state);
      if (route !== null) return route;
      if (hasDrill) {
        return stepThroughEvolve(snapshot, {
          ...state,
          phase: "evolve",
          evolveIndex: 0,
          baseline: takeBaseline(snapshot),
          relativeProgress: clearDrillProgress(state.relativeProgress),
        }, hasImplementation);
      }
      return complete("workspace-complete", state);
    }
    const shipState: PipelineRunState = {
      ...state,
      phase: "ship",
      shipIndex: 0,
      shipRound: 1,
      evolveIndex: 0,
      baseline: takeBaseline(snapshot),
      relativeProgress: clearDrillProgress(state.relativeProgress),
    };
    return stepThroughShip(snapshot, shipState, hasDrill, shipPasses);
  }

  return complete("workspace-complete", state);
}
