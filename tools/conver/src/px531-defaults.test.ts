// px531-defaults.test.ts — PX-531 default Slack selection and additive compatibility.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCliOptions } from "./cli.js";
import { applyActionCommit, createSessionRecord } from "./session-ledger.js";
import { composePrompt } from "./command-history.js";
import { runGuardedStageCommand } from "./stage-guard.js";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function baseRecord() {
  return createSessionRecord({
    sessionId: "S-0001",
    workspaceRoot: "/ws",
    workspaceName: "ws",
    batchKey: "sha256:test",
    plan: [],
    packageScope: { given: false, names: [] },
    allowWorkspaceScope: false,
    at: "2026-01-01T00:00:00Z",
  });
}

describe("PX-531 defaults and compatibility", () => {
  // @verifies C008
  it("defaults notifyStages to all, keeps pushStages off, and creates slack events only when enabled", () => {
    const defaults = parseCliOptions(["node", "conver.js", "-k", "k", "-s", "https://hooks.invalid"]);
    assert.equal(defaults.notifyStages, "all");
    assert.equal(defaults.pushStages, "off");
    const off = parseCliOptions([
      "node", "conver.js", "-k", "k", "-s", "https://hooks.invalid",
      "--notify-stages", "off",
    ]);
    assert.equal(off.notifyStages, "off");
    const commit = {
      at: "2026-01-01T00:01:00Z",
      phase: "upstream" as const,
      relativeProgress: new Map(),
      completedRounds: [{ stage: "workspacify" as const, round: 1, totalRounds: 1, targets: [null], ran: 1, skipped: 0 }],
      lastAction: null,
      repoRootsByRound: new Map(),
    };
    const enabled = applyActionCommit(baseRecord(), {
      ...commit,
      notifyStages: "all",
      pushStages: "off",
    });
    assert.equal(enabled.events["slack:workspacify:1"]?.status, "pending");
    const disabled = applyActionCommit(baseRecord(), {
      ...commit,
      notifyStages: "off",
      pushStages: "off",
    });
    assert.equal(disabled.events["slack:workspacify:1"], undefined);
  });

  // @verifies C009
  it("preserves existing defaults and public helpers while adding listPath only when supplied", () => {
    const existing = parseCliOptions(["node", "conver.js", "-k", "k", "-s", "s"]);
    assert.equal(existing.watcherConfig, undefined);
    assert.equal(existing.pushEnabled, true);
    assert.equal(existing.maxCount, 999999);
    assert.equal(existing.resolveEvery, 3);
    assert.equal(existing.timeoutMs, 5_400_000);
    assert.equal(existing.listPath, undefined);
    assert.equal(typeof composePrompt, "function");
    assert.equal(typeof runGuardedStageCommand, "function");
  });
});
