// stage-notifier.ts — deliver the durable round events exactly once per key.
//
// The session record holds a pending event before a side effect runs. Slack
// failure is recorded and retried later; a push refusal or failure is fatal
// because the checkpoint is the save point of the run.
import type { CheckpointPushResult } from "./checkpoint-push.js";
import type {
  CheckpointFailureContext,
  StageRoundCompleteContext,
} from "./notifier.js";
import type { SessionEvent, SessionRecord } from "./session-ledger.js";

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export type SessionFatalCode = "CHECKPOINT_PUSH_FAILED";

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export class SessionFatalError extends Error {
  constructor(
    readonly code: SessionFatalCode,
    message: string,
  ) {
    super(message);
    this.name = "SessionFatalError";
  }
}

/** Stable key for one Slack round notification. */
export function roundEventKey(stage: string, round: number): string {
  return `slack:${stage}:${round}`;
}

/** Stable key for one repository's checkpoint push. */
export function pushEventKey(repoRoot: string, stage: string, round: number): string {
  return `push:${repoRoot}:${stage}:${round}`;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface SessionEventDeps {
  readonly now: () => Date;
  readonly write: (record: SessionRecord) => void;
  readonly sendSlack: (context: StageRoundCompleteContext) => Promise<void>;
  readonly sendCheckpointFailure?: (context: CheckpointFailureContext) => Promise<void>;
  readonly checkpoint: (event: SessionEvent) => Promise<CheckpointPushResult>;
}

/**
 * Process every pending or failed event.
 *
 * Push events run first so the Slack round message carries their result. A
 * completed event is never resent; a failed Slack event is retried by a later
 * session, and a failed push is retried the same way after the run stops.
 */
export async function processSessionEvents(
  record: SessionRecord,
  deps: SessionEventDeps,
): Promise<SessionRecord> {
  let current = record;
  const entries = Object.entries(current.events);
  const ordered = [
    ...entries.filter(([, event]) => event.kind === "push"),
    ...entries.filter(([, event]) => event.kind === "slack"),
  ];

  for (const [key, event] of ordered) {
    if (event.status === "sent" || event.status === "pushed") continue;
    const next = await processOne(key, event, current, deps);
    current = next.record;
    deps.write(current);
    if (next.fatal !== undefined) throw next.fatal;
  }
  return current;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
interface ProcessedEvent {
  readonly record: SessionRecord;
  readonly fatal?: SessionFatalError;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
async function processOne(
  key: string,
  event: SessionEvent,
  record: SessionRecord,
  deps: SessionEventDeps,
): Promise<ProcessedEvent> {
  if (event.kind === "push") {
    return processPush(key, event, record, deps);
  }
  return processSlack(key, event, record, deps);
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
async function processPush(
  key: string,
  event: SessionEvent,
  record: SessionRecord,
  deps: SessionEventDeps,
): Promise<ProcessedEvent> {
  if (event.repoRoot === undefined) {
    const failed = replaceEvent(record, key, {
      ...event,
      status: "failed",
      at: deps.now().toISOString(),
      detail: "push event has no repository root",
    });
    return { record: failed, fatal: new SessionFatalError("CHECKPOINT_PUSH_FAILED", `push ${key} has no repo root`) };
  }
  const result = await deps.checkpoint(event);
  if (result.kind === "refused") {
    const failed = replaceEvent(record, key, {
      ...event,
      status: "failed",
      at: deps.now().toISOString(),
      detail: `${result.code}: ${result.detail}`,
    });
    await notifyCheckpointFailure(event, result.code, result.detail, record, deps);
    return {
      record: failed,
      fatal: new SessionFatalError("CHECKPOINT_PUSH_FAILED", `checkpoint push ${key} refused: ${result.code}`),
    };
  }
  return {
    record: replaceEvent(record, key, {
      ...event,
      status: "pushed",
      at: deps.now().toISOString(),
      ...(result.kind === "pushed" ? { commit: result.commit } : {}),
    }),
  };
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
async function processSlack(
  key: string,
  event: SessionEvent,
  record: SessionRecord,
  deps: SessionEventDeps,
): Promise<ProcessedEvent> {
  const context: StageRoundCompleteContext = {
    workspace: record.workspaceName,
    stage: event.stage,
    round: event.round,
    totalRounds: record.plan.find((selection) => selection.name === event.stage)?.count ?? 1,
    targets: event.targets ?? 0,
    ran: event.ran ?? 0,
    skipped: event.skipped ?? 0,
    sessionId: record.sessionId,
    pushed: hasPushedEvent(record, event.stage, event.round),
  };
  try {
    await deps.sendSlack(context);
    return {
      record: replaceEvent(record, key, {
        ...event,
        status: "sent",
        at: deps.now().toISOString(),
      }),
    };
  } catch (error) {
    return {
      record: replaceEvent(record, key, {
        ...event,
        status: "failed",
        at: deps.now().toISOString(),
        detail: error instanceof Error ? error.message : String(error),
      }),
    };
  }
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function replaceEvent(
  record: SessionRecord,
  key: string,
  event: SessionEvent,
): SessionRecord {
  return {
    ...record,
    events: { ...record.events, [key]: event },
    updatedAt: event.at,
  };
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function hasPushedEvent(record: SessionRecord, stage: string, round: number): boolean {
  return Object.values(record.events).some(
    (event) => event.kind === "push"
      && event.stage === stage
      && event.round === round
      && event.status === "pushed",
  );
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
async function notifyCheckpointFailure(
  event: SessionEvent,
  code: string,
  detail: string,
  record: SessionRecord,
  deps: SessionEventDeps,
): Promise<void> {
  if (deps.sendCheckpointFailure === undefined) return;
  try {
    await deps.sendCheckpointFailure({
      workspace: record.workspaceName,
      stage: event.stage,
      round: event.round,
      sessionId: record.sessionId,
      code,
      detail,
    });
  } catch {
    // A failure notice must not hide the original push refusal.
  }
}
