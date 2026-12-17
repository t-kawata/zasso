// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// repair-policy.test.ts — failure classification, fingerprints and no-progress guard.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  RepairProgressGuard,
  classifyFailureForRepair,
  computeRepairFingerprint,
  computeRepairStateDigest,
  formatRepairAuditLine,
} from "./repair-policy.js";

describe("classifyFailureForRepair", () => {
  // @verifies C001
  it("C001 routes registered mechanical codes with a repair id and keeps semantic artifacts out of mechanical repair", () => {
    const corruptTickets = classifyFailureForRepair({ code: "TICKETS_UNREADABLE", message: "bad tickets" });
    assert.equal(corruptTickets.kind, "mechanical");
    assert.equal(corruptTickets.repairId, "repair-corrupt-tickets");
    assert.equal(corruptTickets.retryable, true);
    const staleLock = classifyFailureForRepair({ code: "STALE_LOCK", message: "dead pid" });
    assert.equal(staleLock.kind, "mechanical");
    assert.equal(staleLock.repairId, "reclaim-stale-locks");
    const semantic = classifyFailureForRepair({
      code: "MISSING_STAGE_ARTIFACT",
      message: "missing RFC",
      artifactPath: "crates/lowma-core/RFC.md",
    });
    assert.notEqual(semantic.kind, "mechanical");
    assert.equal(semantic.repairId, null);
    assert.equal(semantic.kind, "ai");
  });

  // @verifies C003
  it("C003 classifies retryable AI repair codes separately from non-repairable stop codes and unknown codes", () => {
    for (const code of [
      "WORKSPACE_BLOCKED",
      "STAGE_NOT_ACCEPTED",
      "MISSING_STAGE_ARTIFACT",
      "ESCALATION_EXHAUSTED",
      "STAGE_COMMAND_REFUSED",
      "SCOPE_VIOLATION",
    ]) {
      const classification = classifyFailureForRepair({ code, message: "incomplete" });
      assert.equal(classification.kind, "ai", code);
      assert.equal(classification.retryable, true, code);
      assert.equal(classification.repairId, null, code);
    }
    for (const code of [
      "selection-blocked",
      "SELECTION_BLOCKED",
      "residue-remaining",
      "RESIDUE_REMAINING",
      "budget-exhausted",
      "BUDGET_EXHAUSTED",
      "implementation-stopped",
      "IMPLEMENTATION_STOPPED",
      "MISSING_STAGE_INPUT",
      "STALE_SCOPE",
      "ORDER_CROSSING",
      "STALE",
      "MISSING_RUNTIME_DEPENDENCY",
    ]) {
      const classification = classifyFailureForRepair({ code, message: "stop" });
      assert.equal(classification.kind, "stop", code);
      assert.equal(classification.retryable, false, code);
    }
    assert.equal(classifyFailureForRepair({ code: "UNKNOWN_CODE", message: "x" }).kind, "stop");
  });
});

describe("RepairProgressGuard", () => {
  // @verifies C004
  it("C004 stops identical diagnostic and state fingerprints and continues when the fingerprint changes", () => {
    const guard = new RepairProgressGuard({ maxCycles: 3 });
    const first = computeRepairFingerprint({
      code: "STAGE_NOT_ACCEPTED",
      stage: "smooth",
      packageId: null,
      stateDigest: "sha256:aaa",
    });
    const same = computeRepairFingerprint({
      code: "STAGE_NOT_ACCEPTED",
      stage: "smooth",
      packageId: null,
      stateDigest: "sha256:aaa",
    });
    const changed = computeRepairFingerprint({
      code: "STAGE_NOT_ACCEPTED",
      stage: "smooth",
      packageId: null,
      stateDigest: "sha256:bbb",
    });
    assert.equal(first, same);
    assert.notEqual(first, changed);
    assert.deepEqual(guard.observe(first), { action: "continue" });
    assert.deepEqual(guard.observe(same), { action: "stop-no-progress" });
    assert.deepEqual(guard.observe(changed), { action: "continue" });
    guard.reset();
    assert.deepEqual(guard.observe(first), { action: "continue" });
  });

  // @verifies C004
  it("C004 changes the workspace state digest on real file changes and ignores .conver bookkeeping", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-repair-digest-"));
    try {
      writeFileSync(join(root, "artifact.md"), "first\n");
      const first = computeRepairStateDigest(root);
      assert.equal(computeRepairStateDigest(root), first);
      writeFileSync(join(root, "artifact.md"), "second\n");
      const changed = computeRepairStateDigest(root);
      assert.notEqual(changed, first);
      mkdirSync(join(root, ".conver"), { recursive: true });
      writeFileSync(join(root, ".conver", "state.json"), "{\"tick\":1}");
      assert.equal(computeRepairStateDigest(root), changed);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  // @verifies C004
  it("C004 formats the structured repair audit line", () => {
    const line = formatRepairAuditLine({
      code: "TICKETS_UNREADABLE",
      classification: "mechanical",
      repairId: "repair-corrupt-tickets",
      attempt: 2,
      result: "applied",
    });
    assert.equal(
      line,
      "[repair] code=TICKETS_UNREADABLE classification=mechanical repair=repair-corrupt-tickets attempt=2 result=applied",
    );
  });
});
