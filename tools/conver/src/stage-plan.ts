// stage-plan.ts — the -T grammar, the canonical stage table and the stage gates.
//
// The canonical order is the pipeline's own order. A concrete -T is a contiguous
// slice of it, so a gap or a reversal is refused at startup rather than becoming a
// silently skipped stage. Everything in this module is pure: it reads no file and
// opens no session, which is what makes the refusal deterministic.
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
// [::TICKET::] PX-454, PX-455, PX-469, PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-454|PX-455|PX-469|PX-535)' --for-spec --no-implementation-order`.
export type StageName =
  | "workspacify"
  | "educe"
  | "explain"
  | "grill"
  | "smooth"
  | "graphify"
  | "boundify"
  | "split"
  | "make"
  | "plan"
  | "start"
  | "review"
  | "resolve"
  | "consolidate"
  | "find"
  | "crystalize"
  | "drill";

// [::TICKET::] PX-454, PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-454|PX-469) --for-spec --no-implementation-order`.
export type StageScope = "workspace" | "package";

// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
export interface StageDefinition {
  readonly name: StageName;
  readonly scope: StageScope;
  readonly repeatable: boolean;
  readonly commands: readonly string[];
}

// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
export type StageCountMode = "relative";

// [::TICKET::] PX-454, PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-454|PX-469) --for-spec --no-implementation-order`.
export interface StageSelection {
  readonly name: StageName;
  readonly count: number;
  /**
   * Absent means the existing absolute cumulative target. "relative" means the
   * count is a number of additional executions from the state at run start.
   */
  readonly mode?: StageCountMode;
}

// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
export interface StagePlan {
  readonly selections: readonly StageSelection[];
}

// [::TICKET::] PX-454, PX-455, PX-456, PX-469, PX-474, PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-454|PX-455|PX-456|PX-469|PX-474|PX-519)' --for-spec --no-implementation-order`.
export type StagePlanErrorCode =
  | "UNKNOWN_STAGE"
  | "DUPLICATE_STAGE"
  | "GAP"
  | "OUT_OF_ORDER"
  | "COUNT_NOT_ALLOWED"
  | "INVALID_COUNT"
  | "RELATIVE_COUNT_NOT_ALLOWED"
  | "INVALID_RELATIVE_COUNT"
  | "DRILL_REQUIRES_CRYSTALIZE";

// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
export class StagePlanError extends Error {
  constructor(
    readonly code: StagePlanErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "StagePlanError";
  }
}

// The default expresses the intended end-to-end run. The implementation group
// remains available as an explicit slice, and the watcher requires it because
// its endpoint is defined by the implementation group's boundary state.
// [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
export const DEFAULT_STAGE_PLAN_RAW =
  "workspacify,educe:2,explain,grill:2,smooth:2,graphify:1,boundify:1,split:1," +
  "make,plan,start,review,resolve,consolidate,find,crystalize,drill";

// The order is the single authority: the engine, the CLI validator and the tests
// all read this array rather than repeating the sequence.
export const CANONICAL_STAGE_DEFINITIONS: readonly StageDefinition[] = Object.freeze([
  { name: "workspacify", scope: "workspace", repeatable: false, commands: ["/workspacify-tree", "/workspacify-allocate"] },
  { name: "educe", scope: "workspace", repeatable: true, commands: ["/educe-sequences"] },
  { name: "explain", scope: "package", repeatable: false, commands: ["/explain-seed"] },
  { name: "grill", scope: "package", repeatable: true, commands: ["/grill-me-for-rfc"] },
  { name: "smooth", scope: "workspace", repeatable: true, commands: ["/smooth-sequences"] },
  { name: "graphify", scope: "package", repeatable: true, commands: ["/graphify-rfc"] },
  { name: "boundify", scope: "package", repeatable: true, commands: ["/boundify-graph"] },
  { name: "split", scope: "package", repeatable: true, commands: ["/split-to-tickets"] },
  { name: "make", scope: "package", repeatable: false, commands: ["/make-ticket"] },
  { name: "plan", scope: "package", repeatable: false, commands: ["/plan-ticket"] },
  { name: "start", scope: "package", repeatable: false, commands: ["/start-ticket"] },
  { name: "review", scope: "package", repeatable: false, commands: ["/review-ticket"] },
  { name: "resolve", scope: "package", repeatable: false, commands: ["/resolve-ticket"] },
  { name: "consolidate", scope: "package", repeatable: false, commands: ["/consolidate-stubs"] },
  { name: "find", scope: "package", repeatable: false, commands: ["/find-omissions"] },
  { name: "crystalize", scope: "package", repeatable: true, commands: ["/crystalize-readme"] },
  { name: "drill", scope: "package", repeatable: false, commands: ["/drill-rfc-down"] },
]);

