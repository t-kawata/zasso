// @verifies C001 C002 C003 C004 C005 C006 C007 C008 C009 C010 C011
// px532-regressions.test.ts — PX-532 list-mode safety regressions.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { createListCompletionOracle } from "./list-completion-oracles.js";
import type { ListCompletionIo } from "./list-completion-oracles.js";
import type { CompletionSnapshot } from "./command-completion.js";
import { classifyPrompt, findCommandSpec } from "./command-registry.js";
import { computeListDigest, ListPlanError, loadListPlan, validateListPlan } from "./list-plan.js";
import type { ListPlanIo } from "./list-plan.js";
import {
  composePrompt,
  escalationMessagesForCommand,
  PACKAGE_ESCALATION_MESSAGES,
  STAGE_ESCALATION_MESSAGES,
  NON_INTERACTIVE_OVERRIDE,
} from "./command-history.js";
import { buildRegisteredPrompt } from "./command-execution.js";
import { DirectoryScopeError, inspectDirectoryScope } from "./directory-scope.js";
import type { DirectoryScopeIo } from "./directory-scope.js";
import { parseCliOptions, SessionCliError, validateListModeInvocation } from "./cli.js";
import { runListMode } from "./list-mode.js";
import type { ListModeDeps } from "./list-mode.js";
import type { ListPlan } from "./list-plan.js";
import type { ListSessionRecord } from "./list-session.js";
import type { WatcherConfig } from "./watcher.js";
import * as stageEngine from "./stage-engine.js";

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function snapshot(atMs = 1): CompletionSnapshot {
  return { atMs, artifacts: {}, tickets: {}, receipts: {} };
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function fileIo(files: Record<string, string>): ListCompletionIo {
  return {
    exists: (file) => Object.prototype.hasOwnProperty.call(files, file),
    readFile: (file) => {
      if (!Object.prototype.hasOwnProperty.call(files, file)) throw new Error(`absent: ${file}`);
      return files[file] as string;
    },
    isDirectory: () => false,
  };
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function planIo(): Partial<ListPlanIo> {
  return {
    homeDir: () => "/home/operator",
    exists: (file) => file === "/home/operator/shyme/loom" || file === "/tmp/list.json" || file === "/ws",
    isDirectory: (file) => file === "/home/operator/shyme/loom" || file === "/ws",
    realpath: (file) => file,
    readFile: () => JSON.stringify({
      schemaVersion: 1,
      entries: [{ cwd: "~/shyme/loom", prompt: "/amend-rfc-up material.md", messages: ["a", "b\nc"] }],
    }),
  };
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function watcherConfig(overrides: Partial<WatcherConfig> = {}): WatcherConfig {
  return {
    timezone: "Asia/Tokyo",
    intervalMinutes: 1,
    runMode: "once",
    filters: [{ startTime: "00:00", endTime: "23:59" }],
    ...overrides,
  };
}

const DEFAULT_LIST_ENTRY = {
  index: 0,
  id: "a",
  cwd: "/ws/a",
  prompt: "/amend-rfc-up m.md",
  messages: [],
  effectivePrompt: "/amend-rfc-up m.md",
  commandName: "/amend-rfc-up",
};

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function listPlan(entries = [DEFAULT_LIST_ENTRY]): ListPlan {
  return { schemaVersion: 1, sourcePath: "/tmp/list.json", digest: "sha256:list", entries };
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function cliOptions(): NonNullable<Parameters<typeof runListMode>[0]["cli"]> {
  return parseCliOptions([
    "node", "conver.js", "-k", "k", "-s", "https://hooks.invalid",
    "-w", "/tmp/watcher.json", "-S", "S-0001", "-l", "/tmp/list.json",
  ]);
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function emptySession(sessionId: string): ListSessionRecord {
  return {
    version: 1,
    sessionId,
    listDigest: "sha256:list",
    sourcePath: "/tmp/list.json",
    status: "in_progress",
    entries: {},
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}

describe("PX-532 list-mode safety regressions", () => {
  it("C001: stale accepted amend report rejects while fresh report accepts", () => {
    const oracle = createListCompletionOracle({
      io: fileIo({ "/ws/crates/a/amend/amend-rfc-up-report.json": JSON.stringify({ outcome: "DESIGN_AMENDED" }) }),
    });
    const base = {
      spec: { name: "/amend-rfc-up" }, cwd: "/ws/crates/a", workspaceRoot: "/ws",
      entry: { prompt: "/amend-rfc-up m.md", effectivePrompt: "/amend-rfc-up m.md" },
      before: snapshot(1), after: snapshot(2), startedAtMs: 1,
    };
    const stale = oracle.judge({
      ...base,
      evidenceBefore: { "amend/amend-rfc-up-report.json": "sha256:old" },
      evidenceAfter: { "amend/amend-rfc-up-report.json": "sha256:old" },
    } as never);
    assert.equal(stale.accepted, false);
    assert.equal(stale.code, "STALE_AMEND_REPORT");
    const fresh = oracle.judge({
      ...base,
      evidenceBefore: { "amend/amend-rfc-up-report.json": "sha256:old" },
      evidenceAfter: { "amend/amend-rfc-up-report.json": "sha256:new" },
    } as never);
    assert.equal(fresh.accepted, true);
  });

  it("C002: workspacify-expand READY-only preflight rejects without applied manifest proof", () => {
    const manifest = JSON.stringify({
      workspace: { packages: [{ id: "pkg-1", name: "loom-binding-p2pbx", path: "crates/loom-binding-p2pbx" }] },
      extension_provenance: { applied_requests: [] },
    });
    const request = JSON.stringify({
      schema_version: 1,
      request_id: "PX-1-loom-binding-p2pbx",
      design_changes: [],
      packages: [{ name: "loom-binding-p2pbx", path: "crates/loom-binding-p2pbx" }],
      boundaries: [],
      provenance: {},
    });
    const oracle = createListCompletionOracle({
      io: fileIo({
        "/ws/WORKSPACIFY-TREE-MANIFEST.json": manifest,
        "/ws/workspacify/expand/REQUEST.json": request,
      }),
      runGate: () => ({ exitCode: 0, stdout: "READY", stderr: "" }),
    });
    const verdict = oracle.judge({
      spec: { name: "/workspacify-expand" }, cwd: "/ws", workspaceRoot: "/ws",
      entry: { prompt: "/workspacify-expand m.md", effectivePrompt: "/workspacify-expand m.md" },
      before: snapshot(), after: snapshot(),
    });
    assert.equal(verdict.accepted, false);
    assert.equal(verdict.code, "EXPAND_NOT_APPLIED");
  });

  it("C002: workspacify-expand accepts manifest appliedRequests with matching request digest", () => {
    const request = {
      schema_version: 1,
      request_id: "PX-1-loom-binding-p2pbx",
      design_changes: [],
      packages: [{ name: "loom-binding-p2pbx", path: "crates/loom-binding-p2pbx" }],
      boundaries: [],
      provenance: {},
    };
    const canon = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(canon);
      if (value !== null && typeof value === "object") {
        return Object.fromEntries(Object.keys(value as Record<string, unknown>).sort()
          .map((key) => [key, canon((value as Record<string, unknown>)[key])]));
      }
      return value;
    };
    const digest = createHash("sha256").update(JSON.stringify(canon(request))).digest("hex");
    const manifest = JSON.stringify({
      workspace: { packages: [{ id: "pkg-1", name: "loom-binding-p2pbx", path: "crates/loom-binding-p2pbx" }] },
      extension_provenance: { applied_requests: [{ request_id: request.request_id, digest }] },
    });
    const oracle = createListCompletionOracle({
      io: fileIo({
        "/ws/WORKSPACIFY-TREE-MANIFEST.json": manifest,
        "/ws/workspacify/expand/REQUEST.json": JSON.stringify(request),
      }),
    });
    const verdict = oracle.judge({
      spec: { name: "/workspacify-expand" }, cwd: "/ws", workspaceRoot: "/ws",
      entry: { prompt: "/workspacify-expand m.md", effectivePrompt: "/workspacify-expand m.md" },
      before: snapshot(), after: snapshot(),
    });
    assert.equal(verdict.accepted, true);
  });

  it("C003: additional command contracts reject incomplete proofs", () => {
    const allocate = createListCompletionOracle({
      io: fileIo({
        "/ws/WORKSPACIFY-ALLOCATE-MANIFEST.json": JSON.stringify({ status: "COMPLETE" }),
        "/ws/WORKSPACIFY-TREE-MANIFEST.json": JSON.stringify({ status: "COMPLETE" }),
      }),
    });
    assert.equal(allocate.judge({
      spec: { name: "/workspacify-allocate" }, cwd: "/ws", workspaceRoot: "/ws",
      entry: { prompt: "/workspacify-allocate", effectivePrompt: "/workspacify-allocate" },
      before: snapshot(), after: snapshot(),
    }).code, "ALLOCATE_MANIFEST_INVALID");

    const allocateValid = createListCompletionOracle({
      io: fileIo({
        "/ws/WORKSPACIFY-ALLOCATE-MANIFEST.json": JSON.stringify({
          status: "COMPLETE",
          final_audit: { status: "PASS" },
          stage2_handoff: { eligible: true },
          integrity: { manifest_hash: "alloc-hash" },
        }),
        "/ws/WORKSPACIFY-TREE-MANIFEST.json": JSON.stringify({
          status: "COMPLETE",
          final_audit: { status: "PASS" },
          stage2_handoff: { eligible: true },
          integrity: { manifest_hash: "tree-hash" },
        }),
      }),
    });
    assert.equal(allocateValid.judge({
      spec: { name: "/workspacify-allocate" }, cwd: "/ws", workspaceRoot: "/ws",
      entry: { prompt: "/workspacify-allocate", effectivePrompt: "/workspacify-allocate" },
      before: snapshot(), after: snapshot(),
      evidenceBefore: { "/ws/WORKSPACIFY-ALLOCATE-MANIFEST.json": "old" },
      evidenceAfter: { "/ws/WORKSPACIFY-ALLOCATE-MANIFEST.json": "new" },
    }).accepted, true);

    const okf = createListCompletionOracle({
      io: fileIo({
        "/ws/.claude/scripts/amend-rfc-up/okf-verify/checks.json": JSON.stringify({ check_set_version: "3" }),
        "/ws/target/okf/okf-builds.json": JSON.stringify({
          schema: "okf-builds/v2", check_set_version: "3",
          builds: [{ name: "x", status: "machine_verified", required: 2, verified: 2, installed_status: "machine_verified", installed_required: 1, installed_verified: 1 }],
        }),
      }),
    });
    assert.equal(okf.judge({
      spec: { name: "/build-okf-skill" }, cwd: "/ws", workspaceRoot: "/ws",
      entry: { prompt: "/build-okf-skill", effectivePrompt: "/build-okf-skill" },
      before: snapshot(), after: snapshot(),
    }).code, "BUILD_RECEIPT_INCOMPLETE");

    const prepare = createListCompletionOracle({
      io: {
        ...fileIo({
          "/home/operator/w/CONVER-UPDATE-CANDIDATES.json": JSON.stringify({ candidates: [{ id: "CUC-1", status: "candidate" }] }),
          "/home/operator/w/CONVER-UPDATE-CANDIDATES.md": "x",
        }),
        homeDir: () => "/home/operator",
      },
    });
    assert.equal(prepare.judge({
      spec: { name: "/prepare-conver-update" }, cwd: "/ws", workspaceRoot: "/ws",
      entry: { prompt: "/prepare-conver-update ~/w", effectivePrompt: "/prepare-conver-update ~/w" },
      before: snapshot(), after: snapshot(),
    }).code, "PREPARE_CANDIDATES_PENDING");

    const suggest = createListCompletionOracle({ io: fileIo({}) });
    assert.equal(suggest.judge({
      spec: { name: "/suggest-min-tickets" }, cwd: "/ws", workspaceRoot: null,
      entry: { prompt: "/suggest-min-tickets", effectivePrompt: "/suggest-min-tickets" },
      before: snapshot(), after: snapshot(), response: "Error: cannot do "
    }).code, "RESPONSE_ERROR");
  });

  it("C003: custom oracles validate documented terminal fields", () => {
    const reverse = createListCompletionOracle({
      io: fileIo({ "/ws/workspacify/reverse/ORIGIN-LONG-SPEC.json": "{}" }),
    });
    const nested = reverse.judge({
      spec: { name: "/workspacify-reverse" }, cwd: "/ws", workspaceRoot: "/ws",
      entry: { prompt: "/workspacify-reverse", effectivePrompt: "/workspacify-reverse" },
      before: snapshot(), after: snapshot(),
    });
    assert.equal(nested.accepted, false);
    assert.equal(nested.code, "ORIGIN_MARKDOWN_MISSING");

    const tree = createListCompletionOracle({
      io: fileIo({ "/ws/WORKSPACIFY-TREE-MANIFEST.json": JSON.stringify({ status: "COMPLETE" }) }),
    });
    const treeVerdict = tree.judge({
      spec: { name: "/workspacify-tree" }, cwd: "/ws", workspaceRoot: "/ws",
      entry: { prompt: "/workspacify-tree", effectivePrompt: "/workspacify-tree" },
      before: snapshot(), after: snapshot(),
    });
    assert.equal(treeVerdict.accepted, false);
    assert.equal(treeVerdict.code, "TREE_MANIFEST_INVALID");

    const law = createListCompletionOracle({
      io: fileIo({
        "/ws/.claude/scripts/amend-rfc-up/law-verify/checks.json": JSON.stringify({ check_set_version: "3" }),
        "/ws/target/law/law-builds.json": JSON.stringify({
          schema: "law-builds/v1",
          builds: [{ skill: "x", check_set_version: "2" }],
        }),
      }),
    });
    const buildVerdict = law.judge({
      spec: { name: "/build-law-skill" }, cwd: "/ws", workspaceRoot: "/ws",
      entry: { prompt: "/build-law-skill", effectivePrompt: "/build-law-skill" },
      before: snapshot(), after: snapshot(),
    });
    assert.equal(buildVerdict.accepted, false);
    assert.equal(buildVerdict.code, "BUILD_RECEIPT_STALE");
  });

  it("C004: shared stage attempt helper exists and applies precondition/artifact/acceptance", async () => {
    const shared = (stageEngine as unknown as { runSharedStageAttempt?: (input: unknown) => Promise<{ outcome: string }> }).runSharedStageAttempt;
    assert.equal(typeof shared, "function");
    const events: string[] = [];
    const result = await shared!({
      stage: "explain",
      round: 1,
      packageId: null,
      cwd: "/ws",
      workspace: { root: "/ws", name: "ws", packages: [] },
      pkg: null,
      commands: [{ command: "/explain-seed", commandName: "/explain-seed" }],
      checkPrecondition: (input: { stage: string }) => events.push(`pre:${input.stage}`),
      checkArtifact: (input: { stage: string }) => events.push(`artifact:${input.stage}`),
      checkAcceptance: (input: { stage: string }) => events.push(`acceptance:${input.stage}`),
      runStageCommand: async () => {
        events.push("send");
        return "ok";
      },
      isRelative: false,
      checkEvidence: false,
    } as never);
    assert.ok(events.includes("pre:explain"));
    assert.ok(events.includes("artifact:explain"));
    assert.ok(events.includes("acceptance:explain"));
    assert.equal(result.outcome, "accepted");
  });

  it("C005: workspace escalation messages avoid ticket status-transition wording", () => {
    const amend = escalationMessagesForCommand("/amend-rfc-up");
    const expand = escalationMessagesForCommand("/workspacify-expand");
    assert.equal(amend[0].includes("status transit"), false);
    assert.equal(expand[1].includes("status transition"), false);
    assert.equal(escalationMessagesForCommand("/consolidate-stubs")[0], PACKAGE_ESCALATION_MESSAGES[0]);
    assert.equal(escalationMessagesForCommand("/explain-seed")[0], STAGE_ESCALATION_MESSAGES[0]);
    const prompt = composePrompt("/amend-rfc-up m.md", 2, NON_INTERACTIVE_OVERRIDE);
    assert.equal(prompt.includes("emit the required status transition"), false);
  });

  it("C006: workspace lock heartbeat and same -S session exclusion", async () => {
    let touches = 0;
    let releases = 0;
    const result = await runListMode({
      plan: listPlan(),
      config: watcherConfig(),
      sessionId: "S-0001",
      cli: cliOptions(),
      root: "/tmp/list-root",
      deps: {
        now: () => 1000,
        waitForWindow: async () => {},
        executeEntry: async () => {
          await new Promise((resolve) => setTimeout(resolve, 25));
          return { outcome: "completed", elapsedMs: 25, attempts: 1 };
        },
        sendSlackEntry: async () => {},
        openSession: () => ({ resumed: false, record: emptySession("S-0001") }),
        persistSession: () => {},
        acquireSessionLock: () => ({ release: () => { releases += 1; } }),
        acquireWorkspaceLock: () => ({ touch: () => { touches += 1; }, release: () => { releases += 1; } }),
        heartbeatIntervalMs: 5,
      } as unknown as ListModeDeps,
    });
    assert.equal(result.outcome, "endpoint");
    assert.ok(touches >= 1);
    assert.ok(releases >= 1);

    let opened = false;
    const concurrent = await runListMode({
      plan: listPlan(),
      config: watcherConfig(),
      sessionId: "S-0001",
      cli: cliOptions(),
      root: "/tmp/list-root",
      deps: {
        openSession: () => { opened = true; return { resumed: false, record: emptySession("S-0001") }; },
        persistSession: () => {},
        sendSlackEntry: async () => {},
        acquireSessionLock: () => {
          throw Object.assign(new Error("already held"), { code: "SESSION_LOCKED" });
        },
      } as unknown as ListModeDeps,
    });
    assert.equal(concurrent.outcome, "stopped");
    assert.equal(opened, false);
    assert.equal(concurrent.detail?.code, "SESSION_LOCKED");
  });

  it("C007: waitForWindow failure becomes structured failed outcome with Slack", async () => {
    const slack: string[] = [];
    const result = await runListMode({
      plan: listPlan(),
      config: watcherConfig(),
      sessionId: "S-0002",
      cli: cliOptions(),
      root: "/tmp/list-root",
      deps: {
        waitForWindow: async () => { throw Object.assign(new Error("window failed"), { code: "WINDOW_FAILED" }); },
        openSession: () => ({ resumed: false, record: emptySession("S-0002") }),
        persistSession: () => {},
        sendSlackEntry: async (_url: string, context: { outcome: string }) => { slack.push(context.outcome); },
        executeEntry: async () => ({ outcome: "completed", elapsedMs: 1, attempts: 1 }),
      } as unknown as ListModeDeps,
    });
    assert.equal(result.outcome, "stopped");
    assert.equal(result.detail?.code, "WINDOW_FAILED");
    assert.deepEqual(slack, ["failed"]);
  });

  it("C007: SIGINT termination returns terminated and persists exited", async () => {
    let persistedStatus: string | undefined;
    let listener: (() => void) | undefined;
    const signal = {
      on: (event: string, handler: () => void) => { if (event === "SIGINT") listener = handler; },
      off: (event: string, handler: () => void) => { if (event === "SIGINT" && listener === handler) listener = undefined; },
    };
    const result = await runListMode({
      plan: listPlan(),
      config: watcherConfig(),
      sessionId: "S-0003",
      cli: cliOptions(),
      root: "/tmp/list-root",
      deps: {
        waitForWindow: async () => {},
        openSession: () => ({ resumed: false, record: emptySession("S-0003") }),
        persistSession: (_root: string, record: ListSessionRecord) => { persistedStatus = record.status; },
        sendSlackEntry: async () => {},
        acquireSessionLock: () => ({ release: () => {} }),
        acquireWorkspaceLock: () => ({ touch: () => {}, release: () => {} }),
        signal,
        executeEntry: async () => {
          listener?.();
          return { outcome: "completed", elapsedMs: 1, attempts: 1 };
        },
      } as unknown as ListModeDeps,
    });
    assert.equal(result.outcome, "terminated");
    assert.equal(persistedStatus, "exited");
  });

  it("C007: persist failure is converted to failed outcome and Slack", async () => {
    const slack: string[] = [];
    const result = await runListMode({
      plan: listPlan(),
      config: watcherConfig(),
      sessionId: "S-0004",
      cli: cliOptions(),
      root: "/tmp/list-root",
      deps: {
        waitForWindow: async () => {},
        openSession: () => ({ resumed: false, record: emptySession("S-0004") }),
        persistSession: () => { throw Object.assign(new Error("disk full"), { code: "LIST_SESSION_WRITE_FAILED" }); },
        sendSlackEntry: async (_url: string, context: { outcome: string }) => { slack.push(context.outcome); },
        acquireSessionLock: () => ({ release: () => {} }),
        acquireWorkspaceLock: () => ({ touch: () => {}, release: () => {} }),
        signal: { on: () => {}, off: () => {} },
        executeEntry: async () => ({ outcome: "completed", elapsedMs: 1, attempts: 1 }),
      } as unknown as ListModeDeps,
    });
    assert.equal(result.outcome, "stopped");
    assert.equal(result.detail?.code, "LIST_SESSION_WRITE_FAILED");
    assert.deepEqual(slack, ["failed"]);
  });

  it("C008: package with .claude does not pass workspace scope", () => {
    const packageDir = "/tmp/ws/crates/a";
    const files = new Set([
      "/tmp/ws/WORKSPACIFY-TREE-MANIFEST.json",
      "/tmp/ws/SYSTEM-DESIGN.md",
      "/tmp/ws/.claude/placeholder",
      "/tmp/ws/crates/a/.claude/placeholder",
      "/tmp/ws/crates/a/Tickets.json",
    ]);
    const dirs = new Set([
      "/tmp/ws", "/tmp/ws/crates", "/tmp/ws/crates/a",
      "/tmp/ws/.claude", "/tmp/ws/crates/a/.claude",
    ]);
    const manifest = JSON.stringify({ workspace: { packages: [{ id: "pkg-a", path: "crates/a" }] } });
    const io: Partial<DirectoryScopeIo> = {
      exists: (file) => files.has(file) || dirs.has(file),
      isDirectory: (file) => dirs.has(file),
      isFile: (file) => files.has(file),
      readFile: () => manifest,
      realpath: (file) => file,
      hasGitUpstream: () => true,
    };
    assert.throws(
      () => inspectDirectoryScope({ name: "/educe-sequences", directoryScope: "workspace" }, packageDir, io),
      (error: unknown) => error instanceof DirectoryScopeError && error.code === "PACKAGE_DIRECTORY_REQUIRED",
    );
  });

  it("C009: list mode rejects -M muse with named error", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "-M", "muse", "-w", "w.json", "-S", "S-0001", "-l", "list.json"];
    const options = parseCliOptions(argv);
    assert.throws(
      () => validateListModeInvocation({
        listPath: options.listPath,
        watcherConfig: options.watcherConfig,
        sessionId: options.sessionId,
        argv,
      } as never),
      (error: unknown) => error instanceof SessionCliError && (error as { code?: string }).code === "LIST_MUSE_UNSUPPORTED",
    );
  });

  it("C010: detection and ID hardening", () => {
    const options = { sourcePath: "/tmp/list.json", io: planIo() };
    assert.throws(
      () => validateListPlan({ schemaVersion: 1, entries: [{ cwd: "/ws", prompt: "\n/explain-seed" }] }, options),
      (error: unknown) => error instanceof ListPlanError && (error as { code?: string }).code === "LIST_PROMPT_LEADING_BLANK",
    );
    assert.throws(
      () => validateListPlan({ schemaVersion: 1, entries: [{ cwd: "/ws", prompt: "/unknown-command" }] }, options),
      (error: unknown) => error instanceof ListPlanError && (error as { code?: string }).code === "LIST_UNKNOWN_COMMAND",
    );
    assert.throws(
      () => validateListPlan({ schemaVersion: 1, entries: [{ cwd: "/ws", prompt: "plain" }, { id: "entry-0", cwd: "/ws", prompt: "plain" }] }, options),
      (error: unknown) => error instanceof ListPlanError && error.code === "LIST_DUPLICATE_ID",
    );
    assert.notEqual(
      computeListDigest([{ id: "a", cwd: "/ws", prompt: "plain", messages: [] } as never]),
      computeListDigest([{ id: "b", cwd: "/ws", prompt: "plain", messages: [] } as never]),
    );
    assert.equal(classifyPrompt("/plan").kind, "excluded");
  });

  it("C010: missing source file reports a source read error", () => {
    const missingIo: Partial<ListPlanIo> = {
      ...planIo(),
      readFile: () => { throw Object.assign(new Error("ENOENT"), { code: "ENOENT" }); },
    };
    assert.throws(
      () => loadListPlan("/tmp/missing.json", missingIo),
      (error: unknown) => error instanceof ListPlanError && (error as { code?: string }).code === "LIST_SOURCE_READ_ERROR",
    );
  });

  it("C011: messages preserve newline and add background-only context framing", () => {
    const plan = validateListPlan({
      schemaVersion: 1,
      entries: [{ cwd: "/ws", prompt: "/amend-rfc-up m.md", messages: ["context one\ncontext two"] }],
    }, { sourcePath: "/tmp/list.json", io: planIo() });
    assert.equal(plan.entries[0].effectivePrompt, "/amend-rfc-up m.md\ncontext one\ncontext two");
    const spec = findCommandSpec("/amend-rfc-up");
    assert.ok(spec !== null);
    const framed = buildRegisteredPrompt(spec!, plan.entries[0], {
      contextMessages: plan.entries[0].messages,
    } as never);
    assert.ok(framed.includes("BACKGROUND CONTEXT ONLY"));
    assert.ok(framed.includes("context one\ncontext two"));
  });
});
