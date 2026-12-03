// @verifies C002
// tests/commands/argument-preflight.test.mjs
//
// The shell extraction is the same in every preflight: ARGUMENTS is the whole
// message, ARGUMENT_LINE is its first line. Only that line may be rejected.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const COMMAND_DIR = ".claude/commands";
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
];

const EXTRACT = 'ARGUMENT_LINE="${ARGUMENTS%%$\'\\n\'*}"; printf "%s" "$ARGUMENT_LINE"';

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function extract(argumentsText) {
  const result = spawnSync("bash", ["-c", EXTRACT], {
    encoding: "utf8",
    env: { ...process.env, ARGUMENTS: argumentsText },
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
function text(name) {
  return readFileSync(join(COMMAND_DIR, `${name}.md`), "utf8");
}

describe("argument preflight", () => {
  it("turns a newline message into an empty argument line", () => {
    assert.equal(extract("\n\nComplete the work across packages."), "");
    assert.equal(extract(""), "");
  });

  it("keeps a same-line token as the argument line", () => {
    assert.equal(extract("PX-999\n\nfree-form"), "PX-999");
    assert.equal(extract("PX-999 extra\n\nfree-form"), "PX-999 extra");
  });

  it("rejects only the same-line token in every no-argument command", () => {
    for (const name of NO_ARGUMENT) {
      const body = text(name);
      assert.ok(body.includes("ARGUMENT_LINE="), name);
      assert.match(body, /\[ -n "\$ARGUMENT_LINE" \]|\[ -z "\$ARGUMENT_LINE" \]/, name);
    }
  });

  it("parses a structured key from the first line only", () => {
    for (const name of STRUCTURED) {
      const body = text(name);
      assert.ok(body.includes('--ticket-key="$ARGUMENT_LINE"'), name);
      assert.equal(body.includes('--ticket-key="$ARGUMENTS"'), false, name);
    }
  });
});
