// [::TICKET::] PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-519 --for-spec --no-implementation-order`.
// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
// [::TICKET::] PX-517 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-517 --for-spec --no-implementation-order`.
// @verifies C003 — PX-449 command hooks fire before and after execution
// runner.test.ts — strict package loop, cwd, escalation, boundaries and Slack.
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LoopRepairError } from "./error.js";
import {
  LoopStoppedError,
  MAX_FIND_ROUNDS,
  FIND_RESUME_DIRECTIVE,
  MissingTicketsError,
  SelectionBlockedError,
  buildFindCommand,
  readTicketStatus,
  readTicketsOrThrow,
  runForcedBoundaryCommand,
  runPackageLoop,
  runWorkspaceLoop,
  TicketReadError,
} from "./runner.js";
import type { PackageLoopDeps, WorkspaceLoopOptions } from "./runner.js";
import type { DisplayHooks } from "./runner.js";
import {
  BOUNDARY_STATE_FILE,
  computeTicketSetDigest,
  createBoundaryState,
  createLegacyCompletionState,
  readBoundaryState,
  writeBoundaryState,
} from "./boundary-state.js";
import type { BoundaryState } from "./boundary-state.js";
import type { WorkspacePackage } from "./workspace.js";
import type { WatcherConfig } from "./watcher.js";
import { buildFamilyIndex } from "./package-relationship.js";
import type {
  BoundaryCompleteContext,
  FindUnfinishedContext,
  PhaseCompleteContext,
  StopContext,
} from "./notifier.js";
import type { AcpSession } from "./session.js";
import type { RunCommandOptions, SessionConfig } from "./session.js";
import type { TicketsJson } from "./tickets.js";
import { commandHistory } from "./command-history.js";

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
interface Fixture {
  directory: string;
  ticketsPath: string;
  packageEntry: WorkspacePackage;
  data: TicketsJson;
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function writeFixture(data: TicketsJson): Fixture {
  const directory = mkdtempSync(join(tmpdir(), "conver-runner-"));
  const ticketsPath = join(directory, "Tickets.json");
  writeFileSync(ticketsPath, JSON.stringify(data, null, 2));
  return {
    directory,
    ticketsPath,
    packageEntry: {
      id: "pkg-fixture",
      name: "fixture",
      path: ".",
      directory,
      ticketsPath,
    },
    data,
  };
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function tickets(
  phases: Array<{ id: number; tickets: Array<{ id: number; status: string }> }>,
): TicketsJson {
  return {
    round: 1,
    phases: phases.map((phase) => ({
      id: phase.id,
      name: `P${phase.id}`,
      tickets: phase.tickets.map((ticket) => ({
        id: ticket.id,
        phaseId: phase.id,
        status: ticket.status,
        title: `ticket-${ticket.id}`,
      })),
    })),
  };
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function options(overrides: Partial<WorkspaceLoopOptions> = {}): WorkspaceLoopOptions {
  return {
    apiKey: "",
    model: "test-model",
    baseUrl: "http://localhost",
    packages: [],
    maxCount: 999,
    resolveEvery: 3,
    pushEnabled: false,
    slackWebhookUrl: "https://example.invalid",
    verbose: false,
    timeoutMs: 1000,
    bindReviewInOneSession: true,
    noFind: false,
    workspace: { root: "/ws", name: "ws", packages: [] },
    ...overrides,
  };
}

// [::TICKET::] PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-413 --for-spec --no-implementation-order`.
function endpointStateFor(data: TicketsJson, packageId = "pkg-fixture"): BoundaryState {
  const at = "1970-01-01T00:00:00.000Z";
  return {
    ...createBoundaryState(packageId),
    lastReviewedTicketKey: "P0-1",
    lastReviewedAt: at,
    reviewedSinceResolve: 0,
    ticketSetDigest: computeTicketSetDigest(data),
    consolidate: {
      status: "COMPLETE",
      startedAt: at,
      finishedAt: at,
      addedTicketKeys: [],
    },
    find: {
      status: "COMPLETE",
      startedAt: at,
      finishedAt: at,
      addedTicketKeys: [],
    },
  };
}

// A review observed by conver, with the boundary not yet run. This is the only
// shape that still owes consolidate and find.
// [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
function boundaryPendingState(
  data: TicketsJson,
  packageId = "pkg-fixture",
): BoundaryState {
  return {
    ...createBoundaryState(packageId),
    lastReviewedTicketKey: "P0-1",
    lastReviewedAt: "1970-01-01T00:00:00.000Z",
    reviewedSinceResolve: 0,
    ticketSetDigest: null,
    consolidate: null,
    find: null,
  };
}

// [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
function completionSourceOf(state: BoundaryState | null): string | undefined {
  return (state as unknown as { completionSource?: string } | null)?.completionSource;
}

// [::TICKET::] PX-403, PX-404, PX-413, PX-466, PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-413|PX-466|PX-535)' --for-spec --no-implementation-order`.
interface Recorded {
  sessions: string[];
  commands: Array<{ command: string; escalationLevel: number; packageReference?: string; isResume?: boolean; rawPrompt?: boolean }>;
  phases: PhaseCompleteContext[];
  stops: StopContext[];
  boundaries: BoundaryCompleteContext[];
  findUnfinished?: FindUnfinishedContext[];
}

// [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
function emptyRecorded(): Recorded {
  return { sessions: [], commands: [], phases: [], stops: [], boundaries: [] };
}

/** Run a case whose expected failure log would otherwise reach the test output. */
async function silently<T>(fn: () => Promise<T>): Promise<T> {
  const original = process.stderr.write;
  process.stderr.write = (() => true) as typeof process.stderr.write;
  try {
    return await fn();
  } finally {
    process.stderr.write = original;
  }
}

// [::TICKET::] PX-403, PX-404, PX-413, PX-466, PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-413|PX-466|PX-535)' --for-spec --no-implementation-order`.
function deps(
  fixture: Fixture,
  recorded: Recorded,
  advance: (command: string, fixture: Fixture) => void,
  overrides: Partial<PackageLoopDeps> = {},
): PackageLoopDeps {
  return {
    withSession: async <T>(
      cwd: string,
      _config: SessionConfig,
      run: (session: AcpSession) => Promise<T>,
    ): Promise<T> => {
      recorded.sessions.push(cwd);
      return run({} as AcpSession);
    },
    runCommand: async (
      _session: AcpSession,
      command: string,
      runOptions: RunCommandOptions,
    ): Promise<string> => {
      recorded.commands.push({
        command,
        escalationLevel: runOptions.escalationLevel ?? 0,
        isResume: runOptions.isResume ?? false,
        ...(runOptions.packageReference === undefined
          ? {}
          : { packageReference: runOptions.packageReference }),
        ...(runOptions.rawPrompt === true ? { rawPrompt: true } : {}),
      });
      advance(command, fixture);
      return "";
    },
    sendSlackPhaseComplete: async (_url: string, context: PhaseCompleteContext) => {
      recorded.phases.push(context);
    },
    sendSlackStop: async (_url: string, context: StopContext) => {
      recorded.stops.push(context);
    },
    sendSlackBoundaryComplete: async (
      _url: string,
      context: BoundaryCompleteContext,
    ) => {
      recorded.boundaries.push(context);
    },
    sendSlackFindUnfinished: async (
      _url: string,
      context: FindUnfinishedContext,
    ) => {
      recorded.findUnfinished ??= [];
      recorded.findUnfinished.push(context);
    },
    detectUnfinishedFind: async () => ({ unfinished: false, evidence: [] }),
    now: () => 0,
    ...overrides,
  };
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
function advanceStatus(command: string, fixture: Fixture): void {
  const data = JSON.parse(readFileSync(fixture.ticketsPath, "utf-8")) as TicketsJson;
  const match = /^\/(make|plan|start|review)-ticket (P(?:X|\d+)-(\d+))$/.exec(command);
  if (match === null) return;
  const phasePart = match[2]?.split("-")[0] ?? "";
  const phaseId = phasePart === "PX" ? -1 : parseInt(phasePart.slice(1), 10);
  const ticketId = parseInt(match[2]?.split("-")[1] ?? "0", 10);
  const phase = data.phases.find((candidate) => candidate.id === phaseId);
  const ticket = phase?.tickets.find((candidate) => candidate.id === ticketId);
  if (ticket === undefined) return;
  const next: Record<string, string> = {
    make: "made",
    plan: "planned",
    start: "done",
    review: "reviewed",
  };
  ticket.status = next[match[1] ?? ""] ?? ticket.status;
  writeFileSync(fixture.ticketsPath, JSON.stringify(data, null, 2));
}

let originalWrite: typeof process.stdout.write;
beforeEach(() => {
  commandHistory.clear();
  originalWrite = process.stdout.write;
  process.stdout.write = (() => true) as typeof process.stdout.write;
});
afterEach(() => {
  process.stdout.write = originalWrite;
});

describe("runPackageLoop — strict order and cwd", () => {
  it("runs make, plan, start and review in order with the package cwd", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded: Recorded = { sessions: [], commands: [], phases: [], stops: [], boundaries: [] };
    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );
    assert.strictEqual(processed, 1);
    const commands = recorded.commands.map((entry) => entry.command);
    assert.deepStrictEqual(commands.slice(0, 4), [
      "/make-ticket P0-1",
      "/plan-ticket P0-1",
      "/start-ticket P0-1",
      "/review-ticket P0-1",
    ]);
    assert.ok(commands.includes("/resolve-ticket"));
    assert.strictEqual(commands.at(-2), "/consolidate-stubs");
    assert.strictEqual(commands.at(-1), "/find-omissions");
    assert.ok(recorded.sessions.length > 0);
    assert.ok(recorded.sessions.every((cwd) => cwd === fixture.directory));
    assert.strictEqual(recorded.phases.length, 1);
    assert.strictEqual(recorded.phases[0]?.packageComplete, true);
    assert.strictEqual(recorded.stops.length, 0);
  });

  it("C007 blocks the package at the first action whose stage -T did not select", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    await assert.rejects(
      () =>
        runPackageLoop(
          fixture.packageEntry,
          options({
            selectedImplementationStages: new Set(["make", "plan", "start", "review"]),
          }),
          deps(fixture, recorded, advanceStatus),
        ),
      (error: unknown) => {
        assert.ok(error instanceof SelectionBlockedError);
        assert.equal(error.block.requiredStage, "resolve");
        assert.equal(error.block.command, "/resolve-ticket");
        assert.equal(error.block.ticketKey, "P0-1");
        return true;
      },
    );
    assert.deepStrictEqual(recorded.commands.map((entry) => entry.command), [
      "/make-ticket P0-1",
      "/plan-ticket P0-1",
      "/start-ticket P0-1",
      "/review-ticket P0-1",
    ]);
    assert.strictEqual(recorded.stops.length, 0);
  });

  it("C001 blocks a make-stage package without issuing a command or changing the ticket", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    await assert.rejects(
      () =>
        runPackageLoop(
          fixture.packageEntry,
          options({
            selectedImplementationStages: new Set(["consolidate", "find"]),
          }),
          deps(fixture, recorded, advanceStatus),
        ),
      (error: unknown) => {
        assert.ok(error instanceof SelectionBlockedError);
        assert.equal(error.block.packageName, "fixture");
        assert.equal(error.block.ticketKey, "P0-1");
        assert.equal(error.block.status, "todo");
        assert.equal(error.block.requiredStage, "make");
        assert.equal(error.block.command, "/make-ticket");
        return true;
      },
    );
    assert.deepStrictEqual(recorded.commands, []);
    assert.equal(readTicketStatus(fixture.ticketsPath, "P0-1"), "todo");
  });

  it("C001 runs a terminal package and aggregates the blocked package", async () => {
    const blocked = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const terminal = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]));
    const terminalEntry = {
      ...terminal.packageEntry,
      id: "pkg-terminal",
      name: "terminal",
    };
    writeBoundaryState(terminal.directory, {
      ...createBoundaryState("pkg-terminal"),
      lastReviewedTicketKey: "P0-1",
      lastReviewedAt: "1970-01-01T00:00:00.000Z",
    });
    const recorded = emptyRecorded();
    const workspace = {
      root: "/ws",
      name: "ws",
      packages: [blocked.packageEntry, terminalEntry],
    };
    await assert.rejects(
      () =>
        runWorkspaceLoop(
          options({
            workspace,
            selectedImplementationStages: new Set(["consolidate", "find"]),
          }),
          deps(blocked, recorded, advanceStatus),
        ),
      (error: unknown) => {
        assert.ok(error instanceof LoopStoppedError);
        assert.match(error.context.reason, /selection blocked/);
        assert.match(error.context.reason, /fixture/);
        assert.match(error.context.reason, /make/);
        return true;
      },
    );
    const commands = recorded.commands.map((entry) => entry.command);
    assert.ok(commands.includes("/consolidate-stubs"), `commands: ${commands}`);
    assert.ok(commands.includes("/find-omissions"), `commands: ${commands}`);
    assert.strictEqual(readTicketStatus(blocked.ticketsPath, "P0-1"), "todo");
  });

  it("C007 is a no-op when every implementation stage is selected", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    const processed = await runPackageLoop(
      fixture.packageEntry,
      options({
        selectedImplementationStages: new Set([
          "make",
          "plan",
          "start",
          "review",
          "resolve",
          "consolidate",
          "find",
        ]),
      }),
      deps(fixture, recorded, advanceStatus),
    );
    assert.strictEqual(processed, 1);
    assert.strictEqual(recorded.commands.map((entry) => entry.command).at(-1), "/find-omissions");
  });

  it("C003 reports every ticket command to the display hooks before and after execution", async () => {
// [::TICKET::] PX-449 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-449 --for-spec --no-implementation-order`.
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded: Recorded = { sessions: [], commands: [], phases: [], stops: [], boundaries: [] };
    const calls: string[] = [];
    const display: DisplayHooks = {
      onUpdate: () => {},
      onFlush: () => {},
      onPackageStart: () => {},
      onCommandStart: (packageName, command, ticketKey) => {
        calls.push(`start:${packageName}:${command}:${ticketKey}`);
      },
      onCommandEnd: () => calls.push("end"),
    };
    await runPackageLoop(
      fixture.packageEntry,
      options({ display }),
      deps(fixture, recorded, advanceStatus),
    );
    assert.deepStrictEqual(calls.slice(0, 2), [
      "start:fixture:/make-ticket:P0-1",
      "end",
    ]);
    const starts = calls.filter((call) => call.startsWith("start:"));
    const ends = calls.filter((call) => call === "end");
    assert.strictEqual(ends.length, starts.length);
  });

  it("C003 reports resolve without an argument or ticket key, and boundary activity without a ticket key", async () => {
// [::TICKET::] PX-449 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-449 --for-spec --no-implementation-order`.
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded: Recorded = { sessions: [], commands: [], phases: [], stops: [], boundaries: [] };
    const calls: Array<{ command: string; ticketKey: string | null }> = [];
    const display: DisplayHooks = {
      onUpdate: () => {},
      onFlush: () => {},
      onPackageStart: () => {},
      onCommandStart: (_packageName, command, ticketKey) => {
        calls.push({ command, ticketKey });
      },
      onCommandEnd: () => {},
    };
    await runPackageLoop(
      fixture.packageEntry,
      options({ display, resolveEvery: 1, pushEnabled: true }),
      deps(fixture, recorded, advanceStatus),
    );
    assert.ok(calls.some((call) => call.command === "/resolve-ticket" && call.ticketKey === null));
    assert.ok(calls.some((call) => call.command === "/epush-branch" && call.ticketKey === null));
    assert.ok(calls.some((call) => call.command === "/consolidate-stubs" && call.ticketKey === null));
    assert.ok(calls.some((call) => call.command === "/find-omissions" && call.ticketKey === null));
    assert.ok(calls.every((call) => !call.command.includes("\n")));
    assert.deepStrictEqual(
      recorded.commands.map((entry) => entry.command).filter((command) => command === "/resolve-ticket"),
      ["/resolve-ticket"],
    );
    assert.ok(recorded.commands.every((entry) => !entry.command.startsWith("/resolve-ticket ")));
  });

  it("C003 clears the activity through finally when a command fails", async () => {
// [::TICKET::] PX-449 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-449 --for-spec --no-implementation-order`.
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded: Recorded = { sessions: [], commands: [], phases: [], stops: [], boundaries: [] };
    const calls: string[] = [];
    const display: DisplayHooks = {
      onUpdate: () => {},
      onFlush: () => {},
      onPackageStart: () => {},
      onCommandStart: (_packageName, command) => calls.push(`start:${command}`),
      onCommandEnd: () => calls.push("end"),
    };
    const failing = deps(fixture, recorded, advanceStatus, {
      runCommand: async () => {
        throw new Error("boom");
      },
    });
    await assert.rejects(
      runPackageLoop(fixture.packageEntry, options({ display }), failing),
      /boom/,
    );
    assert.deepStrictEqual(calls, ["start:/make-ticket", "end"]);
  });

  it("runs pickup at the workspace root immediately before epush", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    const roots: string[] = [];
    await runPackageLoop(
      fixture.packageEntry,
      options({ resolveEvery: 1, pushEnabled: true }),
      deps(fixture, recorded, advanceStatus, {
        runPickup: async (root) => {
          roots.push(root);
          recorded.commands.push({
            command: "/pickup-conver-update-candidates",
            escalationLevel: 0,
          });
        },
        pickupAvailability: () => ({ ok: true }),
      }),
    );

    assert.deepStrictEqual(roots, ["/ws"]);
    const commands = recorded.commands.map((entry) => entry.command);
    const pickupIndex = commands.indexOf("/pickup-conver-update-candidates");
    const epushIndex = commands.indexOf("/epush-branch");
    assert.ok(pickupIndex >= 0, `commands: ${commands.join(", ")}`);
    assert.ok(epushIndex >= 0, `commands: ${commands.join(", ")}`);
    assert.ok(pickupIndex < epushIndex);
  });

  // [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
  // @verifies C003
  it("C003 waits for the window before every package-loop command and passes watcherConfig", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    const watcherConfig = {
      timezone: "UTC",
      intervalMinutes: 5,
      filters: [{ startTime: "00:00", endTime: "23:59" }],
    } as WatcherConfig;
    const order: string[] = [];
    const base = deps(fixture, recorded, advanceStatus, {
      waitForWindow: async (config: unknown) => {
        assert.equal(config, watcherConfig);
        order.push("wait");
      },
    } as Partial<PackageLoopDeps>);
    const baseRunCommand = base.runCommand;
    base.runCommand = async (session, command, runOptions) => {
      assert.equal(
        (runOptions as { watcherConfig?: unknown }).watcherConfig,
        watcherConfig,
      );
      order.push(`run:${command}`);
      return baseRunCommand(session, command, runOptions);
    };

    await runPackageLoop(
      fixture.packageEntry,
      options({ watcherConfig, resolveEvery: 1, pushEnabled: true }),
      base,
    );

    const runIndexes = order
      .map((entry, index) => (entry.startsWith("run:") ? index : -1))
      .filter((index) => index >= 0);
    assert.ok(
      runIndexes.length >= 4,
      `expected several commands, got: ${recorded.commands.map((entry) => entry.command).join(", ")}`,
    );
    for (const index of runIndexes) {
      assert.equal(
        order[index - 1],
        "wait",
        `command at position ${index} was not preceded by a window wait`,
      );
    }
  });

  it("C003 waits for the window before pickup", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    const watcherConfig = {
      timezone: "UTC",
      intervalMinutes: 5,
      filters: [{ startTime: "00:00", endTime: "23:59" }],
    } as WatcherConfig;
    const order: string[] = [];
    await runPackageLoop(
      fixture.packageEntry,
      options({ watcherConfig, resolveEvery: 1, pushEnabled: true }),
      deps(fixture, recorded, advanceStatus, {
        waitForWindow: async (config: unknown) => {
          assert.equal(config, watcherConfig);
          order.push("wait");
        },
        runPickup: async () => {
          order.push("pickup");
        },
        pickupAvailability: () => ({ ok: true }),
      } as Partial<PackageLoopDeps>),
    );

    const pickupIndex = order.indexOf("pickup");
    assert.ok(pickupIndex > 0, `order: ${order.join(", ")}`);
    assert.equal(order[pickupIndex - 1], "wait");
  });

  // @verifies C004
  it("C004 calls the window gate with undefined in non-watcher mode", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    const configs: unknown[] = [];
    await runPackageLoop(
      fixture.packageEntry,
      options({ resolveEvery: 1 }),
      deps(fixture, recorded, advanceStatus, {
        waitForWindow: async (config: unknown) => {
          configs.push(config);
        },
      } as Partial<PackageLoopDeps>),
    );

    assert.ok(configs.length > 0);
    assert.ok(configs.every((config) => config === undefined));
  });

  it("does not run pickup when push is disabled", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    let called = false;
    await runPackageLoop(
      fixture.packageEntry,
      options({ resolveEvery: 1, pushEnabled: false }),
      deps(fixture, recorded, advanceStatus, {
        runPickup: async () => {
          called = true;
        },
        pickupAvailability: () => ({ ok: true }),
      }),
    );

    assert.strictEqual(called, false);
    assert.ok(!recorded.commands.some((entry) => entry.command === "/epush-branch"));
  });

  it("continues into epush when pickup fails", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    await silently(() =>
      runPackageLoop(
        fixture.packageEntry,
        options({ resolveEvery: 1, pushEnabled: true }),
        deps(fixture, recorded, advanceStatus, {
          runPickup: async () => {
            throw new Error("pickup crashed");
          },
          pickupAvailability: () => ({ ok: true }),
        }),
      ),
    );

    assert.ok(recorded.commands.some((entry) => entry.command === "/epush-branch"));
  });

  it("skips pickup when it is unavailable and still pushes", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    let called = false;
    await silently(() =>
      runPackageLoop(
        fixture.packageEntry,
        options({ resolveEvery: 1, pushEnabled: true }),
        deps(fixture, recorded, advanceStatus, {
          runPickup: async () => {
            called = true;
          },
          pickupAvailability: () => ({
            ok: false,
            reason: "upstream-not-configured",
          }),
        }),
      ),
    );

    assert.strictEqual(called, false);
    assert.ok(recorded.commands.some((entry) => entry.command === "/epush-branch"));
  });

  it("does not move to the next ticket before the first is reviewed", async () => {
    const fixture = writeFixture(
      tickets([{ id: 0, tickets: [{ id: 1, status: "done" }, { id: 2, status: "todo" }] }]),
    );
    const recorded: Recorded = { sessions: [], commands: [], phases: [], stops: [], boundaries: [] };
    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );
    assert.strictEqual(processed, 2);
    const ticketCommands = recorded.commands.filter((entry) =>
      entry.command.startsWith("/"),
    );
    assert.strictEqual(ticketCommands[0]?.command, "/review-ticket P0-1");
    assert.strictEqual(ticketCommands[1]?.command, "/make-ticket P0-2");
    assert.ok(
      ticketCommands.findIndex((entry) => entry.command === "/review-ticket P0-1") <
        ticketCommands.findIndex((entry) => entry.command === "/make-ticket P0-2"),
    );
  });

  it("runs resolve after the cadence is reached, before the next ticket", async () => {
    const fixture = writeFixture(
      tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }, { id: 2, status: "todo" }] }]),
    );
    const recorded: Recorded = { sessions: [], commands: [], phases: [], stops: [], boundaries: [] };
    process.chdir(fixture.directory);
    await runPackageLoop(
      fixture.packageEntry,
      options({ resolveEvery: 1 }),
      deps(fixture, recorded, advanceStatus),
    );
    const reviewIndex = recorded.commands.findIndex(
      (entry) => entry.command === "/review-ticket P0-1",
    );
    const resolveIndex = recorded.commands.findIndex(
      (entry) => entry.command === "/resolve-ticket",
    );
    assert.ok(reviewIndex >= 0);
    assert.ok(resolveIndex > reviewIndex);
    assert.ok(resolveIndex < recorded.commands.findIndex((entry) => entry.command === "/make-ticket P0-2"));
  });

  it("continues in the same package when find adds a ticket", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded: Recorded = { sessions: [], commands: [], phases: [], stops: [], boundaries: [] };
    let findRounds = 0;
    const advance = (command: string, current: Fixture): void => {
      if (command.startsWith("/find-omissions")) {
        findRounds++;
        if (findRounds === 1) {
          const data = JSON.parse(readFileSync(current.ticketsPath, "utf-8")) as TicketsJson;
          data.phases[0]?.tickets.push({
            id: 2,
            phaseId: 0,
            status: "todo",
            title: "added",
          });
          writeFileSync(current.ticketsPath, JSON.stringify(data, null, 2));
          return;
        }
        return;
      }
      advanceStatus(command, current);
    };
    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advance),
    );
    assert.strictEqual(processed, 2);
    assert.strictEqual(findRounds, 2);
    assert.ok(recorded.commands.some((entry) => entry.command === "/make-ticket P0-2"));
  });

  it("stops after three escalations and sends a Slack stop message", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded: Recorded = { sessions: [], commands: [], phases: [], stops: [], boundaries: [] };
    await assert.rejects(
      () =>
        runPackageLoop(
          fixture.packageEntry,
          options(),
          deps(fixture, recorded, () => {}),
        ),
      // PX-484: exhausted escalation is a repairable failure with a diagnostic,
      // not a hard stop; the watcher prints it and retries on the next tick.
      (error: unknown) =>
        error instanceof LoopRepairError
        && error.diagnostic.code === "ESCALATION_EXHAUSTED"
        && /three escalations/.test(error.diagnostic.problem),
    );
    assert.deepStrictEqual(
      recorded.commands.map((entry) => entry.escalationLevel),
      [0, 1, 2, 3],
    );
    assert.deepStrictEqual(
      recorded.commands.map((entry) => entry.isResume),
      [false, true, true, true],
    );
    assert.strictEqual(recorded.stops.length, 0);
  });

  it("restores the previous cwd when the loop stops", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded: Recorded = { sessions: [], commands: [], phases: [], stops: [], boundaries: [] };
    const previous = process.cwd();
    await assert.rejects(() =>
      runPackageLoop(
        fixture.packageEntry,
        options(),
        deps(fixture, recorded, () => {}),
      ),
    );
    assert.strictEqual(process.cwd(), previous);
  });
});

