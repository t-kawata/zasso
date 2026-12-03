// tests/workspacify-allocate/unit/allocate-policy.test.mjs
//
// The decisions policy reaches the allocate manifest, where the API gate reads it.
// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildAllocateManifest } from "../../../.claude/scripts/workspacify-allocate/lib/allocate-manifest.mjs";

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function build(review) {
  const manifest = {
    workspace: { packages: [] },
    integrity: { manifest_hash: null },
    input: { spec_path: null, source_hash: null },
  };
  const proof = {
    parsedByPackage: new Map(),
    contractIndex: new Map(),
    graph: {},
    violations: null,
    order: { serial: [], levels: [] },
    coverageProof: null,
  };
  return buildAllocateManifest({
    manifestRef: {
      manifest,
      manifestPath: "/ws/WORKSPACIFY-TREE-MANIFEST.json",
      manifestDir: "/ws",
    },
    plan: { relativeDirs: [] },
    proof,
    review: { selfGrill: { record: null, residual: [] }, ...review },
  });
}

describe("allocate dependency boundary policy", () => {
  it("carries the declared policy into the manifest", () => {
    const manifest = build({
      dependencyBoundaryPolicy: { lower_tier_exempt: true, ground: "earlier wave vocabulary" },
    });
    assert.deepEqual(manifest.dependency_boundary_policy, {
      lower_tier_exempt: true,
      ground: "earlier wave vocabulary",
    });
  });

  it("omits the field when the decisions declare no policy", () => {
    const manifest = build({});
    assert.equal("dependency_boundary_policy" in manifest, false);
  });

  it("the decisions schema accepts the policy shape", () => {
    const schema = JSON.parse(
      readFileSync(
        ".claude/scripts/workspacify-allocate/schemas/workspacify-allocate-decisions.schema.json",
        "utf8",
      ),
    );
    assert.deepEqual(schema.properties.dependency_boundary_policy.required, [
      "lower_tier_exempt",
      "ground",
    ]);
  });
});
