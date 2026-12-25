// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
// pipeline-snapshot.ts — one immutable reading of the facts a scheduler step needs.
//
// The snapshot is read before every step. It carries the ticket set, its boundary
// endpoint, and the stage counters; it decides nothing. A reader seam keeps the
// reducer testable without a file system, while the default reader is the real one.
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import {
  CRYSTAL_TOKEN_COMPLETE,
  readCrystalState as readSharedCrystalState,
} from "../.claude/scripts/workspacify-order/lib/crystal-token.mjs";

import {
  boundaryStatePath,
  computeTicketSetDigest,
  explainEndpoint,
  readBoundaryState,
} from "./boundary-state.js";
import type { BoundaryState, EndpointCondition } from "./boundary-state.js";
import { readStageCompletionCount } from "./stage-counters.js";
import type { StageCounterTarget } from "./stage-counters.js";
import type { StageName, StagePlan } from "./stage-plan.js";
import { readTicketsJsonWithRetry } from "./tickets.js";
import {
  classifyResidueLifecycle,
  evaluateFileTextCondition,
  findRequirementGraphFile,
  summarizeResidueLifecycle,
} from "../.claude/scripts/drill-rfc-down/lib/residue-lifecycle.mjs";
import type { TicketsJson, TicketsReadOptions } from "./tickets.js";
import type { WorkspaceModel } from "./workspace.js";

// Re-exported so the reducer and its tests read one completion vocabulary.
export { CRYSTAL_TOKEN_COMPLETE };

/** Stages whose counter belongs to the workspace root, not to one package. */
const WORKSPACE_COUNTER_STAGES: readonly StageName[] = ["workspacify", "educe", "smooth"];

/** Package-scoped stages whose counter is recorded beside the package artifacts. */
const PACKAGE_COUNTER_STAGES: readonly StageName[] = [
  "explain",
  "grill",
  "graphify",
  "boundify",
  "split",
];