// @verifies C001, C002, C004, C005, C006
describe("runPackageLoop — durable boundary completion", () => {
  // [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
  it("adopts a pre-existing terminal package without running the boundary", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    const before = readFileSync(fixture.ticketsPath, "utf-8");
    const recorded = emptyRecorded();

    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );

    assert.strictEqual(processed, 0);
    assert.deepStrictEqual(recorded.commands, []);
    assert.deepStrictEqual(recorded.boundaries, []);
    assert.strictEqual(readFileSync(fixture.ticketsPath, "utf-8"), before);
    const state = readBoundaryState(fixture.directory);
    assert.strictEqual(completionSourceOf(state), "legacy");
    assert.strictEqual(state?.ticketSetDigest, computeTicketSetDigest(data));

    recorded.commands.length = 0;
    const second = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );
    assert.strictEqual(second, 0);
    assert.deepStrictEqual(recorded.commands, []);
  });

  // [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
  it("adopts a pre-existing terminal package when the state file is unreadable", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    writeFileSync(join(fixture.directory, BOUNDARY_STATE_FILE), "{broken");
    const recorded = emptyRecorded();
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (message: string) => warnings.push(message);
    try {
      const processed = await runPackageLoop(
        fixture.packageEntry,
        options(),
        deps(fixture, recorded, advanceStatus),
      );
      assert.strictEqual(processed, 0);
      assert.deepStrictEqual(recorded.commands, []);
      assert.strictEqual(
        completionSourceOf(readBoundaryState(fixture.directory)),
        "legacy",
      );
      assert.ok(warnings.length > 0);
    } finally {
      console.warn = originalWarn;
    }
  });

  // [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
  it("reaches the endpoint by adopting a pre-existing terminal package", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    const recorded = emptyRecorded();

    const result = await runWorkspaceLoop(
      options({
        workspace: {
          root: "/ws",
          name: "ws",
          packages: [fixture.packageEntry],
        },
      }),
      deps(fixture, recorded, advanceStatus),
    );

    assert.strictEqual(result.processed, 0);
    assert.strictEqual(result.allSelectedComplete, true);
    assert.deepStrictEqual(recorded.commands, []);
    assert.strictEqual(
      completionSourceOf(readBoundaryState(fixture.directory)),
      "legacy",
    );
  });

  // A manual find may add tickets after a package was adopted. The legacy
  // digest no longer matches, so the adoption must not suppress the boundary
  // once the added tickets are reviewed.
  // [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
  it("runs the boundary after a manual find adds tickets to an adopted package", async () => {
    const original = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(original);
    writeBoundaryState(
      fixture.directory,
      createLegacyCompletionState("pkg-fixture", original, "2026-11-18T00:00:00.000Z"),
    );
    const withAdded = JSON.parse(
      readFileSync(fixture.ticketsPath, "utf-8"),
    ) as TicketsJson;
    withAdded.phases[0]?.tickets.push({
      id: 2,
      phaseId: 0,
      status: "todo",
      title: "added by a manual find",
    });
    writeFileSync(fixture.ticketsPath, JSON.stringify(withAdded, null, 2));
    const recorded = emptyRecorded();

    const processed = await runPackageLoop(
      fixture.packageEntry,
      options({ resolveEvery: 0 }),
      deps(fixture, recorded, advanceStatus),
    );

    assert.strictEqual(processed, 1);
    const commands = recorded.commands.map((entry) => entry.command);
    assert.deepStrictEqual(commands.slice(0, 4), [
      "/make-ticket P0-2",
      "/plan-ticket P0-2",
      "/start-ticket P0-2",
      "/review-ticket P0-2",
    ]);
    assert.strictEqual(commands.at(-2), "/consolidate-stubs");
    assert.strictEqual(commands.at(-1), "/find-omissions");
    const state = readBoundaryState(fixture.directory);
    assert.strictEqual(completionSourceOf(state), "boundary");
    assert.strictEqual(state?.find?.status, "COMPLETE");
  });

  // [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
  it("keeps -n 1 semantics after a manual find adds tickets to an adopted package", async () => {
    const original = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(original);
    writeBoundaryState(
      fixture.directory,
      createLegacyCompletionState("pkg-fixture", original, "2026-11-18T00:00:00.000Z"),
    );
    const withAdded = JSON.parse(
      readFileSync(fixture.ticketsPath, "utf-8"),
    ) as TicketsJson;
    withAdded.phases[0]?.tickets.push({
      id: 2,
      phaseId: 0,
      status: "todo",
      title: "added by a manual find",
    });
    writeFileSync(fixture.ticketsPath, JSON.stringify(withAdded, null, 2));
    const recorded = emptyRecorded();

    await runPackageLoop(
      fixture.packageEntry,
      options({ resolveEvery: 0, noFind: true }),
      deps(fixture, recorded, advanceStatus),
    );

    const commands = recorded.commands.map((entry) => entry.command);
    assert.strictEqual(commands.at(-1), "/consolidate-stubs");
    assert.ok(!commands.includes("/find-omissions"));
    assert.strictEqual(readBoundaryState(fixture.directory)?.find?.status, "SKIPPED");
  });

  it("skips an endpoint package without touching Tickets.json", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    const before = readFileSync(fixture.ticketsPath, "utf-8");
    writeBoundaryState(fixture.directory, endpointStateFor(data));
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };

    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );

    assert.strictEqual(processed, 0);
    assert.deepStrictEqual(recorded.commands, []);
    assert.strictEqual(recorded.boundaries.length, 0);
    assert.strictEqual(readFileSync(fixture.ticketsPath, "utf-8"), before);
  });

  it("runs the boundary once, notifies once, and skips the next tick", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, boundaryPendingState(data));
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };

    await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );

    const boundaryCommands = recorded.commands.map((entry) => entry.command);
    assert.strictEqual(boundaryCommands[0], "/consolidate-stubs");
    assert.strictEqual(boundaryCommands[1], "/find-omissions");
    assert.strictEqual(boundaryCommands.length, 2);
    assert.strictEqual(recorded.boundaries.length, 1);
    assert.strictEqual(
      recorded.boundaries[0]?.lastReviewedTicketKey,
      "P0-1",
    );
    assert.strictEqual(recorded.boundaries[0]?.addedTicketCount, 0);
    assert.notStrictEqual(recorded.boundaries[0]?.findFinishedAt, null);

    const state = readBoundaryState(fixture.directory);
    assert.strictEqual(state?.consolidate?.status, "COMPLETE");
    assert.strictEqual(state?.find?.status, "COMPLETE");
    assert.strictEqual(state?.ticketSetDigest, computeTicketSetDigest(data));

    recorded.commands.length = 0;
    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );
    assert.strictEqual(processed, 0);
    assert.deepStrictEqual(recorded.commands, []);
    assert.strictEqual(recorded.boundaries.length, 1);
  });

  it("seeds a pending final resolve from the durable record", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, {
      ...createBoundaryState("pkg-fixture"),
      lastReviewedTicketKey: "P0-1",
      lastReviewedAt: "1970-01-01T00:00:00.000Z",
      reviewedSinceResolve: 1,
    });
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };

    await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );

    assert.strictEqual(recorded.commands[0]?.command, "/resolve-ticket");
    const tailCommands = recorded.commands.slice(-2).map((entry) => entry.command);
    assert.strictEqual(tailCommands[0], "/consolidate-stubs");
    assert.strictEqual(tailCommands[1], "/find-omissions");
  });

  it("continues the package when find adds a forNextRound ticket", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, boundaryPendingState(data));
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };
    let findRounds = 0;
    const advance = (command: string, current: Fixture): void => {
      if (command.startsWith("/find-omissions")) {
        findRounds++;
        if (findRounds === 1) {
          const data = JSON.parse(
            readFileSync(current.ticketsPath, "utf-8"),
          ) as TicketsJson;
          data.phases[0]?.tickets.push({
            id: 2,
            phaseId: 0,
            status: "todo",
            title: "added",
            forNextRound: true,
          });
          writeFileSync(current.ticketsPath, JSON.stringify(data, null, 2));
          return;
        }
        return;
      }
      advanceStatus(command, current);
    };

    await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advance),
    );

    assert.strictEqual(findRounds, 2);
    assert.ok(recorded.commands.some((entry) => entry.command === "/make-ticket P0-2"));
  });

  it("does not complete the boundary when find throws", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, boundaryPendingState(data));
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };
    const advance = (command: string): void => {
      if (command.startsWith("/find-omissions")) throw new Error("find failed");
    };

    await assert.rejects(
      () =>
        runPackageLoop(
          fixture.packageEntry,
          options(),
          deps(fixture, recorded, advance),
        ),
      (error: unknown) =>
        error instanceof LoopRepairError && error.diagnostic.problem === "find failed",
    );

    const state = readBoundaryState(fixture.directory);
    assert.strictEqual(state?.consolidate?.status, "COMPLETE");
    assert.strictEqual(state?.find?.status, "IN_PROGRESS");
    assert.strictEqual(recorded.boundaries.length, 0);
    assert.strictEqual(recorded.stops.length, 0);
  });

  it("records a skipped find when noFind is set and reaches the endpoint", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, boundaryPendingState(data));
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };

    await runPackageLoop(
      fixture.packageEntry,
      options({ noFind: true }),
      deps(fixture, recorded, advanceStatus),
    );

    assert.deepStrictEqual(
      recorded.commands.map((entry) => entry.command),
      ["/consolidate-stubs"],
    );
    const state = readBoundaryState(fixture.directory);
    assert.strictEqual(state?.find?.status, "SKIPPED");
    assert.strictEqual(recorded.boundaries.length, 1);
    assert.strictEqual(recorded.boundaries[0]?.findFinishedAt, null);

    recorded.commands.length = 0;
    const processed = await runPackageLoop(
      fixture.packageEntry,
      options({ noFind: true }),
      deps(fixture, recorded, advanceStatus),
    );
    assert.strictEqual(processed, 0);
    assert.deepStrictEqual(recorded.commands, []);
  });

  it("adopts an empty ticket set without running the boundary", async () => {
    const fixture = writeFixture(tickets([]));
    const recorded = emptyRecorded();

    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );

    assert.strictEqual(processed, 0);
    assert.deepStrictEqual(recorded.commands, []);
    assert.strictEqual(
      completionSourceOf(readBoundaryState(fixture.directory)),
      "legacy",
    );
  });

  it("exits when an explicit endpoint selection skips an earlier pending package", async () => {
    const firstData = tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]);
    const secondData = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const first = writeFixture(firstData);
    const second = writeFixture(secondData);
    const secondEntry = {
      ...second.packageEntry,
      id: "pkg-second",
      name: "second",
    };
    writeBoundaryState(second.directory, endpointStateFor(secondData, "pkg-second"));
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };

    const result = await runWorkspaceLoop(
      options({
        packages: ["second"],
        workspace: {
          root: "/ws",
          name: "ws",
          packages: [first.packageEntry, secondEntry],
        },
      }),
      deps(second, recorded, advanceStatus),
    );

    assert.strictEqual(result.processed, 0);
    assert.strictEqual(result.allSelectedComplete, true);
    assert.deepStrictEqual(recorded.commands, []);
  });

  it("skips an endpoint package and starts the next package", async () => {
    const firstData = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const secondData = tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]);
    const first = writeFixture(firstData);
    const second = writeFixture(secondData);
    writeBoundaryState(first.directory, endpointStateFor(firstData));
    const beforeFirst = readFileSync(first.ticketsPath, "utf-8");
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };
    let active = first;
    const workspaceDeps: PackageLoopDeps = {
      withSession: async <T>(
        cwd: string,
        _config: SessionConfig,
        run: (session: AcpSession) => Promise<T>,
      ): Promise<T> => {
        active = cwd === first.directory ? first : second;
        return run({} as AcpSession);
      },
      runCommand: async (_session: AcpSession, command: string) => {
        recorded.commands.push({ command, escalationLevel: 0 });
        advanceStatus(command, active);
        return "";
      },
      sendSlackPhaseComplete: async () => {},
      sendSlackStop: async () => {},
      sendSlackBoundaryComplete: async () => {},
      now: () => 0,
    };

    const result = await runWorkspaceLoop(
      options({
        packages: [],
        workspace: {
          root: "/ws",
          name: "ws",
          packages: [first.packageEntry, second.packageEntry],
        },
      }),
      workspaceDeps,
    );

    assert.strictEqual(result.processed, 1);
    assert.strictEqual(result.allSelectedComplete, true);
    assert.strictEqual(recorded.commands[0]?.command, "/make-ticket P0-1");
    assert.strictEqual(readFileSync(first.ticketsPath, "utf-8"), beforeFirst);
    assert.strictEqual(
      recorded.commands.filter((entry) => entry.command === "/consolidate-stubs").length,
      1,
    );
  });
});

