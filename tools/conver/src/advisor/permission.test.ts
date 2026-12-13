// permission.test.ts — C004: the ACP permission response stays unattended.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { GrantRegistry, writeGrantRequest } from "./grant.js";
import { createCommandScope } from "./scope.js";
import { createScopeWorkspace } from "./test-fixture.js";
import { decidePermissionResponse } from "../session.js";
import type { PermissionOptionLike } from "../session.js";

const OPTIONS: PermissionOptionLike[] = [
  { optionId: "allow", kind: "allow_once" },
  { optionId: "reject", kind: "reject_once" },
];

/** Write tool call for one absolute path. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function createWriteCall(path: string) {
  return {
    name: "Write",
    kind: "edit",
    locations: [path],
    rawInput: { file_path: path },
  };
}

/** @verifies C004 — in-scope is allowed, protected is rejected, no human prompt. */
describe("permission response (C004)", () => {
  it("allows an in-scope write", () => {
    const { core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const response = decidePermissionResponse(scope, new GrantRegistry(), {
      toolCall: createWriteCall(`${core}/src/a.rs`),
      options: OPTIONS,
    });
    assert.equal(response.outcome, "selected");
    if (response.outcome === "selected") assert.equal(response.optionId, "allow");
  });

  it("rejects a protected write", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const response = decidePermissionResponse(scope, new GrantRegistry(), {
      toolCall: createWriteCall(`${root}/.conver/workspace.lock`),
      options: OPTIONS,
    });
    assert.equal(response.outcome, "selected");
    if (response.outcome === "selected") assert.equal(response.optionId, "reject");
  });

  it("keeps the old allow behavior when no scope is supplied", () => {
    const response = decidePermissionResponse(undefined, new GrantRegistry(), {
      toolCall: createWriteCall("/anything"),
      options: OPTIONS,
    });
    assert.equal(response.outcome, "selected");
    if (response.outcome === "selected") assert.equal(response.optionId, "allow");
  });

  it("cancels when the agent offers no reject option", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const response = decidePermissionResponse(scope, new GrantRegistry(), {
      toolCall: createWriteCall(`${root}/.conver/workspace.lock`),
      options: [{ optionId: "allow", kind: "allow_once" }],
    });
    assert.equal(response.outcome, "cancelled");
  });

  it("loads a grant request written after the registry was created", () => {
    const { root, core, store } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const grants = new GrantRegistry();
    const call = createWriteCall(`${store}/src/port.rs`);
    const before = decidePermissionResponse(scope, grants, { toolCall: call, options: OPTIONS });
    assert.equal(before.outcome, "selected");
    if (before.outcome === "selected") assert.equal(before.optionId, "reject");

    writeGrantRequest(root, {
      to: "store",
      files: [`${store}/src/port.rs`],
      reason: "core P0-6 references StorePortTx",
      evidence: ["contract:core-P0-6"],
    });
    grants.refresh(root);
    const after = decidePermissionResponse(scope, grants, { toolCall: call, options: OPTIONS });
    assert.equal(after.outcome, "selected");
    if (after.outcome === "selected") assert.equal(after.optionId, "allow");
  });
});
