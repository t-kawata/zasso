// session-ledger.ts — the durable record of one explicit watcher session.
//
// The record is the only authority for relative (+M) upstream progress and for
// the Slack/push events that must not repeat across ticks or restarts. Absolute
// stage counters, Tickets.json and .conver-boundary.json stay the authorities for
// their own facts; this record only references them.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

import { isPersistedPipelineState } from "./pipeline-action.js";
import type { PersistedPipelineState, PipelinePhase, RelativeStageProgress } from "./pipeline-action.js";
import type { StopDetail } from "./notifier.js";
import type { PackageScopeRequest } from "./package-scope.js";
import { stageHookEnabled } from "./stage-plan.js";
import type {
  StageHookSelection,
  StageName,
  StagePlan,
  StageSelection,
} from "./stage-plan.js";

/** The record shape version. A breaking change must invalidate old records. */
export const SESSION_VERSION = 1;

/** The workspace-local directory that holds every session record and lock. */
export const SESSION_DIR = ".conver/sessions";

/** Half-width alphanumeric ids with - and _, starting with an alphanumeric. */
export const SESSION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

// [::TICKET::] PX-474, PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-474|PX-478) --for-spec --no-implementation-order`.
export type SessionStatus = "in_progress" | "complete" | "exited";
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export type SessionEventStatus = "pending" | "sent" | "pushed" | "failed";
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export type SessionEventKind = "slack" | "push";

// [::TICKET::] PX-474, PX-493, PX-509, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-474|PX-493|PX-509|PX-527)' --for-spec --no-implementation-order`.
export type SessionLedgerErrorCode =
  | "INVALID_SESSION_ID"
  | "SESSION_CORRUPT"
  | "SESSION_VERSION"
  | "SESSION_COMPLETE"
  | "SESSION_MISMATCH"
  | "SESSION_WRITE_FAILED";

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export class SessionLedgerError extends Error {
  constructor(
    readonly code: SessionLedgerErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "SessionLedgerError";
  }
}

/** One relative stage's next action. Absent attempt > count means complete. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface RelativeCursor {
  readonly count: number;
  readonly targets: readonly (string | null)[];
  readonly attempt: number;
  readonly targetIndex: number;
}

/** One durable side effect. The key encodes kind, stage/round and repo root. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface SessionEvent {
  status: SessionEventStatus;
  at: string;
  kind: SessionEventKind;
  stage: StageName;
  round: number;
  repoRoot?: string;
  commit?: string;
  detail?: string;
  targets?: number;
  ran?: number;
  skipped?: number;
}

/** One scope decision recorded for a command. Additive; absent on older records. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export interface ScopeEvent {
  readonly at: string;
  readonly packageId: string;
  readonly command: string;
  readonly tool: string | null;
  readonly path: string | null;
  readonly verdict: "allow" | "reject" | "grant";
  readonly reason: string;
  readonly grantKind?: "automatic" | "provisional" | "retroactive";
}

/** The complete durable session document. */
// [::TICKET::] PX-474, PX-478, PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-474|PX-478|PX-493)' --for-spec --no-implementation-order`.
/** Tick-failure pacing persisted across watcher restarts (PX-493 C006). */
export interface PersistedWatcherBackoff {
  consecutiveFailures: number;
  nextTickNotBefore: string | null;
  degradedNotified: boolean;
}

/** Additive repair loop state persisted across ticks; absent on legacy records. */
// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
export interface PersistedRepairState {
  attempts: number;
  fingerprint: string | null;
  lastDirective: string | null;
}

