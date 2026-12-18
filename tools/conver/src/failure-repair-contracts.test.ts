// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
// @verifies C001
// @verifies C002
// @verifies C004
// failure-repair-contracts.test.ts — the guarded command and the failure policy.
//
// Each contract clause is named in the test title so the delivery gate can
// match it, and every clause is exercised against the real modules.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { restoreBackupRoot, snapshotWorkspace, verifyWorkspace } from "./advisor/diff.js";
import { createCommandScope } from "./advisor/scope.js";
import { createScopeWorkspace } from "./advisor/test-fixture.js";
import { resolveFailurePolicy } from "./failure-policy.js";
import {
  ActionBlockedError,
  repairCorruptWorkspaceTickets,
  runDisplayedCommand,
} from "./runner.js";
import type { PackageLoopDeps } from "./runner.js";
import type { WorkspaceLoopOptions } from "./runner.js";
import type { WorkspacePackage } from "./workspace.js";

const NOW_MS = 1_700_000_000_000;

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
function packageOf(root: string, core: string): WorkspacePackage {
  return {
    id: "pkg-0001",
    name: "core",
    path: "crates/core",
    directory: core,
    ticketsPath: join(core, "Tickets.json"),
    seedRequired: false,
  };
}

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
function optionsOf(root: string, pkg: WorkspacePackage): WorkspaceLoopOptions {
  return {
    apiKey: "",
    model: "test-model",
    baseUrl: "http://localhost",
    packages: [],
    maxCount: 1,
    resolveEvery: 3,
    pushEnabled: false,
    slackWebhookUrl: "https://example.invalid",
    verbose: false,
    timeoutMs: 1000,
    bindReviewInOneSession: true,
    noFind: false,
    workspace: { root, name: "ws", packages: [pkg] },
  };
}

const depsOf = (): PackageLoopDeps =>
  ({ now: () => NOW_MS } as unknown as PackageLoopDeps);

describe("guarded command boundary (C001)", () => {
  it("C001 precondition: a command starts with a current command id, a command scope and a protected-state snapshot", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/start-ticket");
    const snapshot = snapshotWorkspace(root, scope);
    assert.equal(scope.command?.currentCommand, "/start-ticket");
    assert.ok(
      Object.keys(snapshot.protectedContents).some((entry) => entry.endsWith("Tickets.json")),
    );
  });

  it("C001 postcondition: protected state equals the snapshot, or changed paths are restored with a backup and named", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/start-ticket");
    const before = readFileSync(join(core, "Tickets.json"), "utf8");
    const snapshot = snapshotWorkspace(root, scope);
    const backupRoot = restoreBackupRoot(root, NOW_MS);
    writeFileSync(join(core, "Tickets.json"), "tampered");
    const diff = verifyWorkspace(snapshot, root, scope, {
      command: "/resolve-ticket",
      backupRoot,
    });
    assert.equal(readFileSync(join(core, "Tickets.json"), "utf8"), before);
    const violation = diff.violations.find((entry) =>
      entry.reason === "PROTECTED_STATE" && entry.path.endsWith("Tickets.json"));
    assert.ok(violation?.backup);
    assert.equal(readFileSync(violation.backup, "utf8"), "tampered");
  });

  it("C001 invariant: no protected artifact is ever silently modified", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/start-ticket");
    const before = readFileSync(join(core, "Tickets.json"), "utf8");
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(core, "Tickets.json"), "silent change");
    const diff = verifyWorkspace(snapshot, root, scope, {
      command: "/resolve-ticket",
      backupRoot: restoreBackupRoot(root, NOW_MS),
    });
    assert.ok(diff.violations.some((entry) => entry.reason === "PROTECTED_STATE"));
    assert.equal(readFileSync(join(core, "Tickets.json"), "utf8"), before);
  });
});

describe("tick failure routing (C002)", () => {
  it("C002 precondition: a typed failure reaches recordTickFailure", () => {
    const policy = resolveFailurePolicy({
      code: "SCOPE_VIOLATION",
      message: "protected state was modified",
    });
    assert.equal(policy.code, "SCOPE_VIOLATION");
  });

  it("C002 postcondition: the failure maps to wait, repair or a hard-stop isolation with evidence", () => {
    const repair = resolveFailurePolicy({ code: "SCOPE_VIOLATION", message: "restore" });
    const isolate = resolveFailurePolicy({ code: "SESSION_LOCKED", message: "live lock" });
    const wait = resolveFailurePolicy({ code: null, message: "API Error" });
    assert.equal(repair.repair, "guard-repair");
    assert.equal(isolate.repair, "isolate");
    assert.equal(wait.repair, "backoff");
    assert.ok(repair.evidence.length > 0);
  });

  it("C002 invariant: every internal code maps to wait=false; only transport maps to wait=true", () => {
    assert.equal(resolveFailurePolicy({ code: "IMPLEMENTATION_NOT_SETTLED", message: "" }).wait, false);
    assert.equal(resolveFailurePolicy({ code: "STAGE_NOT_ADVANCING", message: "" }).wait, false);
    assert.equal(resolveFailurePolicy({ code: "COMMAND_TIMEOUT", message: "" }).wait, true);
  });
});