const DEFINITION_BY_NAME = new Map<StageName, StageDefinition>(
  CANONICAL_STAGE_DEFINITIONS.map((definition) => [definition.name, definition]),
);

const STAGE_FOR_COMMAND = new Map<string, StageName>(
  CANONICAL_STAGE_DEFINITIONS.flatMap((definition) =>
    definition.commands.map((command) => [command, definition.name] as const),
  ),
);

export const IMPLEMENTATION_STAGES: readonly StageName[] = Object.freeze([
  "make",
  "plan",
  "start",
  "review",
  "resolve",
  "consolidate",
  "find",
]);

/**
 * The upstream stages.
 *
 * A relative count is an execution request rather than a generation target, so
 * it is legal on exactly these stages: every one of them can be invoked again
 * under its own command guards. The implementation group is delegated to the
 * ticket loop and never reads a selection count, so +M there would be a silent
 * no-op.
 */
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
export const UPSTREAM_STAGE_NAMES: readonly StageName[] = Object.freeze([
  "workspacify",
  "educe",
  "explain",
  "grill",
  "smooth",
  "graphify",
  "boundify",
  "split",
]);

/**
 * Downstream stages that accept an explicit relative rerun (+M).
 *
 * These four are forced rounds across all packages: recorded completion state
 * does not suppress them, while their own command preconditions remain.
 */
export const DOWNSTREAM_RELATIVE_STAGE_NAMES: readonly StageName[] = Object.freeze([
  "consolidate",
  "find",
  "crystalize",
  "drill",
]);

export const RELATIVE_STAGE_NAMES: readonly StageName[] = [
  ...UPSTREAM_STAGE_NAMES,
  ...DOWNSTREAM_RELATIVE_STAGE_NAMES,
];

/** Which upstream stages receive a Slack notification or a checkpoint push. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export type StageHookSelection = "off" | "all" | readonly StageName[];

/** True when the selection includes this stage. */
export function stageHookEnabled(selection: StageHookSelection, stage: StageName): boolean {
  if (selection === "off") return false;
  if (selection === "all") return true;
  return selection.includes(stage);
}

/** Ticket stages that may be preceded by an explicit /compact prompt. */
// [::TICKET::] PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-535 --for-spec --no-implementation-order`.
export type CompactStageName = "plan" | "start" | "review";

/** The only stages `--compact-at` may select; make is deliberately absent. */
export const COMPACT_STAGE_NAMES: readonly CompactStageName[] = Object.freeze([
  "plan",
  "start",
  "review",
]);

/** Which ticket stages receive an explicit /compact prompt before their command. */
// [::TICKET::] PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-535 --for-spec --no-implementation-order`.
export type CompactStageSelection = "off" | "all" | readonly CompactStageName[];

/** True when this stage should be preceded by /compact in a continuing session. */
export function compactStageEnabled(
  selection: CompactStageSelection | undefined,
  stage: StageName,
): boolean {
  if (selection === undefined || selection === "off") return false;
  if (!COMPACT_STAGE_NAMES.includes(stage as CompactStageName)) return false;
  if (selection === "all") return true;
  return selection.includes(stage as CompactStageName);
}

/** A relative count is bounded so a typo cannot become an unbounded run. */
export const MAX_RELATIVE_RUNS = 99;

const COUNTED_TOKEN = /^[1-9]\d*$/;

export function stageDefinition(name: StageName): StageDefinition {
  const definition = DEFINITION_BY_NAME.get(name);
  if (definition === undefined) {
    throw new StagePlanError("UNKNOWN_STAGE", `unknown stage: ${name}`);
  }
  return definition;
}

/** The stage a command belongs to, or null for a command outside the pipeline. */
export function stageForCommand(command: string): StageName | null {
  const base = command.trim().split(/\s+/, 1)[0] ?? "";
  return STAGE_FOR_COMMAND.get(base) ?? null;
}

