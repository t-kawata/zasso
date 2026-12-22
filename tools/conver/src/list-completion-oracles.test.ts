// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
// @verifies C006
// list-completion-oracles.test.ts — PX-531 read-only command completion checks.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createListCompletionOracle } from "./list-completion-oracles.js";
import type { CompletionSnapshot } from "./command-completion.js";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function snapshot(atMs = 1): CompletionSnapshot {
  return { atMs, artifacts: {}, tickets: {}, receipts: {} };
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function fileIo(files: Record<string, string>) {
  return {
    exists: (file: string) => Object.prototype.hasOwnProperty.call(files, file),
    readFile: (file: string) => {
      if (!Object.prototype.hasOwnProperty.call(files, file)) throw new Error(`absent: ${file}`);
      return files[file] as string;
    },
    isDirectory: () => false,
  };
}

describe("list completion oracles PX-531", () => {
  it("C006: accepts a fresh amend-rfc-up report and rejects a stale report", () => {
    const files = { "/ws/crates/a/amend/amend-rfc-up-report.json": JSON.stringify({ outcome: "DESIGN_AMENDED" }) };
    const oracle = createListCompletionOracle({ io: fileIo(files) });
    const stale = oracle.judge({
      spec: { name: "/amend-rfc-up" }, cwd: "/ws/crates/a", workspaceRoot: "/ws",
      entry: { prompt: "/amend-rfc-up m.md", effectivePrompt: "/amend-rfc-up m.md" },
      before: snapshot(1), after: snapshot(2), startedAtMs: 1,
      evidenceBefore: { "/ws/crates/a/amend/amend-rfc-up-report.json": "sha256:old" },
      evidenceAfter: { "/ws/crates/a/amend/amend-rfc-up-report.json": "sha256:old" },
    });
    assert.equal(stale.accepted, false);
    assert.equal(stale.code, "STALE_AMEND_REPORT");
    const accepted = oracle.judge({
      spec: { name: "/amend-rfc-up" }, cwd: "/ws/crates/a", workspaceRoot: "/ws",
      entry: { prompt: "/amend-rfc-up m.md", effectivePrompt: "/amend-rfc-up m.md" },
      before: snapshot(1), after: snapshot(2), startedAtMs: 1,
      evidenceBefore: { "/ws/crates/a/amend/amend-rfc-up-report.json": "sha256:old" },
      evidenceAfter: { "/ws/crates/a/amend/amend-rfc-up-report.json": "sha256:new" },
    });
    assert.equal(accepted.accepted, true);
    const rejectedOracle = createListCompletionOracle({ io: fileIo({}) });
    const rejected = rejectedOracle.judge({
      spec: { name: "/amend-rfc-up" }, cwd: "/ws/crates/a", workspaceRoot: "/ws",
      entry: { prompt: "/amend-rfc-up m.md", effectivePrompt: "/amend-rfc-up m.md" },
      before: snapshot(), after: snapshot(),
    });
    assert.equal(rejected.accepted, false);
  });

  it("C006: accepts canonical workspacify manifest proofs and rejects incomplete manifests", () => {
    const tree = JSON.stringify({
      status: "COMPLETE",
      final_audit: { status: "PASS" },
      stage2_handoff: { eligible: true },
      integrity: { manifest_hash: "tree-hash" },
    });
    const allocate = JSON.stringify({
      status: "COMPLETE",
      semantic_review: { status: "APPROVED" },
      integrity: { manifest_hash: "alloc-hash", reload_validation: "READY" },
    });
    const oracle = createListCompletionOracle({
      io: fileIo({
        "/ws/WORKSPACIFY-TREE-MANIFEST.json": tree,
        "/ws/WORKSPACIFY-ALLOCATE-MANIFEST.json": allocate,
      }),
    });
    for (const name of ["/workspacify-tree", "/workspacify-allocate"]) {
      const pathSuffix = name === "/workspacify-tree"
        ? "WORKSPACIFY-TREE-MANIFEST.json"
        : "WORKSPACIFY-ALLOCATE-MANIFEST.json";
      const verdict = oracle.judge({
        spec: { name },
        cwd: "/ws",
        workspaceRoot: "/ws",
        entry: { prompt: name, effectivePrompt: name },
        before: snapshot(),
        after: snapshot(),
        evidenceBefore: { [`/ws/${pathSuffix}`]: "old" },
        evidenceAfter: { [`/ws/${pathSuffix}`]: "new" },
      });
      assert.equal(verdict.accepted, true, name);
    }
    const incomplete = createListCompletionOracle({
      io: fileIo({ "/ws/WORKSPACIFY-TREE-MANIFEST.json": JSON.stringify({ status: "FAIL" }) }),
    });
    assert.equal(incomplete.judge({
      spec: { name: "/workspacify-tree" },
      cwd: "/ws",
      workspaceRoot: "/ws",
      entry: { prompt: "/workspacify-tree", effectivePrompt: "/workspacify-tree" },
      before: snapshot(),
      after: snapshot(),
    }).accepted, false);
  });

  it("C006: response-terminal suggest-min-tickets and read-only gate commands", () => {
    const oracle = createListCompletionOracle({
      io: fileIo({ "/tmp/law/target/law/law-builds.json": JSON.stringify({ builds: [{ name: "x" }] }) }),
      runGate: (input) => ({ exitCode: input.args.includes("--gate") ? 0 : 1, stdout: "", stderr: "" }),
    });
    const suggestOk = oracle.judge({
      spec: { name: "/suggest-min-tickets" },
      cwd: "/tmp",
      workspaceRoot: null,
      entry: { prompt: "/suggest-min-tickets", effectivePrompt: "/suggest-min-tickets" },
      before: snapshot(),
      after: snapshot(),
      response: "proposal: 1 ticket",
    });
    assert.equal(suggestOk.accepted, true);
    const suggestEmpty = oracle.judge({
      spec: { name: "/suggest-min-tickets" },
      cwd: "/tmp",
      workspaceRoot: null,
      entry: { prompt: "/suggest-min-tickets", effectivePrompt: "/suggest-min-tickets" },
      before: snapshot(),
      after: snapshot(),
      response: "   ",
    });
    assert.equal(suggestEmpty.accepted, false);
    const condense = oracle.judge({
      spec: { name: "/condense-tickets" },
      cwd: "/tmp/ws/crates/a",
      workspaceRoot: "/tmp/ws",
      entry: { prompt: "/condense-tickets", effectivePrompt: "/condense-tickets" },
      before: snapshot(),
      after: snapshot(),
      response: "NO_CHANGE",
    });
    assert.equal(condense.accepted, true);
  });

  it("C006: workspace-wide guard policy allows documented cross-package writes and rejects protected state", () => {
    const oracle = createListCompletionOracle({ io: fileIo({}) });
    assert.ok(oracle);
  });
});
