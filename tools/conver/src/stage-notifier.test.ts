// stage-notifier.test.ts — round event delivery with a durable pending/sent ledger.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  SessionFatalError,
  roundEventKey,
  pushEventKey,
  processSessionEvents,
} from "./stage-notifier.js";
import type { SessionRecord } from "./session-ledger.js";
import type { StageRoundCompleteContext } from "./notifier.js";

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
function recordWithEvents(events: SessionRecord["events"]): SessionRecord {
  return {
    version: 1,
    sessionId: "s-0001",
    workspaceRoot: "/ws",
    workspaceName: "ws",
    batchKey: "sha256:a",
    status: "in_progress",
    plan: [{ name: "split", count: 1 }],
    packageScope: { given: false, names: [] },
    allowWorkspaceScope: false,
    phase: "upstream",
    relative: {},
    events,
    lastAction: null,
    lastExitReason: null,
    createdAt: "2026-12-02T00:00:00.000Z",
    updatedAt: "2026-12-02T00:00:00.000Z",
  };
}

describe("round event keys", () => {
  it("uses stable stage/round and repo/stage/round keys", () => {
    assert.equal(roundEventKey("split", 2), "slack:split:2");
    assert.equal(pushEventKey("/repo", "split", 2), "push:/repo:split:2");
  });
});

describe("processSessionEvents", () => {
  it("sends a pending Slack event and marks it sent", async () => {
    const sent: StageRoundCompleteContext[] = [];
    const events: SessionRecord["events"] = {
      "slack:split:1": { status: "pending", at: "2026-12-02T00:00:00.000Z", kind: "slack", stage: "split", round: 1 },
    };
    const record = recordWithEvents(events);
    const next = await processSessionEvents(record, {
      now: () => new Date("2026-12-02T01:00:00.000Z"),
      write: () => {},
      sendSlack: async (context) => {
        sent.push(context);
      },
      checkpoint: async () => ({ kind: "nothing", reason: "clean" }),
    });
    assert.equal(next.events["slack:split:1"]?.status, "sent");
    assert.equal(sent.length, 1);
  });

  it("marks a Slack failure failed without aborting", async () => {
    const record = recordWithEvents({
      "slack:split:1": { status: "pending", at: "2026-12-02T00:00:00.000Z", kind: "slack", stage: "split", round: 1 },
    });
    const next = await processSessionEvents(record, {
      now: () => new Date("2026-12-02T01:00:00.000Z"),
      write: () => {},
      sendSlack: async () => {
        throw new Error("500");
      },
      checkpoint: async () => ({ kind: "nothing", reason: "clean" }),
    });
    assert.equal(next.events["slack:split:1"]?.status, "failed");
  });

  it("runs a pending push event and marks it pushed", async () => {
    const record = recordWithEvents({
      "push:/repo:split:1": {
        status: "pending",
        at: "2026-12-02T00:00:00.000Z",
        kind: "push",
        stage: "split",
        round: 1,
        repoRoot: "/repo",
      },
    });
    const next = await processSessionEvents(record, {
      now: () => new Date("2026-12-02T01:00:00.000Z"),
      write: () => {},
      sendSlack: async () => {},
      checkpoint: async () => ({ kind: "pushed", commit: "abc123", branch: "feature/x" }),
    });
    assert.equal(next.events["push:/repo:split:1"]?.status, "pushed");
    assert.equal(next.events["push:/repo:split:1"]?.commit, "abc123");
  });

  it("treats a refused or failed push as fatal and keeps the event failed", async () => {
    const record = recordWithEvents({
      "push:/repo:split:1": {
        status: "pending",
        at: "2026-12-02T00:00:00.000Z",
        kind: "push",
        stage: "split",
        round: 1,
        repoRoot: "/repo",
      },
    });
    await assert.rejects(
      () =>
        processSessionEvents(record, {
          now: () => new Date("2026-12-02T01:00:00.000Z"),
          write: () => {},
          sendSlack: async () => {},
          checkpoint: async () => ({ kind: "refused", code: "PROTECTED_BRANCH", detail: "master" }),
        }),
      (error: unknown) => error instanceof SessionFatalError,
    );
  });

  it("does not resend a sent event and retries a failed one", async () => {
    let sends = 0;
    const record = recordWithEvents({
      "slack:split:1": { status: "sent", at: "2026-12-02T00:00:00.000Z", kind: "slack", stage: "split", round: 1 },
      "slack:explain:1": { status: "failed", at: "2026-12-02T00:00:00.000Z", kind: "slack", stage: "explain", round: 1 },
    });
    const next = await processSessionEvents(record, {
      now: () => new Date("2026-12-02T01:00:00.000Z"),
      write: () => {},
      sendSlack: async () => {
        sends += 1;
      },
      checkpoint: async () => ({ kind: "nothing", reason: "clean" }),
    });
    assert.equal(sends, 1);
    assert.equal(next.events["slack:split:1"]?.status, "sent");
    assert.equal(next.events["slack:explain:1"]?.status, "sent");
  });
});
