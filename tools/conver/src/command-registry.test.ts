// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
// @verifies C003
// command-registry.test.ts — PX-531 complete command registry and exact slash prefix detection.
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  classifyPrompt,
  EXCLUDED_COMMANDS,
  findCommandSpec,
  firstCommandToken,
  listRegisteredCommands,
} from "./command-registry.js";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
describe("command registry PX-531", () => {
  it("C003: registers exactly the 30 commands except plan, sessions and skill-health", () => {
    const names = readdirSync(path.join(PROJECT_ROOT, ".claude", "commands"))
      .filter((file) => file.endsWith(".md"))
      .map((file) => `/${file.replace(/\.md$/, "")}`)
      .filter((name) => !EXCLUDED_COMMANDS.includes(name as never))
      .sort();
    const registered = listRegisteredCommands().map((spec) => spec.name).sort();
    assert.equal(registered.length, 30);
    assert.deepEqual(registered, names);
    assert.ok(!registered.includes("/plan"));
    assert.ok(!registered.includes("/sessions"));
    assert.ok(!registered.includes("/skill-health"));
  });

  it("C003: exact first-line first-token matching rejects prefixes and routes arbitrary prompts", () => {
    assert.equal(firstCommandToken("/explain-seed extra\nfree text"), "/explain-seed");
    assert.equal(classifyPrompt("/explain-seed").kind, "registered");
    assert.equal(classifyPrompt("/explain-seed extra\nfree text").kind, "registered");
    assert.equal(classifyPrompt("/explain-seedFOO").kind, "arbitrary");
    assert.equal(classifyPrompt("/plan").kind, "excluded");
    assert.equal(classifyPrompt("plain arbitrary message").kind, "arbitrary");
    assert.equal(classifyPrompt("\n/sessions").kind, "arbitrary");
  });

  it("C003: maps directory scope, stage and completion metadata", () => {
    assert.equal(findCommandSpec("/explain-seed")?.stage, "explain");
    assert.equal(findCommandSpec("/explain-seed")?.directoryScope, "package");
    assert.equal(findCommandSpec("/amend-rfc-up")?.directoryScope, "package");
    assert.equal(findCommandSpec("/amend-rfc-up")?.guardPolicy, "workspace-wide");
    assert.equal(findCommandSpec("/educe-sequences")?.directoryScope, "workspace");
    assert.equal(findCommandSpec("/workspacify-expand")?.directoryScope, "workspace");
    assert.equal(findCommandSpec("/prepare-conver-update")?.directoryScope, "workspace");
    assert.equal(findCommandSpec("/suggest-min-tickets")?.directoryScope, "any");
    assert.equal(findCommandSpec("/suggest-min-tickets")?.completion, "response-terminal");
    assert.equal(findCommandSpec("/unknown"), null);
  });
});
