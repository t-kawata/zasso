// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// [::TICKET::] PX-526 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-526 --for-spec --no-implementation-order`.
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-506 --for-spec --no-implementation-order`.
// [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
// [::TICKET::] PX-460 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-460 --for-spec --no-implementation-order`.
// shared-modules.d.ts — the typed boundary to the shared .mjs pipeline modules.
//
// conver imports these modules at runtime; esbuild bundles them and tsc emits the
// same relative specifier. The declaration is the only thing that lets tsc check
// the call sites without allowJs or a second implementation of the readers.

// [::TICKET::] PX-472 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-472 --for-spec --no-implementation-order`.
declare module "*workspacify-order/lib/counters.mjs" {
  export const SPLIT_STATUS_SUFFIX: string;
  export function readRootEduceGeneration(root: string): number | null;
  export function readRootSmoothGeneration(root: string): number | null;
  export function readGrillGeneration(packageDirectory: string): number | null;
  export function readGraphRuns(packageDirectory: string, stem: string): number | null;
  export function readBoundifyRuns(packageDirectory: string, stem: string): number | null;
  export function readSplitRuns(packageDirectory: string, stem: string): number | null;
  export function readWorkspacifyRuns(root: string): number;
  export function readExplainRuns(packageDirectory: string): number;
}

declare module "*workspacify-order/lib/workspace.mjs" {
  export const TREE_MANIFEST_FILE_NAME: string;
  export const ALLOCATE_MANIFEST_FILE_NAME: string;
  export function artifactStem(input: { root: string; packagePath: string }): string | null;
  export function loadWorkspace(root: string): {
    root: string;
    treeManifestPath: string;
    treeManifest: unknown;
    allocateManifestPath: string;
    allocateManifest: unknown;
  };
}

declare module "*workspacify-order/lib/levels.mjs" {
// [::TICKET::] PX-460 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-460 --for-spec --no-implementation-order`.
  export interface WorkspacifyOrderModelPackage {
    id: string;
    name: string;
    path: string;
  }

// [::TICKET::] PX-460, PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-460|PX-482) --for-spec --no-implementation-order`.
  export interface WorkspacifyOrderModel {
    packages: WorkspacifyOrderModelPackage[];
    explainedIds: Set<string>;
    grilledIds: Set<string>;
    sequenceVerdicts: Map<string, { state: string; reason: string | null }>;
    rootCounters: { edu: number | null; smo: number | null };
    rootManifests: { tree: boolean; allocate: boolean };
    grillGenerations: Map<string, number | null>;
    distributionGenerations: Map<string, number | null>;
    graphifiedIds: Set<string>;
    boundifiedIds: Set<string>;
    splitIds: Set<string>;
    graphGenerations: Map<string, number | null>;
    boundifyGenerations: Map<string, number | null>;
    splitGenerations: Map<string, number | null>;
    crystalTokens: Map<string, string>;
    crystalTokenWidth: number;
  }

