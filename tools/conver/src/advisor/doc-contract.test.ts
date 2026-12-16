// doc-contract.test.ts — the skill and CLAUDE.md cross-workspace guidance contract.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const ADVISOR_MARKER = "## conver-project-advisor — MUST";

// @verifies C006
// [::TICKET::] PX-520 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-520 --for-spec --no-implementation-order`.
describe("cross-workspace guidance documentation", () => {
  it("documents detection, root targeting, cache and the peer adviser in SKILL.md", () => {
    const skill = readFileSync(
      path.join(REPO_ROOT, ".claude/skills/conver-project-advisor/SKILL.md"),
      "utf8",
    );
    for (const term of ["--workspace-of", "--root", "~/.conver/workspaces.json", "peer"]) {
      assert.ok(skill.includes(term), `SKILL.md missing ${term}`);
    }
  });

  it("keeps both CLAUDE.md advisor sections identical and terse", () => {
    const rootClaude = readFileSync(path.join(REPO_ROOT, "CLAUDE.md"), "utf8");
    const dotClaude = readFileSync(path.join(REPO_ROOT, ".claude/CLAUDE.md"), "utf8");
    const rootIndex = rootClaude.indexOf(ADVISOR_MARKER);
    const dotIndex = dotClaude.indexOf(ADVISOR_MARKER);
    assert.ok(rootIndex >= 0 && dotIndex >= 0);
    const rootSection = rootClaude.slice(rootIndex);
    const dotSection = dotClaude.slice(dotIndex);

    assert.equal(rootSection, dotSection);
    assert.ok(rootSection.includes("--workspace-of"));
    assert.ok(rootSection.includes("--root="));
    assert.equal(rootSection.includes(["", "Users", ""].join("/")), false);
    const guidance = rootSection
      .split("\n")
      .find((line) => line.includes("External directory reference")) ?? "";
    assert.ok(guidance.length > 0 && guidance.length < 400);
  });
});
