// types.ts — the adviser's request, evidence and report vocabulary.
//
// The adviser is read-only: every model here describes what was observed and
// what follows from it. It never carries a mutation instruction.
import type { BoundaryState } from "../boundary-state.js";
import type { TicketsJson } from "../tickets.js";

// [::TICKET::] PX-508, PX-509, PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-523)' --for-spec --no-implementation-order`.
export type Angle =
  | "next-action"
  | "order"
  | "ticket"
  | "contract"
  | "omission"
  | "review"
  | "diagnosis"
  | "status"
  | "explain"
  | "planning"
  | "audit"
  | "asset-query"
  | "brief"
  | "preflight"
  | "outline"
  | "references"
  | "impact"
  | "build-test"
  | "crossing";

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export type Purpose =
  | "understand"
  | "implement"
  | "plan"
  | "review"
  | "diagnose"
  | "decide"
  | "justify-crossing"
  | "split"
  | "resume"
  | "audit"
  | "report";

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export type Scope =
  | { readonly kind: "workspace" }
  | { readonly kind: "package"; readonly packageId: string }
  | { readonly kind: "file"; readonly path: string }
  | { readonly kind: "glob"; readonly pattern: string };

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export type Severity = "info" | "warn" | "violation";

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface Evidence {
  readonly source: string;
  readonly pointer: string;
  readonly command?: string;
  readonly excerpt?: string;
}

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface Finding {
  readonly id: string;
  readonly angle: Angle;
  readonly severity: Severity;
  readonly statement: string;
  readonly evidence: Evidence[];
  readonly obligations: string[];
}

// [::TICKET::] PX-508, PX-509, PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510|PX-522)' --for-spec --no-implementation-order`.
export type Verdict =
  | "ALLOW"
  | "ALLOW_WITH_OBLIGATIONS"
  | "SPLIT_RECOMMENDED"
  | "DENY_PROTECTED_STATE";

/** Optional git range/working-tree filter for the review angle. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
export interface DiffRequest {
  readonly base?: string;
  readonly staged?: boolean;
  readonly unstaged?: boolean;
}

// [::TICKET::] PX-508, PX-509, PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-523)' --for-spec --no-implementation-order`.
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
export interface AdvisorRequest {
  readonly angles: readonly Angle[];
  readonly purpose: Purpose;
  readonly scope: Scope;
  readonly question?: string;
  readonly json?: boolean;
  readonly write?: boolean;
  readonly diff?: DiffRequest;
}

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface CrossingRequest {
  readonly from: string;
  readonly to: string;
  readonly reason: string;
  readonly evidence: readonly string[];
  readonly files?: readonly string[];
}

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface AnalyzedAsset {
  readonly path: string;
  readonly kind: string;
  readonly count: number;
  readonly hash: string;
}

// [::TICKET::] PX-508, PX-509, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-522)' --for-spec --no-implementation-order`.
export interface NotAnalyzedAsset {
  readonly path: string;
  readonly reason: string;
  /** What cannot be determined because this input was unreadable or absent. */
  readonly consequence?: string;
}

/** One incomplete or unreadable conver input with its consequence. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
export interface IncompleteInput {
  readonly path: string;
  readonly reason: string;
  readonly consequence: string;
}

/** Reports are advisory and bounded to the analyzed scope. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
export interface ReportQualification {
  readonly advisoryOnly: true;
  readonly scopeLimit: string;
  readonly completeness: "complete" | "partial" | "unknown";
  readonly notDeterminable: readonly string[];
}

// [::TICKET::] PX-508, PX-509, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-522)' --for-spec --no-implementation-order`.
export interface ContractRecord {
  readonly packageId: string;
  readonly ticketKey: string;
  readonly id: string;
  readonly precondition: string;
  readonly postcondition: string;
  readonly invariant: string;
  readonly covered: boolean;
  /** True when a test file carries an @verifies annotation for this contract id. */
  readonly sourceCovered: boolean;
}

// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
export interface HistoryRecord {
  readonly at: string;
  readonly event: string;
  readonly command: string;
  readonly packageId: string | null;
  readonly status?: string;
  readonly runId?: string;
  readonly ticketKey?: string;
  readonly stage?: string;
}

