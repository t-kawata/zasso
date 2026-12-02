// harness-drift.test.ts — detect local changes to the workspace harness.
//
// A run that edits its own .claude measuring instrument must be visible before
// the next install overwrites it. The detector reads git porcelain output
// through a small seam so the parsing is testable without a repository.
// @verifies C006
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { detectHarnessDrift } from "./harness-drift.js";

describe("detectHarnessDrift", () => {
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-475 --for-spec --no-implementation-order`.
  it("reports tracked and untracked .claude changes with their paths", () => {
    const drift = detectHarnessDrift({
      root: "/ws",
      runGit: () => " M .claude/scripts/x.js\n?? .claude/scripts/y.js\n",
    });
    assert.equal(drift.changed, true);
    assert.deepEqual(drift.paths, [".claude/scripts/x.js", ".claude/scripts/y.js"]);
  });

  it("reports the destination of a rename", () => {
    const drift = detectHarnessDrift({
      root: "/ws",
      runGit: () => "R  .claude/scripts/a.js -> .claude/scripts/b.js\n",
    });
    assert.equal(drift.changed, true);
    assert.deepEqual(drift.paths, [".claude/scripts/b.js"]);
  });

  it("reports no drift for clean output", () => {
    const drift = detectHarnessDrift({ root: "/ws", runGit: () => "" });
    assert.equal(drift.changed, false);
    assert.deepEqual(drift.paths, []);
  });

  it("reports no drift when git cannot answer", () => {
    const drift = detectHarnessDrift({
      root: "/ws",
      runGit: () => {
        throw new Error("not a git repository");
      },
    });
    assert.equal(drift.changed, false);
    assert.deepEqual(drift.paths, []);
  });

  it("passes the configured claude directory to git", () => {
    const seen: string[][] = [];
    const drift = detectHarnessDrift({
      root: "/ws",
      claudeDir: ".harness",
      runGit: (args) => {
        seen.push(args);
        return "";
      },
    });
    assert.equal(drift.changed, false);
    assert.deepEqual(seen, [["status", "--porcelain", "--", ".harness"]]);
  });
});
