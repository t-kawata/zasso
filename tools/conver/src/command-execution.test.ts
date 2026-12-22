// @verifies C005
// command-execution.test.ts — PX-531 shared prompt, oracle and escalation parity.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { composePrompt, escalationMessagesForCommand } from "./command-history.js";
import { StageEscalationTracker, stageIdentity } from "./command-completion.js";
import { promptOverrideFor } from "./stage-engine.js";
import { stageForCommand } from "./stage-plan.js";
import { buildRegisteredPrompt, decideRegisteredEscalation, validateListPlanDirectories } from "./command-execution.js";
import { DirectoryScopeError } from "./directory-scope.js";
import type { CommandSpec } from "./command-registry.js";
import { findCommandSpec } from "./command-registry.js";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
describe("command execution parity PX-531", () => {
  it("C005: registered stage prompts match composePrompt and promptOverrideFor exactly", () => {
    const commands = [
      "/workspacify-tree",
      "/workspacify-allocate",
      "/educe-sequences",
      "/explain-seed",
      "/grill-me-for-rfc",
      "/smooth-sequences",
      "/graphify-rfc",
      "/boundify-graph",
      "/split-to-tickets",
      "/make-ticket",
      "/plan-ticket",
      "/start-ticket",
      "/review-ticket",
      "/resolve-ticket",
      "/consolidate-stubs",
      "/find-omissions",
      "/crystalize-readme",
      "/drill-rfc-down",
    ];
    for (const command of commands) {
      const stage = stageForCommand(command);
      assert.notEqual(stage, null, command);
      const spec = findCommandSpec(command) as CommandSpec;
      const entry = { effectivePrompt: command };
      const expected = composePrompt(command, 0, promptOverrideFor(stage!));
      assert.equal(buildRegisteredPrompt(spec, entry, 0), expected, command);
      const escalated = composePrompt(command, 2, promptOverrideFor(stage!));
      assert.equal(buildRegisteredPrompt(spec, entry, 2), escalated, command);
    }
  });

  it("C005: non-stage and arbitrary prompts receive non-interactive override", () => {
    const amend = findCommandSpec("/amend-rfc-up") as CommandSpec;
    const prompt = buildRegisteredPrompt(amend, { effectivePrompt: "/amend-rfc-up m.md" }, 0);
    assert.ok(prompt.includes("/amend-rfc-up m.md"));
    assert.ok(prompt.includes("NON-INTERACTIVE"));
    assert.ok(prompt.includes("Never ask or consult a human"));
    const arbitrary = buildRegisteredPrompt(null, { effectivePrompt: "do the thing" }, 0);
    assert.ok(arbitrary.includes("do the thing"));
    assert.ok(arbitrary.includes("NON-INTERACTIVE"));
  });

  it("C005: escalation tracker agrees with existing three-resend fourth-stop behavior", () => {
    const tracker = new StageEscalationTracker();
    const verdict = { accepted: false, verified: true, code: "ROUND_PROOF_MISSING", reason: "no evidence" };
    const identity = stageIdentity("explain", null, 1);
    const decisions = [1, 2, 3, 4].map(() => decideRegisteredEscalation(tracker, identity, verdict));
    assert.deepEqual(decisions.slice(0, 3), [
      { kind: "resend", escalationLevel: 1 },
      { kind: "resend", escalationLevel: 2 },
      { kind: "resend", escalationLevel: 3 },
    ]);
    assert.equal(decisions[3].kind, "stop");
    assert.ok(escalationMessagesForCommand("/explain-seed")[2].includes("FINAL ATTEMPT"));
  });

  it("C004/C006: pre-validates every list entry directory before any prompt is sent", () => {
    const directories = new Set(["/ws", "/ws/crates/a"]);
    const files = new Set([
      "/ws/WORKSPACIFY-TREE-MANIFEST.json",
      "/ws/crates/a/Tickets.json",
    ]);
    const manifest = JSON.stringify({ workspace: { packages: [{ id: "pkg-a", path: "crates/a" }] } });
    const io = {
      exists: (file: string) => files.has(file),
      isDirectory: (file: string) => directories.has(file),
      isFile: (file: string) => files.has(file),
      readFile: () => manifest,
      realpath: (file: string) => file,
      hasGitUpstream: () => true,
    };
    const plan = {
      schemaVersion: 1 as const,
      sourcePath: "/tmp/list.json",
      digest: "sha256:x",
      entries: [
        { index: 0, id: "a", cwd: "/ws/crates/a", prompt: "/explain-seed", messages: [], effectivePrompt: "/explain-seed", commandName: "/explain-seed" },
        { index: 1, id: "b", cwd: "/ws", prompt: "/explain-seed", messages: [], effectivePrompt: "/explain-seed", commandName: "/explain-seed" },
      ],
    };
    assert.throws(
      () => validateListPlanDirectories(plan, io),
      (error: unknown) => error instanceof DirectoryScopeError && error.code === "PACKAGE_DIRECTORY_REQUIRED",
    );
  });
});