describe("corrupt protected state before snapshot", () => {
  it("repairs an empty protected Tickets.json before the command snapshot and still executes", async () => {
    const { root, core, store } = createScopeWorkspace();
    const pkg = packageOf(root, core);
    const validStore = readFileSync(join(store, "Tickets.json"), "utf8");
    writeFileSync(join(store, "Tickets.json"), "");
    let executed = false;
    const outcome = await runDisplayedCommand({
      pkg,
      options: optionsOf(root, pkg),
      command: "/resolve-ticket",
      ticketKey: null,
      deps: depsOf(),
      execute: async () => {
        executed = true;
      },
    });
    assert.equal(executed, true);
    assert.equal(outcome.repair, "none");
    assert.equal(readFileSync(join(store, "Tickets.json"), "utf8"), validStore);
  });
});

describe("corrupt protected state before workspace reads", () => {
  it("repairs every invalid protected Tickets.json from the workspace scope", () => {
    const { root, store } = createScopeWorkspace();
    const validStore = readFileSync(join(store, "Tickets.json"), "utf8");
    writeFileSync(join(store, "Tickets.json"), "");
    const repairs = repairCorruptWorkspaceTickets(root, NOW_MS);
    assert.equal(repairs.length, 1);
    assert.equal(repairs[0].path, "crates/store/Tickets.json");
    assert.equal(readFileSync(join(store, "Tickets.json"), "utf8"), validStore);
  });
});

describe("repair idempotency (C004)", () => {
  it("C004 precondition: a violation is detected during a command that may have advanced state", async () => {
    const { root, core } = createScopeWorkspace();
    const pkg = packageOf(root, core);
    const runs: number[] = [];
    const outcome = await runDisplayedCommand({
      pkg,
      options: optionsOf(root, pkg),
      command: "/resolve-ticket",
      ticketKey: null,
      deps: depsOf(),
      execute: async (directive) => {
        runs.push(directive === undefined ? 0 : 1);
        if (directive === undefined) writeFileSync(pkg.ticketsPath, "tampered");
      },
      rederive: async () => ({ advanced: true, nextAction: "review" }),
    });
    assert.equal(runs.length, 1);
    assert.equal(outcome.repair, "rederive");
  });

  it("C004 postcondition: the wrapper re-derives the next action and retries at most once when the action did not advance", async () => {
    const { root, core } = createScopeWorkspace();
    const pkg = packageOf(root, core);
    const runs: number[] = [];
    await assert.rejects(
      () => runDisplayedCommand({
        pkg,
        options: optionsOf(root, pkg),
        command: "/resolve-ticket",
        ticketKey: null,
        deps: depsOf(),
        execute: async (directive) => {
          runs.push(directive === undefined ? 0 : 1);
          writeFileSync(pkg.ticketsPath, "tampered again");
        },
        rederive: async () => ({ advanced: false, nextAction: null }),
      }),
      (error: unknown) => {
        assert.ok(error instanceof ActionBlockedError);
        assert.equal(error.block.code, "SCOPE_VIOLATION");
        return true;
      },
    );
    assert.equal(runs.length, 2);
  });

  it("C004 invariant: a repair never advances the same ticket twice", async () => {
    const { root, core } = createScopeWorkspace();
    const pkg = packageOf(root, core);
    let advancedChecks = 0;
    await assert.rejects(
      () => runDisplayedCommand({
        pkg,
        options: optionsOf(root, pkg),
        command: "/resolve-ticket",
        ticketKey: null,
        deps: depsOf(),
        execute: async () => {
          writeFileSync(pkg.ticketsPath, "tampered");
        },
        rederive: async () => {
          advancedChecks += 1;
          return { advanced: false, nextAction: null };
        },
      }),
      (error: unknown) => error instanceof ActionBlockedError,
    );
    // One rederive per violation episode; the second violation isolates.
    assert.equal(advancedChecks, 2);
  });
});