// [::TICKET::] PX-493, PX-509, PX-515, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-493|PX-509|PX-515|PX-527)' --for-spec --no-implementation-order`.
export interface SessionRecord {
  version: 1;
  sessionId: string;
  workspaceRoot: string;
  workspaceName: string;
  batchKey: string;
  status: SessionStatus;
  plan: readonly StageSelection[];
  packageScope: { given: boolean; names: string[] };
  allowWorkspaceScope: boolean;
  phase: PipelinePhase;
  /** Durable scheduler cursor and crystalize seals; absent on older records. */
  pipeline?: PersistedPipelineState;
  relative: Record<string, RelativeCursor>;
  events: Record<string, SessionEvent>;
  lastAction: { stage: StageName; packageId: string | null; round: number } | null;
  lastExitReason: string | null;
  /** The code, stage, package, ticket and remedy of the last stop. */
  // [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
  lastExitDetail?: StopDetail;
  /** Tick backoff state resumed by the next watcher run; absent means zero state. */
  watcherBackoff?: PersistedWatcherBackoff;
  /** Repair-loop state for a retryable incompletion; absent on legacy records. */
  repair?: PersistedRepairState;
  /** Scope decisions and grants; absent on records written before PX-509. */
  scopeEvents?: readonly ScopeEvent[];
  createdAt: string;
  updatedAt: string;
}

/** One stage round completed by the engine. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface CompletedRound {
  readonly stage: StageName;
  readonly round: number;
  readonly totalRounds: number;
  readonly targets: readonly (string | null)[];
  readonly ran: number;
  readonly skipped: number;
}

/** One action's durable commit: cursor after the action plus completed rounds. */
// [::TICKET::] PX-474, PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-474|PX-515)' --for-spec --no-implementation-order`.
export interface ActionCommitInput {
  readonly at: string;
  readonly phase: PipelinePhase;
  readonly relativeProgress: ReadonlyMap<StageName, RelativeStageProgress>;
  readonly completedRounds: readonly CompletedRound[];
  readonly lastAction: { stage: StageName; packageId: string | null; round: number } | null;
  /** Durable pipeline cursor to persist with the action, when supplied. */
  readonly pipeline?: PersistedPipelineState;
  /** Repository roots per `stage:round` key; empty when push is disabled. */
  readonly repoRootsByRound: ReadonlyMap<string, readonly string[]>;
  readonly notifyStages: StageHookSelection;
  readonly pushStages: StageHookSelection;
}

/** The file-system seam so atomic writes and corrupt reads stay unit-testable. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface SessionLedgerIo {
  readFile(file: string): string;
  writeFile(file: string, content: string): void;
  rename(from: string, to: string): void;
  exists(file: string): boolean;
  mkdir(dir: string): void;
}

export const nodeSessionLedgerIo: SessionLedgerIo = {
  readFile: (file) => readFileSync(file, "utf8"),
  writeFile: (file, content) => writeFileSync(file, content, "utf8"),
  rename: (from, to) => renameSync(from, to),
  exists: (file) => {
    try {
      readFileSync(file);
      return true;
    } catch {
      return false;
    }
  },
  mkdir: (dir) => {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  },
};

/** Canonicalize an operator ID; reject anything that cannot be a file name. */
export function canonicalizeSessionId(raw: string): string {
  const trimmed = raw.trim();
  if (!SESSION_ID_PATTERN.test(trimmed)) {
    throw new SessionLedgerError(
      "INVALID_SESSION_ID",
      `invalid -S session id "${raw}": use 1..64 half-width alphanumerics, - or _`,
    );
  }
  return trimmed.toLowerCase();
}

