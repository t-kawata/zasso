// CommandTimeoutError: ACPコマンドがタイムアウトしたことを表すエラー型
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export class CommandTimeoutError extends Error {
  readonly code = "COMMAND_TIMEOUT" as const;

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
  constructor(message: string) {
    super(message);
    this.name = "CommandTimeoutError";
  }
}

/** The three outcomes a failed conver action can have. */
// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
export type FailureClass = "INVOCATION_CONTRACT" | "REPAIRABLE" | "EXTERNAL_BLOCKER";

/** The one diagnostic every non-pass check emits. */
// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
export interface Diagnostic {
  readonly code: string;
  readonly problem: string;
  readonly cause: string;
  readonly why: string;
  readonly remedy: string;
  readonly recheck: string;
  readonly evidence: string;
}

/** A diagnostic before the evidence is bounded. */
// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
export interface DiagnosticInput {
  readonly code: string;
  readonly problem: string;
  readonly cause: string;
  readonly why: string;
  readonly remedy: string;
  readonly recheck: string;
  readonly evidence?: string;
}

const MAX_EVIDENCE_CHARS = 2000;
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Build one diagnostic with bounded, control-free evidence. */
export function buildDiagnostic(input: DiagnosticInput): Diagnostic {
  return {
    code: input.code,
    problem: input.problem,
    cause: input.cause,
    why: input.why,
    remedy: input.remedy,
    recheck: input.recheck,
    evidence: (input.evidence ?? "").slice(-MAX_EVIDENCE_CHARS).replace(CONTROL_CHARS, ""),
  };
}

/** Render one diagnostic as the five-field stdout block. */
export function formatDiagnostic(diagnostic: Diagnostic): string {
  const evidence = diagnostic.evidence === "" ? "" : `\nEvidence: ${diagnostic.evidence}`;
  return [
    `[ERROR] ${diagnostic.code}`,
    `Problem: ${diagnostic.problem}`,
    `Cause: ${diagnostic.cause}`,
    `Why: ${diagnostic.why}`,
    `Remedy: ${diagnostic.remedy}`,
    `Recheck: ${diagnostic.recheck}`,
  ].join("\n") + evidence;
}

/** A failure the pipeline cannot repair and the operator must resolve. */
// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
export class ExternalBlockerError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly remedy: string,
    readonly recheck: string,
  ) {
    super(message);
    this.name = "ExternalBlockerError";
  }
}

/** A post-start failure returned to the loop instead of stopping it. */
// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
export class LoopRepairError extends Error {
  constructor(
    readonly diagnostic: Diagnostic,
    readonly stage: string | null = null,
    readonly packageId: string | null = null,
    readonly round: number | null = null,
  ) {
    super(diagnostic.problem);
    this.name = "LoopRepairError";
  }
}
