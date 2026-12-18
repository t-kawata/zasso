// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
// @verifies C002
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { buildDiagnostic, LoopRepairError } from "./error.js";
import {
  failureInputOf,
  resolveFailurePolicy,
} from "./failure-policy.js";

/** The internal codes the watcher can observe without a provider failure. */
const INTERNAL_CODES = [
  "IMPLEMENTATION_NOT_SETTLED",
  "SCOPE_VIOLATION",
  "OUT_OF_SCOPE",
  "TICKETS_UNREADABLE",
  "TICKET_READ_ERROR",
  "MISSING_TICKETS",
  "INVALID_TICKET_STATUS",
  "FIND_ROUND_LIMIT",
  "STAGE_NOT_ADVANCING",
  "STALE_SCOPE",
  "STALE_SELECTION",
  "MISSING_RUNTIME_DEPENDENCY",
  "CHECKPOINT_REFUSED",
  "DRILL_WITHOUT_CRYSTALIZE",
  "ESCALATION_EXHAUSTED",
];

describe("resolveFailurePolicy (C002)", () => {
  it("maps every internal code to wait=false with a named repair", () => {
    for (const code of INTERNAL_CODES) {
      const policy = resolveFailurePolicy({ code, message: "timeout network lock contract" });
      assert.equal(policy.wait, false, code);
      assert.equal(policy.kind, "internal", code);
      assert.notEqual(policy.repair, "backoff", code);
    }
  });

  it("maps transport failures to wait=true", () => {
    assert.equal(resolveFailurePolicy({ code: "COMMAND_TIMEOUT", message: "timed out" }).wait, true);
    assert.equal(resolveFailurePolicy({ code: null, message: "ACP connection closed" }).wait, true);
    assert.equal(resolveFailurePolicy({ code: null, message: "API Error: Server error mid-response" }).wait, true);
    assert.equal(resolveFailurePolicy({ code: null, message: "Internal error: API Error" }).wait, true);
    assert.equal(resolveFailurePolicy({ code: null, message: "Internal error: boom" }).wait, false);
  });

  it("lets an internal code win over adversarial message text", () => {
    const policy = resolveFailurePolicy({
      code: "SCOPE_VIOLATION",
      message: "timeout network lock connect initialize",
    });
    assert.equal(policy.wait, false);
    assert.equal(policy.repair, "guard-repair");
  });

  it("treats a checkpoint network failure as transport and a refusal as an internal hard stop", () => {
    assert.equal(
      resolveFailurePolicy({ code: "CHECKPOINT_PUSH_FAILED", message: "PUSH_FAILED: network down" }).wait,
      true,
    );
    const refusal = resolveFailurePolicy({ code: "CHECKPOINT_PUSH_FAILED", message: "refused: SECRET_CONTENT" });
    assert.equal(refusal.wait, false);
    assert.equal(refusal.repair, "isolate");
  });

  it("routes an unknown internal error to repair and waits for an unknown transport error", () => {
    const unknown = resolveFailurePolicy({ code: null, message: "unexpected internal state" });
    assert.equal(unknown.repair, "directive-retry");
    assert.equal(unknown.wait, false);
    assert.equal(resolveFailurePolicy({ code: null, message: "connect ECONNREFUSED" }).wait, true);
  });

  it("routes repairable internal codes to directive retry and keeps only hard-stop codes isolated", () => {
    for (const code of ["STAGE_NOT_ADVANCING", "ESCALATION_EXHAUSTED", "FIND_ROUND_LIMIT", "LOCK_WRITE_FAILED", "MISSING_STAGE_INPUT"]) {
      assert.equal(resolveFailurePolicy({ code, message: "repair" }).repair, "directive-retry", code);
    }
    for (const code of ["SELECTION_BLOCKED", "ORDER_CROSSING", "STALE_SCOPE", "SESSION_LOCKED", "MISSING_RUNTIME_DEPENDENCY"]) {
      assert.equal(resolveFailurePolicy({ code, message: "stop" }).repair, "isolate", code);
    }
  });
});

describe("failureInputOf", () => {
  it("reads the diagnostic code from a LoopRepairError", () => {
    const error = new LoopRepairError(buildDiagnostic({
      code: "FIND_ROUND_LIMIT",
      problem: "find ran too many times",
      cause: "bound spent",
      why: "no convergence",
      remedy: "repair the input",
      recheck: "a new find changes the set",
    }));
    const input = failureInputOf(error);
    assert.equal(input.code, "FIND_ROUND_LIMIT");
    assert.match(input.message, /find ran/);
  });

  it("reads a stable code from a plain error and falls back to the message", () => {
    const coded = Object.assign(new Error("boom"), { code: "SCOPE_VIOLATION" });
    assert.equal(failureInputOf(coded).code, "SCOPE_VIOLATION");
    assert.equal(failureInputOf("plain text").code, null);
    assert.equal(failureInputOf("plain text").message, "plain text");
  });
});
