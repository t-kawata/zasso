// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
// grant.test.ts — C002: automatic, provisional and retroactive grants.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { GrantRegistry, loadGrants, writeGrantRequest } from "./grant.js";
import { createScopeWorkspace } from "./test-fixture.js";

/** @verifies C002 — the grant lifecycle never requires a human and records its kind. */
describe("grant registry (C002)", () => {
  it("auto-grants an evidence-backed request", () => {
    const registry = new GrantRegistry();
    const grant = registry.request({
      to: "store",
      files: ["/ws/crates/store/src/port.rs"],
      reason: "core P0-6 references StorePortTx",
      evidence: ["contract:core-P0-6"],
    });
    assert.equal(grant.kind, "automatic");
    assert.equal(registry.allows("/ws/crates/store/src/port.rs"), true);
  });

  it("records a provisional grant when evidence is absent", () => {
    const registry = new GrantRegistry();
    const grant = registry.request({
      to: "store",
      files: ["/ws/crates/store/src/b.rs"],
      reason: "exploratory",
      evidence: [],
    });
    assert.equal(grant.kind, "provisional");
    assert.equal(registry.allows("/ws/crates/store/src/b.rs"), true);
  });

  it("records a retroactive grant for work already performed", () => {
    const registry = new GrantRegistry();
    const grant = registry.request({
      to: "store",
      files: ["/ws/crates/store/src/c.rs"],
      reason: "already written",
      evidence: [],
      alreadyChanged: true,
    });
    assert.equal(grant.kind, "retroactive");
  });

  it("allows a file under a granted path but not a sibling", () => {
    const registry = new GrantRegistry();
    registry.request({
      to: "store",
      files: ["/ws/crates/store/src"],
      reason: "store source",
      evidence: ["ticket:P0-1"],
    });
    assert.equal(registry.allows("/ws/crates/store/src/port.rs"), true);
    assert.equal(registry.allows("/ws/crates/store/tests/port.rs"), false);
  });

  it("rejects an invalid request", () => {
    const registry = new GrantRegistry();
    assert.throws(() => registry.request({ to: "", files: ["/x"], reason: "r", evidence: [] }));
    assert.throws(() => registry.request({ to: "store", files: [], reason: "r", evidence: [] }));
    assert.throws(() => registry.request({ to: "store", files: ["/x"], reason: "", evidence: [] }));
  });

  it("loads request files from .conver/grants", () => {
    const { root, store } = createScopeWorkspace();
    writeGrantRequest(root, {
      to: "store",
      files: [`${store}/src/port.rs`],
      reason: "core P0-6 references StorePortTx",
      evidence: ["contract:core-P0-6"],
    });
    const registry = new GrantRegistry();
    registry.refresh(root);
    assert.equal(registry.allows(`${store}/src/port.rs`), true);
    assert.equal(loadGrants(root).list().length, 1);
  });
});
