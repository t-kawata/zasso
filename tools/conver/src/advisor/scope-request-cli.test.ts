// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
// scope-request-cli.test.ts — C002: the agent-facing grant request channel.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { parseScopeRequestArgs, writeGrantRequest } from "./scope-request-cli.js";
import { createScopeWorkspace } from "./test-fixture.js";

/** @verifies C002 — the request is parsed and written under .conver/grants. */
describe("scope-request CLI (C002)", () => {
  it("parses a request with evidence", () => {
    const request = parseScopeRequestArgs([
      "--to=store",
      "--files=/ws/crates/store/src/port.rs",
      "--reason=core P0-6 references StorePortTx",
      "--evidence=contract:core-P0-6",
    ]);
    assert.equal(request.to, "store");
    assert.deepEqual(request.files, ["/ws/crates/store/src/port.rs"]);
    assert.deepEqual(request.evidence, ["contract:core-P0-6"]);
  });

  it("writes the request under .conver/grants", () => {
    const { root } = createScopeWorkspace();
    const file = writeGrantRequest(root, {
      to: "store",
      files: [`${root}/crates/store/src/port.rs`],
      reason: "core P0-6 references StorePortTx",
      evidence: ["contract:core-P0-6"],
    });
    assert.ok(existsSync(file));
    assert.ok(file.includes(`${join(".conver", "grants")}`));
    const parsed = JSON.parse(readFileSync(file, "utf8")) as { to: string };
    assert.equal(parsed.to, "store");
    assert.equal(readdirSync(join(root, ".conver", "grants")).length, 1);
  });

  it("rejects a request without a reason", () => {
    assert.throws(() => parseScopeRequestArgs(["--to=store", "--files=/x"]));
  });
});
