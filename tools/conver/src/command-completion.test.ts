// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// [::TICKET::] PX-526 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-526 --for-spec --no-implementation-order`.
// command-completion.test.ts — completion verdict, escalation tracker and level-0 prompt identity.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  StageEscalationTracker,
  boundaryIdentity,
  stageIdentity,
  ticketIdentity,
} from "./command-completion.js";
import type { CompletionVerdict } from "./command-completion.js";
import { captureCompletionSnapshot, createCompletionOracle } from "./command-completion-oracles.js";
import {
  COMPLETION_REPORT_DIRECTIVE,
  CROSS_PACKAGE_DIRECTIVE,
  ESCALATION_MESSAGES,
  PACKAGE_ESCALATION_MESSAGES,
  STAGE_ESCALATION_MESSAGES,
  SILENCE_UNTIL_COMPLETION_DIRECTIVE,
  composePrompt,
  escalationMessagesForCommand,
} from "./command-history.js";
import type { CompletionTarget } from "./command-completion.js";

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function treeDigest(root: string): string {
  const hash = createHash("sha256");
  const visit = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = join(directory, entry.name);
      hash.update(file);
      if (entry.isDirectory()) visit(file);
      else {
        hash.update(readFileSync(file));
        hash.update(String(statSync(file).mtimeMs));
      }
    }
  };
  visit(root);
  return hash.digest("hex");
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function workspaceTarget(root: string): CompletionTarget {
  return { root, packagePath: ".", directory: root, packageId: "pkg-a", cwd: root, round: 1 };
}

describe("StageEscalationTracker", () => {
  // @verifies C002
  it("C002 resends levels 1..3 then stops on the fourth incomplete attempt and resets on acceptance", () => {
    const tracker = new StageEscalationTracker();
    const incomplete: CompletionVerdict = { accepted: false, verified: true, code: "STAGE_INCOMPLETE", reason: "pending step" };
    const identity = stageIdentity("find", "pkg-a", 1);
    assert.deepEqual(tracker.decide(identity, incomplete), { kind: "resend", escalationLevel: 1 });
    assert.deepEqual(tracker.decide(identity, incomplete), { kind: "resend", escalationLevel: 2 });
    assert.deepEqual(tracker.decide(identity, incomplete), { kind: "resend", escalationLevel: 3 });
    assert.deepEqual(tracker.decide(identity, incomplete), { kind: "stop", attempts: 4 });
    assert.deepEqual(tracker.decide(identity, { accepted: true, verified: true, code: "ACCEPTED", reason: "done" }), { kind: "accepted" });
    assert.deepEqual(tracker.decide(identity, incomplete), { kind: "resend", escalationLevel: 1 });
  });

  // @verifies C002
  it("C002 keeps escalation counters isolated by identity and resets on acceptance", () => {
    const tracker = new StageEscalationTracker();
    const incomplete: CompletionVerdict = { accepted: false, verified: true, code: "STAGE_INCOMPLETE", reason: "pending" };
    const first = boundaryIdentity("find", "pkg-a");
    const second = boundaryIdentity("find", "pkg-b");
    const third = ticketIdentity("P0-1", "/make-ticket");
    assert.deepEqual(tracker.decide(first, incomplete), { kind: "resend", escalationLevel: 1 });
    assert.deepEqual(tracker.decide(first, incomplete), { kind: "resend", escalationLevel: 2 });
    assert.deepEqual(tracker.decide(second, incomplete), { kind: "resend", escalationLevel: 1 });
    assert.deepEqual(tracker.decide(third, incomplete), { kind: "resend", escalationLevel: 1 });
    assert.deepEqual(tracker.decide(first, { accepted: true, verified: true, code: "ACCEPTED", reason: "done" }), { kind: "accepted" });
    assert.deepEqual(tracker.decide(first, incomplete), { kind: "resend", escalationLevel: 1 });
  });

  // @verifies C002
  it("C002 keeps the escalation level 0 prompt byte-identical and appends the first escalation text at level 1", () => {
    const command = "/find-omissions";
    const expectedLevelZero = `${command}\n\n${CROSS_PACKAGE_DIRECTIVE}\n${SILENCE_UNTIL_COMPLETION_DIRECTIVE}\n${COMPLETION_REPORT_DIRECTIVE}`;
    assert.equal(composePrompt(command, 0), expectedLevelZero);
    assert.equal(composePrompt(command, 1), `${expectedLevelZero}\n\n${PACKAGE_ESCALATION_MESSAGES[0]}`);
    assert.equal(composePrompt(command, 1).endsWith(PACKAGE_ESCALATION_MESSAGES[0]), true);
  });
});

