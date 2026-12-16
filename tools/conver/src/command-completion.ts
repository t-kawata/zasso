// command-completion.ts — shared completion verdict and escalation decision model.
//
// A command attempt is judged after it returns. Incomplete attempts receive up
// to three escalated resends; the fourth consecutive incomplete attempt stops
// instead of letting conver advance on a half-finished round.
import type { Diagnostic } from "./error.js";
import { MAX_ESCALATIONS } from "./command-history.js";
import type { StageName } from "./stage-plan.js";

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export type CompletionCommand = StageName;

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export interface CompletionTarget {
  readonly root: string;
  readonly packagePath?: string;
  readonly directory?: string;
  readonly packageId: string | null;
  readonly cwd: string;
  readonly round: number;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export interface GateCommandResult {
  readonly exitCode: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export interface CompletionSnapshot {
  readonly atMs: number;
  readonly artifacts: Readonly<Record<string, string>>;
  readonly tickets?: Readonly<Record<string, string>>;
  readonly receipts?: Readonly<Record<string, string | number | null>>;
  readonly gateResults?: Readonly<Partial<Record<CompletionCommand, GateCommandResult>>>;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export interface CompletionRequest {
  readonly command: CompletionCommand;
  readonly target: CompletionTarget;
  readonly before: CompletionSnapshot;
  readonly after: CompletionSnapshot;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export interface CompletionVerdict {
  readonly accepted: boolean;
  /** False only for the legacy capability-absent path where the prior behavior is kept. */
  readonly verified: boolean;
  readonly code: string;
  readonly reason: string;
  readonly diagnostic?: Diagnostic;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export type EscalationDecision =
  | { readonly kind: "accepted" }
  | { readonly kind: "resend"; readonly escalationLevel: 1 | 2 | 3 }
  | { readonly kind: "stop"; readonly attempts: number };

const IDENTITY_PREFIX_STAGE = "stage";
const IDENTITY_PREFIX_RESOLVE = "resolve";
const IDENTITY_PREFIX_TICKET = "ticket";
const WORKSPACE_IDENTITY = "workspace";

/** Identity for one stage/package/round attempt. */
export function stageIdentity(stage: StageName, packageId: string | null, round: number): string {
  return `${IDENTITY_PREFIX_STAGE}:${stage}:${packageId ?? WORKSPACE_IDENTITY}:${round}`;
}

/** Identity for the package boundary commands (consolidate/find/resolve). */
export function boundaryIdentity(kind: "consolidate" | "find" | "resolve", packageId: string): string {
  return kind === "resolve" ? `${IDENTITY_PREFIX_RESOLVE}:${packageId}` : `${kind}:${packageId}`;
}

/** Identity for one ticket-level command attempt. */
export function ticketIdentity(ticketKey: string, command: string): string {
  return `${IDENTITY_PREFIX_TICKET}:${ticketKey}:${command}`;
}

/** Decide the next escalation step from one completion verdict. */
export function judgeEscalationDecision(
  attemptsSoFar: number,
  verdict: CompletionVerdict,
): EscalationDecision {
  if (verdict.accepted) return { kind: "accepted" };
  const nextAttempt = attemptsSoFar + 1;
  if (nextAttempt > MAX_ESCALATIONS) return { kind: "stop", attempts: nextAttempt };
  return { kind: "resend", escalationLevel: nextAttempt as 1 | 2 | 3 };
}

/**
 * Per-identity escalation counter. Accepted verdicts reset the identity so a
 * later execution starts again at level 0.
 */
// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export class StageEscalationTracker {
  readonly #attempts = new Map<string, number>();

  decide(identity: string, verdict: CompletionVerdict): EscalationDecision {
    if (verdict.accepted) {
      this.#attempts.delete(identity);
      return { kind: "accepted" };
    }
    const attempts = this.#attempts.get(identity) ?? 0;
    const decision = judgeEscalationDecision(attempts, verdict);
    if (decision.kind === "resend") {
      this.#attempts.set(identity, decision.escalationLevel);
    } else if (decision.kind === "stop") {
      this.#attempts.set(identity, decision.attempts);
    }
    return decision;
  }

  attemptsOf(identity: string): number {
    return this.#attempts.get(identity) ?? 0;
  }

  reset(identity: string): void {
    this.#attempts.delete(identity);
  }
}

export const defaultEscalationTracker = new StageEscalationTracker();

/** Build the escalation-exhausted diagnostic used by every stop path. */
export function escalationExhaustedReason(
  command: string,
  reason: string,
  attempts: number,
): { cause: string; why: string; remedy: string; recheck: string } {
  return {
    cause: reason,
    why: "a fourth consecutive incomplete send cannot converge and must not advance the pipeline",
    remedy: `inspect the ${command} result, repair its input, and rerun the command`,
    recheck: `the completion oracle accepts ${command} within ${MAX_ESCALATIONS} resends`,
  };
}