/** Absolute path of one session record. */
export function sessionPath(root: string, sessionId: string): string {
  return path.join(root, SESSION_DIR, `${sessionId}.json`);
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface BatchKeyInput {
  readonly plan: StagePlan;
  readonly packageScope: PackageScopeRequest;
  readonly allowWorkspaceScope: boolean;
  readonly workspaceRoot: string;
}

/**
 * The immutable batch identity of one session.
 *
 * The same plan, effective scope, workspace-stage override and root produce the
 * same key; changing any of them starts a different batch, never a silent resume.
 */
export function computeBatchKey(input: BatchKeyInput): string {
  const canonical = JSON.stringify({
    plan: input.plan.selections.map((selection) => [
      selection.name,
      selection.mode ?? "absolute",
      selection.count,
    ]),
    scope: [...input.packageScope.names].sort(),
    scopeGiven: input.packageScope.given,
    allowWorkspaceScope: input.allowWorkspaceScope,
    workspaceRoot: input.workspaceRoot,
  });
  return "sha256:" + createHash("sha256").update(canonical).digest("hex");
}

/** The scope facts the record needs; raw tokens are not persisted. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface SessionBatchScope {
  readonly given: boolean;
  readonly names: readonly string[];
}

// [::TICKET::] PX-474, PX-493, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-474|PX-493|PX-527)' --for-spec --no-implementation-order`.
export interface CreateSessionInput {
  readonly sessionId: string;
  readonly workspaceRoot: string;
  readonly workspaceName: string;
  readonly batchKey: string;
  readonly plan: readonly StageSelection[];
  readonly packageScope: SessionBatchScope;
  readonly allowWorkspaceScope: boolean;
  readonly at: string;
  readonly watcherBackoff?: PersistedWatcherBackoff;
  readonly repair?: PersistedRepairState;
}

/** Build a fresh in-progress record. */
export function createSessionRecord(input: CreateSessionInput): SessionRecord {
  return {
    version: SESSION_VERSION,
    sessionId: input.sessionId,
    workspaceRoot: input.workspaceRoot,
    workspaceName: input.workspaceName,
    batchKey: input.batchKey,
    status: "in_progress",
    plan: [...input.plan],
    packageScope: {
      given: input.packageScope.given,
      names: [...input.packageScope.names],
    },
    allowWorkspaceScope: input.allowWorkspaceScope,
    phase: "upstream",
    relative: {},
    events: {},
    lastAction: null,
    lastExitReason: null,
    ...(input.watcherBackoff === undefined ? {} : { watcherBackoff: { ...input.watcherBackoff } }),
    ...(input.repair === undefined ? {} : { repair: { ...input.repair } }),
    createdAt: input.at,
    updatedAt: input.at,
  };
}

/** Read a complete record; a missing file is null, a bad one is a named error. */
export function readSession(
  root: string,
  sessionId: string,
  io: SessionLedgerIo = nodeSessionLedgerIo,
): SessionRecord | null {
  const file = sessionPath(root, sessionId);
  if (!io.exists(file)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(io.readFile(file));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new SessionLedgerError("SESSION_CORRUPT", `cannot parse ${file}: ${reason}`);
  }
  if (!isRecord(parsed)) {
    throw new SessionLedgerError("SESSION_CORRUPT", `${file} is not a session object`);
  }
  if (parsed.version !== SESSION_VERSION) {
    throw new SessionLedgerError(
      "SESSION_VERSION",
      `${file} has version ${String(parsed.version)}; expected ${SESSION_VERSION}`,
    );
  }
  if (!isSessionRecord(parsed)) {
    throw new SessionLedgerError("SESSION_CORRUPT", `${file} has an invalid session shape`);
  }
  return parsed;
}

/** Atomically replace one record; a reader sees the old or the new document. */
export function writeSession(
  root: string,
  record: SessionRecord,
  io: SessionLedgerIo = nodeSessionLedgerIo,
): void {
  const file = sessionPath(root, record.sessionId);
  const temporary = `${file}.tmp-${process.pid}`;
  try {
    io.mkdir(path.dirname(file));
    io.writeFile(temporary, JSON.stringify(record, null, 2) + "\n");
    io.rename(temporary, file);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new SessionLedgerError("SESSION_WRITE_FAILED", `cannot write ${file}: ${reason}`);
  }
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface OpenSessionInput {
  readonly root: string;
  readonly sessionId: string;
  readonly workspaceName: string;
  readonly batchKey: string;
  readonly plan: StagePlan;
  readonly packageScope: SessionBatchScope;
  readonly allowWorkspaceScope: boolean;
  readonly at: string;
  readonly io?: SessionLedgerIo;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface OpenedSession {
  readonly record: SessionRecord;
  readonly resumed: boolean;
}

/**
 * Create or resume one session.
 *
 * A completed record is never reopened and a different batchKey is never mixed:
 * both exit before any stage command runs.
 */
export function openSession(input: OpenSessionInput): OpenedSession {
  const sessionId = canonicalizeSessionId(input.sessionId);
  const io = input.io ?? nodeSessionLedgerIo;
  const existing = readSession(input.root, sessionId, io);
  if (existing === null) {
    const record = createSessionRecord({
      sessionId,
      workspaceRoot: input.root,
      workspaceName: input.workspaceName,
      batchKey: input.batchKey,
      plan: input.plan.selections,
      packageScope: input.packageScope,
      allowWorkspaceScope: input.allowWorkspaceScope,
      at: input.at,
    });
    writeSession(input.root, record, io);
    return { record, resumed: false };
  }
  if (existing.status === "complete") {
    throw new SessionLedgerError(
      "SESSION_COMPLETE",
      `session ${sessionId} is complete; use a new -S value`,
    );
  }
  if (existing.batchKey !== input.batchKey) {
    throw new SessionLedgerError(
      "SESSION_MISMATCH",
      `session ${sessionId} belongs to a different plan/scope; use a new -S value`,
    );
  }
  return { record: existing, resumed: true };
}

/** The cursor map the stage engine consumes. */
export function toRelativeProgress(
  record: SessionRecord,
): ReadonlyMap<StageName, RelativeStageProgress> {
  const progress = new Map<StageName, RelativeStageProgress>();
  for (const [stage, cursor] of Object.entries(record.relative)) {
    progress.set(stage as StageName, {
      targets: cursor.targets,
      attempt: cursor.attempt,
      targetIndex: cursor.targetIndex,
    });
  }
  return progress;
}

/**
 * Apply one action's cursor and append its completed-round events atomically.
 *
 * Existing sent/pushed events are never reset by a repeated commit.
 */
export function applyActionCommit(
  record: SessionRecord,
  input: ActionCommitInput,
): SessionRecord {
  const relative: Record<string, RelativeCursor> = { ...record.relative };
  for (const [stage, progress] of input.relativeProgress) {
    const count = record.plan.find((selection) => selection.name === stage)?.count ?? 1;
    relative[stage] = {
      count,
      targets: [...progress.targets],
      attempt: progress.attempt,
      targetIndex: progress.targetIndex,
    };
  }

  const events: Record<string, SessionEvent> = { ...record.events };
  for (const round of input.completedRounds) {
    if (stageHookEnabled(input.notifyStages, round.stage)) {
      const key = `slack:${round.stage}:${round.round}`;
      if (events[key] === undefined) {
        events[key] = {
          status: "pending",
          at: input.at,
          kind: "slack",
          stage: round.stage,
          round: round.round,
          targets: round.targets.length,
          ran: round.ran,
          skipped: round.skipped,
        };
      }
    }
    if (stageHookEnabled(input.pushStages, round.stage)) {
      for (const repoRoot of input.repoRootsByRound.get(`${round.stage}:${round.round}`) ?? []) {
        const key = `push:${repoRoot}:${round.stage}:${round.round}`;
        if (events[key] === undefined) {
          events[key] = {
            status: "pending",
            at: input.at,
            kind: "push",
            stage: round.stage,
            round: round.round,
            repoRoot,
          };
        }
      }
    }
  }

  return {
    ...record,
    phase: input.pipeline?.phase ?? input.phase,
    ...(input.pipeline === undefined ? {} : { pipeline: input.pipeline }),
    relative,
    events,
    lastAction: input.lastAction,
    updatedAt: input.at,
  };
}

/** Mark the plan complete; completed ids cannot be reused. */
export function markSessionComplete(record: SessionRecord, at: string): SessionRecord {
  return { ...record, status: "complete", updatedAt: at };
}

/** Record why the process stopped and close the record as exited. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
export function markSessionExit(
  record: SessionRecord,
  reason: string,
  at: string,
  detail?: StopDetail,
): SessionRecord {
  return {
    ...record,
    status: "exited",
    lastExitReason: reason,
    ...(detail === undefined ? {} : { lastExitDetail: detail }),
    updatedAt: at,
  };
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function isRelativeMap(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return Object.values(value).every((cursor) =>
    isRecord(cursor)
    && typeof cursor.count === "number"
    && Array.isArray(cursor.targets)
    && typeof cursor.attempt === "number"
    && typeof cursor.targetIndex === "number",
  );
}

function isEventMap(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return Object.values(value).every((event) =>
    isRecord(event)
    && (event.kind === "slack" || event.kind === "push")
    && typeof event.stage === "string"
    && typeof event.round === "number"
    && typeof event.status === "string",
  );
}

// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
function isStopDetail(value: unknown): boolean {
  return isRecord(value)
    && typeof value.code === "string"
    && typeof value.reason === "string"
    && (value.stage === null || typeof value.stage === "string")
    && (value.packageName === null || typeof value.packageName === "string")
    && (value.ticketKey === null || typeof value.ticketKey === "string")
    && (value.command === null || typeof value.command === "string")
    && (value.round === null || typeof value.round === "number");
}

// [::TICKET::] PX-478, PX-509, PX-515, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-478|PX-509|PX-515|PX-527)' --for-spec --no-implementation-order`.
function isSessionRecord(value: unknown): value is SessionRecord {
  if (!isRecord(value)) return false;
  return (
    value.version === SESSION_VERSION
    && typeof value.sessionId === "string"
    && typeof value.workspaceRoot === "string"
    && typeof value.workspaceName === "string"
    && typeof value.batchKey === "string"
    && (value.status === "in_progress" || value.status === "complete" || value.status === "exited")
    && Array.isArray(value.plan)
    && isRecord(value.packageScope)
    && typeof value.allowWorkspaceScope === "boolean"
    && typeof value.phase === "string"
    && (value.pipeline === undefined || isPersistedPipelineState(value.pipeline))
    && isRelativeMap(value.relative)
    && isEventMap(value.events)
    && (value.lastAction === null || isRecord(value.lastAction))
    && (value.lastExitReason === null || typeof value.lastExitReason === "string")
    && (value.lastExitDetail === undefined || isStopDetail(value.lastExitDetail))
    && (value.repair === undefined || isPersistedRepairState(value.repair))
    && (value.scopeEvents === undefined
      || (Array.isArray(value.scopeEvents) && value.scopeEvents.every(isScopeEvent)))
    && typeof value.createdAt === "string"
    && typeof value.updatedAt === "string"
  );
}

// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
function isPersistedRepairState(value: unknown): value is PersistedRepairState {
  if (!isRecord(value)) return false;
  return (
    typeof value.attempts === "number"
    && Number.isInteger(value.attempts)
    && value.attempts >= 0
    && (value.fingerprint === null || typeof value.fingerprint === "string")
    && (value.lastDirective === null || typeof value.lastDirective === "string")
  );
}

/** One scope decision in the additive scopeEvents field. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function isScopeEvent(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    typeof value.at === "string"
    && typeof value.packageId === "string"
    && typeof value.command === "string"
    && (value.tool === null || typeof value.tool === "string")
    && (value.path === null || typeof value.path === "string")
    && (value.verdict === "allow" || value.verdict === "reject" || value.verdict === "grant")
    && typeof value.reason === "string"
    && (value.grantKind === undefined
      || value.grantKind === "automatic"
      || value.grantKind === "provisional"
      || value.grantKind === "retroactive")
  );
}