// P27-2 — an unfinished find is resumed, not converted into a dead end.
// [::TICKET::] P27-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P27-2 --for-spec --no-implementation-order`.
function boundaryFor(
  data: TicketsJson,
  findStatus: "IN_PROGRESS" | null,
): BoundaryState {
  const at = "1970-01-01T00:00:00.000Z";
  return {
    ...createBoundaryState("pkg-fixture"),
    lastReviewedTicketKey: "P0-1",
    lastReviewedAt: at,
    reviewedSinceResolve: 0,
    ticketSetDigest: computeTicketSetDigest(data),
    consolidate: {
      status: "COMPLETE",
      startedAt: at,
      finishedAt: at,
      addedTicketKeys: [],
    },
    find:
      findStatus === "IN_PROGRESS"
        ? {
            status: "IN_PROGRESS",
            startedAt: at,
            finishedAt: null,
            addedTicketKeys: [],
          }
        : null,
  };
}

function findCommandsOf(recorded: Recorded): string[] {
  return recorded.commands
    .map((entry) => entry.command)
    .filter((command) => command.startsWith("/find-omissions"));
}

/** Keep the sole ticket remanded so every find round leaves the same evidence. */
function keepRemandedAfterFind(command: string, current: Fixture): void {
  if (!command.startsWith("/find-omissions")) return;
  const next = JSON.parse(
    readFileSync(current.ticketsPath, "utf-8"),
  ) as TicketsJson;
  const ticket = next.phases[0]?.tickets[0];
  if (ticket !== undefined) ticket.status = "remanded";
  writeFileSync(current.ticketsPath, JSON.stringify(next, null, 2));
}