/** The stages whose selections carry a relative count. */
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
export function listRelativeStageNames(plan: StagePlan): readonly StageName[] {
  return plan.selections
    .filter((selection) => selection.mode === "relative")
    .map((selection) => selection.name);
}

/** True when the plan selects this stage with a relative count. */
export function isRelativeSelection(plan: StagePlan, stage: StageName): boolean {
  return plan.selections.some(
    (selection) => selection.name === stage && selection.mode === "relative",
  );
}

// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
export interface StageGate {
  readonly requiresSystemDesign: boolean;
  readonly requiresTreeAndAllocate: boolean;
  readonly requiresExistingWorkspaceGate: boolean;
}

/** The entry gate a plan owes when it starts at this stage. */
export function resolveStageGate(name: StageName): StageGate {
  if (name === "workspacify") {
    return {
      requiresSystemDesign: true,
      requiresTreeAndAllocate: false,
      requiresExistingWorkspaceGate: false,
    };
  }
  if (name === "educe") {
    return {
      requiresSystemDesign: true,
      requiresTreeAndAllocate: true,
      requiresExistingWorkspaceGate: false,
    };
  }
  if (IMPLEMENTATION_STAGES.includes(name) || name === "crystalize" || name === "drill") {
    return {
      requiresSystemDesign: false,
      requiresTreeAndAllocate: false,
      requiresExistingWorkspaceGate: true,
    };
  }
  return {
    requiresSystemDesign: false,
    requiresTreeAndAllocate: true,
    requiresExistingWorkspaceGate: false,
  };
}

/** True when the plan is exactly the implementation group with no repetition. */
// [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
export function isImplementationGroupPlan(plan: StagePlan): boolean {
  if (plan.selections.length !== IMPLEMENTATION_STAGES.length) return false;
  return plan.selections.every(
    (selection, index) =>
      selection.name === IMPLEMENTATION_STAGES[index] && selection.count === 1,
  );
}

/** @deprecated Use isImplementationGroupPlan; the default plan is the full pipeline. */
export const isDefaultImplementationPlan = isImplementationGroupPlan;

// [::TICKET::] PX-469, PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-469|PX-519)' --for-spec --no-implementation-order`.
type ParsedCount =
  | { readonly kind: "bare" }
  | { readonly kind: "absolute"; readonly count: number }
  | { readonly kind: "relative"; readonly count: number };

/**
 * Parse one -T token into a stage name and a count form.
 *
 * A token carries exactly one suffix: `:N` for the existing absolute target or
 * `+M` for M additional executions. The two forms never mix on one token, and a
 * relative count is bounded so a typo cannot become an unbounded run.
 */
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
function parseStageToken(raw: string): { namePart: string; count: ParsedCount } {
  const plusIndex = raw.indexOf("+");
  const colonIndex = raw.indexOf(":");
  if (plusIndex >= 0 && colonIndex >= 0) {
    throw new StagePlanError(
      "INVALID_COUNT",
      `a stage token carries one suffix, not both: ${raw}`,
    );
  }

  if (plusIndex >= 0) {
    if (raw.indexOf("+", plusIndex + 1) !== -1) {
      throw new StagePlanError(
        "INVALID_RELATIVE_COUNT",
        `a stage token carries one + and a count: ${raw}`,
      );
    }
    const namePart = raw.slice(0, plusIndex).trim();
    const countPart = raw.slice(plusIndex + 1).trim();
    if (namePart === "" || !COUNTED_TOKEN.test(countPart)) {
      throw new StagePlanError(
        "INVALID_RELATIVE_COUNT",
        `a relative count needs a stage and a positive integer: ${raw}`,
      );
    }
    const count = Number.parseInt(countPart, 10);
    if (!Number.isSafeInteger(count) || count > MAX_RELATIVE_RUNS) {
      throw new StagePlanError(
        "INVALID_RELATIVE_COUNT",
        `a relative count must be 1..${MAX_RELATIVE_RUNS}: ${raw}`,
      );
    }
    return { namePart, count: { kind: "relative", count } };
  }

  if (colonIndex >= 0) {
    const parts = raw.split(":");
    if (parts.length > 2) {
      throw new StagePlanError(
        "INVALID_COUNT",
        `a stage token carries at most one count: ${raw}`,
      );
    }
    const countPart = parts[1] ?? "";
    if (!COUNTED_TOKEN.test(countPart)) {
      throw new StagePlanError(
        "INVALID_COUNT",
        `a stage count must be a positive integer: ${raw}`,
      );
    }
    const count = Number.parseInt(countPart, 10);
    if (!Number.isSafeInteger(count)) {
      throw new StagePlanError(
        "INVALID_COUNT",
        `a stage count must be a safe positive integer: ${raw}`,
      );
    }
    return { namePart: (parts[0] ?? "").trim(), count: { kind: "absolute", count } };
  }

  return { namePart: raw, count: { kind: "bare" } };
}

