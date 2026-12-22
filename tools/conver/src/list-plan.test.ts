// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
// @verifies C002
// list-plan.test.ts — PX-531 list JSON schema, validation and messages composition.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  composeEntryPrompt,
  computeListDigest,
  ListPlanError,
  loadListPlan,
  validateListPlan,
} from "./list-plan.js";
import type { ListPlanIo } from "./list-plan.js";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function fixtureIo(): Partial<ListPlanIo> {
  return {
    homeDir: () => "/home/operator",
    exists: (file) => file === "/home/operator/shyme/loom" || file === "/tmp/list.json",
    isDirectory: (file) => file === "/home/operator/shyme/loom",
    readFile: () => JSON.stringify({
      schemaVersion: 1,
      entries: [{ cwd: "~/shyme/loom", prompt: "/workspacify-expand doc.md", messages: ["a", "b\nc"] }],
    }),
  };
}

describe("list-plan PX-531", () => {
  it("C002: expands ~, validates cwd and composes messages with newline", () => {
    const plan = validateListPlan(
      {
        schemaVersion: 1,
        entries: [{
          id: "e1",
          cwd: "~/shyme/loom",
          prompt: "/workspacify-expand doc.md",
          messages: ["first", "line1\nline2"],
        }],
      },
      { sourcePath: "/tmp/list.json", io: fixtureIo() },
    );
    assert.equal(plan.entries[0].cwd, "/home/operator/shyme/loom");
    assert.equal(
      plan.entries[0].effectivePrompt,
      "/workspacify-expand doc.md\nfirst\nline1\nline2",
    );
    assert.equal(plan.entries[0].id, "e1");
    assert.equal(plan.entries[0].commandName, "/workspacify-expand");
  });

  it("C002: preserves order, empty messages and prompt-only composition", () => {
    assert.equal(composeEntryPrompt("/amend-rfc-up", []), "/amend-rfc-up");
    const plan = validateListPlan(
      {
        schemaVersion: 1,
        entries: [
          { cwd: "~/shyme/loom", prompt: "plain a", messages: [] },
          { cwd: "~/shyme/loom", prompt: "plain b", messages: ["m"] },
        ],
      },
      { sourcePath: "/tmp/list.json", io: fixtureIo() },
    );
    assert.deepEqual(plan.entries.map((entry) => entry.prompt), ["plain a", "plain b"]);
    assert.equal(plan.entries[1].effectivePrompt, "plain b\nm");
    assert.equal(plan.digest, computeListDigest(plan.entries));
  });

  it("C002: rejects malformed schema, unknown keys, relative cwd and bad messages", () => {
    const options = { sourcePath: "/tmp/list.json", io: fixtureIo() };
    const badCases: unknown[] = [
      { schemaVersion: 2, entries: [] },
      { schemaVersion: 1, entries: [] },
      { schemaVersion: 1, entries: [{ cwd: "relative/path", prompt: "x" }] },
      { schemaVersion: 1, entries: [{ cwd: "/missing", prompt: "x" }] },
      { schemaVersion: 1, entries: [{ cwd: "~/shyme/loom", prompt: "" }] },
      { schemaVersion: 1, entries: [{ cwd: "~/shyme/loom", prompt: "x", messages: [1] }] },
      { schemaVersion: 1, entries: [{ cwd: "~/shyme/loom", prompt: "x", messages: [""] }] },
      { schemaVersion: 1, entries: [{ cwd: "~/shyme/loom", prompt: "x", extra: true }] },
      { schemaVersion: 1, extra: true, entries: [{ cwd: "~/shyme/loom", prompt: "x" }] },
      {
        schemaVersion: 1,
        entries: [
          { id: "dup", cwd: "~/shyme/loom", prompt: "a" },
          { id: "dup", cwd: "~/shyme/loom", prompt: "b" },
        ],
      },
    ];
    for (const raw of badCases) {
      assert.throws(() => validateListPlan(raw, options), (error: unknown) => error instanceof ListPlanError);
    }
  });

  it("C002: loadListPlan reads JSON and reports parse errors as ListPlanError", () => {
    const plan = loadListPlan("/tmp/list.json", fixtureIo());
    assert.equal(plan.entries.length, 1);
    assert.equal(plan.sourcePath, "/tmp/list.json");
    assert.throws(
      () => loadListPlan("/tmp/list.json", { ...fixtureIo(), readFile: () => "{" }),
      (error: unknown) => error instanceof ListPlanError && error.code === "LIST_INVALID_JSON",
    );
  });
});
