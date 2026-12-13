// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
// diff.test.ts — C003: protected-state integrity and out-of-scope detection.
import assert from "node:assert/strict";
import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { snapshotWorkspace, verifyWorkspace } from "./diff.js";
import { createCommandScope } from "./scope.js";
import { createScopeWorkspace } from "./test-fixture.js";

/** @verifies C003 — protected files are restored and out-of-scope writes are named. */
describe("post-command diff (C003)", () => {
  it("restores a tampered protected lock file", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(root, ".conver/workspace.lock"), "tampered");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.ok(result.violations.some((violation) => violation.reason === "PROTECTED_STATE"));
    assert.ok(result.restored.includes(".conver/workspace.lock"));
    assert.match(snapshot.protectedContents[".conver/workspace.lock"] ?? "", /"pid":123/);
  });

  it("restores Tickets.json changed during a non-ticket command", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(core, "Tickets.json"), JSON.stringify({ phases: [{ id: 0, tickets: [] }] }));
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.ok(result.violations.some((violation) => violation.reason === "PROTECTED_STATE"));
    assert.ok(result.restored.some((path) => path.endsWith("Tickets.json")));
  });

  it("allows Tickets.json changes during a ticket command", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(core, "Tickets.json"), JSON.stringify({ phases: [{ id: 0, tickets: [] }] }));
    const result = verifyWorkspace(snapshot, root, scope, { command: "/make-ticket" });
    assert.equal(result.violations.some((violation) => violation.reason === "PROTECTED_STATE"), false);
  });

  it("allows an append to .conver-history.jsonl but not a rewrite", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const history = join(core, ".conver-history.jsonl");
    const snapshot = snapshotWorkspace(root, scope);
    appendFileSync(history, '{"event":"start"}\n');
    const appended = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.equal(appended.violations.some((violation) => violation.reason === "PROTECTED_STATE"), false);

    const nextSnapshot = snapshotWorkspace(root, scope);
    writeFileSync(history, "");
    const rewritten = verifyWorkspace(nextSnapshot, root, scope, { command: "/resolve-ticket" });
    assert.ok(rewritten.violations.some((violation) => violation.reason === "PROTECTED_STATE"));
  });

  it("names a new out-of-scope file", () => {
    const { root, core, store } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(store, "src", "port.rs"), "pub trait StorePortTx {}\n");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.ok(result.violations.some((violation) => violation.reason === "OUT_OF_SCOPE"));
  });

  it("accepts a new in-scope file", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(core, "src.rs"), "pub fn ok() {}\n");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.equal(result.violations.length, 0);
  });
});