// @verifies C004
// @verifies C005
// [::TICKET::] PX-472 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-472 --for-spec --no-implementation-order`.
describe("runWorkspaceLoop — Tickets.json ownership", () => {
// [::TICKET::] PX-472 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-472 --for-spec --no-implementation-order`.
  function missingPackage(): WorkspacePackage {
    const directory = mkdtempSync(join(tmpdir(), "conver-runner-missing-"));
    return {
      id: "pkg-missing",
      name: "missing",
      path: ".",
      directory,
      ticketsPath: join(directory, "Tickets.json"),
    };
  }

  it("rejects a selected package without Tickets.json with a named error", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const present = writeFixture(data);
    const recorded = emptyRecorded();

    await assert.rejects(
      () =>
        runWorkspaceLoop(
          options({
            packages: ["missing"],
            workspace: {
              root: "/ws",
              name: "ws",
              packages: [present.packageEntry, missingPackage()],
            },
          }),
          deps(present, recorded, advanceStatus),
        ),
      (error: unknown) =>
        error instanceof MissingTicketsError &&
        error.code === "MISSING_TICKETS" &&
        error.message.includes("missing") &&
        error.message.includes("/split-to-tickets"),
    );
    assert.deepStrictEqual(recorded.sessions, []);
  });

  it("ignores an excluded package without Tickets.json", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const present = writeFixture(data);
    writeBoundaryState(present.directory, endpointStateFor(data));
    const recorded = emptyRecorded();

    const result = await runWorkspaceLoop(
      options({
        packages: [present.packageEntry.name],
        workspace: {
          root: "/ws",
          name: "ws",
          packages: [present.packageEntry, missingPackage()],
        },
      }),
      deps(present, recorded, advanceStatus),
    );

    assert.strictEqual(result.processed, 0);
    assert.strictEqual(result.allSelectedComplete, true);
    assert.deepStrictEqual(recorded.sessions, []);
  });
});