/** One distribution unit a ticket owes or consumes across a package boundary. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
export interface DistributionUnitRecord {
  readonly packageId: string;
  readonly ticketKey: string;
  readonly unitId: string;
  readonly kind: string;
  readonly role: string | null;
  readonly mode: string;
  readonly subject?: string;
  readonly direction?: string;
  readonly counterpart?: string;
  readonly paths: string[];
  readonly nodeIds: string[];
}

/** One formula the ticket must realize, including a cross-package target. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
export interface FormulaRecord {
  readonly packageId: string;
  readonly ticketKey: string;
  readonly id: string;
  readonly body: string;
  readonly implementationPath: string;
  readonly implementationSymbol: string;
  readonly designClass: string;
  readonly originPath: string;
  readonly originLine: number;
}

/** One orchestration lock file; liveness is deliberately not guessed. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
export interface LockRecord {
  readonly file: string;
  readonly pid?: number;
  readonly startedAt?: string;
  readonly heartbeatAt?: string;
}

// [::TICKET::] PX-508, PX-509, PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510|PX-522)' --for-spec --no-implementation-order`.
export interface SessionSummary {
  readonly file: string;
  readonly sessionId?: string;
  readonly status?: string;
  readonly updatedAt?: string;
  readonly workspaceRoot?: string;
  readonly workspaceName?: string;
  readonly packageId?: string;
  readonly lastAction?: string;
  readonly lastExitReason?: string;
  readonly phase?: string;
  readonly consecutiveFailures?: number;
  readonly nextTickNotBefore?: string | null;
}

// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
export interface StubRecord {
  readonly file: string;
  readonly line: number;
  readonly content: string;
  /** "package", "package-doc", "tooling", "docs" or "workspace". */
  readonly area: string;
  readonly packageId: string | null;
}

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface CrimeRecord {
  readonly id: number;
  readonly file: string;
  readonly status: string;
  readonly description: string;
}

// [::TICKET::] PX-508, PX-509, PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510|PX-522)' --for-spec --no-implementation-order`.
export interface IndexedPackage {
  readonly id: string;
  readonly name: string;
  /** Workspace-relative package path, "." for the root package. */
  readonly path: string;
  readonly directory: string;
  readonly ticketsPath: string;
  readonly tickets: TicketsJson | null;
  readonly boundary: BoundaryState | null;
  readonly total: number;
  readonly reviewed: number;
  readonly pending: number;
  /** Optional tree-manifest metadata useful for briefings. */
  readonly metadata?: {
    readonly kind?: string;
    readonly layer?: string;
    readonly responsibilities: readonly string[];
  };
}

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface GitSummary {
  readonly head: string;
  readonly changedFiles: string[];
}

// [::TICKET::] PX-508, PX-509, PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510|PX-522)' --for-spec --no-implementation-order`.
export interface AssetIndex {
  readonly root: string;
  readonly packages: IndexedPackage[];
  readonly implementationOrder: string[][];
  readonly contracts: ContractRecord[];
  readonly boundaryUnits: DistributionUnitRecord[];
  readonly formulas: FormulaRecord[];
  readonly history: HistoryRecord[];
  readonly sessions: SessionSummary[];
  readonly locks: LockRecord[];
  readonly stubs: StubRecord[];
  readonly crimes: CrimeRecord[];
  readonly git: GitSummary;
  /** Workspace and package JSON assets discovered for pointer search. */
  readonly jsonAssets: readonly string[];
  /** Inputs that were absent, incomplete or unreadable. */
  readonly incomplete: readonly IncompleteInput[];
  /** Advisory qualification for every report built from this index. */
  readonly qualification: ReportQualification;
  readonly analyzed: AnalyzedAsset[];
  readonly notAnalyzed: NotAnalyzedAsset[];
  /** Caps or scans that stopped early; the report must not imply completeness. */
  readonly truncations: string[];
}

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface AnalyzerContext {
  readonly index: AssetIndex;
  readonly request: AdvisorRequest;
  readonly question: string;
}

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface Analyzer {
  readonly angle: Angle;
  analyze(context: AnalyzerContext): Finding[];
}

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface AnalyzerPlan {
  readonly request: AdvisorRequest;
  readonly analyzers: Angle[];
  readonly expandedScope: string[];
}

// [::TICKET::] PX-508, PX-509, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-522)' --for-spec --no-implementation-order`.
export interface AdvisoryReport {
  readonly request: AdvisorRequest | CrossingRequest;
  readonly analyzed: AnalyzedAsset[];
  readonly notAnalyzed: NotAnalyzedAsset[];
  readonly findings: Finding[];
  readonly obligations: string[];
  readonly minimalScope: string[];
  readonly verdict?: Verdict;
  readonly unknowns: string[];
  readonly reproductions: string[];
  readonly confidence: "deterministic" | "high" | "medium" | "low";
  readonly qualification?: ReportQualification;
}

/** A named failure the CLI can report without a stack trace. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export class AdvisorError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AdvisorError";
  }
}