  export function buildModel(input: {
    root: string;
    treeManifest: unknown;
    allocateManifest: unknown;
  }): WorkspacifyOrderModel;
}

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
declare module "*workspacify-order/lib/ticket-set-digest.mjs" {
  export function canonicalPhaseOrder(document: unknown): Array<Record<string, unknown>>;
  export function orderDocumentPhases(document: unknown): Record<string, unknown>;
  export function computeCanonicalTicketSetDigest(ticketsData: unknown): string;
  export function computeLegacyTicketSetDigest(ticketsData: unknown): string;
  export function ticketSetDigestMatches(storedDigest: unknown, ticketsData: unknown): boolean;
  export function isPhaseOrderOnlyTicketsChange(before: unknown, after: unknown): boolean;
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
declare module "*workspacify-order/lib/crystal-freshness.mjs" {
  export const CRYSTALIZE_STATUS_FILE_NAME: string;
  export const README_FILE_NAME: string;
  export const INPUT_DIGEST_KEYS: readonly string[];
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
  export interface CrystalFreshnessReading {
    readonly completionInstant: number | null;
    readonly fresh: boolean;
    readonly reason: string;
  }
  export function computeCrystalInputDigests(input: {
    packageDirectory: string;
    ticketsPath?: string;
    status?: unknown;
  }): Record<string, string | null>;
  export function computeSemanticBoundaryDigest(state: unknown, ticketsData: unknown): string | null;
  export function parseCompletionInstant(status: unknown): number | null;
  export function isCrystalizeArtifactFresh(input: {
    readonly hasReadme: boolean;
    readonly readmeText: string;
    readonly status: unknown;
    readonly changedAtMs: number;
  }): boolean;
  export function readCrystalFreshness(
    packageDirectory: string,
    ticketsPath: string,
  ): CrystalFreshnessReading;
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
declare module "*workspacify-order/lib/ticket-order-repair.mjs" {
  export function prepareOrderedDocument(
    document: unknown,
    options: { targetPath: string; statusOnly?: boolean },
  ): { document: unknown; changed: boolean; archivePath: string | null };
  export function serializeTicketDocument(document: unknown): string;
  export function canonicalOrder(document: unknown): { changed: boolean; findings: unknown[] };
  export function repairTicketOrderDetailed(
    document: unknown,
  ): { document: unknown; changed: boolean };
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
declare module "*workspacify-order/helpers/crystal-package.mjs" {
  export function writeCrystalPackage(directory: string, options?: Record<string, unknown>): void;
}

declare module "*workspacify-order/lib/boundary-endpoint.mjs" {
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
  export interface SharedEndpointExplanation {
    readonly condition: string;
    readonly detail: string;
  }
  export function explainEndpoint(ticketsData: unknown, state: unknown): SharedEndpointExplanation;
  export function isPackageEndpoint(ticketsData: unknown, state: unknown): boolean;
  export function isTicketSetTerminal(ticketsData: unknown): boolean;
  export function isRecord(value: unknown): value is Record<string, unknown>;
}

declare module "*workspacify-order/lib/crystal-completion.mjs" {
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
  export interface CrystalCompletionState {
    readonly rawToken: string;
    readonly token: string;
    readonly fullyCrystallized: boolean;
    readonly completedAt: number | null;
    readonly fresh: boolean;
    readonly endpointReady: boolean;
    readonly ticketsTerminal: boolean;
    readonly activeResidueIds: readonly string[];
    readonly reason: string;
  }
  export function createCrystalCompletionCache(): Map<string, unknown>;
  export function isFullyCrystallizedState(input: {
    rawToken: string;
    crystalFresh: boolean;
    endpointReady: boolean;
    ticketsTerminal: boolean;
    activeResidueIds?: readonly string[];
  }): boolean;
  export function formatCrystalDisplayToken(input: {
    rawToken: string;
    fullyCrystallized: boolean;
  }): string;
  export function evaluateFullyCrystallized(input: {
    packageDirectory: string;
    ticketsPath?: string;
    cache?: Map<string, unknown>;
  }): CrystalCompletionState;
  export function readCrystalDisplayState(
    packageDirectory: string,
    cache?: Map<string, unknown>,
  ): CrystalCompletionState;
  export function readCrystalDisplayToken(
    packageDirectory: string,
    cache?: Map<string, unknown>,
  ): string;
}

declare module "*workspacify-order/lib/crystal-token.mjs" {
  export const CRYSTALIZE_STATUS_FILE_NAME: string;
  export const README_FILE_NAME: string;
  export const CRYSTAL_TOKEN_ABSENT: string;
  export const CRYSTAL_TOKEN_COMPLETE: string;
  export const CRYSTAL_TOKEN_UNKNOWN: string;

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
  export interface CrystalStatusDocument {
    readonly steps?: Readonly<Record<string, unknown>>;
    readonly completed_at?: unknown;
    readonly runs?: unknown;
  }

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
  export interface CrystalTokenInput {
    readonly hasReadme: boolean;
    readonly readmeText: string;
    readonly status: CrystalStatusDocument | null;
  }

// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
  export interface CrystalState {
    readonly token: string;
    readonly completedAt: number | null;
  }

  export function formatCrystalToken(input: CrystalTokenInput): string;
  export function readCrystalState(packageDirectory: string): CrystalState;
  export function readCrystalToken(packageDirectory: string): string;
}

declare module "*workspacify-order/lib/pipeline-cells.mjs" {
// [::TICKET::] PX-460 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-460 --for-spec --no-implementation-order`.
  export interface PipelineCell {
    key: string;
    label: string;
    glyph: string | null;
    count: number | null;
    present: boolean;
    unknownCount: boolean;
  }

// [::TICKET::] PX-460 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-460 --for-spec --no-implementation-order`.
  export interface PipelineStageMarks {
    explainedIds: Set<string>;
    grilledIds: Set<string>;
    sequenceVerdicts: Map<string, { state: string; reason: string | null }>;
    rootCounters: { edu: number | null; smo: number | null };
    rootManifests: { tree: boolean; allocate: boolean };
    grillGenerations: Map<string, number | null>;
    distributionGenerations: Map<string, number | null>;
    graphifiedIds: Set<string>;
    boundifiedIds: Set<string>;
    splitIds: Set<string>;
    graphGenerations: Map<string, number | null>;
    boundifyGenerations: Map<string, number | null>;
    splitGenerations: Map<string, number | null>;
  }

