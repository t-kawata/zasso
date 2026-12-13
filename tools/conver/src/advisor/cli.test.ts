// cli.test.ts — argument parsing and the read-only CLI contract.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { main, parseAdvisorArgs } from "./cli.js";
import { AdvisorError } from "./types.js";

/** Minimal workspace root for self-check and write tests. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function createMinimalRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "conver-advisor-cli-"));
  writeFileSync(
    join(root, "WORKSPACIFY-TREE-MANIFEST.json"),
    JSON.stringify({ status: "COMPLETE", workspace: { packages: [] } }),
  );
  writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
  writeFileSync(
    join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
    JSON.stringify({ implementationOrder: { levels: [] } }),
  );
  writeFileSync(join(root, "Malfeasance.json"), JSON.stringify({ version: 1, records: [] }));
  return root;
}

describe("parseAdvisorArgs", () => {
  it("parses an advice request", () => {
    const parsed = parseAdvisorArgs([
      "--angle=order,ticket",
      "--purpose=plan",
      "--scope=workspace",
      "--question=what next",
    ]);
    assert.equal(parsed.kind, "advice");
    if (parsed.kind !== "advice") return;
    assert.deepEqual(parsed.request.angles, ["order", "ticket"]);
    assert.equal(parsed.request.purpose, "plan");
    assert.deepEqual(parsed.request.scope, { kind: "workspace" });
    assert.equal(parsed.request.question, "what next");
  });

  it("parses a crossing preset", () => {
    const parsed = parseAdvisorArgs([
      "--preset=crossing",
      "--from=core",
      "--to=store",
      "--reason=StorePortTx",
      "--evidence=contract:core-P0-6",
    ]);
    assert.equal(parsed.kind, "crossing");
    if (parsed.kind !== "crossing") return;
    assert.equal(parsed.crossing.from, "core");
    assert.equal(parsed.crossing.to, "store");
    assert.deepEqual(parsed.crossing.evidence, ["contract:core-P0-6"]);
  });

  it("parses self-check", () => {
    assert.equal(parseAdvisorArgs(["--self-check"]).kind, "self-check");
  });

  it("rejects an unknown angle", () => {
    assert.throws(
      () => parseAdvisorArgs(["--angle=unknown", "--purpose=plan", "--scope=workspace"]),
      (error: unknown) => error instanceof AdvisorError && error.code === "UNSUPPORTED_ANGLE",
    );
  });
});

describe("main", () => {
  it("runs self-check without writes", () => {
    const root = createMinimalRoot();
    const output: string[] = [];
    const code = main(["--self-check"], { root, out: (text) => output.push(text) });
    assert.equal(code, 0);
    assert.ok(output.join("").includes("self-check"));
    assert.equal(existsSync(join(root, ".conver/advisories")), false);
  });

  it("writes only .conver/advisories with --write", () => {
    const root = createMinimalRoot();
    const code = main(
      ["--angle=status", "--purpose=report", "--scope=workspace", "--write"],
      { root, out: () => {} },
    );
    assert.equal(code, 0);
    const advisories = join(root, ".conver/advisories");
    assert.ok(existsSync(advisories));
    assert.equal(readdirSync(advisories).some((name) => name.endsWith(".md")), true);
  });
});
