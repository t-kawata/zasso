// residue-convergence.test.mjs — build/provenance and generic-policy guards for PX-529.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

// @verifies C008
// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
describe("residue convergence build provenance", () => {
  it("carries PX-529 provenance in the checked-in bundle and documents the policy", () => {
    const bundle = fs.readFileSync(
      path.join(ROOT, ".claude/scripts/conver/conver.js"),
      "utf8",
    );
    assert.match(bundle, /PX-529 changes/);
    const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
    assert.match(readme, /Residue resolution convergence \(PX-529\)/);
    const policy = fs.readFileSync(
      path.join(ROOT, ".claude/scripts/drill-rfc-down/lib/residue-lifecycle.mjs"),
      "utf8",
    );
    assert.equal(/gaia-network|doors-conformance|rtx-connector|p2pbx|lowma|shyme\//.test(policy), false);
  });
});

// @verifies C008
describe("residue convergence bundle freshness", () => {
  it("passes the bundle freshness check against the checked-in source", () => {
    const result = spawnSync(process.execPath, ["tests/check-bundle-fresh.mjs"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });
});
