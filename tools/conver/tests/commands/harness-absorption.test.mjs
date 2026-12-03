// @verifies C003
// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
// tests/commands/harness-absorption.test.mjs
//
// Generic fixes found in the crystal, rtx and loom runs return to the conver
// source. Each one must keep its named decision and carry no project residue.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ABSORBED = [
  [".claude/scripts/crystalize-readme/collect-evidence.js", /fromHomeRelative\(\s*sourceFile/],
  [".claude/scripts/crystalize-readme/discover-boundary.js", /unitSpecificity/],
  [".claude/scripts/crystalize-readme/emit-readme-skeleton.js", /normalizeHeading/],
  [".claude/scripts/rfc-graph/project-boundary-contracts.js", /HIGH_CONTRACT_ID_BASE/],
  [".claude/scripts/rfc-graph/verify-formula-file-coverage.js", /PROSE_KINDS/],
  [".claude/scripts/shared-obligations/predicates.mjs", /notApplicable/],
  [".claude/skills/rust-interface-law/scripts/lib/autoconfig.mjs", /INTERFACE_ALIASES/],
  [".claude/scripts/rfc-graph/boundify-graph-to-dirs.js", /alignNodeDirectoriesWithTree/],
  [".claude/scripts/rfc-graph/boundify-tree.js", /carriesFormula/],
  [".claude/scripts/shared-obligations/evidence-writer.mjs", /READ:ADVERSARIAL/],
  [".claude/scripts/shared-obligations/registry.mjs", /statesColumns/],
  [".claude/scripts/workspacify-allocate/lib/allocate-manifest.mjs", /dependency_boundary_policy/],
];

describe("harness absorption", () => {
  it("carries every absorbed decision", () => {
    for (const [file, marker] of ABSORBED) {
      const body = readFileSync(file, "utf8");
      assert.match(body, marker, file);
    }
  });

  it("carries no project ticket key or environment path", () => {
    for (const [file] of ABSORBED) {
      const body = readFileSync(file, "utf8");
      assert.doesNotMatch(body, /P0-\d+/, file);
      assert.doesNotMatch(body, /\/Users\/sh\d+/, file);
    }
  });
});
