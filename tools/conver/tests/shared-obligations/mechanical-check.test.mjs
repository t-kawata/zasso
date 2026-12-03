// tests/shared-obligations/mechanical-check.test.mjs
//
// The check-status layer is the authority on notApplicable and vacuous.
// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classifyMechanicalCheck } from "../../.claude/scripts/shared-obligations/predicates.mjs";

describe("classifyMechanicalCheck", () => {
  it("a notApplicable check closes as not applicable with its reason", () => {
    const result = classifyMechanicalCheck({
      subCheck: {
        id: "S3.status-initial-unknown",
        status: "notApplicable",
        reason: "no initial status is declared",
        evaluatedClaims: 0,
      },
    });
    assert.equal(result.state, "not_applicable");
    assert.equal(result.code, null);
    assert.equal(result.reason, "no initial status is declared");
  });

  it("a declaration check that executed zero facts closes", () => {
    const result = classifyMechanicalCheck({
      subCheck: { id: "S5.precondition-not-implied", status: "executed", evaluatedClaims: 0 },
    });
    assert.equal(result.state, "closed");
    assert.equal(result.code, null);
  });

  it("a vacuous check stays open", () => {
    const result = classifyMechanicalCheck({
      subCheck: { id: "S1.duplicate-id", status: "vacuous", evaluatedClaims: 0 },
    });
    assert.equal(result.state, "open");
    assert.equal(result.code, "VACUOUS");
  });

  it("a blocked check stays open with its surface", () => {
    const result = classifyMechanicalCheck({
      subCheck: {
        id: "S3.status-initial-unknown",
        status: "blocked",
        reason: "missing surface",
        evaluatedClaims: 0,
      },
    });
    assert.equal(result.state, "open");
    assert.equal(result.code, "BLOCKED_SURFACE");
  });

  it("a check with a finding stays open", () => {
    const result = classifyMechanicalCheck({
      subCheck: { id: "S1.duplicate-id", status: "executed", evaluatedClaims: 3 },
      findings: [{ code: "S1.duplicate-id" }],
    });
    assert.equal(result.state, "open");
    assert.equal(result.code, "FINDING");
  });
});
