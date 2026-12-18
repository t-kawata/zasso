// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
// failure-policy.ts — classify one tick failure and choose its pace.
//
// Internal failures are deterministic: they carry a stable code and are repaired
// by state reconciliation inside the command or stage layer. Waiting cannot
// change them, so they never grow the tick backoff. Only provider and transport
// failures wait, because the only safe action there is to let time pass.
import { LoopRepairError } from "./error.js";
import { isHardStopCode } from "./repair-policy.js";

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export type FailureKind = "internal" | "transport";

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export type RepairKind =
  | "backoff"
  | "guard-repair"
  | "endpoint-route"
  | "directive-retry"
  | "isolate";

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export interface FailureInput {
  readonly code?: string | null;
  readonly message: string;
}

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export interface FailureRecord {
  readonly code: string;
  readonly kind: FailureKind;
  readonly wait: boolean;
  readonly repair: RepairKind;
  readonly subject: string | null;
  readonly evidence: string;
}

/** Internal codes and the repair that owns them, in one table. */
const INTERNAL_REPAIRS: ReadonlyMap<string, RepairKind> = new Map([
  ["IMPLEMENTATION_NOT_SETTLED", "endpoint-route"],
  ["SCOPE_VIOLATION", "guard-repair"],
  ["OUT_OF_SCOPE", "guard-repair"],
  ["TICKETS_UNREADABLE", "guard-repair"],
  ["TICKET_READ_ERROR", "guard-repair"],
  ["MISSING_TICKETS", "guard-repair"],
  ["INVALID_TICKET_STATUS", "directive-retry"],
  ["STAGE_COMMAND_REFUSED", "directive-retry"],
  ["MISSING_STAGE_INPUT", "directive-retry"],
  ["MISSING_STAGE_ARTIFACT", "directive-retry"],
  ["STAGE_NOT_ACCEPTED", "directive-retry"],
  ["FIND_ROUND_LIMIT", "directive-retry"],
  ["STAGE_NOT_ADVANCING", "directive-retry"],
  ["ESCALATION_EXHAUSTED", "directive-retry"],
  ["HARNESS_DRIFT", "directive-retry"],
  ["LOCK_WRITE_FAILED", "directive-retry"],
  ["RESIDUE_REMAINING", "directive-retry"],
  ["residue-remaining", "directive-retry"],
  ["IMPLEMENTATION_STOPPED", "directive-retry"],
  ["implementation-stopped", "directive-retry"],
  ["IDENTITY_DUPLICATE_KEY", "directive-retry"],
  ["CONTRACT_CLAUSE_UNTESTED", "directive-retry"],
  ["STALE_SCOPE", "isolate"],
  ["STALE", "isolate"],
  ["STALE_SELECTION", "isolate"],
  ["ORDER_CROSSING", "isolate"],
  ["MISSING_RUNTIME_DEPENDENCY", "isolate"],
  ["CHECKPOINT_PUSH_FAILED", "isolate"],
  ["CHECKPOINT_REFUSED", "isolate"],
  ["DRILL_WITHOUT_CRYSTALIZE", "isolate"],
  ["SESSION_LOCKED", "isolate"],
  ["PREREQUISITE_CYCLE", "isolate"],
  ["ORDER_CYCLE", "isolate"],
  ["IMPLEMENTATION_ORDER_CYCLE", "isolate"],
  ["CYCLE_REPORT_BLOCKED", "isolate"],
  ["STALE_CYCLE_VERDICT", "isolate"],
  ["UNRESOLVED_CYCLE", "isolate"],
]);

/** Codes that name a provider or transport condition. */
const TRANSPORT_CODES: ReadonlySet<string> = new Set([
  "COMMAND_TIMEOUT",
  "ACP_CONNECTION_CLOSED",
  "EPIPE",
  "ECONNRESET",
  "API_ERROR",
  "PUSH_FAILED",
  "SESSION_INIT_TIMEOUT",
]);

/**
 * Message markers for an untyped provider failure.
 *
 * These are the markers the session retry already uses. An internal code always
 * wins over them; they exist only because the ACP layer forwards some provider
 * text without a code.
 */
const TRANSPORT_MARKERS: readonly string[] = [
  "ACP connection closed",
  "子プロセス",
  "EPIPE",
  "ECONNRESET",
  "タイムアウト",
  "timeout",
  "connect",
  "initialize",
  "API Error",
  "Server error mid-response",
];

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
function hasTransportMarker(message: string): boolean {
  return TRANSPORT_MARKERS.some((marker) => message.includes(marker));
}

/** Extract the stable code and message from an error, a finding or a string. */
export function failureInputOf(error: unknown): FailureInput {
  if (error instanceof LoopRepairError) {
    return { code: error.diagnostic.code, message: error.diagnostic.problem };
  }
  if (error instanceof Error) {
    const code = (error as { readonly code?: unknown }).code;
    return {
      code: typeof code === "string" ? code : null,
      message: error.message,
    };
  }
  if (typeof error === "string") {
    return { code: null, message: error };
  }
  if (error !== null && typeof error === "object") {
    const record = error as Record<string, unknown>;
    return {
      code: typeof record.code === "string" ? record.code : null,
      message: typeof record.message === "string" ? record.message : String(error),
    };
  }
  return { code: null, message: String(error) };
}

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
function buildFailureRecord(
  code: string,
  kind: FailureKind,
  wait: boolean,
  repair: RepairKind,
  evidence: string,
): FailureRecord {
  return { code, kind, wait, repair, subject: null, evidence };
}

/**
 * Resolve the pace and repair for one failure.
 *
 * A checkpoint push failure is the one code whose meaning depends on its text:
 * a refused push (secret, no remote, commit failure) is deterministic and must
 * not wait, while a failed push (network) is transport.
 */
export function resolveFailurePolicy(input: FailureInput): FailureRecord {
  const code = typeof input.code === "string" && input.code.length > 0 ? input.code : null;
  if (code === "CHECKPOINT_PUSH_FAILED" && input.message.includes("PUSH_FAILED")) {
    return buildFailureRecord("PUSH_FAILED", "transport", true, "backoff", input.message);
  }
  if (code !== null && INTERNAL_REPAIRS.has(code)) {
    return buildFailureRecord(code, "internal", false, INTERNAL_REPAIRS.get(code) ?? "directive-retry", input.message);
  }
  if (code !== null && isHardStopCode(code)) {
    return buildFailureRecord(code, "internal", false, "isolate", input.message);
  }
  if (code !== null && TRANSPORT_CODES.has(code)) {
    return buildFailureRecord(code, "transport", true, "backoff", input.message);
  }
  if (hasTransportMarker(input.message)) {
    return buildFailureRecord(code ?? "TRANSPORT_UNKNOWN", "transport", true, "backoff", input.message);
  }
  return buildFailureRecord(code ?? "UNKNOWN_INTERNAL", "internal", false, "directive-retry", input.message);
}