describe("completion oracle read-only and round proof", () => {
  // @verifies C001
  it("C001 returns a deterministic read-only verdict and leaves every file unchanged", () => {
    const root = mkdtempSync(join(tmpdir(), "completion-c001-"));
    mkdirSync(join(root, ".claude", "scripts"), { recursive: true });
    writeFileSync(join(root, "WORKSPACIFY-TREE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
    writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
    const target = workspaceTarget(root);
    const beforeTree = treeDigest(root);
    const oracle = createCompletionOracle();
    const snapshot = captureCompletionSnapshot(target);
    const request = { command: "workspacify" as const, target, before: snapshot, after: snapshot };
    const first = oracle.judge(request);
    const second = oracle.judge(request);
    assert.equal(first.accepted, false);
    assert.equal(first.code, "ROUND_PROOF_MISSING");
    assert.deepEqual(second, first);
    assert.equal(treeDigest(root), beforeTree);
  });

  // @verifies C005
  it("C005 rejects an unchanged re-run snapshot and accepts a round-specific gate receipt", () => {
    const root = mkdtempSync(join(tmpdir(), "completion-c005-"));
    mkdirSync(join(root, ".claude", "scripts", "crystalize-readme"), { recursive: true });
    writeFileSync(join(root, ".claude", "scripts", "crystalize-readme", "loop-drive-readme.js"), "process.exit(0);\n");
    writeFileSync(join(root, "README.md"), "# package\n");
    const target = workspaceTarget(root);
    const before = captureCompletionSnapshot(target);
    const oracle = createCompletionOracle({ capability: true, gates: { crystalize: { exitCode: 0, stdout: "", stderr: "" } } });
    const stale = oracle.judge({ command: "crystalize", target, before, after: before });
    assert.equal(stale.accepted, false);
    assert.equal(stale.code, "ROUND_PROOF_MISSING");
    const after = captureCompletionSnapshot(target, {
      gateResults: { crystalize: { exitCode: 0, stdout: "", stderr: "" } },
      receiptAt: before.atMs + 1000,
    });
    const accepted = oracle.judge({ command: "crystalize", target, before, after });
    assert.equal(accepted.accepted, true);
    assert.equal(accepted.verified, true);
    assert.equal(composePrompt("/crystalize-readme", 0), composePrompt("/crystalize-readme", 0));
  });
});

describe("package-scoped escalation messages", () => {
  // @verifies C002
  it("C002 tailors the three escalation messages for consolidate, find, crystalize and drill without ticket/status wording", () => {
    const packageCommands = [
      "/consolidate-stubs",
      "/find-omissions",
      "/find-omissions\n\nPrevious /find-omissions detected incomplete. Re-run it. Do not ask the human; decide everything and complete.",
      "/crystalize-readme",
      "/drill-rfc-down",
    ];
    for (const command of packageCommands) {
      const messages = escalationMessagesForCommand(command);
      assert.equal(messages, PACKAGE_ESCALATION_MESSAGES);
      for (let level = 1; level <= 3; level += 1) {
        const prompt = composePrompt(command, level, undefined, undefined, level > 0);
        assert.equal(prompt.endsWith(PACKAGE_ESCALATION_MESSAGES[level - 1]), true);
        assert.equal(/for this ticket|status transition/i.test(PACKAGE_ESCALATION_MESSAGES[level - 1]), false);
        assert.equal(/package/i.test(PACKAGE_ESCALATION_MESSAGES[level - 1]), true);
      }
    }
    assert.equal(escalationMessagesForCommand("/make-ticket P0-1"), ESCALATION_MESSAGES);
  });
  // @verifies C004
  it("C004 gives upstream stage commands and resolve the stage/package escalation sets without ticket wording", () => {
    const upstreamCommands = [
      "/workspacify-tree",
      "/workspacify-allocate",
      "/educe-sequences",
      "/explain-seed",
      "/grill-me-for-rfc",
      "/smooth-sequences",
      "/graphify-rfc",
      "/boundify-graph",
      "/split-to-tickets",
    ];
    for (const command of upstreamCommands) {
      const messages = escalationMessagesForCommand(command);
      assert.equal(messages, STAGE_ESCALATION_MESSAGES);
      for (let level = 1; level <= 3; level += 1) {
        const prompt = composePrompt(command, level, undefined, undefined, level > 0);
        assert.equal(prompt.endsWith(STAGE_ESCALATION_MESSAGES[level - 1]), true);
        assert.equal(/for this ticket|status transition/i.test(STAGE_ESCALATION_MESSAGES[level - 1]), false);
        assert.equal(/stage|terminal/i.test(STAGE_ESCALATION_MESSAGES[level - 1]), true);
      }
    }
    assert.equal(escalationMessagesForCommand("/resolve-ticket"), PACKAGE_ESCALATION_MESSAGES);
    assert.equal(escalationMessagesForCommand("/make-ticket P0-1"), ESCALATION_MESSAGES);
  });
});
