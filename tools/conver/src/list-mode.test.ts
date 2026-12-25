// @verifies C007
// list-mode.test.ts — PX-531 sequential list execution, watcher gating and per-entry Slack.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runListMode } from "./list-mode.js";
import type { ListPlan } from "./list-plan.js";
import type { ListSessionRecord } from "./list-session.js";
import type { WatcherConfig } from "./watcher.js";

const watcherConfig: WatcherConfig = {
  timezone: "Asia/Tokyo",
  intervalMinutes: 1,
  runMode: "once",
  filters: [{ startTime: "00:00", endTime: "23:59" }],
};

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function plan(): ListPlan {
  return {
    schemaVersion: 1,
    sourcePath: "/tmp/list.json",
    digest: "sha256:list",
    entries: [
      { index: 0, id: "a", cwd: "/ws/a", prompt: "/x", messages: [], effectivePrompt: "/x", commandName: "/x" },
      { index: 1, id: "b", cwd: "/ws/b", prompt: "/y", messages: [], effectivePrompt: "/y", commandName: "/y" },
    ],
  };
}

// [::TICKET::] PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-535 --for-spec --no-implementation-order`.
describe("list mode PX-531", () => {
  it("C007: runs entries in order, gates each prompt, persists and sends one Slack per entry", async () => {
    const executed: string[] = [];
    const slack: Array<{ entryIndex: number; outcome: string }> = [];
    const writes: ListSessionRecord[] = [];
    const result = await runListMode({
      plan: plan(),
      config: watcherConfig,
      sessionId: "S-0001",
      cli: {
        apiKey: "",
        metaApiKey: "",
        mode: "deepseek",
        model: "deepseek-flash",
        baseUrl: "http://localhost",
        packages: [],
        packageSelectionGiven: false,
        packageSelectionRaw: [],
        allowWorkspaceScope: false,
        maxCount: 999999,
        resolveEvery: 3,
        pushEnabled: true,
        slackWebhookUrl: "https://hooks.invalid",
        verbose: false,
        timeoutMs: 1000,
        idleTimeoutMs: 0,
        bindReviewInOneSession: true,
        noFind: false,
        maxFindRounds: 5,
        noDashboard: true,
        dashboardIntervalSeconds: 5,
        watcherConfig: "/tmp/watcher.json",
        sessionId: "S-0001",
        notifyStages: "all",
        pushStages: "off",
        compactAt: ["plan", "review"],
        allowProtectedBranch: false,
        listPath: "/tmp/list.json",
      },
      root: "/tmp/list-root",
      deps: {
        now: () => 1000,
        waitForWindow: async () => { executed.push("window"); },
        executeEntry: async (input) => {
          executed.push(input.entry.cwd);
          return { outcome: "completed", elapsedMs: 5, attempts: 1 };
        },
        sendSlackEntry: async (_url, context) => {
          slack.push({ entryIndex: context.entryIndex, outcome: context.outcome });
        },
        openSession: (input) => ({
          resumed: false,
          record: {
            version: 1,
            sessionId: input.sessionId,
            listDigest: input.plan.digest,
            sourcePath: input.plan.sourcePath,
            status: "in_progress",
            entries: {},
            createdAt: input.at,
            updatedAt: input.at,
          },
        }),
        persistSession: (_root, record) => { writes.push(record); },
        acquireWorkspaceLock: () => () => {},
      },
    });
    assert.deepEqual(result.executedIndexes, [0, 1]);
    assert.equal(result.outcome, "endpoint");
    assert.deepEqual(executed, ["window", "/ws/a", "window", "/ws/b"]);
    assert.deepEqual(slack, [
      { entryIndex: 0, outcome: "completed" },
      { entryIndex: 1, outcome: "completed" },
    ]);
    assert.ok(writes.length >= 2);
  });

  it("C007: resumes completed entries and stops on terminal failure with one Slack", async () => {
    const executed: string[] = [];
    const slack: string[] = [];
    const completedRecord: ListSessionRecord = {
      version: 1,
      sessionId: "S-0002",
      listDigest: "sha256:list",
      sourcePath: "/tmp/list.json",
      status: "in_progress",
      entries: {
        "#0": {
          status: "completed",
          startedAt: "2026-01-01T00:00:00Z",
          finishedAt: "2026-01-01T00:00:01Z",
          outcome: "completed",
        },
      },
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:01Z",
    };
    const result = await runListMode({
      plan: plan(),
      config: watcherConfig,
      sessionId: "S-0002",
      cli: undefined,
      root: "/tmp/list-root",
      deps: {
        now: () => 1000,
        waitForWindow: async () => {},
        executeEntry: async (input) => {
          executed.push(input.entry.cwd);
          return { outcome: "failed", elapsedMs: 3, attempts: 4, code: "ESCALATION_EXHAUSTED", reason: "still incomplete" };
        },
        sendSlackEntry: async (_url, context) => { slack.push(`${context.entryIndex}:${context.outcome}`); },
        openSession: () => ({ resumed: true, record: completedRecord }),
        persistSession: () => {},
        acquireWorkspaceLock: () => () => {},
      },
    });
    assert.deepEqual(executed, ["/ws/b"]);
    assert.equal(result.outcome, "stopped");
    assert.deepEqual(slack, ["1:failed"]);
  });

  it("C007: a workspace lock failure stops the list and sends one failure notification", async () => {
    const slack: string[] = [];
    const result = await runListMode({
      plan: plan(),
      config: watcherConfig,
      sessionId: "S-0003",
      cli: undefined,
      root: "/tmp/list-root",
      deps: {
        now: () => 1000,
        waitForWindow: async () => {},
        executeEntry: async () => ({ outcome: "completed", elapsedMs: 1, attempts: 1 }),
        sendSlackEntry: async (_url, context) => { slack.push(`${context.entryIndex}:${context.outcome}:${context.code ?? ""}`); },
        openSession: () => ({
          resumed: false,
          record: {
            version: 1,
            sessionId: "S-0003",
            listDigest: "sha256:list",
            sourcePath: "/tmp/list.json",
            status: "in_progress",
            entries: {},
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
          },
        }),
        persistSession: () => {},
        acquireWorkspaceLock: () => { throw Object.assign(new Error("lock held"), { code: "SESSION_LOCKED" }); },
      },
    });
    assert.equal(result.outcome, "stopped");
    assert.deepEqual(slack, ["0:failed:SESSION_LOCKED"]);
  });
});