  export const FIELD_SEQUENCE: readonly string[];
  export const PIPELINE_LABELS: Readonly<Record<string, string>>;
  export function readManifestPackages(
    treeManifest: unknown,
  ): Array<{ id: string; path: string }>;
  export function readPipelineStageMarks(input: {
    root: string;
    packages: Array<{ id: string; path: string }>;
  }): PipelineStageMarks;
  export function readPipelineCells(
    model: PipelineStageMarks,
    id: string,
  ): PipelineCell[];
}

declare module "*progress-gif/history.js" {
  export function validateHistoryRecord(record: unknown): string | null;
}
declare module "*failure-classifier.mjs" {
  export function classifyGateFailure(input: unknown): {
    classification: "deterministic" | "transient";
    code: string | null;
    confidence: "high" | "low";
    why: string;
    next: string;
  };
  export function isDeterministicFailure(input: unknown): boolean;
  export function shouldStopBeforeBackoff(input: {
    classification: "deterministic" | "transient";
    enabled: boolean;
  }): boolean;
}

declare module "*workspacify-order/helpers/order-workspace.mjs" {
  export function materializeOrderWorkspace(options?: {
    packages?: string[];
    edges?: Array<[string, string]>;
    levels?: string[][];
    paths?: Record<string, string>;
    documents?: { explained?: string[]; grilled?: string[]; carried?: string[] };
    rootCounters?: { educe?: number; smooth?: number };
    counters?: Record<
      string,
      {
        grillGeneration?: number;
        distributionGeneration?: number;
        completedSessions?: number;
        distributions?: unknown;
        digest?: string;
      }
    >;
  }): {
    root: string;
    treeManifestPath: string;
    allocateManifestPath: string;
    treeManifest: unknown;
    allocateManifest: unknown;
    pathOf: Map<string, string>;
    remove: () => void;
  };
}


// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
declare module "*drill-rfc-down/lib/residue-lifecycle.mjs" {
  export const RESIDUE_STATES: Readonly<Record<string, string>>;
  export const RESOLUTION_MODES: Readonly<Record<string, string>>;
  export const RESIDUE_FINDING_CODES: Readonly<Record<string, string>>;
  export function classifyResidueLifecycle(input: {
    readmeText?: string;
    workspaceReadmeText?: string;
    tickets?: unknown;
    status?: unknown;
    retirementRecords?: readonly unknown[];
    graph?: unknown;
    evaluatePredicate?: (condition: unknown) => boolean;
  }): {
    readonly activeIds: readonly string[];
    readonly states: ReadonlyMap<string, string>;
    readonly covered: readonly { id: string; ticketIds?: readonly string[]; retirementId?: string }[];
    readonly uncovered: readonly string[];
    readonly unstructured: readonly string[];
    readonly findings: readonly Record<string, unknown>[];
    readonly resolutionRequired: boolean;
    readonly fingerprint: string;
  };
  export function summarizeResidueLifecycle(result: unknown): {
    readonly activeIds: readonly string[];
    readonly states: Readonly<Record<string, string>>;
    readonly findings: readonly Record<string, unknown>[];
    readonly fingerprint: string;
    readonly needsResolution: boolean;
    readonly pendingRetirementIds: readonly string[];
    readonly openTicketKeys: readonly string[];
  };
  export function findRequirementGraphFile(packageDirectory: string): string | null;
  export function evaluateFileTextCondition(
    condition: unknown,
    readText: (relativePath: string) => string,
  ): boolean;
  export function validateRequirementRetirement(
    record: unknown,
    options: { graph?: unknown; evaluatePredicate?: (condition: unknown) => boolean },
  ): { ok: boolean; errors: string[]; reopened: boolean };
}

declare module "*conver/stage-counter-repair.mjs" {
  export const REPAIR_ID: string;
  export interface StageCounterReconcileInput {
    readonly root?: string;
    readonly packageDirectory: string;
    readonly stage: string | null;
    readonly round: number | null;
    readonly apply?: boolean;
    readonly backupRoot?: string;
    readonly nowMs?: number;
    readonly stageActionAccepted?: boolean;
    readonly requireAcceptedFlag?: boolean;
  }
  export interface StageCounterReconcileResult {
    readonly ok: boolean;
    readonly applicable: boolean;
    readonly applied: boolean;
    readonly repairId: string;
    readonly reason: string;
    readonly packageDirectory: string;
    readonly root?: string;
    readonly stage: string | null;
    readonly round: number | null;
    readonly statusPath?: string;
    readonly before?: number;
    readonly after?: number;
    readonly backupPath?: string | null;
    readonly command?: string;
  }
  export function reconcileStageCounter(input: StageCounterReconcileInput): StageCounterReconcileResult;
}
