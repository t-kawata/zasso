#!/usr/bin/env node
// @verifies C002
// @verifies C004

/**
 * Tests for the --ticket-key union form in show-ticket-context.js.
 *
 * annotate-ticket-context-by-git-diff.js writes `--ticket-key='(P0-1|P0-3)'` for
 * a line several tickets touched; the shell strips the quotes before this tool
 * sees the union. Every emitted annotation must be runnable, so the context
 * tool has to accept that form.
 */

const { describe, test } = require("node:test");
const assert = require("node:assert");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const MODULE_PATH = path.resolve(__dirname, "../../scripts/tickets/show-ticket-context.js");
const { expandTicketKeys, isValidTicketKey } = require(MODULE_PATH);

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function writeTickets(directory) {
  const tickets = {
    phases: [
      {
        id: 0,
        tickets: [
          { id: 1, title: "First ticket", status: "todo", scope: [] },
          { id: 3, title: "Third ticket", status: "todo", scope: [] },
        ],
      },
    ],
  };
  const ticketsPath = path.join(directory, "Tickets.json");
  fs.writeFileSync(ticketsPath, JSON.stringify(tickets));
  return ticketsPath;
}

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function runContext(ticketsPath, ticketKey) {
  return execFileSync(
    process.execPath,
    [MODULE_PATH, `--tickets=${ticketsPath}`, `--ticket-key=${ticketKey}`, "--for-spec", "--no-implementation-order"],
    { encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "pipe"] },
  );
}

describe("expandTicketKeys", () => {
  test("a single key expands to itself", () => {
    assert.deepStrictEqual(expandTicketKeys("P0-1"), ["P0-1"]);
  });

  test("a parenthesized union expands to its keys in order", () => {
    assert.deepStrictEqual(expandTicketKeys("(P0-1|P0-3)"), ["P0-1", "P0-3"]);
  });

  test("a parenthesized single key expands to itself", () => {
    assert.deepStrictEqual(expandTicketKeys("(PX-297)"), ["PX-297"]);
  });

  test("an empty argument expands to no keys", () => {
    assert.deepStrictEqual(expandTicketKeys(""), []);
  });

  test("the union form is not itself a valid single key", () => {
    assert.strictEqual(isValidTicketKey("(P0-1|P0-3)"), false);
    assert.strictEqual(isValidTicketKey("P0-1"), true);
  });
});

describe("show-ticket-context CLI", () => {
  test("renders every ticket named by a union key", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "show-ticket-context-"));
    try {
      const ticketsPath = writeTickets(directory);
      const output = runContext(ticketsPath, "(P0-1|P0-3)");
      assert.match(output, /First ticket/);
      assert.match(output, /Third ticket/);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  test("still renders a single key", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "show-ticket-context-"));
    try {
      const ticketsPath = writeTickets(directory);
      const output = runContext(ticketsPath, "P0-1");
      assert.match(output, /First ticket/);
      assert.doesNotMatch(output, /Third ticket/);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  test("rejects a union that names an invalid key", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "show-ticket-context-"));
    try {
      const ticketsPath = writeTickets(directory);
      assert.throws(
        () => runContext(ticketsPath, "(P0-1|bogus)"),
        (error) => error.status === 1 && /--ticket-key must be specified/.test(error.stderr),
      );
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
