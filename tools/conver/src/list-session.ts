// list-session.ts — durable cursor and per-entry outcomes for one -l/--list session.
//
// A list spans multiple workspaces, so its record is anchored under the invocation
// root instead of one entry's workspace. The list digest binds resume identity.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { writeFileAtomically } from "./atomic-write.js";
import { canonicalizeSessionId, SessionLedgerError } from "./session-ledger.js";
import type { ListEntryPlan, ListPlan } from "./list-plan.js";

export const LIST_SESSION_VERSION = 1 as const;
export const LIST_SESSION_DIR = path.join(".conver", "list-sessions");

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export type ListSessionErrorCode =
  | "LIST_SESSION_CORRUPT"
  | "LIST_SESSION_VERSION"
  | "LIST_SESSION_MISMATCH"
  | "LIST_SESSION_COMPLETE"
  | "LIST_SESSION_WRITE_FAILED";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export class ListSessionError extends Error {
  constructor(
    readonly code: ListSessionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ListSessionError";
  }
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export type ListEntryStatus = "pending" | "completed" | "failed" | "stopped";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListSessionEntryState {
  readonly status: ListEntryStatus;
  readonly startedAt?: string;
  readonly finishedAt?: string;
  readonly outcome?: string;
  readonly code?: string;
  readonly reason?: string;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListSessionRecord {
  readonly version: typeof LIST_SESSION_VERSION;
  readonly sessionId: string;
  readonly listDigest: string;
  readonly sourcePath: string;
  readonly status: "in_progress" | "complete" | "exited";
  readonly entries: Readonly<Record<string, ListSessionEntryState>>;
  readonly createdAt: string;
  readonly updatedAt: string;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListSessionIo {
  exists(file: string): boolean;
  readFile(file: string): string;
  mkdir(directory: string): void;
  write(file: string, content: string): void;
}

const NODE_LIST_SESSION_IO: ListSessionIo = {
  exists: (file) => existsSync(file),
  readFile: (file) => readFileSync(file, "utf8"),
  mkdir: (directory) => mkdirSync(directory, { recursive: true, mode: 0o700 }),
  write: (file, content) => writeFileAtomically(file, content),
};

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function mergeIo(io?: Partial<ListSessionIo>): ListSessionIo {
  return { ...NODE_LIST_SESSION_IO, ...(io ?? {}) };
}

export function entryStateKey(index: number): string {
  return `#${index}`;
}

/** Absolute path of one durable list session record. */
export function listSessionPath(root: string, sessionId: string): string {
  return path.join(path.resolve(root), LIST_SESSION_DIR, `${canonicalizeSessionId(sessionId)}.json`);
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function parseRecord(content: string, file: string): ListSessionRecord {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ListSessionError("LIST_SESSION_CORRUPT", `cannot parse ${file}: ${message}`);
  }
  if (!isRecord(parsed)) throw new ListSessionError("LIST_SESSION_CORRUPT", `${file} is not an object`);
  if (parsed.version !== LIST_SESSION_VERSION) {
    throw new ListSessionError("LIST_SESSION_VERSION", `${file} has version ${String(parsed.version)}`);
  }
  if (
    typeof parsed.sessionId !== "string"
    || typeof parsed.listDigest !== "string"
    || typeof parsed.sourcePath !== "string"
    || typeof parsed.status !== "string"
    || !isRecord(parsed.entries)
    || typeof parsed.createdAt !== "string"
    || typeof parsed.updatedAt !== "string"
  ) {
    throw new ListSessionError("LIST_SESSION_CORRUPT", `${file} has an invalid shape`);
  }
  return parsed as unknown as ListSessionRecord;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface OpenListSessionInput {
  readonly root: string;
  readonly sessionId: string;
  readonly plan: ListPlan;
  readonly at: string;
  readonly io?: Partial<ListSessionIo>;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface OpenedListSession {
  readonly record: ListSessionRecord;
  readonly resumed: boolean;
}

export function openListSession(input: OpenListSessionInput): OpenedListSession {
  const io = mergeIo(input.io);
  const sessionId = canonicalizeSessionId(input.sessionId);
  const file = listSessionPath(input.root, sessionId);
  if (io.exists(file)) {
    const existing = parseRecord(io.readFile(file), file);
    if (existing.status === "complete") {
      throw new ListSessionError("LIST_SESSION_COMPLETE", `list session ${sessionId} is complete; use a new -S value`);
    }
    if (existing.listDigest !== input.plan.digest) {
      throw new ListSessionError(
        "LIST_SESSION_MISMATCH",
        `list session ${sessionId} belongs to a different list digest; use a new -S value`,
      );
    }
    return { record: existing, resumed: true };
  }
  const record: ListSessionRecord = {
    version: LIST_SESSION_VERSION,
    sessionId,
    listDigest: input.plan.digest,
    sourcePath: input.plan.sourcePath,
    status: "in_progress",
    entries: {},
    createdAt: input.at,
    updatedAt: input.at,
  };
  writeListSession(input.root, record, io);
  return { record, resumed: false };
}

export function writeListSession(
  root: string,
  record: ListSessionRecord,
  ioInput?: Partial<ListSessionIo>,
): void {
  const io = mergeIo(ioInput);
  const file = listSessionPath(root, record.sessionId);
  try {
    io.mkdir(path.dirname(file));
    io.write(file, JSON.stringify(record, null, 2) + "\n");
  } catch (error) {
    if (error instanceof SessionLedgerError) throw error;
    const reason = error instanceof Error ? error.message : String(error);
    throw new ListSessionError("LIST_SESSION_WRITE_FAILED", `cannot write ${file}: ${reason}`);
  }
}

export function recordListEntryOutcome(
  record: ListSessionRecord,
  index: number,
  state: Omit<ListSessionEntryState, "status"> & { readonly status?: ListEntryStatus },
  at?: string,
): ListSessionRecord {
  const status: ListEntryStatus = state.status
    ?? (state.outcome === "completed"
      ? "completed"
      : state.outcome === "failed"
        ? "failed"
        : state.outcome === "stopped"
          ? "stopped"
          : "pending");
  const normalized: ListSessionEntryState = { ...state, status };
  const updatedAt = at ?? normalized.finishedAt ?? new Date().toISOString();
  return {
    ...record,
    entries: { ...record.entries, [entryStateKey(index)]: normalized },
    updatedAt,
  };
}

export function markListSessionStatus(
  record: ListSessionRecord,
  status: ListSessionRecord["status"],
  at: string,
): ListSessionRecord {
  return { ...record, status, updatedAt: at };
}

/** Entries that still need execution, in original plan order. */
export function listPendingEntries(
  record: ListSessionRecord,
  plan: Pick<ListPlan, "entries">,
): readonly ListEntryPlan[] {
  return plan.entries.filter((entry) => record.entries[entryStateKey(entry.index)]?.status !== "completed");
}