/**
 * Parse a -T value into a plan.
 *
 * An absent or empty value is the default full-pipeline plan. Every other token
 * must name a stage and may carry one suffix: `:N` is the absolute cumulative
 * target, `+M` is M additional executions on an upstream stage. The whole list
 * must be a contiguous slice of the canonical order.
 */
export function parseStagePlan(raw: string | undefined): StagePlan {
  if (raw === undefined || raw.trim() === "") {
    return parseStagePlan(DEFAULT_STAGE_PLAN_RAW);
  }

  const tokens = raw.split(",");
  const selections: StageSelection[] = [];
  const seen = new Set<StageName>();

  for (const token of tokens) {
    const trimmed = token.trim();
    if (trimmed === "") {
      throw new StagePlanError(
        "UNKNOWN_STAGE",
        `empty stage token in -T: ${raw}`,
      );
    }

    const parsed = parseStageToken(trimmed);
    const definition = CANONICAL_STAGE_DEFINITIONS.find(
      (candidate) => candidate.name === parsed.namePart,
    );
    if (definition === undefined) {
      throw new StagePlanError("UNKNOWN_STAGE", `unknown stage: ${parsed.namePart}`);
    }
    if (seen.has(definition.name)) {
      throw new StagePlanError(
        "DUPLICATE_STAGE",
        `stage is listed more than once: ${definition.name}`,
      );
    }
    seen.add(definition.name);

    if (parsed.count.kind === "relative" && !RELATIVE_STAGE_NAMES.includes(definition.name)) {
      throw new StagePlanError(
        "RELATIVE_COUNT_NOT_ALLOWED",
        `stage does not accept a relative count: ${definition.name}`,
      );
    }
    if (parsed.count.kind === "absolute" && !definition.repeatable) {
      throw new StagePlanError(
        "COUNT_NOT_ALLOWED",
        `stage does not accept a count: ${definition.name}`,
      );
    }

    selections.push({
      name: definition.name,
      count: parsed.count.kind === "bare" ? 1 : parsed.count.count,
      ...(parsed.count.kind === "relative" ? { mode: "relative" as const } : {}),
    });
  }

  const names = selections.map((selection) => selection.name);
  assertContiguousSlice(names);
  // An absolute drill-only slice still relies on the crystalize door. A
  // relative drill (+M) explicitly reruns drill against the existing README and
  // materials, which the drill command itself declares optional, so it is legal
  // without crystalize.
  const relativeDrillOnly = selections.some(
    (selection) => selection.name === "drill" && selection.mode === "relative",
  );
  if (names.includes("drill") && !names.includes("crystalize") && !relativeDrillOnly) {
    throw new StagePlanError(
      "DRILL_REQUIRES_CRYSTALIZE",
      "-T selects drill without crystalize",
    );
  }
  return { selections };
}

/**
 * Require the selected names to equal one contiguous slice of the canonical order.
 *
 * An increasing list with a gap is GAP; a list that moves backwards is
 * OUT_OF_ORDER. A single name is a slice of length one and is always contiguous.
 */
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
function assertContiguousSlice(names: readonly StageName[]): void {
  const canonicalNames = CANONICAL_STAGE_DEFINITIONS.map(
    (definition) => definition.name,
  );
  const expected = canonicalNames.slice(
    canonicalNames.indexOf(names[0] as StageName),
    canonicalNames.indexOf(names[0] as StageName) + names.length,
  );
  if (expected.length === names.length && expected.every((name, index) => name === names[index])) {
    return;
  }

  const indices = names.map((name) => canonicalNames.indexOf(name));
  const increasing = indices.every(
    (index, position) => position === 0 || index > (indices[position - 1] ?? -1),
  );
  throw new StagePlanError(
    increasing ? "GAP" : "OUT_OF_ORDER",
    increasing
      ? `-T skips a stage between its selections: ${names.join(",")}`
      : `-T lists stages out of the canonical order: ${names.join(",")}`,
  );
}
