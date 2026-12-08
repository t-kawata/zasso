// [::TICKET::] PX-490 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-490 --for-spec --no-implementation-order`.
// @verifies C004
// tests/commands/candidate-ledger.test.mjs
//
// The ledger is JSON truth. A candidate whose fix is present closes as
// absorbed through the cli, and the rendered markdown follows the JSON.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createCandidate, updateCandidate } = require(
  "../../.claude/scripts/pickup-conver-update-candidates/cli.js",
);
const { loadLedger } = require(
  "../../.claude/scripts/pickup-conver-update-candidates/store.js",
);

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function candidate() {
  return {
    location: {
      file: ".claude/scripts/x.js",
      hunkHeader: "@@ -1 +1 @@",
      lineStart: 1,
      lineEnd: 1,
    },
    changeType: "modified",
    primaryCriterion: "correctness",
    secondaryCriteria: [],
    generalization: "direct",
    status: "candidate",
    note: "",
    symptom: "a generic defect",
    remedy: "a generic fix",
    scope: "one file",
    risk: "none",
    verification: "node --test",
    impact: "high",
    confidence: "high",
    riskLevel: "low",
    evidence: {
      patch: "diff --git a/.claude/scripts/x.js b/.claude/scripts/x.js\n@@ -1 +1 @@\n-a\n+b\n",
      upstreamRef: "origin/test",
      upstreamCommit: "abc123",
      diffStat: "1 file changed",
      extractCommand: "git diff origin/test",
      observedAt: "2026-12-02T00:00:00.000Z",
    },
  };
}

describe("candidate ledger", () => {
  it("closes an absorbed candidate without rendering it in the Markdown", () => {
    const workspace = mkdtempSync(join(tmpdir(), "px479-ledger-"));
    const created = createCandidate({
      workspace,
      candidate: candidate(),
      claudeDir: join(workspace, ".claude"),
      upstreamRef: "origin/test",
    });
    assert.equal(created.ok, true, JSON.stringify(created));

    const updated = updateCandidate({
      workspace,
      id: created.id,
      patch: { status: "absorbed", note: "a2458079" },
    });
    assert.equal(updated.ok, true, JSON.stringify(updated));

    const loaded = loadLedger(workspace);
    assert.equal(loaded.ok, true);
    assert.equal(loaded.ledger.candidates[0].status, "absorbed");
    assert.equal(loaded.ledger.candidates[0].note, "a2458079");

    const markdown = readFileSync(
      join(workspace, "CONVER-UPDATE-CANDIDATES.md"),
      "utf8",
    );
    assert.equal(markdown.includes("### CUC-0001"), false);
    assert.equal(loadLedger(workspace).ledger.candidates[0].status, "absorbed");
  });

  it("renders only the remaining candidate after operated and absorbed transitions", () => {
    const workspace = mkdtempSync(join(tmpdir(), "px490-ledger-"));
    const first = createCandidate({
      workspace,
      candidate: candidate(),
      claudeDir: join(workspace, ".claude"),
      upstreamRef: "origin/test",
    });
    const second = createCandidate({
      workspace,
      candidate: {
        ...candidate(),
        evidence: {
          ...candidate().evidence,
          patch: "diff --git a/.claude/scripts/x.js b/.claude/scripts/x.js\n@@ -2 +2 @@\n-a\n+b\n",
        },
      },
      claudeDir: join(workspace, ".claude"),
      upstreamRef: "origin/test",
    });
    const third = createCandidate({
      workspace,
      candidate: {
        ...candidate(),
        evidence: {
          ...candidate().evidence,
          patch: "diff --git a/.claude/scripts/x.js b/.claude/scripts/x.js\n@@ -3 +3 @@\n-a\n+b\n",
        },
      },
      claudeDir: join(workspace, ".claude"),
      upstreamRef: "origin/test",
    });
    assert.equal(first.ok, true, JSON.stringify(first));
    assert.equal(second.ok, true, JSON.stringify(second));
    assert.equal(third.ok, true, JSON.stringify(third));
    assert.equal(second.status, "created");
    assert.equal(third.status, "created");

    assert.equal(updateCandidate({ workspace, id: first.id, patch: { status: "operated" } }).ok, true);
    assert.equal(updateCandidate({ workspace, id: second.id, patch: { status: "absorbed" } }).ok, true);

    const markdown = readFileSync(join(workspace, "CONVER-UPDATE-CANDIDATES.md"), "utf8");
    assert.equal(markdown.includes("### " + first.id), false);
    assert.equal(markdown.includes("### " + second.id), false);
    assert.ok(markdown.includes("### " + third.id));

    const loaded = loadLedger(workspace);
    assert.deepEqual(loaded.ledger.candidates.map((entry) => entry.status), [
      "operated",
      "absorbed",
      "candidate",
    ]);
  });
});
