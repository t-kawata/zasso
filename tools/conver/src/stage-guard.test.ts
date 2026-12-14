// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
// @verifies C001
// stage-guard.test.ts — the protected-state guard on the stage command path.
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { restoreBackupRoot } from "./advisor/diff.js";
import { createScopeWorkspace } from "./advisor/test-fixture.js";
import { runGuardedStageCommand } from "./stage-guard.js";
import { StageEngineError } from "./stage-engine.js";

const NOW_MS = 1_700_000_000_000;

describe("guarded stage command (C001)", () => {
  it("C001 postcondition: a stage violation is restored with a backup and retried once with a directive", async () => {
    const { root, core } = createScopeWorkspace();
    const ticketsPath = join(core, "Tickets.json");
    const before = readFileSync(ticketsPath, "utf8");
    const overrides: string[] = [];
    let calls = 0;
    const response = await runGuardedStageCommand({
      cwd: core,
      command: "/crystalize-readme",
      nowMs: () => NOW_MS,
      execute: async (effectiveOverride) => {
        calls += 1;
        overrides.push(effectiveOverride);
        if (calls === 1) writeFileSync(ticketsPath, "tampered");
        return calls === 1 ? "first" : "repaired";
      },
    });
    assert.equal(calls, 2);
    assert.equal(response, "repaired");
    assert.match(overrides[1] ?? "", /Protected state repair/);
    assert.equal(readFileSync(ticketsPath, "utf8"), before);
    assert.ok(existsSync(join(restoreBackupRoot(root, NOW_MS), "crates/core/Tickets.json")));
  });

  it("C001 invariant: a second stage violation becomes a REPAIRABLE stage error after the restore", async () => {
    const { root, core } = createScopeWorkspace();
    const ticketsPath = join(core, "Tickets.json");
    const before = readFileSync(ticketsPath, "utf8");
    let calls = 0;
    await assert.rejects(
      () => runGuardedStageCommand({
        cwd: core,
        command: "/crystalize-readme",
        nowMs: () => NOW_MS,
        execute: async () => {
          calls += 1;
          writeFileSync(ticketsPath, "tampered again");
          return "never";
        },
      }),
      (error: unknown) => {
        assert.ok(error instanceof StageEngineError);
        assert.equal(error.code, "STAGE_COMMAND_REFUSED");
        assert.equal(error.classification, "REPAIRABLE");
        return true;
      },
    );
    assert.equal(calls, 2);
    assert.equal(readFileSync(ticketsPath, "utf8"), before);
  });
});

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
describe("PX-515 drill documented writer", () => {
  it("C004: allows a drill Tickets.json promotion without restore or retry", async () => {
    const { root, core } = createScopeWorkspace();
    const ticketsPath = join(core, "Tickets.json");
    let calls = 0;
    const response = await runGuardedStageCommand({
      cwd: core,
      command: "/drill-rfc-down",
      nowMs: () => NOW_MS,
      execute: async () => {
        calls += 1;
        writeFileSync(ticketsPath, JSON.stringify({ phases: [{ id: 0, tickets: [{ id: 1, status: "todo" }] }] }));
        return "promoted";
      },
    });
    assert.equal(calls, 1);
    assert.equal(response, "promoted");
    assert.equal(JSON.parse(readFileSync(ticketsPath, "utf8")).phases[0].tickets.length, 1);
  });

  it("C005: allows a crystalize workspace README write without retry", async () => {
    const { root, core } = createScopeWorkspace();
    const readmePath = join(root, "README.md");
    writeFileSync(readmePath, "# Workspace\n");
    let calls = 0;
    const response = await runGuardedStageCommand({
      cwd: core,
      command: "/crystalize-readme",
      nowMs: () => NOW_MS,
      execute: async () => {
        calls += 1;
        writeFileSync(readmePath, "# Updated\n");
        return "updated";
      },
    });
    assert.equal(calls, 1);
    assert.equal(response, "updated");
    assert.equal(readFileSync(readmePath, "utf8"), "# Updated\n");
  });
});
