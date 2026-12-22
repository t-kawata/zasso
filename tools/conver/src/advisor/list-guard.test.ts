// @verifies C006
// list-guard.test.ts — PX-531 additive workspace-wide/multi-root guard policies.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GrantRegistry } from "./grant.js";
import { createListCommandScope, decideToolCall } from "./scope.js";
import type { ToolCallView } from "./scope.js";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function editCall(location: string): ToolCallView {
  return { name: "Edit", kind: "edit", locations: [location], rawInput: { file_path: location } };
}

describe("list guard policy PX-531", () => {
  it("C006: workspace-wide policy allows cross-package writes and rejects .conver protected state", () => {
    const scope = createListCommandScope("/ws/crates/a", "/amend-rfc-up", {
      kind: "workspace-wide",
      workspaceRoot: "/ws",
      allowCrossPackageTicketWrites: true,
    });
    const cross = decideToolCall(
      scope,
      editCall("/ws/crates/b/Tickets.json"),
      new GrantRegistry(),
    );
    assert.equal(cross.verdict, "allow");
    const protectedConver = decideToolCall(
      scope,
      editCall("/ws/.conver/sessions/s.json"),
      new GrantRegistry(),
    );
    assert.equal(protectedConver.verdict, "reject");
    assert.equal(protectedConver.reason, "PROTECTED_STATE");
  });

  it("C006: multi-root policy allows target workspace writes outside invocation cwd", () => {
    const scope = createListCommandScope("/tmp/run", "/prepare-conver-update", {
      kind: "multi-root",
      workspaceRoots: ["/ws1", "/ws2"],
      allowCrossPackageTicketWrites: true,
    });
    const target = decideToolCall(
      scope,
      editCall("/ws2/CONVER-UPDATE-CANDIDATES.json"),
      new GrantRegistry(),
    );
    assert.equal(target.verdict, "allow");
    const outside = decideToolCall(scope, editCall("/other/file.txt"), new GrantRegistry());
    assert.equal(outside.verdict, "reject");
    assert.equal(outside.reason, "OUT_OF_SCOPE");
  });

  it("C006: existing package policy behavior is unchanged", () => {
    const scope = createListCommandScope("/ws/crates/a", "/explain-seed", {
      kind: "package",
    });
    const cross = decideToolCall(scope, editCall("/ws/crates/b/src/lib.rs"), new GrantRegistry());
    assert.equal(cross.verdict, "reject");
    assert.equal(cross.reason, "OUT_OF_SCOPE");
  });
});