// [::TICKET::] PX-439 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-439 --for-spec --no-implementation-order`.
describe("buildFindCommand", () => {
  it("C004: a find without resume carries no argument", () => {
    assert.strictEqual(buildFindCommand(false), "/find-omissions");
  });

  it("C004: a resumed find carries only the fixed directive", () => {
    assert.strictEqual(
      buildFindCommand(true),
      `/find-omissions\n\n${FIND_RESUME_DIRECTIVE}`,
    );
  });
});

describe("runPackageLoop — unfinished find recovery", () => {
  it("C001/C002/C003/C004: a remanded ticket sends two notices and resumes find with the directive", async () => {
// [::TICKET::] PX-449 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-449 --for-spec --no-implementation-order`.
    const data = tickets([
      {
        id: 0,
        tickets: [
          { id: 1, status: "reviewed" },
          { id: 2, status: "remanded" },
        ],
      },
    ]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, boundaryFor(data, "IN_PROGRESS"));
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };
    const events: string[] = [];
    const activityCalls: Array<{ command: string; ticketKey: string | null }> = [];
    const display: DisplayHooks = {
      onUpdate: () => {},
      onFlush: () => {},
      onPackageStart: () => {},
      onCommandStart: (_packageName, command, ticketKey) => {
        activityCalls.push({ command, ticketKey });
      },
      onCommandEnd: () => {},
    };
    const advance = (command: string, current: Fixture): void => {
      if (command.startsWith("/find-omissions")) {
        events.push("find");
        const next = JSON.parse(
          readFileSync(current.ticketsPath, "utf-8"),
        ) as TicketsJson;
        const phase = next.phases[0];
        const ticket = phase?.tickets.find((entry) => entry.id === 2);
        if (ticket !== undefined) ticket.status = "R1";
        writeFileSync(current.ticketsPath, JSON.stringify(next, null, 2));
      }
    };

    await runPackageLoop(
      fixture.packageEntry,
      options({ display }),
      deps(fixture, recorded, advance, {
        detectUnfinishedFind: async () => ({
          unfinished: true,
          evidence: [{ kind: "remanded" }],
        }),
        sendSlackStop: async (_url, context) => {
          recorded.stops.push(context);
          events.push("stop");
        },
        sendSlackFindUnfinished: async (_url, context) => {
          recorded.findUnfinished ??= [];
          recorded.findUnfinished.push(context);
          events.push("find-unfinished");
        },
      }),
    );

    assert.strictEqual(recorded.stops.length, 1);
    assert.strictEqual(recorded.stops[0]?.reason, "invalid status remanded on P0-2");
    assert.strictEqual(recorded.stops[0]?.packageName, "fixture");
    assert.strictEqual(recorded.findUnfinished?.length, 1);
    assert.deepStrictEqual(events, ["stop", "find-unfinished", "find"]);

    const findCommands = findCommandsOf(recorded);
    assert.strictEqual(findCommands.length, 1);
    assert.strictEqual(
      findCommands[0],
      `/find-omissions\n\n${FIND_RESUME_DIRECTIVE}`,
    );
    assert.strictEqual(
      recorded.commands.find((entry) => entry.command.startsWith("/find-omissions"))?.isResume,
      true,
    );
    assert.strictEqual(recorded.boundaries.length, 1);
    assert.ok(
      activityCalls.some(
        (call) => call.command === "/find-omissions" && call.ticketKey === "P0-2",
      ),
    );
    assert.ok(activityCalls.every((call) => !call.command.includes("\n")));
  });

  it("C001: after the resumed find adds a ticket the loop runs make, plan, start and review", async () => {
    const data = tickets([
      {
        id: 0,
        tickets: [
          { id: 1, status: "reviewed" },
          { id: 2, status: "remanded" },
        ],
      },
    ]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, boundaryFor(data, "IN_PROGRESS"));
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };
    let findRuns = 0;
    const advance = (command: string, current: Fixture): void => {
      if (command.startsWith("/find-omissions")) {
        findRuns++;
        if (findRuns === 1) {
          const next = JSON.parse(
            readFileSync(current.ticketsPath, "utf-8"),
          ) as TicketsJson;
          const phase = next.phases[0];
          const ticket = phase?.tickets.find((entry) => entry.id === 2);
          if (ticket !== undefined) ticket.status = "R1";
          phase?.tickets.push({ id: 3, phaseId: 0, status: "todo", title: "added" });
          writeFileSync(current.ticketsPath, JSON.stringify(next, null, 2));
        }
        return;
      }
      advanceStatus(command, current);
    };

    await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advance, {
        detectUnfinishedFind: async () => ({
          unfinished: findRuns === 0,
          evidence: findRuns === 0 ? [{ kind: "remanded" }] : [],
        }),
      }),
    );

    const commands = recorded.commands.map((entry) => entry.command);
    const makeIndex = commands.indexOf("/make-ticket P0-3");
    assert.ok(makeIndex >= 0, "the added ticket is picked up");
    assert.deepStrictEqual(commands.slice(makeIndex, makeIndex + 4), [
      "/make-ticket P0-3",
      "/plan-ticket P0-3",
      "/start-ticket P0-3",
      "/review-ticket P0-3",
    ]);
    assert.strictEqual(findRuns, 2);
    // The stop-format notice is sent as an alert even though the loop
    // continues; it records what was seen, not a termination.
    assert.strictEqual(recorded.stops.length, 1);
    assert.ok(!findCommandsOf(recorded)[1]?.includes(FIND_RESUME_DIRECTIVE));
  });

  it("C004: an unknown status still stops without a find", async () => {
    const fixture = writeFixture(
      tickets([{ id: 0, tickets: [{ id: 1, status: "mystery" }] }]),
    );
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };

    await assert.rejects(
      () =>
        runPackageLoop(
          fixture.packageEntry,
          options(),
          deps(fixture, recorded, advanceStatus),
        ),
      (error: unknown) =>
        error instanceof LoopRepairError && error.diagnostic.code === "INVALID_TICKET_STATUS",
    );
    assert.strictEqual(findCommandsOf(recorded).length, 0);
    assert.strictEqual(recorded.findUnfinished?.length ?? 0, 0);
  });

  it("C004: a remanded ticket without positive evidence still stops", async () => {
    const fixture = writeFixture(
      tickets([{ id: 0, tickets: [{ id: 1, status: "remanded" }] }]),
    );
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };

    await assert.rejects(
      () =>
        runPackageLoop(
          fixture.packageEntry,
          options(),
          deps(fixture, recorded, advanceStatus, {
            detectUnfinishedFind: async () => ({ unfinished: false, evidence: [] }),
          }),
        ),
      (error: unknown) => error instanceof LoopStoppedError,
    );
    assert.strictEqual(recorded.stops.length, 1);
    assert.strictEqual(findCommandsOf(recorded).length, 0);
  });

  it("C004: --no-find still stops on remanded", async () => {
    const fixture = writeFixture(
      tickets([{ id: 0, tickets: [{ id: 1, status: "remanded" }] }]),
    );
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };

    await assert.rejects(
      () =>
        runPackageLoop(
          fixture.packageEntry,
          options({ noFind: true }),
          deps(fixture, recorded, advanceStatus, {
            detectUnfinishedFind: async () => ({
              unfinished: true,
              evidence: [{ kind: "remanded" }],
            }),
          }),
        ),
      (error: unknown) =>
        error instanceof LoopRepairError && error.diagnostic.code === "INVALID_TICKET_STATUS",
    );
    assert.strictEqual(findCommandsOf(recorded).length, 0);
  });

  it("C004: recovery stops at the find-round limit", async () => {
    const fixture = writeFixture(
      tickets([{ id: 0, tickets: [{ id: 1, status: "remanded" }] }]),
    );
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };

    await assert.rejects(
      () =>
        runPackageLoop(
          fixture.packageEntry,
          options(),
          deps(fixture, recorded, keepRemandedAfterFind, {
            detectUnfinishedFind: async () => ({
              unfinished: true,
              evidence: [{ kind: "remanded" }],
            }),
          }),
        ),
      (error: unknown) =>
        error instanceof LoopRepairError
        && error.diagnostic.code === "FIND_ROUND_LIMIT"
        && /reaching the limit/.test(error.diagnostic.problem),
    );
    assert.strictEqual(findCommandsOf(recorded).length, MAX_FIND_ROUNDS);
    // Each recovery round notifies the remanded stop before resuming find.
    assert.strictEqual(recorded.stops.length, MAX_FIND_ROUNDS);
  });

  it("C004: 既定の探索ラウンド上限は5", () => {
    assert.strictEqual(MAX_FIND_ROUNDS, 5);
  });

  it("C004: options.maxFindRounds が既定の上限を上書きする", async () => {
    const fixture = writeFixture(
      tickets([{ id: 0, tickets: [{ id: 1, status: "remanded" }] }]),
    );
    const recorded: Recorded = {
      sessions: [],
      commands: [],
      phases: [],
      stops: [],
      boundaries: [],
    };

    await assert.rejects(
      () =>
        runPackageLoop(
          fixture.packageEntry,
          options({ maxFindRounds: 2 }),
          deps(fixture, recorded, keepRemandedAfterFind, {
            detectUnfinishedFind: async () => ({
              unfinished: true,
              evidence: [{ kind: "remanded" }],
            }),
          }),
        ),
      (error: unknown) =>
        error instanceof LoopRepairError
        && error.diagnostic.code === "FIND_ROUND_LIMIT"
        && /reaching the limit of 2/.test(error.diagnostic.problem),
    );
    assert.strictEqual(findCommandsOf(recorded).length, 2);
    assert.strictEqual(recorded.stops.length, 2);
  });

  // [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
  it("C004: adopts an all-terminal package with an interrupted find", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, boundaryFor(data, "IN_PROGRESS"));
    const recorded = emptyRecorded();

    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );

    assert.strictEqual(processed, 0);
    assert.deepStrictEqual(recorded.commands, []);
    assert.strictEqual(
      completionSourceOf(readBoundaryState(fixture.directory)),
      "legacy",
    );
  });

  // [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
  it("C004: adopts an all-terminal package whose consolidate completed and find never started", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, boundaryFor(data, null));
    const recorded = emptyRecorded();

    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );

    assert.strictEqual(processed, 0);
    assert.deepStrictEqual(recorded.commands, []);
    assert.strictEqual(
      completionSourceOf(readBoundaryState(fixture.directory)),
      "legacy",
    );
  });

  // [::TICKET::] PX-446 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-446 --for-spec --no-implementation-order`.
  it("C004: a completed find with a stale digest still runs consolidate and find", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, {
      ...endpointStateFor(data),
      ticketSetDigest: "sha256:stale",
    });
    const recorded = emptyRecorded();

    await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );

    const commands = recorded.commands.map((entry) => entry.command);
    const consolidateIndex = commands.indexOf("/consolidate-stubs");
    const findIndex = commands.indexOf("/find-omissions");
    assert.ok(consolidateIndex >= 0);
    assert.ok(findIndex > consolidateIndex);
  });

  // [::TICKET::] PX-448 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-448 --for-spec --no-implementation-order`.
  it("C001: starts with the ticket command when a durable resolve is pending", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "planned" }] }]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, {
      ...createBoundaryState("pkg-fixture"),
      lastReviewedTicketKey: "P0-1",
      lastReviewedAt: "1970-01-01T00:00:00.000Z",
      reviewedSinceResolve: 4,
    });
    const recorded = emptyRecorded();

    await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );

    const commands = recorded.commands.map((entry) => entry.command);
    assert.strictEqual(commands[0], "/start-ticket P0-1");
    const resolveIndex = commands.findIndex(
      (command) => command === "/resolve-ticket",
    );
    assert.ok(resolveIndex > 0, `commands: ${commands.join(", ")}`);
  });
});

