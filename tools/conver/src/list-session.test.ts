// @verifies C007
// list-session.test.ts — PX-531 durable list session cursor and resume validation.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  ListSessionError,
  listSessionPath,
  openListSession,
  recordListEntryOutcome,
  listPendingEntries,
  writeListSession,
} from "./list-session.js";
import type { ListPlan } from "./list-plan.js";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function plan(digest = "sha256:list"): ListPlan {
  return {
    schemaVersion: 1,
    sourcePath: "/tmp/list.json",
    digest,
    entries: [
      { index: 0, id: "a", cwd: "/ws/a", prompt: "/x", messages: [], effectivePrompt: "/x", commandName: "/x" },
      { index: 1, id: "b", cwd: "/ws/b", prompt: "/y", messages: [], effectivePrompt: "/y", commandName: "/y" },
    ],
  };
}

describe("list session PX-531", () => {
  it("C007: opens, persists outcomes atomically, skips completed entries and rejects mismatched digests", () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "px531-list-session-"));
    try {
      const opened = openListSession({ root, sessionId: "S-0001", plan: plan(), at: "2026-01-01T00:00:00Z" });
      assert.equal(opened.resumed, false);
      assert.equal(listPendingEntries(opened.record, plan()).length, 2);
      const done = recordListEntryOutcome(opened.record, 0, {
        outcome: "completed",
        startedAt: "2026-01-01T00:00:00Z",
        finishedAt: "2026-01-01T00:00:05Z",
      });
      assert.equal(listPendingEntries(done, plan()).length, 1);
      writeListSession(root, done);
      const resumed = openListSession({ root, sessionId: "S-0001", plan: plan(), at: "2026-01-01T00:01:00Z" });
      assert.equal(resumed.resumed, true);
      assert.equal(listPendingEntries(resumed.record, plan()).length, 1);
      assert.throws(
        () => openListSession({ root, sessionId: "S-0001", plan: plan("sha256:other"), at: "2026-01-01T00:02:00Z" }),
        (error: unknown) => error instanceof ListSessionError && error.code === "LIST_SESSION_MISMATCH",
      );
      assert.equal(listSessionPath(root, "s-0001").endsWith(path.join(".conver", "list-sessions", "s-0001.json")), true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
