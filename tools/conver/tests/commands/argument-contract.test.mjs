// @verifies C001
// tests/commands/argument-contract.test.mjs
//
// Every conver command owns one argument contract: only the tokens on the
// command's own line are arguments, and text after the first newline is a
// free-form message that must be incorporated.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const COMMAND_DIR = ".claude/commands";
const RULE =
  "> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.\n" +
  "> Free-form text after the first newline is input to incorporate — never a reason to reject.";

const NO_ARGUMENT = [
  "graphify-rfc",
  "boundify-graph",
  "split-to-tickets",
  "crystalize-readme",
  "condense-tickets",
  "condense-workspace",
];
const STRUCTURED = [
  "make-ticket",
  "plan-ticket",
  "start-ticket",
  "review-ticket",
  "resolve-ticket",
  "amend-rfc-up",
  "educe-sequences",
  "grill-me-for-rfc",
  "drill-rfc-down",
];

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function commandFiles() {
  return readdirSync(COMMAND_DIR)
    .filter((file) => file.endsWith(".md"))
    .sort();
}

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function commandText(name) {
  return readFileSync(join(COMMAND_DIR, `${name}.md`), "utf8");
}

/** The tokens a command may treat as arguments: the first line only. */
// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function argumentsOf(prompt, command) {
  const firstLine = prompt.split("\n", 1)[0].trim();
  return firstLine === command ? "" : firstLine.slice(command.length).trim();
}

describe("argument contract", () => {
  it("states the identical rule once in every command", () => {
    const files = commandFiles();
    assert.equal(files.length, 32);
    for (const file of files) {
      const text = readFileSync(join(COMMAND_DIR, file), "utf8");
      assert.equal(text.split(RULE).length - 1, 1, file);
    }
  });

  it("accepts newline free-form as non-argument text", () => {
    assert.equal(argumentsOf("/split-to-tickets\n\nComplete the work.", "/split-to-tickets"), "");
    assert.equal(argumentsOf("/make-ticket\n\nPX-999 is mentioned here", "/make-ticket"), "");
  });

  it("reads only the same-line tokens as structured arguments", () => {
    assert.equal(argumentsOf("/make-ticket PX-999\n\nfree-form", "/make-ticket"), "PX-999");
    assert.equal(argumentsOf("/make-ticket PX-999 extra\n\nfree-form", "/make-ticket"), "PX-999 extra");
  });

  it("names every no-argument command's first-line gate", () => {
    for (const name of NO_ARGUMENT) {
      const text = commandText(name);
      assert.ok(text.includes("ARGUMENT_LINE="), name);
      assert.match(text, /\[ -n "\$ARGUMENT_LINE" \]|\[ -z "\$ARGUMENT_LINE" \]/, name);
      assert.doesNotMatch(text, /\[ -n "\$ARGUMENTS" \]|\[ -z "\$ARGUMENTS" \]/, name);
    }
  });

  it("uses ARGUMENT_LINE for every structured use and keeps no raw ARGUMENTS use", () => {
    for (const name of STRUCTURED) {
      const text = commandText(name);
      assert.match(text, /ARGUMENT_LINE=/, name);
      const raw = text
        .split("\n")
        .filter((line) => line.includes("$ARGUMENTS"))
        .filter((line) => !line.includes('ARGUMENT_LINE="${ARGUMENTS'));
      assert.deepEqual(raw, [], name);
    }
  });
});