// @verifies C001
describe("package reference dispatch", () => {
  it("C001 attaches the persistence reference and leaves epush unreferenced", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const pkg = {
      ...fixture.packageEntry,
      name: "doors-postgres",
      family: "persistence" as const,
    };
    const familyPackages = [
      { id: pkg.id, name: "doors-postgres", path: pkg.path },
      { id: "pkg-port", name: "doors-store", path: "crates/doors-store" },
      { id: "pkg-memory", name: "doors-memory", path: "crates/doors-memory" },
      { id: "pkg-sqlite", name: "doors-sqlite", path: "crates/doors-sqlite" },
      { id: "pkg-mysql", name: "doors-mysql", path: "crates/doors-mysql" },
    ];
    const model = {
      root: "/ws",
      name: "ws",
      packages: [pkg],
      familyIndex: buildFamilyIndex({
        status: "COMPLETE",
        workspace: { packages: familyPackages },
        adapters: {
          database_policy: {
            applicable: true,
            port_package: "doors-store",
            backend_prefix: "doors",
          },
        },
      }),
    };
    const recorded = emptyRecorded();

    await runPackageLoop(
      pkg,
      options({ workspace: model, resolveEvery: 1, pushEnabled: true }),
      deps(fixture, recorded, advanceStatus),
    );

    const make = recorded.commands.find((entry) => entry.command.startsWith("/make-ticket"));
    assert.match(make?.packageReference ?? "", /doors-store=StorePort/);
    const epush = recorded.commands.find((entry) => entry.command === "/epush-branch");
    assert.ok(epush);
    assert.equal(epush?.packageReference, undefined);
  });
});

// PX-493 C003: deadline timeouts are excluded from session-level retry.
// @verifies C003
// [::TICKET::] PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-493 --for-spec --no-implementation-order`.
describe("isRecoverableError timeout exclusion (PX-493)", () => {
  it("C003: CommandTimeoutError is not retryable and the operation runs exactly once", async () => {
    const { CommandTimeoutError } = await import("./error.js");
    const { isRecoverableError, retryWithBackoff, retryPolicy } = await import("./runner.js");
    assert.equal(isRecoverableError(new CommandTimeoutError("コマンドがタイムアウトしました: /x (120ms)")), false);
    let calls = 0;
    await assert.rejects(retryWithBackoff(async () => {
      calls += 1;
      throw new CommandTimeoutError("コマンドがタイムアウトしました: /x (120ms)");
    }, { ...retryPolicy, baseDelayMs: 1, maxDelayMs: 1, jitterMs: 0, isRetryable: isRecoverableError }));
    assert.equal(calls, 1);
  });

  it("C003: plain timeout-marker errors (session init) stay retryable", async () => {
    const { isRecoverableError } = await import("./runner.js");
    assert.equal(isRecoverableError(new Error("ACPセッション初期化タイムアウト")), true);
    assert.equal(isRecoverableError(new Error("ACP connection closed")), true);
    assert.equal(isRecoverableError(new Error("API Error: 429 rate_limit_error")), false);
  });
});