// [::TICKET::] PX-455, PX-483, PX-512, PX-515, PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-483|PX-512|PX-515|PX-529)' --for-spec --no-implementation-order`.
export interface ResidueLifecycleSummary {
  readonly activeIds: readonly string[];
  readonly states: Readonly<Record<string, string>>;
  readonly findings: readonly Readonly<Record<string, unknown>>[];
  readonly fingerprint: string;
  readonly needsResolution: boolean;
  readonly pendingRetirementIds: readonly string[];
  readonly openTicketKeys: readonly string[];
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
export interface PipelinePackageSnapshot {
  readonly id: string;
  readonly path: string;
  readonly directory: string;
  /** Null when the package has not reached split yet. */
  readonly tickets: TicketsJson | null;
  readonly ticketSetDigest: string;
  readonly endpoint: boolean;
  /** The first endpoint condition that failed; absent on older fixtures. */
  readonly endpointCondition?: EndpointCondition;
  readonly seedRequired: boolean;
  /**
   * The shared crystal token for the package directory. Absent means completion
   * is not proven, so the scheduler must run the stage instead of skipping it.
   */
  readonly crystalToken?: string;
  /** Latest crystalize completion instant in epoch milliseconds, when provable. */
  readonly crystalCompletionInstant?: number | null;
  /** True when the crystalize artifact is complete and newer than ticket changes. */
  readonly crystalFresh?: boolean;
  readonly counts: ReadonlyMap<StageName, number | null>;
  readonly residueLifecycle?: ResidueLifecycleSummary;
}

// [::TICKET::] PX-455, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-527)' --for-spec --no-implementation-order`.
export interface PipelineSnapshot {
  readonly root: string;
  readonly packages: readonly PipelinePackageSnapshot[];
  readonly rootCounts: ReadonlyMap<StageName, number | null>;
  readonly plan: StagePlan;
  /** Tick-local blocked package actions that must not be derived again this run. */
  readonly blockedActions?: ReadonlySet<string>;
}

/** File-system and counter seams; tests supply a deterministic variant. */
// [::TICKET::] PX-455, PX-483, PX-515, PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-483|PX-515|PX-529)' --for-spec --no-implementation-order`.
export interface PipelineSnapshotIo {
  readTickets(ticketsPath: string): TicketsJson | null;
  readBoundary(packageDirectory: string): BoundaryState | null;
  readCount(stage: StageName, target: StageCounterTarget): number | null;
  readCrystalToken(packageDirectory: string): string;
  readCrystalFreshness(packageDirectory: string, ticketsPath: string): CrystalFreshness;
  readResidueLifecycle?(input: {
    readonly root: string;
    readonly packageDirectory: string;
    readonly tickets: TicketsJson | null;
  }): ResidueLifecycleSummary;
}

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
export interface CrystalFreshness {
  readonly completionInstant: number | null;
  readonly fresh: boolean;
}

const CRYSTALIZE_TEMPLATE_MARKERS = ["<::TEMPLATE-README::>", "<::TEMPLATE-EXAMPLES::>"] as const;
const CRYSTALIZE_COMPLETION_FIELDS = ["completed_at", "updated_at"] as const;
const CRYSTALIZE_STATUS_FILE_NAME = "CRYSTALIZE-Status.json";
const CRYSTALIZE_README_FILE_NAME = "README.md";
const CRYSTALIZE_FINAL_STEP = "3";
const INSTANT_WITH_TIME = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
/** Package artifacts crystalize-readme reads; a newer one makes README stale. */
const CRYSTALIZE_INPUT_FILES = ["RFC.md", "RFC-GRAPH.json", "RFC-Dirs-Tree.json"] as const;
const CRYSTALIZE_STATUS_PATH_FIELDS = ["sourceFile", "graphFile"] as const;

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
function completionInstantOf(status: unknown): number | null {
  if (!isPlainRecord(status)) return null;
  const steps = isPlainRecord(status.steps) ? status.steps : null;
  const stepDone = steps?.[CRYSTALIZE_FINAL_STEP] === "done";
  const completedAt = typeof status.completed_at === "string" && status.completed_at.length > 0;
  if (!stepDone && !completedAt) return null;
  for (const field of CRYSTALIZE_COMPLETION_FIELDS) {
    const value = status[field];
    if (typeof value !== "string" || !INSTANT_WITH_TIME.test(value)) continue;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function isCrystalizeArtifactFresh(input: {
  readonly hasReadme: boolean;
  readonly readmeText: string;
  readonly status: unknown;
  readonly changedAtMs: number;
}): boolean {
  if (!input.hasReadme) return false;
  if (CRYSTALIZE_TEMPLATE_MARKERS.some((marker) => input.readmeText.includes(marker))) return false;
  const completionInstant = completionInstantOf(input.status);
  if (completionInstant === null) return false;
  const changedAt = Number.isNaN(input.changedAtMs) ? 0 : input.changedAtMs;
  return completionInstant >= changedAt;
}

// [::TICKET::] PX-515, PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-515|PX-536)' --for-spec --no-implementation-order`.
function crystalizeInputPaths(
  packageDirectory: string,
  ticketsPath: string,
  status: unknown,
): string[] {
  const inputs = [
    ticketsPath,
    boundaryStatePath(packageDirectory),
    ...CRYSTALIZE_INPUT_FILES.map((name) => path.join(packageDirectory, name)),
  ];
  if (isPlainRecord(status)) {
    for (const field of CRYSTALIZE_STATUS_PATH_FIELDS) {
      const value = status[field];
      if (typeof value !== "string" || value.length === 0) continue;
      inputs.push(path.isAbsolute(value) ? value : path.resolve(packageDirectory, value));
    }
  }
  return inputs;
}

// [::TICKET::] PX-515, PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-515|PX-536)' --for-spec --no-implementation-order`.
function latestChangeInstant(inputs: readonly string[]): number {
  let latest = 0;
  for (const file of inputs) {
    if (!existsSync(file)) continue;
    try {
      latest = Math.max(latest, statSync(file).mtimeMs);
    } catch {
      // An unreadable input cannot prove freshness; invalidate the artifact.
      return Number.POSITIVE_INFINITY;
    }
  }
  return latest;
}

// [::TICKET::] PX-515, PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-515|PX-536)' --for-spec --no-implementation-order`.
function readCrystalFreshness(packageDirectory: string, ticketsPath: string): CrystalFreshness {
  const readmePath = path.join(packageDirectory, CRYSTALIZE_README_FILE_NAME);
  if (!existsSync(readmePath)) return { completionInstant: null, fresh: false };
  let readmeText: string;
  try {
    readmeText = readFileSync(readmePath, "utf8");
  } catch {
    return { completionInstant: null, fresh: false };
  }
  const statusPath = path.join(packageDirectory, CRYSTALIZE_STATUS_FILE_NAME);
  let status: unknown = null;
  if (existsSync(statusPath)) {
    try {
      status = JSON.parse(readFileSync(statusPath, "utf8")) as unknown;
    } catch {
      status = null;
    }
  }
  const completionInstant = completionInstantOf(status);
  const fresh = isCrystalizeArtifactFresh({
    hasReadme: true,
    readmeText,
    status,
    changedAtMs: latestChangeInstant(crystalizeInputPaths(packageDirectory, ticketsPath, status)),
  });
  return { completionInstant, fresh };
}

// [::TICKET::] PX-455, PX-475, PX-483, PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-475|PX-483|PX-489)' --for-spec --no-implementation-order`.
export type PipelineSnapshotErrorCode = "TICKETS_UNREADABLE";

// [::TICKET::] PX-455, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-527)' --for-spec --no-implementation-order`.
export class PipelineSnapshotError extends Error {
  constructor(
    readonly code: PipelineSnapshotErrorCode,
    message: string,
    readonly ticketsPath?: string,
  ) {
    super(message);
    this.name = "PipelineSnapshotError";
  }
}

/** Read one package's Tickets.json; absence is a fact, malformed JSON is an error. */
// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
export function readTicketsFile(
  ticketsPath: string,
  readOptions: TicketsReadOptions = {},
): TicketsJson | null {
  if (!existsSync(ticketsPath)) return null;
  try {
    return readTicketsJsonWithRetry(ticketsPath, readOptions);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new PipelineSnapshotError("TICKETS_UNREADABLE", `${ticketsPath}: ${reason}`, ticketsPath);
  }
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function readOptionalTextFile(filePath: string): string {
  if (!existsSync(filePath)) return "";
  try {
    return readFileSync(filePath, "utf8");
  } catch {
    return "";
  }
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function readOptionalJsonFile(filePath: string): unknown {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
  } catch {
    return null;
  }
}

// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
function readPackageResidueLifecycle(input: {
  readonly root: string;
  readonly packageDirectory: string;
  readonly tickets: TicketsJson | null;
}): ResidueLifecycleSummary {
  const readmeText = readOptionalTextFile(path.join(input.packageDirectory, "README.md"));
  const workspaceReadmeText = readOptionalTextFile(path.join(input.root, "README.md"));
  const status = readOptionalJsonFile(path.join(input.packageDirectory, CRYSTALIZE_STATUS_FILE_NAME));
  const graphFile = findRequirementGraphFile(input.packageDirectory);
  const graph = graphFile === null ? null : readOptionalJsonFile(graphFile);
  const evaluatePredicate = (condition: unknown): boolean => {
    if (!isPlainRecord(condition) || typeof condition.path !== "string") return false;
    const target = path.join(input.packageDirectory, condition.path);
    const fileText = readOptionalTextFile(target);
    return evaluateFileTextCondition(condition, () => fileText);
  };
  const lifecycle = classifyResidueLifecycle({
    readmeText,
    workspaceReadmeText,
    tickets: input.tickets,
    status,
    graph: graph ?? undefined,
    evaluatePredicate,
  });
  return summarizeResidueLifecycle(lifecycle);
}

export const nodePipelineSnapshotIo: PipelineSnapshotIo = {
  readTickets: readTicketsFile,
  readBoundary: (packageDirectory) => readBoundaryState(packageDirectory),
  readCount: (stage, target) => readStageCompletionCount(stage, target),
  readCrystalToken: (packageDirectory) => readSharedCrystalState(packageDirectory).token,
  readCrystalFreshness: (packageDirectory, ticketsPath) => readCrystalFreshness(packageDirectory, ticketsPath),
  readResidueLifecycle: readPackageResidueLifecycle,
};

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function readRootCounts(
  root: string,
  readCount: PipelineSnapshotIo["readCount"],
): Map<StageName, number | null> {
  const counts = new Map<StageName, number | null>();
  for (const stage of WORKSPACE_COUNTER_STAGES) {
    counts.set(stage, readCount(stage, { root }));
  }
  return counts;
}

// [::TICKET::] PX-455, PX-483, PX-512, PX-515, PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-483|PX-512|PX-515|PX-529)' --for-spec --no-implementation-order`.
function readPackage(
  root: string,
  pkg: WorkspaceModel["packages"][number],
  io: PipelineSnapshotIo,
): PipelinePackageSnapshot {
  const tickets = io.readTickets(pkg.ticketsPath);
  const boundary = io.readBoundary(pkg.directory);
  const ticketSetDigest = tickets === null ? "" : computeTicketSetDigest(tickets);
  const counts = new Map<StageName, number | null>();
  for (const stage of PACKAGE_COUNTER_STAGES) {
    counts.set(stage, io.readCount(stage, {
      root,
      packagePath: pkg.path,
      directory: pkg.directory,
    }));
  }
  const endpointCondition: EndpointCondition = tickets === null
    ? "TERMINAL_MISSING"
    : explainEndpoint(tickets, boundary).condition;
  const crystalFreshness = io.readCrystalFreshness(pkg.directory, pkg.ticketsPath);
  const residueLifecycle = io.readResidueLifecycle?.({
    root,
    packageDirectory: pkg.directory,
    tickets,
  });
  return {
    id: pkg.id,
    path: pkg.path,
    directory: pkg.directory,
    tickets,
    ticketSetDigest,
    endpoint: endpointCondition === "READY",
    endpointCondition,
    seedRequired: pkg.seedRequired !== false,
    crystalToken: io.readCrystalToken(pkg.directory),
    crystalCompletionInstant: crystalFreshness.completionInstant,
    crystalFresh: crystalFreshness.fresh,
    counts,
    ...(residueLifecycle === undefined ? {} : { residueLifecycle }),
  };
}

export function readPipelineSnapshot(input: {
  readonly root: string;
  readonly plan: StagePlan;
  readonly workspace: WorkspaceModel;
  readonly io?: Partial<PipelineSnapshotIo>;
}): PipelineSnapshot {
  const io: PipelineSnapshotIo = { ...nodePipelineSnapshotIo, ...input.io };
  return {
    root: input.root,
    packages: input.workspace.packages.map((pkg) => readPackage(input.root, pkg, io)),
    rootCounts: readRootCounts(input.root, io.readCount),
    plan: input.plan,
  };
}
