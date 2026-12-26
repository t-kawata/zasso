// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// [::TICKET::] PX-526 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-526 --for-spec --no-implementation-order`.
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
// @verifies C001
// stage-guard.test.ts — the protected-state guard on the stage command path.
import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { restoreBackupRoot } from "./advisor/diff.js";
import { createScopeWorkspace } from "./advisor/test-fixture.js";
import { runGuardedStageCommand } from "./stage-guard.js";
import { StageEngineError } from "./stage-engine.js";
import {
  computeCanonicalTicketSetDigest,
  computeLegacyTicketSetDigest,
} from "../.claude/scripts/workspacify-order/lib/ticket-set-digest.mjs";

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

describe("PX-537 phase-order-only protected change", () => {
  it("C003 accepts PX-first normalization in one attempt and migrates the boundary digest", async () => {
    const { root, core } = createScopeWorkspace();
    const ticketsPath = join(core, "Tickets.json");
    const pxLast = {
      phases: [
        { id: 0, name: "P0", tickets: [{ id: 1, phaseId: 0, status: "reviewed", title: "t" }] },
        { id: -1, name: "PX", tickets: [{ id: 1, phaseId: -1, status: "reviewed", title: "px" }] },
      ],
    };
    writeFileSync(ticketsPath, JSON.stringify(pxLast, null, 2) + "\n");
    writeFileSync(join(core, ".conver-boundary.json"), JSON.stringify({
      version: 1,
      packageId: "pkg-0001",
      lastReviewedTicketKey: "P0-1",
      lastReviewedAt: "2026-12-02T00:00:00.000Z",
      reviewedSinceResolve: 0,
      ticketSetDigest: computeLegacyTicketSetDigest(pxLast),
      consolidate: { status: "COMPLETE", startedAt: "2026-12-02T00:00:01.000Z", finishedAt: "2026-12-02T00:00:02.000Z", addedTicketKeys: [] },
      find: { status: "COMPLETE", startedAt: "2026-12-02T00:00:03.000Z", finishedAt: "2026-12-02T00:00:04.000Z", addedTicketKeys: [] },
      completionSource: "boundary",
      adoptedAt: null,
    }));
    let calls = 0;
    const response = await runGuardedStageCommand({
      cwd: core,
      command: "/crystalize-readme",
      nowMs: () => NOW_MS,
      execute: async () => {
        calls += 1;
        const pxFirst = { phases: [pxLast.phases[1], pxLast.phases[0]] };
        writeFileSync(ticketsPath, JSON.stringify(pxFirst, null, 2) + "\n");
        return "completed";
      },
    });
    assert.equal(calls, 1);
    assert.equal(response, "completed");
    const canonical = computeCanonicalTicketSetDigest(pxLast);
    assert.equal(JSON.parse(readFileSync(join(core, ".conver-boundary.json"), "utf8")).ticketSetDigest, canonical);
  });
});

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
describe("PX-526 documented history writer", () => {
  it("C001: allows the first creation of a package .conver-history.jsonl without protected-state retry", async () => {
    const { root, core } = createScopeWorkspace();
    const history = join(core, ".conver-history.jsonl");
    rmSync(history);
    let calls = 0;
    const response = await runGuardedStageCommand({
      cwd: core,
      command: "/explain-seed",
      nowMs: () => NOW_MS,
      execute: async () => {
        calls += 1;
        appendFileSync(history, [
          JSON.stringify({
            v: 1,
            runId: "20261217-explain-seed-first",
            event: "start",
            command: "explain-seed",
            stage: "explain",
            packageId: "pkg-0001",
            at: "2026-12-17T00:00:00.000Z",
          }),
          JSON.stringify({
            v: 1,
            runId: "20261217-explain-seed-first",
            event: "finish",
            command: "explain-seed",
            stage: "explain",
            packageId: "pkg-0001",
            at: "2026-12-17T00:00:01.000Z",
            status: "COMPLETE",
            addedTicketKeys: [],
          }),
        ].join("\n") + "\n");
        return "explained";
      },
    });
    assert.equal(calls, 1);
    assert.equal(response, "explained");
    assert.ok(existsSync(history));
    assert.ok(readFileSync(history, "utf8").includes("\"stage\":\"explain\""));
    assert.equal(root.length > 0, true);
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

// @verifies C005
describe("workspace output contracts (PX-530 C005)", () => {
  const ORDER_SIDECAR = "WORKSPACIFY-IMPLEMENTATION-ORDER.json";
  const SMOOTH_RECEIPT = "SMOOTH-VERDICT.json";

  /** A valid implementation-order document for the two-package fixture tree. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
  function validOrderSidecar(): string {
    return JSON.stringify({
      schemaVersion: 1,
      implementationOrder: { levels: [["pkg-0001"], ["pkg-0002"]] },
    });
  }

  /** A valid smooth-verdict receipt for the two-package fixture tree. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
  function validSmoothReceipt(): string {
    return JSON.stringify({
      schemaVersion: 4,
      verdictPass: true,
      formulaCompleteness: { status: "pass" },
      statusDigest: "a".repeat(64),
      inputDigest: "b".repeat(64),
      artifactDigest: "c".repeat(64),
      worklistDigest: "d".repeat(64),
      viewDigests: { "pkg-0001": "e".repeat(64), "pkg-0002": "f".repeat(64) },
      mapDigests: { "pkg-0001": "1".repeat(64), "pkg-0002": "2".repeat(64) },
      formulaDigests: { "pkg-0001": null, "pkg-0002": "3".repeat(64) },
    });
  }

  it("C005: completes a split stage with a valid root sidecar on the first attempt", async () => {
    const { root, core } = createScopeWorkspace();
    const sidecar = join(root, ORDER_SIDECAR);
    const content = validOrderSidecar();
    let calls = 0;
    const response = await runGuardedStageCommand({
      cwd: core,
      command: "/split-to-tickets",
      nowMs: () => NOW_MS,
      execute: async () => {
        calls += 1;
        writeFileSync(sidecar, content);
        return "split-complete";
      },
    });
    assert.equal(calls, 1);
    assert.equal(response, "split-complete");
    assert.equal(readFileSync(sidecar, "utf8"), content);
    assert.equal(existsSync(join(restoreBackupRoot(root, NOW_MS), ORDER_SIDECAR)), false);
  });

  it("C005: completes a graphify stage with a valid root receipt on the first attempt", async () => {
    const { root, core } = createScopeWorkspace();
    const receiptPath = join(root, SMOOTH_RECEIPT);
    const content = validSmoothReceipt();
    let calls = 0;
    const response = await runGuardedStageCommand({
      cwd: core,
      command: "/graphify-rfc",
      nowMs: () => NOW_MS,
      execute: async () => {
        calls += 1;
        writeFileSync(receiptPath, content);
        return "graphify-complete";
      },
    });
    assert.equal(calls, 1);
    assert.equal(response, "graphify-complete");
    assert.equal(readFileSync(receiptPath, "utf8"), content);
  });

  it("C005: refuses invalid root sidecar output after the bounded retry", async () => {
    const { root, core } = createScopeWorkspace({ seedOrderSidecar: false });
    const sidecar = join(root, ORDER_SIDECAR);
    let calls = 0;
    await assert.rejects(
      () => runGuardedStageCommand({
        cwd: core,
        command: "/split-to-tickets",
        nowMs: () => NOW_MS,
        execute: async () => {
          calls += 1;
          writeFileSync(sidecar, "{invalid");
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
    assert.equal(existsSync(sidecar), false);
  });
});