// @verifies C002
// @verifies C003
// @verifies C004
describe("runPackageLoop — find-added terminal ticket normalization", () => {
  it("C002: resets a reviewed find-added ticket, records the normalized digest, and continues the loop", async () => {
    const fixture = writeFixture(
      tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]),
    );
    const recorded = emptyRecorded();
    let findRounds = 0;
    let addedStatusAtMake: string | undefined;
    let storedDigestAtMake: string | null | undefined;
    let liveDigestAtMake: string | undefined;
    const advance = (command: string, current: Fixture): void => {
      if (command.startsWith("/find-omissions")) {
        findRounds++;
        if (findRounds === 1) {
          const data = JSON.parse(
            readFileSync(current.ticketsPath, "utf-8"),
          ) as TicketsJson;
          data.phases[0]?.tickets.push({
            id: 2,
            phaseId: 0,
            status: "reviewed",
            title: "added",
            completedAt: "2026-12-15T00:04:00.000Z",
          });
          writeFileSync(current.ticketsPath, JSON.stringify(data, null, 2));
        }
        return;
      }
      if (command === "/make-ticket P0-2") {
        const state = readBoundaryState(current.directory);
        const liveData = JSON.parse(
          readFileSync(current.ticketsPath, "utf-8"),
        ) as TicketsJson;
        addedStatusAtMake = liveData.phases[0]?.tickets.find(
          (ticket) => ticket.id === 2,
        )?.status;
        storedDigestAtMake = state?.ticketSetDigest;
        liveDigestAtMake = computeTicketSetDigest(liveData);
      }
      advanceStatus(command, current);
    };
    let output = "";
    process.stdout.write = ((chunk: string | Uint8Array) => {
      output += String(chunk);
      return true;
    }) as typeof process.stdout.write;

    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advance),
    );

    assert.strictEqual(processed, 2);
    assert.strictEqual(findRounds, 2);
    assert.strictEqual(addedStatusAtMake, "todo");
    assert.ok(storedDigestAtMake);
    assert.strictEqual(storedDigestAtMake, liveDigestAtMake);
    assert.match(
      output,
      /\[boundary\] package=fixture find-added terminal ticket reset to todo: P0-2 \(was reviewed\)/,
    );
    const commands = recorded.commands.map((entry) => entry.command);
    const makeIndex = commands.indexOf("/make-ticket P0-2");
    assert.ok(makeIndex >= 0, `commands: ${commands.join(", ")}`);
    assert.deepStrictEqual(commands.slice(makeIndex, makeIndex + 4), [
      "/make-ticket P0-2",
      "/plan-ticket P0-2",
      "/start-ticket P0-2",
      "/review-ticket P0-2",
    ]);
    const finalData = JSON.parse(
      readFileSync(fixture.ticketsPath, "utf-8"),
    ) as TicketsJson;
    const finalState = readBoundaryState(fixture.directory);
    assert.strictEqual(finalState?.find?.status, "COMPLETE");
    assert.strictEqual(
      finalState?.ticketSetDigest,
      computeTicketSetDigest(finalData),
    );
  });

  it("C002: leaves a normal todo find-added ticket unchanged and emits no reset log", async () => {
    const fixture = writeFixture(
      tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]),
    );
    const recorded = emptyRecorded();
    let findRounds = 0;
    let addedStatusAtMake: string | undefined;
    const advance = (command: string, current: Fixture): void => {
      if (command.startsWith("/find-omissions")) {
        findRounds++;
        if (findRounds === 1) {
          const data = JSON.parse(
            readFileSync(current.ticketsPath, "utf-8"),
          ) as TicketsJson;
          data.phases[0]?.tickets.push({
            id: 2,
            phaseId: 0,
            status: "todo",
            title: "added",
          });
          writeFileSync(current.ticketsPath, JSON.stringify(data, null, 2));
        }
        return;
      }
      if (command === "/make-ticket P0-2") {
        const liveData = JSON.parse(
          readFileSync(current.ticketsPath, "utf-8"),
        ) as TicketsJson;
        addedStatusAtMake = liveData.phases[0]?.tickets.find(
          (ticket) => ticket.id === 2,
        )?.status;
      }
      advanceStatus(command, current);
    };
    let output = "";
    process.stdout.write = ((chunk: string | Uint8Array) => {
      output += String(chunk);
      return true;
    }) as typeof process.stdout.write;

    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advance),
    );

    assert.strictEqual(processed, 2);
    assert.strictEqual(findRounds, 2);
    assert.strictEqual(addedStatusAtMake, "todo");
    assert.doesNotMatch(output, /find-added terminal ticket reset to todo/);
    assert.ok(
      recorded.commands.some((entry) => entry.command === "/make-ticket P0-2"),
    );
  });

  it("C002: resets only the reviewed member of a mixed find addition set", async () => {
    const fixture = writeFixture(
      tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]),
    );
    const recorded = emptyRecorded();
    let findRounds = 0;
    let statusesAtMake: Record<number, string | undefined> = {};
    const advance = (command: string, current: Fixture): void => {
      if (command.startsWith("/find-omissions")) {
        findRounds++;
        if (findRounds === 1) {
          const data = JSON.parse(
            readFileSync(current.ticketsPath, "utf-8"),
          ) as TicketsJson;
          data.phases[0]?.tickets.push(
            { id: 2, phaseId: 0, status: "reviewed", title: "added-reviewed" },
            { id: 3, phaseId: 0, status: "todo", title: "added-todo" },
          );
          writeFileSync(current.ticketsPath, JSON.stringify(data, null, 2));
        }
        return;
      }
      if (command === "/make-ticket P0-2") {
        const liveData = JSON.parse(
          readFileSync(current.ticketsPath, "utf-8"),
        ) as TicketsJson;
        statusesAtMake = {
          2: liveData.phases[0]?.tickets.find((ticket) => ticket.id === 2)?.status,
          3: liveData.phases[0]?.tickets.find((ticket) => ticket.id === 3)?.status,
        };
      }
      advanceStatus(command, current);
    };
    let output = "";
    process.stdout.write = ((chunk: string | Uint8Array) => {
      output += String(chunk);
      return true;
    }) as typeof process.stdout.write;

    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advance),
    );

    assert.strictEqual(processed, 3);
    assert.deepStrictEqual(statusesAtMake, { 2: "todo", 3: "todo" });
    assert.match(output, /reset to todo: P0-2 \(was reviewed\)/);
    assert.doesNotMatch(output, /reset to todo: P0-3/);
  });

  it("C002: does not normalize tickets added by a consolidate boundary", async () => {
    const fixture = writeFixture(
      tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]),
    );
    const recorded = emptyRecorded();
    const advance = (command: string, current: Fixture): void => {
      if (command === "/consolidate-stubs") {
        const data = JSON.parse(
          readFileSync(current.ticketsPath, "utf-8"),
        ) as TicketsJson;
        data.phases[0]?.tickets.push({
          id: 2,
          phaseId: 0,
          status: "reviewed",
          title: "consolidated",
        });
        writeFileSync(current.ticketsPath, JSON.stringify(data, null, 2));
        return;
      }
      advanceStatus(command, current);
    };
    let output = "";
    process.stdout.write = ((chunk: string | Uint8Array) => {
      output += String(chunk);
      return true;
    }) as typeof process.stdout.write;

    await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advance),
    );

    const data = JSON.parse(
      readFileSync(fixture.ticketsPath, "utf-8"),
    ) as TicketsJson;
    assert.strictEqual(
      data.phases[0]?.tickets.find((ticket) => ticket.id === 2)?.status,
      "reviewed",
    );
    assert.doesNotMatch(output, /find-added terminal ticket reset to todo: P0-2/);
  });

  it("C003: repairs a persisted damaged find boundary before endpoint and legacy adoption checks", async () => {
    const data = tickets([
      {
        id: 0,
        tickets: [
          { id: 1, status: "reviewed" },
          { id: 2, status: "reviewed" },
        ],
      },
    ]);
    const fixture = writeFixture(data);
    const at = "1970-01-01T00:00:00.000Z";
    writeBoundaryState(fixture.directory, {
      ...endpointStateFor(data),
      find: {
        status: "COMPLETE",
        startedAt: at,
        finishedAt: at,
        addedTicketKeys: ["P0-2"],
      },
    });
    const recorded = emptyRecorded();
    let output = "";
    process.stdout.write = ((chunk: string | Uint8Array) => {
      output += String(chunk);
      return true;
    }) as typeof process.stdout.write;

    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );

    assert.strictEqual(processed, 1);
    assert.deepStrictEqual(
      recorded.commands.slice(0, 4).map((entry) => entry.command),
      [
        "/make-ticket P0-2",
        "/plan-ticket P0-2",
        "/start-ticket P0-2",
        "/review-ticket P0-2",
      ],
    );
    assert.match(
      output,
      /\[boundary\] package=fixture find-added terminal ticket reset to todo: P0-2 \(was reviewed\)/,
    );
    const finalState = readBoundaryState(fixture.directory);
    assert.strictEqual(completionSourceOf(finalState), "boundary");
    assert.ok(recorded.commands.some((entry) => entry.command === "/find-omissions"));

    const secondRecorded = emptyRecorded();
    const secondProcessed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, secondRecorded, advanceStatus),
    );
    assert.strictEqual(secondProcessed, 0);
    assert.deepStrictEqual(secondRecorded.commands, []);
  });

  it("C003: does not log or reset non-terminal persisted find additions", async () => {
    const data = tickets([
      {
        id: 0,
        tickets: [
          { id: 1, status: "reviewed" },
          { id: 2, status: "todo" },
        ],
      },
    ]);
    const fixture = writeFixture(data);
    const at = "1970-01-01T00:00:00.000Z";
    writeBoundaryState(fixture.directory, {
      ...endpointStateFor(data),
      ticketSetDigest: computeTicketSetDigest(data),
      find: {
        status: "COMPLETE",
        startedAt: at,
        finishedAt: at,
        addedTicketKeys: ["P0-2"],
      },
    });
    const recorded = emptyRecorded();
    let output = "";
    process.stdout.write = ((chunk: string | Uint8Array) => {
      output += String(chunk);
      return true;
    }) as typeof process.stdout.write;

    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );

    assert.strictEqual(processed, 1);
    assert.ok(
      recorded.commands.some((entry) => entry.command === "/make-ticket P0-2"),
    );
    assert.doesNotMatch(output, /find-added terminal ticket reset to todo/);
  });

  it("C003: leaves an endpoint package with empty find additions unchanged", async () => {
    const data = tickets([
      { id: 0, tickets: [{ id: 1, status: "reviewed" }] },
    ]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, endpointStateFor(data));
    const before = readFileSync(fixture.ticketsPath, "utf-8");
    const recorded = emptyRecorded();
    let output = "";
    process.stdout.write = ((chunk: string | Uint8Array) => {
      output += String(chunk);
      return true;
    }) as typeof process.stdout.write;

    const processed = await runPackageLoop(
      fixture.packageEntry,
      options(),
      deps(fixture, recorded, advanceStatus),
    );

    assert.strictEqual(processed, 0);
    assert.deepStrictEqual(recorded.commands, []);
    assert.strictEqual(readFileSync(fixture.ticketsPath, "utf-8"), before);
    assert.doesNotMatch(output, /find-added terminal ticket reset to todo/);
  });
});


