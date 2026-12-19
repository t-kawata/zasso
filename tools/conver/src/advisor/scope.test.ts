// scope.test.ts — C001: the command scope allows in-scope work and rejects
// protected state or another package's files.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";

import { GrantRegistry } from "./grant.js";
import { createCommandScope, decideToolCall, extractPaths } from "./scope.js";
import { createScopeWorkspace } from "./test-fixture.js";
import type { ToolCallView } from "./scope.js";

const TICKET_WRITER = ["node", ".claude/scripts/tickets/update-ticket.js"].join(" ");
const SPLIT_STEP_WRITER = ["node", ".claude/scripts/drill-rfc-down/split-step.js"].join(" ");

/** One write tool call with a list of absolute locations. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function createWriteCall(...locations: string[]): ToolCallView {
  return {
    name: "Write",
    kind: "edit",
    locations,
    rawInput: { file_path: locations[0] ?? "" },
  };
}

/** One Bash tool call with a command string. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function createBashCall(command: string): ToolCallView {
  return { name: "Bash", kind: "execute", locations: [], rawInput: { command } };
}

/** @verifies C001 — the scope resolves the workspace and protected paths. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
describe("command scope (C001)", () => {
  it("resolves the workspace root, write root and protected paths", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    assert.equal(scope.workspaceRoot, root);
    assert.ok(scope.writeRoots.includes(core));
    assert.ok(scope.protectedPaths.some((entry) => entry.endsWith("Tickets.json")));
    assert.ok(scope.protectedPaths.some((entry) => entry.endsWith(".conver")));
  });

  it("allows an in-scope write", () => {
    const { core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const decision = decideToolCall(scope, createWriteCall(`${core}/src/lib.rs`), new GrantRegistry());
    assert.equal(decision.verdict, "allow");
  });

  it("rejects a protected write with PROTECTED_STATE", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const decision = decideToolCall(
      scope,
      createWriteCall(`${root}/.conver/workspace.lock`),
      new GrantRegistry(),
    );
    assert.equal(decision.verdict, "reject");
    assert.equal(decision.reason, "PROTECTED_STATE");
  });

  it("rejects another package with OUT_OF_SCOPE", () => {
    const { core, store } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const decision = decideToolCall(scope, createWriteCall(`${store}/src/port.rs`), new GrantRegistry());
    assert.equal(decision.verdict, "reject");
    assert.equal(decision.reason, "OUT_OF_SCOPE");
  });

  it("allows a documented ticket tool to write Tickets.json", () => {
    const { core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const decision = decideToolCall(
      scope,
      createBashCall(`${TICKET_WRITER} Tickets.json P0-1`),
      new GrantRegistry(),
    );
    assert.equal(decision.verdict, "allow");
  });

  it("rejects git checkout of a protected path", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const decision = decideToolCall(
      scope,
      createBashCall(`git checkout HEAD -- ${root}/.conver/workspace.lock`),
      new GrantRegistry(),
    );
    assert.equal(decision.verdict, "reject");
    assert.equal(decision.reason, "PROTECTED_STATE");
  });

  it("rejects an opaque Python write", () => {
    const { core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const decision = decideToolCall(scope, createBashCall("python3 /tmp/p01_make.py"), new GrantRegistry());
    assert.equal(decision.verdict, "reject");
    assert.equal(decision.reason, "OPAQUE_WRITE");
  });

  it("allows a read-only command", () => {
    const { core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const decision = decideToolCall(scope, createBashCall("git status --porcelain"), new GrantRegistry());
    assert.equal(decision.verdict, "allow");
  });

  it("allows an out-of-scope write after an automatic grant", () => {
    const { core, store } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const grants = new GrantRegistry();
    grants.request({
      to: "store",
      files: [`${store}/src/port.rs`],
      reason: "core P0-6 references StorePortTx",
      evidence: ["contract:core-P0-6"],
    });
    const decision = decideToolCall(scope, createWriteCall(`${store}/src/port.rs`), grants);
    assert.equal(decision.verdict, "allow");
  });

  // @verifies C001 — prevention is command-aware, not only path-aware
  it("allows a ticket writer only inside a ticket command (PX-512)", () => {
    const { core } = createScopeWorkspace();
    const ticketWrite = createBashCall(
      `${TICKET_WRITER} Tickets.json P0-1`,
    );
    const ticketCommand = createCommandScope(core, "/start-ticket");
    assert.equal(decideToolCall(ticketCommand, ticketWrite, new GrantRegistry()).verdict, "allow");
    const otherCommand = createCommandScope(core, "/consolidate-stubs");
    assert.equal(decideToolCall(otherCommand, ticketWrite, new GrantRegistry()).verdict, "reject");
  });

  it("rejects another package Tickets.json even inside a ticket command (PX-512)", () => {
    const { core, store } = createScopeWorkspace();
    const scope = createCommandScope(core, "/find-omissions");
    const decision = decideToolCall(
      scope,
      createWriteCall(join(store, "Tickets.json")),
      new GrantRegistry(),
    );
    assert.equal(decision.verdict, "reject");
    assert.equal(decision.reason, "PROTECTED_STATE");
  });

  it("extracts paths from locations and rawInput", () => {
    const { core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const paths = extractPaths(createWriteCall(`${core}/src/a.rs`), scope);
    assert.ok(paths.includes(`${core}/src/a.rs`));
  });

  // @verifies C003 — permission scope path resolution
  it("resolves cd-prefixed relative write targets against the effective cwd (PX-521)", () => {
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
    const { core, store } = createScopeWorkspace();
    const scope = createCommandScope(core, "/plan-ticket");
    const call = createBashCall(
      `cd ../store && ${TICKET_WRITER} Tickets.json P0-1`,
    );
    const paths = extractPaths(call, scope);
    assert.ok(paths.includes(join(store, "Tickets.json")));
    const decision = decideToolCall(scope, call, new GrantRegistry());
    assert.equal(decision.verdict, "reject");
    assert.equal(decision.reason, "PROTECTED_STATE");
  });

  it("allows own-package cd-prefixed ticket writer (PX-521)", () => {
    const { core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/plan-ticket");
    const call = createBashCall(
      `cd ../core && ${TICKET_WRITER} Tickets.json P0-1`,
    );
    assert.equal(decideToolCall(scope, call, new GrantRegistry()).verdict, "allow");
  });

  it("resolves a cd-prefixed redirection target against the effective cwd (PX-521)", () => {
    const { core, store } = createScopeWorkspace();
    const scope = createCommandScope(core, "/plan-ticket");
    const call = createBashCall("cd ../store && printf '{}' > Tickets.json");
    const paths = extractPaths(call, scope);
    assert.ok(paths.includes(join(store, "Tickets.json")));
    assert.equal(decideToolCall(scope, call, new GrantRegistry()).verdict, "reject");
  });

  it("resolves multiple leading cd segments in order (PX-521)", () => {
    const { core, store } = createScopeWorkspace();
    const scope = createCommandScope(core, "/plan-ticket");
    const call = createBashCall(
      `cd .. && cd store && ${TICKET_WRITER} Tickets.json P0-1`,
    );
    const paths = extractPaths(call, scope);
    assert.ok(paths.includes(join(store, "Tickets.json")));
    assert.equal(decideToolCall(scope, call, new GrantRegistry()).verdict, "reject");
  });
});

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
describe("PX-515 documented writers", () => {
  it("C004: /drill-rfc-down may promote staging into the current package Tickets.json", () => {
    const { core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/drill-rfc-down");
    const approve = createBashCall(`${SPLIT_STEP_WRITER} ${join(core, "Tickets.json")} --approve`);
    const decision = decideToolCall(scope, approve, new GrantRegistry());
    assert.equal(decision.verdict, "allow");
  });

  it("C004: non-drill commands still receive PROTECTED_STATE for Tickets.json", () => {
    const { core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/crystalize-readme");
    const update = createBashCall(`${TICKET_WRITER} ${join(core, "Tickets.json")} P0-1`);
    const decision = decideToolCall(scope, update, new GrantRegistry());
    assert.equal(decision.verdict, "reject");
    assert.equal(decision.reason, "PROTECTED_STATE");
  });

  it("C005: /crystalize-readme may write workspace README.md but not other out-of-scope paths", () => {
    const { root, core, store } = createScopeWorkspace();
    const scope = createCommandScope(core, "/crystalize-readme");
    assert.ok(scope.writeRoots.includes(join(root, "README.md")));
    assert.equal(decideToolCall(scope, createWriteCall(join(root, "README.md")), new GrantRegistry()).verdict, "allow");
    assert.equal(decideToolCall(scope, createWriteCall(join(store, "src", "port.rs")), new GrantRegistry()).reason, "OUT_OF_SCOPE");
    const other = createCommandScope(core, "/resolve-ticket");
    assert.equal(decideToolCall(other, createWriteCall(join(root, "README.md")), new GrantRegistry()).reason, "OUT_OF_SCOPE");
  });
});

// @verifies C004
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
describe("workspace output contracts (PX-530 C004)", () => {
  it("C004: keeps direct writes and shell redirection to root sidecars OUT_OF_SCOPE", () => {
    const { root, core } = createScopeWorkspace();
    const sidecar = join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json");
    const scope = createCommandScope(core, "/split-to-tickets");
    assert.equal(scope.writeRoots.includes(sidecar), false);
    const writeDecision = decideToolCall(scope, createWriteCall(sidecar), new GrantRegistry());
    assert.equal(writeDecision.verdict, "reject");
    assert.equal(writeDecision.reason, "OUT_OF_SCOPE");
    const redirectDecision = decideToolCall(
      scope,
      createBashCall(`printf '{}' > ${sidecar}`),
      new GrantRegistry(),
    );
    assert.equal(redirectDecision.verdict, "reject");
    assert.equal(redirectDecision.reason, "OUT_OF_SCOPE");
  });

  it("C004: allows the documented writer Bash invocation under the owning package command", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/split-to-tickets");
    const writer = createBashCall(
      `node .claude/scripts/sequences-slice/verify-implementation-order.mjs --workspace=${root} --write`,
    );
    assert.equal(decideToolCall(scope, writer, new GrantRegistry()).verdict, "allow");
    const receiptWriter = createBashCall(
      `node .claude/scripts/rfc-graph/verify-smooth-verdict.mjs --package=${core} --write`,
    );
    const graphify = createCommandScope(core, "/graphify-rfc");
    assert.equal(decideToolCall(graphify, receiptWriter, new GrantRegistry()).verdict, "allow");
  });

  it("C004: keeps protecting protected state and other packages unchanged", () => {
    const { root, core, store } = createScopeWorkspace();
    const scope = createCommandScope(core, "/split-to-tickets");
    assert.equal(
      decideToolCall(scope, createWriteCall(join(root, ".conver", "workspace.lock")), new GrantRegistry()).reason,
      "PROTECTED_STATE",
    );
    assert.equal(
      decideToolCall(scope, createWriteCall(join(store, "src", "port.rs")), new GrantRegistry()).reason,
      "OUT_OF_SCOPE",
    );
  });
});
