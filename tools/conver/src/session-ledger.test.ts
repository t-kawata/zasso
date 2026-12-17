// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
// session-ledger.test.ts — the durable session record and its resume state machine.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  SESSION_VERSION,
  applyActionCommit,
  canonicalizeSessionId,
  computeBatchKey,
  createSessionRecord,
  markSessionComplete,
  markSessionExit,
  openSession,
  readSession,
  sessionPath,
  toRelativeProgress,
  writeSession,
} from "./session-ledger.js";
import type {
  SessionEvent,
  SessionLedgerIo,
  SessionRecord,
} from "./session-ledger.js";
import { createInitialPipelineState, serializePipelineState } from "./pipeline-action.js";
import { parseStagePlan } from "./stage-plan.js";
import type { StageSelection } from "./stage-plan.js";
import type { StopDetail } from "./notifier.js";

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
interface MemoryIo extends SessionLedgerIo {
  readonly files: Map<string, string>;
  readonly renames: Array<{ from: string; to: string }>;
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function memoryIo(files: Record<string, string> = {}): MemoryIo {
  const store = new Map<string, string>(Object.entries(files));
  const renames: Array<{ from: string; to: string }> = [];
  return {
    files: store,
    renames,
    readFile: (file) => {
      const value = store.get(file);
      if (value === undefined) {
        const error = new Error(`ENOENT: ${file}`) as NodeJS.ErrnoException;
        error.code = "ENOENT";
        throw error;
      }
      return value;
    },
    writeFile: (file, content) => {
      store.set(file, content);
    },
    rename: (from, to) => {
      const value = store.get(from);
      if (value === undefined) {
        const error = new Error(`ENOENT: ${from}`) as NodeJS.ErrnoException;
        error.code = "ENOENT";
        throw error;
      }
      store.delete(from);
      store.set(to, value);
      renames.push({ from, to });
    },
    exists: (file) => store.has(file),
    mkdir: () => {},
  };
}

const ROOT = "/ws";
const PLAN = parseStagePlan("explain+1,grill+1");

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function selection(name: "explain" | "grill"): StageSelection {
  return { name, count: 1, mode: "relative" };
}

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
function baseRecord(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return createSessionRecord({
    sessionId: "s-0001",
    workspaceRoot: ROOT,
    workspaceName: "ws",
    batchKey: "sha256:a",
    plan: [selection("explain"), selection("grill")],
    packageScope: { given: false, names: [] },
    allowWorkspaceScope: false,
    at: "2026-12-02T00:00:00.000Z",
    ...overrides,
  });
}

describe("canonicalizeSessionId", () => {
  it("accepts half-width alphanumeric ids with - and _ and lowercases them", () => {
    assert.equal(canonicalizeSessionId("0001"), "0001");
    assert.equal(canonicalizeSessionId("S-0001"), "s-0001");
    assert.equal(canonicalizeSessionId("nightly_2026-12-02"), "nightly_2026-12-02");
  });

  it("rejects empty, traversal, separators, leading separators and long ids", () => {
    for (const bad of ["", " ", "../x", "a/b", "-x", "_x", "a".repeat(65), "a b"]) {
      assert.throws(
        () => canonicalizeSessionId(bad),
        (error: unknown) => (error as { code?: string }).code === "INVALID_SESSION_ID",
        bad,
      );
    }
  });
});

describe("computeBatchKey", () => {
  const input = {
    plan: PLAN,
    packageScope: { given: true, raw: ["pkg-a"], names: ["pkg-a"] },
    allowWorkspaceScope: false,
    workspaceRoot: ROOT,
  };

  it("is stable for the same plan, scope, flag and root", () => {
    assert.equal(computeBatchKey(input), computeBatchKey({ ...input }));
  });

  it("changes with the count, mode, order, scope, flag or root", () => {
    const base = computeBatchKey(input);
    assert.notEqual(base, computeBatchKey({ ...input, plan: parseStagePlan("explain+2,grill+1") }));
    assert.notEqual(
      base,
      computeBatchKey({ ...input, plan: { selections: [...PLAN.selections].reverse() } }),
    );
    assert.notEqual(base, computeBatchKey({ ...input, allowWorkspaceScope: true }));
    assert.notEqual(base, computeBatchKey({ ...input, workspaceRoot: "/other" }));
    assert.notEqual(
      base,
      computeBatchKey({ ...input, packageScope: { given: true, raw: ["pkg-b"], names: ["pkg-b"] } }),
    );
  });
});

describe("readSession/writeSession", () => {
  it("writes atomically through temp+rename and reads the new version back", () => {
    const io = memoryIo();
    const record = baseRecord();
    writeSession(ROOT, record, io);
    assert.equal(io.renames.length, 1);
    assert.deepEqual(io.renames[0], {
      from: `${sessionPath(ROOT, "s-0001")}.tmp-${process.pid}`,
      to: sessionPath(ROOT, "s-0001"),
    });
    const loaded = readSession(ROOT, "s-0001", io);
    assert.equal(loaded?.version, SESSION_VERSION);
    assert.equal(loaded?.sessionId, "s-0001");
    assert.equal(loaded?.status, "in_progress");
  });

  it("returns null for an absent file and rejects corrupt or version-mismatched records", () => {
    const io = memoryIo();
    assert.equal(readSession(ROOT, "s-0001", io), null);

    io.files.set(sessionPath(ROOT, "s-0001"), "{not-json");
    assert.throws(
      () => readSession(ROOT, "s-0001", io),
      (error: unknown) => (error as { code?: string }).code === "SESSION_CORRUPT",
    );

    io.files.set(sessionPath(ROOT, "s-0001"), JSON.stringify({ ...baseRecord(), version: 99 }));
    assert.throws(
      () => readSession(ROOT, "s-0001", io),
      (error: unknown) => (error as { code?: string }).code === "SESSION_VERSION",
    );

    io.files.set(
      sessionPath(ROOT, "s-0001"),
      JSON.stringify({ ...baseRecord(), events: { bad: { kind: "bogus" } } }),
    );
    assert.throws(
      () => readSession(ROOT, "s-0001", io),
      (error: unknown) => (error as { code?: string }).code === "SESSION_CORRUPT",
    );
  });
});

describe("openSession", () => {
  it("creates an in-progress record on first open and resumes with the same batchKey", () => {
    const io = memoryIo();
    const options = {
      root: ROOT,
      sessionId: "S-0001",
      workspaceName: "ws",
      batchKey: "sha256:a",
      plan: PLAN,
      packageScope: { given: false, names: [] },
      allowWorkspaceScope: false,
      at: "2026-12-02T00:00:00.000Z",
      io,
    };
    const first = openSession(options);
    assert.equal(first.resumed, false);
    assert.equal(first.record.sessionId, "s-0001");

    const resumed = openSession({ ...options, at: "2026-12-02T01:00:00.000Z" });
    assert.equal(resumed.resumed, true);
    assert.equal(resumed.record.createdAt, "2026-12-02T00:00:00.000Z");
  });

  it("rejects a completed record and a different batchKey without executing a stage", () => {
    const io = memoryIo();
    const options = {
      root: ROOT,
      sessionId: "s-0001",
      workspaceName: "ws",
      batchKey: "sha256:a",
      plan: PLAN,
      packageScope: { given: false, names: [] },
      allowWorkspaceScope: false,
      at: "2026-12-02T00:00:00.000Z",
      io,
    };
    openSession(options);
    const complete = markSessionComplete(baseRecord(), "2026-12-02T02:00:00.000Z");
    writeSession(ROOT, complete, io);
    assert.throws(
      () => openSession(options),
      (error: unknown) => (error as { code?: string }).code === "SESSION_COMPLETE",
    );
    writeSession(ROOT, baseRecord(), io);
    assert.throws(
      () => openSession({ ...options, batchKey: "sha256:b" }),
      (error: unknown) => (error as { code?: string }).code === "SESSION_MISMATCH",
    );
  });
});

describe("applyActionCommit", () => {
  it("persists frozen targets, attempt and targetIndex and appends pending events", () => {
    const record = baseRecord();
    const next = applyActionCommit(record, {
      at: "2026-12-02T03:00:00.000Z",
      phase: "upstream",
      relativeProgress: new Map([
        ["explain", { targets: ["pkg-a", "pkg-b"], attempt: 2, targetIndex: 1 }],
      ]),
      completedRounds: [
        {
          stage: "explain",
          round: 1,
          totalRounds: 1,
          targets: ["pkg-a", "pkg-b"],
          ran: 2,
          skipped: 0,
        },
      ],
      lastAction: { stage: "explain", packageId: "pkg-a", round: 1 },
      repoRootsByRound: new Map([["explain:1", [ROOT]]]),
      notifyStages: "all",
      pushStages: "all",
    });

    assert.deepEqual(next.relative.explain, {
      count: 1,
      targets: ["pkg-a", "pkg-b"],
      attempt: 2,
      targetIndex: 1,
    });
    assert.equal(next.events["slack:explain:1"]?.status, "pending");
    assert.equal(next.events[`push:${ROOT}:explain:1`]?.status, "pending");
    assert.deepEqual(next.lastAction, { stage: "explain", packageId: "pkg-a", round: 1 });

    const restored = toRelativeProgress(next);
    assert.deepEqual(restored.get("explain"), {
      targets: ["pkg-a", "pkg-b"],
      attempt: 2,
      targetIndex: 1,
    });
  });

  it("does not reset a sent or pushed event on a repeated commit", () => {
    const record = baseRecord();
    const sent: SessionRecord = {
      ...record,
      events: {
        "slack:explain:1": { status: "sent", at: "2026-12-02T02:00:00.000Z", kind: "slack", stage: "explain", round: 1 },
      },
    };
    const next = applyActionCommit(sent, {
      at: "2026-12-02T03:00:00.000Z",
      phase: "upstream",
      relativeProgress: new Map(),
      completedRounds: [
        { stage: "explain", round: 1, totalRounds: 1, targets: ["pkg-a"], ran: 1, skipped: 0 },
      ],
      lastAction: null,
      repoRootsByRound: new Map(),
      notifyStages: "all",
      pushStages: "off",
    });
    assert.equal(next.events["slack:explain:1"]?.status, "sent");
  });
});

describe("markSessionComplete/markSessionExit", () => {
  it("keeps the cursor and records completion or the exit reason", () => {
    const record = baseRecord();
    const complete = markSessionComplete(record, "2026-12-02T04:00:00.000Z");
    assert.equal(complete.status, "complete");
    assert.equal(complete.updatedAt, "2026-12-02T04:00:00.000Z");
    const exited = markSessionExit(record, "SIGINT", "2026-12-02T05:00:00.000Z");
    assert.equal(exited.status, "exited");
    assert.equal(exited.lastExitReason, "SIGINT");
  });
});

describe("event payload", () => {
  it("keeps the event kind and stage/round on the record", () => {
    const event: SessionEvent = {
      status: "pending",
      at: "2026-12-02T00:00:00.000Z",
      kind: "push",
      stage: "split",
      round: 2,
      repoRoot: ROOT,
    };
    assert.equal(event.kind, "push");
    assert.equal(event.round, 2);
  });
});

describe("markSessionExit", () => {
  it("C003: closes the record as exited and persists the stop detail", () => {
    const detail: StopDetail = {
      code: "SPLIT_REFUSED",
      stage: "split",
      packageId: "pkg-b",
      packageName: "b",
      ticketKey: "P0-2",
      command: "/split-to-tickets",
      round: 1,
      reason: "UNEXPECTED_ARGUMENT",
      remedy: "remove the same-line argument",
    };
    const exited = markSessionExit(
      baseRecord(),
      "stopped",
      "2026-12-03T00:00:00.000Z",
      detail,
    );
    assert.equal(exited.status, "exited");
    assert.equal(exited.lastExitReason, "stopped");
    assert.deepEqual(exited.lastExitDetail, detail);
  });

  it("keeps a legacy record readable without an exit detail", () => {
    const exited = markSessionExit(baseRecord(), "terminated", "2026-12-03T00:00:00.000Z");
    assert.equal(exited.status, "exited");
    assert.equal(exited.lastExitDetail, undefined);
  });
});

// PX-493 C006: watcherBackoff persists on the record and resumes; absent means zero state.
// @verifies C006
// [::TICKET::] PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-493 --for-spec --no-implementation-order`.
describe("watcherBackoff persistence (PX-493)", () => {
  it("C006: watcherBackoff round-trips through writeSession/readSession with version 1", () => {
    const io = memoryIo();
    const withBackoff = baseRecord({
      watcherBackoff: { consecutiveFailures: 3, nextTickNotBefore: "2026-12-11T00:00:00.000Z", degradedNotified: true },
    });
    writeSession(ROOT, withBackoff, io);
    const loaded = readSession(ROOT, "s-0001", io);
    assert.equal(loaded?.version, SESSION_VERSION);
    assert.deepEqual(loaded?.watcherBackoff, {
      consecutiveFailures: 3,
      nextTickNotBefore: "2026-12-11T00:00:00.000Z",
      degradedNotified: true,
    });
  });

  it("C006: a record without watcherBackoff stays readable (zero state at resume)", () => {
    const io = memoryIo();
    writeSession(ROOT, baseRecord(), io);
    const loaded = readSession(ROOT, "s-0001", io);
    assert.equal(loaded?.watcherBackoff, undefined);
  });
});

/** @verifies C001 — scope events are additive and survive a round trip. */
describe("scopeEvents", () => {
  it("round-trips scope events without a version bump", () => {
    const io = memoryIo();
    const event = {
      at: "2026-12-13T00:00:00.000Z",
      packageId: "pkg-0001",
      command: "/resolve-ticket",
      tool: "Write",
      path: ".conver/workspace.lock",
      verdict: "reject" as const,
      reason: "PROTECTED_STATE",
    };
    const record: SessionRecord = { ...baseRecord(), scopeEvents: [event] };
    writeSession(ROOT, record, io);
    const restored = readSession(ROOT, "s-0001", io);
    assert.deepEqual(restored?.scopeEvents, [event]);
    assert.equal(SESSION_VERSION, 1);
  });
});


describe("PX-515 persisted pipeline state", () => {
  it("C001: persists optional pipeline state through applyActionCommit and reads it back", () => {
    const pipeline = serializePipelineState({
      ...createInitialPipelineState(planWithShipping(), 10),
      phase: "evolve",
      evolveIndex: 1,
      baseline: new Map([["pkg-a", "sha256:a"]]),
      shipSeals: new Map([["pkg-a", { ticketSetDigest: "sha256:a", shipRound: 1 }]]),
    });
    const record = baseRecord();
    const next = applyActionCommit(record, {
      at: "2026-12-02T03:00:00.000Z",
      phase: "upstream",
      pipeline,
      relativeProgress: new Map(),
      completedRounds: [],
      lastAction: null,
      repoRootsByRound: new Map(),
      notifyStages: "off",
      pushStages: "off",
    });
    assert.equal(next.phase, "evolve");
    assert.deepEqual(next.pipeline, pipeline);
    const io = memoryIo();
    writeSession(ROOT, next, io);
    const restored = readSession(ROOT, "s-0001", io);
    assert.equal(restored?.pipeline?.phase, "evolve");
    assert.equal(restored?.pipeline?.shipSeals["pkg-a"]?.shipRound, 1);
  });

  it("C006: a version 1 record without pipeline still loads", () => {
    const record = baseRecord();
    const io = memoryIo({ [sessionPath(ROOT, "s-0001")]: JSON.stringify(record) });
    const loaded = readSession(ROOT, "s-0001", io);
    assert.equal(loaded?.pipeline, undefined);
    assert.equal(loaded?.version, SESSION_VERSION);
  });

  it("C001: malformed pipeline state raises SESSION_CORRUPT", () => {
    const record = { ...baseRecord(), pipeline: { phase: "ship", shipIndex: -1 } };
    const io = memoryIo({ [sessionPath(ROOT, "s-0001")]: JSON.stringify(record) });
    assert.throws(
      () => readSession(ROOT, "s-0001", io),
      (error: unknown) => (error as { code?: string }).code === "SESSION_CORRUPT",
    );
  });

  // @verifies C006
  it("C006 keeps legacy records without repair fields valid and accepts additive repair state", () => {
    const io = memoryIo();
    const legacy = baseRecord({ repair: undefined });
    writeSession(ROOT, legacy, io);
    const legacyLoaded = readSession(ROOT, legacy.sessionId, io);
    assert.equal(legacyLoaded?.repair, undefined);
    const withRepair = baseRecord({
      repair: { attempts: 1, fingerprint: "sha256:aaa", lastDirective: "Problem: x" },
    });
    writeSession(ROOT, withRepair, io);
    const repairLoaded = readSession(ROOT, withRepair.sessionId, io);
    assert.deepEqual(repairLoaded?.repair, {
      attempts: 1,
      fingerprint: "sha256:aaa",
      lastDirective: "Problem: x",
    });
    const malformed = { ...baseRecord(), repair: { attempts: -1, fingerprint: 1, lastDirective: null } };
    const malformedIo = memoryIo({ [sessionPath(ROOT, "s-0002")]: JSON.stringify(malformed) });
    assert.throws(
      () => readSession(ROOT, "s-0002", malformedIo),
      (error: unknown) => (error as { code?: string }).code === "SESSION_CORRUPT",
    );
  });
});

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
function planWithShipping(): ReturnType<typeof parseStagePlan> {
  return parseStagePlan("crystalize,drill");
}
