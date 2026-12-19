// @verifies C001
// workspace-outputs.test.ts — command-scoped workspace-root artifact contracts.
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

import {
  WORKSPACE_OUTPUT_CONTRACTS,
  commandNameOf,
  validateImplementationOrderSidecar,
  validateSmoothVerdictReceipt,
  workspaceOutputContractsFor,
} from "./workspace-outputs.js";
import { createScopeWorkspace } from "./test-fixture.js";

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));

/** A valid implementation-order document for the two-package fixture tree. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function validOrderDocument(): string {
  return JSON.stringify({
    schemaVersion: 1,
    buildOrder: { levels: [["pkg-0001"], ["pkg-0002"]] },
    implementationOrder: { levels: [["pkg-0001"], ["pkg-0002"]] },
    prerequisites: [],
  });
}

/** A valid smooth-verdict receipt for the two-package fixture tree. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function validVerdictDocument(): string {
  return JSON.stringify({
    schemaVersion: 4,
    verdictPass: true,
    formulaCompleteness: { status: "pass" },
    statusDigest: "a".repeat(64),
    inputDigest: "b".repeat(64),
    artifactDigest: "c".repeat(64),
    worklistDigest: "d".repeat(64),
    viewDigests: { "pkg-0001": "e".repeat(64), "pkg-0002": "f".repeat(64) },
    mapDigests: { "pkg-0001": "1".repeat(64), "pkg-0002": "2".repeat(64) },
    formulaDigests: { "pkg-0001": null, "pkg-0002": "3".repeat(64) },
  });
}

describe("workspace output contracts (C001)", () => {
  // @verifies C001
  it("maps only exact documented commands and root artifact paths to contracts", () => {
    const { root } = createScopeWorkspace();
    const split = workspaceOutputContractsFor("/split-to-tickets");
    assert.equal(split.length, 1);
    assert.equal(split[0]?.relativePath, "WORKSPACIFY-IMPLEMENTATION-ORDER.json");
    const condense = workspaceOutputContractsFor("/condense-tickets");
    assert.equal(condense.length, 1);
    assert.equal(condense[0]?.relativePath, "WORKSPACIFY-IMPLEMENTATION-ORDER.json");
    const graphify = workspaceOutputContractsFor("/graphify-rfc");
    assert.equal(graphify.length, 1);
    assert.equal(graphify[0]?.relativePath, "SMOOTH-VERDICT.json");
    assert.deepEqual(workspaceOutputContractsFor("/make-ticket"), []);
    assert.deepEqual(workspaceOutputContractsFor("/unknown-command"), []);
    assert.equal(commandNameOf("/split-to-tickets --evolve\nignored prompt text"), "/split-to-tickets");
    assert.equal(commandNameOf("   "), "");
    assert.equal(WORKSPACE_OUTPUT_CONTRACTS.length >= 3, true);
    assert.equal(validateImplementationOrderSidecar(root, validOrderDocument()), true);
  });

  // @verifies C001
  it("accepts a valid order sidecar and rejects malformed, duplicate, unknown or incomplete package sets", () => {
    const { root } = createScopeWorkspace();
    const valid = validOrderDocument();
    assert.equal(validateImplementationOrderSidecar(root, valid), true);
    assert.equal(
      validateImplementationOrderSidecar(
        root,
        JSON.stringify({ implementationOrder: { levels: [["pkg-0001"], ["pkg-0002"]] } }),
      ),
      true,
    );
    assert.equal(validateImplementationOrderSidecar(root, "{truncated"), false);
    assert.equal(validateImplementationOrderSidecar(root, "[]"), false);
    assert.equal(
      validateImplementationOrderSidecar(
        root,
        JSON.stringify({ implementationOrder: { levels: [["pkg-0001", "pkg-0001"]] } }),
      ),
      false,
    );
    assert.equal(
      validateImplementationOrderSidecar(
        root,
        JSON.stringify({ implementationOrder: { levels: [["pkg-0001"], ["pkg-9999"]] } }),
      ),
      false,
    );
    assert.equal(
      validateImplementationOrderSidecar(
        root,
        JSON.stringify({ implementationOrder: { levels: [["pkg-0001"]] } }),
      ),
      false,
    );
    assert.equal(
      validateImplementationOrderSidecar(
        root,
        JSON.stringify({ implementationOrder: { levels: [] } }),
      ),
      false,
    );
    assert.equal(
      validateImplementationOrderSidecar(
        root,
        JSON.stringify({ implementationOrder: { levels: "pkg-0001" } }),
      ),
      false,
    );
    assert.equal(
      validateImplementationOrderSidecar(
        root,
        JSON.stringify({
          implementationOrder: { levels: [["pkg-0001"], ["pkg-0002"]] },
          buildOrder: { levels: [["pkg-0001"]] },
        }),
      ),
      false,
    );
    assert.equal(
      validateImplementationOrderSidecar(
        root,
        JSON.stringify({
          schemaVersion: "one",
          implementationOrder: { levels: [["pkg-0001"], ["pkg-0002"]] },
        }),
      ),
      false,
    );
    assert.equal(validateImplementationOrderSidecar(join(root, "missing-root"), valid), false);
  });

  // @verifies C001
  it("fails closed when the tree manifest is unreadable", () => {
    const { root } = createScopeWorkspace();
    rmSync(join(root, "WORKSPACIFY-TREE-MANIFEST.json"));
    assert.equal(validateImplementationOrderSidecar(root, validOrderDocument()), false);
  });

  // @verifies C001
  it("validates smooth verdict receipts and rejects non-pass, incomplete or malformed documents", () => {
    const { root } = createScopeWorkspace();
    const valid = validVerdictDocument();
    assert.equal(validateSmoothVerdictReceipt(root, valid), true);
    const parsed = JSON.parse(valid) as Record<string, unknown>;
    assert.equal(
      validateSmoothVerdictReceipt(root, JSON.stringify({ ...parsed, verdictPass: false })),
      false,
    );
    assert.equal(
      validateSmoothVerdictReceipt(
        root,
        JSON.stringify({ ...parsed, formulaCompleteness: { status: "missing" } }),
      ),
      false,
    );
    assert.equal(
      validateSmoothVerdictReceipt(root, JSON.stringify({ ...parsed, statusDigest: "" })),
      false,
    );
    assert.equal(
      validateSmoothVerdictReceipt(root, JSON.stringify({ ...parsed, viewDigests: [] })),
      false,
    );
    assert.equal(
      validateSmoothVerdictReceipt(root, JSON.stringify({ ...parsed, mapDigests: { "pkg-0001": 4 } })),
      false,
    );
    assert.equal(validateSmoothVerdictReceipt(root, "{truncated"), false);
    assert.equal(validateSmoothVerdictReceipt(root, "null"), false);
  });

  // @verifies C001
  it("keeps contract resolution and validation read-only", () => {
    const { root, core } = createScopeWorkspace();
    const manifestPath = join(root, "WORKSPACIFY-TREE-MANIFEST.json");
    const beforeManifest = readFileSync(manifestPath, "utf8");
    const beforeTickets = readFileSync(join(core, "Tickets.json"), "utf8");
    assert.equal(validateImplementationOrderSidecar(root, validOrderDocument()), true);
    assert.equal(validateSmoothVerdictReceipt(root, validVerdictDocument()), true);
    assert.equal(readFileSync(manifestPath, "utf8"), beforeManifest);
    assert.equal(readFileSync(join(core, "Tickets.json"), "utf8"), beforeTickets);
  });

  // @verifies C006
  it("keeps the new contract module generic with no workspace names or write-root widening", () => {
    const sourcePath = join(MODULE_DIR, "..", "..", "src", "advisor", "workspace-outputs.ts");
    const source = readFileSync(sourcePath, "utf8");
    const forbiddenWorkspaceNames = ["gaia", "crystal", "doors", "rtx", "loom", "p2pbx", "lowma"];
    assert.equal(forbiddenWorkspaceNames.some((name) => source.includes(name)), false);
    assert.equal(source.includes("writeRoots"), false);
    assert.equal(/console\.(log|debug)|debugger/.test(source), false);
  });
});