// @verifies C003 — readTicketsOrThrow retries transient corruption and wraps persistent failure
describe("readTicketsOrThrow retry behavior", () => {
  it("returns valid JSON after a transient empty read", () => {
    const directory = mkdtempSync(join(tmpdir(), "runner-retry-"));
    const ticketsPath = join(directory, "Tickets.json");
    writeFileSync(ticketsPath, "");
    let attempts = 0;
    const parsed = readTicketsOrThrow(ticketsPath, {
      attempts: 3,
      delayMs: 0,
      sleep: () => {},
      readFile: () => {
        attempts += 1;
        return attempts < 3 ? "" : '{"phases":[{"id":0,"tickets":[]}]}';
      },
    });
    assert.equal(parsed.phases.length, 1);
    assert.equal(attempts, 3);
  });

  it("wraps persistent malformed JSON in TicketReadError", () => {
    const directory = mkdtempSync(join(tmpdir(), "runner-invalid-"));
    const ticketsPath = join(directory, "Tickets.json");
    writeFileSync(ticketsPath, "{broken");
    assert.throws(
      () => readTicketsOrThrow(ticketsPath, { attempts: 2, delayMs: 0, sleep: () => {} }),
      TicketReadError,
    );
  });
});

// @verifies C003 — forced boundary execution bypasses endpoint skip and enforces refusal
describe("runForcedBoundaryCommand", () => {
  it("runs consolidate then find for an already endpoint package and persists COMPLETE", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, endpointStateFor(data));
    const recorded = emptyRecorded();
    const loopOptions = options();

    await runForcedBoundaryCommand(fixture.packageEntry, loopOptions, "consolidate", 1, deps(fixture, recorded, advanceStatus));
    await runForcedBoundaryCommand(fixture.packageEntry, loopOptions, "find", 1, deps(fixture, recorded, advanceStatus));

    assert.deepStrictEqual(
      recorded.commands.map((entry) => entry.command),
      ["/consolidate-stubs", "/find-omissions"],
    );
    const persisted = readBoundaryState(fixture.directory);
    assert.strictEqual(persisted?.consolidate?.status, "COMPLETE");
    assert.strictEqual(persisted?.find?.status, "COMPLETE");
  });

  it("throws STAGE_COMMAND_REFUSED and leaves the boundary IN_PROGRESS on refusal", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, endpointStateFor(data));
    const recorded = emptyRecorded();
    const refusalDeps = deps(fixture, recorded, advanceStatus, {
      runCommand: async () => "CONVER_REFUSAL {\"code\":\"FIND_BLOCKED\"}",
    });

    await assert.rejects(
      () => runForcedBoundaryCommand(fixture.packageEntry, options(), "find", 1, refusalDeps),
      (error: unknown) =>
        error instanceof LoopRepairError
        && error.diagnostic.code === "STAGE_COMMAND_REFUSED",
    );
    assert.strictEqual(readBoundaryState(fixture.directory)?.find?.status, "IN_PROGRESS");
  });

  it("treats a find preflight VERDICT: STOP as STAGE_COMMAND_REFUSED", async () => {
    const data = tickets([{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }]);
    const fixture = writeFixture(data);
    writeBoundaryState(fixture.directory, endpointStateFor(data));
    const recorded = emptyRecorded();
    const refusalDeps = deps(fixture, recorded, advanceStatus, {
      runCommand: async () =>
        "== find-omissions pre-flight ==\n[2/3] consolidated manifest FAIL\nVERDICT: STOP — fix the named problem above.",
    });

    await assert.rejects(
      () => runForcedBoundaryCommand(fixture.packageEntry, options(), "find", 1, refusalDeps),
      (error: unknown) =>
        error instanceof LoopRepairError
        && error.diagnostic.code === "STAGE_COMMAND_REFUSED",
    );
    assert.strictEqual(readBoundaryState(fixture.directory)?.find?.status, "IN_PROGRESS");
  });

});

// @verifies C003
// @verifies C004
// @verifies C005
describe("compact stage injection (PX-535)", () => {
  it("C003: sends bare /compact before plan and review in one ticket session", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    await runPackageLoop(
      fixture.packageEntry,
      options({ compactAt: ["plan", "review"] }),
      deps(fixture, recorded, advanceStatus),
    );
    assert.deepStrictEqual(
      recorded.commands.map((entry) => entry.command).slice(0, 6),
      [
        "/make-ticket P0-1",
        "/compact",
        "/plan-ticket P0-1",
        "/start-ticket P0-1",
        "/compact",
        "/review-ticket P0-1",
      ],
    );
    for (const compact of recorded.commands.filter((entry) => entry.command === "/compact")) {
      assert.strictEqual(compact.rawPrompt, true);
    }
    assert.ok(!commandHistory.snapshot().some((entry) => entry.command === "/compact"));
  });

  it("C003: skips compact before the first session command and never compacts make", async () => {
    const madeFixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "made" }] }]));
    const madeRecorded = emptyRecorded();
    await runPackageLoop(
      madeFixture.packageEntry,
      options({ compactAt: "all" }),
      deps(madeFixture, madeRecorded, advanceStatus),
    );
    assert.deepStrictEqual(
      madeRecorded.commands.map((entry) => entry.command).slice(0, 5),
      [
        "/plan-ticket P0-1",
        "/compact",
        "/start-ticket P0-1",
        "/compact",
        "/review-ticket P0-1",
      ],
    );

    const todoFixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const todoRecorded = emptyRecorded();
    await runPackageLoop(
      todoFixture.packageEntry,
      options({ compactAt: "all" }),
      deps(todoFixture, todoRecorded, advanceStatus),
    );
    assert.deepStrictEqual(
      todoRecorded.commands.map((entry) => entry.command).slice(0, 7),
      [
        "/make-ticket P0-1",
        "/compact",
        "/plan-ticket P0-1",
        "/compact",
        "/start-ticket P0-1",
        "/compact",
        "/review-ticket P0-1",
      ],
    );
  });

  it("C004: sends no compact when bindReviewInOneSession is false", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    await runPackageLoop(
      fixture.packageEntry,
      options({ bindReviewInOneSession: false, compactAt: "all" }),
      deps(fixture, recorded, advanceStatus),
    );
    assert.deepStrictEqual(
      recorded.commands.map((entry) => entry.command).slice(0, 4),
      [
        "/make-ticket P0-1",
        "/plan-ticket P0-1",
        "/start-ticket P0-1",
        "/review-ticket P0-1",
      ],
    );
    assert.ok(!recorded.commands.some((entry) => entry.command === "/compact"));
    assert.ok(recorded.sessions.length >= 4);
  });

  it("C005: warns on compact failure and keeps the stage in the same session", async () => {
    const fixture = writeFixture(tickets([{ id: 0, tickets: [{ id: 1, status: "todo" }] }]));
    const recorded = emptyRecorded();
    const sessionEvents: Array<{ session: number; command: string }> = [];
    let sessionCounter = 0;
    let warning = "";
    const originalStderr = process.stderr.write;
    process.stderr.write = ((chunk: string | Uint8Array) => {
      warning += String(chunk);
      return true;
    }) as typeof process.stderr.write;
    try {
      await runPackageLoop(
        fixture.packageEntry,
        options({ compactAt: ["plan"] }),
        deps(fixture, recorded, advanceStatus, {
          withSession: async <T>(
            _cwd: string,
            _config: SessionConfig,
            run: (session: AcpSession) => Promise<T>,
          ): Promise<T> => {
            const id = ++sessionCounter;
            return run({ id } as unknown as AcpSession);
          },
          runCommand: async (
            session: AcpSession,
            command: string,
          ): Promise<string> => {
            sessionEvents.push({
              session: (session as unknown as { id: number }).id,
              command,
            });
            if (command === "/compact") throw new Error("compact failed");
            advanceStatus(command, fixture);
            return "";
          },
        }),
      );
    } finally {
      process.stderr.write = originalStderr;
    }
    const compactEvent = sessionEvents.find((event) => event.command === "/compact");
    const planEvent = sessionEvents.find((event) => event.command === "/plan-ticket P0-1");
    assert.strictEqual(sessionEvents.filter((event) => event.command === "/compact").length, 1);
    assert.ok(warning.includes("[compact] failed"));
    assert.ok(compactEvent !== undefined && planEvent !== undefined);
    assert.strictEqual(compactEvent?.session, planEvent?.session);
    assert.ok(sessionEvents.some((event) => event.command === "/review-ticket P0-1"));
  });
});
