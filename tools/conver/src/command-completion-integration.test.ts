// command-completion-integration.test.ts — forced boundary and stage engine completion wiring.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LoopRepairError } from "./error.js";
import { StageEscalationTracker } from "./command-completion.js";
import { createCompletionOracle } from "./command-completion-oracles.js";
import { runForcedBoundaryCommand, runPackageLoop } from "./runner.js";
import type { PackageLoopDeps, WorkspaceLoopOptions } from "./runner.js";
import { createBoundaryState, readBoundaryState, writeBoundaryState } from "./boundary-state.js";
import type { AcpSession, RunCommandOptions, SessionConfig } from "./session.js";
import type { WorkspacePackage } from "./workspace.js";
import type { BoundaryCompleteContext, FindUnfinishedContext, PhaseCompleteContext, StopContext } from "./notifier.js";

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function fixture(status = "reviewed"): { root: string; pkg: WorkspacePackage; options: WorkspaceLoopOptions; ticketsPath: string } {
  const root = mkdtempSync(join(tmpdir(), "completion-forced-"));
  mkdirSync(join(root, ".claude", "scripts", "tickets"), { recursive: true });
  const ticketsPath = join(root, "Tickets.json");
  writeFileSync(ticketsPath, JSON.stringify({
    round: 1,
    phases: [{ id: 1, name: "P1", tickets: [{ id: 1, phaseId: 1, status, title: "t" }] }],
  }, null, 2));
  const pkg: WorkspacePackage = {
    id: "pkg-core", name: "core", path: ".", directory: root, ticketsPath,
  };
  const options: WorkspaceLoopOptions = {
    apiKey: "", model: "test", baseUrl: "http://localhost", packages: [],
    maxCount: 999, resolveEvery: 3, pushEnabled: false, slackWebhookUrl: "https://example.invalid",
    verbose: false, timeoutMs: 1000, bindReviewInOneSession: true, noFind: false,
    workspace: { root, name: "ws", packages: [] },
  };
  return { root, pkg, options, ticketsPath };
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function deps(
  root: string,
  commands: Array<{ command: string; escalationLevel: number }>,
  onCommand: (attempt: number, command: string) => void,
  detect: () => Promise<{ unfinished: boolean; evidence: Array<{ kind: string }> }>,
): PackageLoopDeps {
  return {
    withSession: async <T>(_cwd: string, _config: SessionConfig, run: (session: AcpSession) => Promise<T>): Promise<T> => run({} as AcpSession),
    runCommand: async (_session: AcpSession, command: string, runOptions: RunCommandOptions): Promise<string> => {
      commands.push({ command, escalationLevel: runOptions.escalationLevel ?? 0 });
      onCommand(commands.length, command);
      return "";
    },
    sendSlackPhaseComplete: async (_url: string, _context: PhaseCompleteContext) => undefined,
    sendSlackStop: async (_url: string, _context: StopContext) => undefined,
    sendSlackBoundaryComplete: async (_url: string, _context: BoundaryCompleteContext) => undefined,
    sendSlackFindUnfinished: async (_url: string, _context: FindUnfinishedContext) => undefined,
    detectUnfinishedFind: detect,
    now: () => 0,
  };
}

describe("forced boundary completion verification", () => {
  // @verifies C003
  it("C003 does not mark an unfinished find COMPLETE and resends with the resume directive and escalation", async () => {
    const setup = fixture();
    const ticketsData = JSON.parse(readFileSync(setup.ticketsPath, "utf8"));
    ticketsData.phases[0].tickets[0].status = "remanded";
    writeFileSync(setup.ticketsPath, JSON.stringify(ticketsData, null, 2));
    const state = createBoundaryState(setup.pkg.id);
    state.find = { status: "IN_PROGRESS", startedAt: "1970-01-01T00:00:00.000Z", finishedAt: null, addedTicketKeys: [] } as never;
    writeBoundaryState(setup.pkg.directory, state);
    const commands: Array<{ command: string; escalationLevel: number }> = [];
    let attempt = 0;
    const tracker = new StageEscalationTracker();
    await assert.rejects(
      () => runForcedBoundaryCommand(setup.pkg, setup.options, "find", 1, {
        ...deps(setup.root, commands, () => {}, async () => ({ unfinished: true, evidence: [{ kind: "remanded" }] })),
        escalationTracker: tracker,
        completionOracle: createCompletionOracle({ capability: true }),
      }),
      (error: unknown) => error instanceof LoopRepairError && error.diagnostic.code === "ESCALATION_EXHAUSTED",
    );
    assert.equal(commands.length, 4);
    assert.deepEqual(commands.map((entry) => entry.escalationLevel), [0, 1, 2, 3]);
    assert.equal(commands.every((entry) => entry.command.startsWith("/find-omissions")), true);
    assert.equal(readBoundaryState(setup.pkg.directory)?.find?.status, "IN_PROGRESS");
    void attempt;
  });

  // @verifies C002 C003
  it("C002 C003 completes find only after a clean retry and persists COMPLETE once", async () => {
    const setup = fixture();
    const commands: Array<{ command: string; escalationLevel: number }> = [];
    const notifications: BoundaryCompleteContext[] = [];
    let judgeCalls = 0;
    const scripted = {
      judge: () => {
        judgeCalls += 1;
        return judgeCalls === 1
          ? { accepted: false, verified: true, code: "FIND_UNFINISHED", reason: "first attempt unfinished" }
          : { accepted: true, verified: true, code: "ACCEPTED", reason: "clean retry" };
      },
      capabilityOf: () => "present" as const,
      listCapabilities: () => [],
    };
    const depsWithNotify: PackageLoopDeps = {
      ...deps(setup.root, commands, () => {}, async () => ({ unfinished: false, evidence: [] })),
      completionOracle: scripted,
      escalationTracker: new StageEscalationTracker(),
      sendSlackBoundaryComplete: async (_url: string, context: BoundaryCompleteContext) => { notifications.push(context); },
    };
    await runForcedBoundaryCommand(setup.pkg, setup.options, "find", 1, depsWithNotify);
    assert.equal(readBoundaryState(setup.pkg.directory)?.find?.status, "COMPLETE");
    assert.equal(notifications.length, 1);
    assert.deepEqual(commands.map((entry) => entry.escalationLevel), [0, 1]);
    assert.equal(commands.every((entry) => entry.command.startsWith("/find-omissions")), true);
    assert.match(commands[1]?.command ?? "", /Previous \/find-omissions detected incomplete/);
  });

  // @verifies C003
  it("C003 accepts one clean find attempt whose boundary record is IN_PROGRESS while judging", async () => {
    const setup = fixture("reviewed");
    mkdirSync(join(setup.root, ".claude", "scripts", "tickets"), { recursive: true });
    writeFileSync(
      join(setup.root, ".claude", "scripts", "tickets", "detect-unfinished-find.js"),
      [
        "const fs = require('node:fs');",
        "const boundary = fs.existsSync('.conver-boundary.json') ? JSON.parse(fs.readFileSync('.conver-boundary.json', 'utf8')) : null;",
        "const unfinished = Boolean(boundary && boundary.find && boundary.find.status === 'IN_PROGRESS');",
        "process.stdout.write(JSON.stringify({ unfinished, evidence: unfinished ? [{ kind: 'boundary' }] : [] }));",
        "process.exit(unfinished ? 10 : 0);",
      ].join("\n"),
    );
    const commands: Array<{ command: string; escalationLevel: number }> = [];
    await runForcedBoundaryCommand(setup.pkg, setup.options, "find", 1, {
      ...deps(setup.root, commands, () => {
        writeFileSync(join(setup.root, "OMISSION-CONVERGENCE-V3.json"), JSON.stringify({ version: 1, runs: [{ at: "2026-12-16T04:08:13.735Z" }] }));
      }, async () => ({ unfinished: false, evidence: [] })),
      escalationTracker: new StageEscalationTracker(),
    });
    assert.equal(commands.length, 1);
    assert.equal(commands[0]?.escalationLevel, 0);
    assert.equal(readBoundaryState(setup.pkg.directory)?.find?.status, "COMPLETE");
  });

  // @verifies C003
  it("C003 consolidates only when the gate oracle accepts", async () => {
    const setup = fixture();
    const commands: Array<{ command: string; escalationLevel: number }> = [];
    await runForcedBoundaryCommand(setup.pkg, setup.options, "consolidate", 1, deps(
      setup.root,
      commands,
      () => {},
      async () => ({ unfinished: false, evidence: [] }),
    ));
    assert.equal(commands.length, 1);
    assert.equal(commands[0]?.command, "/consolidate-stubs");
  });
});

import { runStagePlan } from "./stage-engine.js";
import type { StageEngineDeps, StageCommandInput } from "./stage-engine.js";
import type { CommandCompletionOracle } from "./command-completion-oracles.js";
import type { CompletionVerdict } from "./command-completion.js";
import { parseStagePlan } from "./stage-plan.js";
import type { StageName } from "./stage-plan.js";
import type { WorkspaceModel } from "./workspace.js";
import { CRYSTAL_TOKEN_COMPLETE } from "./pipeline-snapshot.js";
import type { PipelineSnapshot } from "./pipeline-snapshot.js";

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function scriptedOracle(verdicts: readonly CompletionVerdict[]): CommandCompletionOracle {
  let index = 0;
  return {
    judge: () => {
      const verdict = verdicts[Math.min(index, verdicts.length - 1)] as CompletionVerdict;
      index += 1;
      return verdict;
    },
    capabilityOf: () => "present",
    listCapabilities: () => [],
  };
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function stageWorkspace(): WorkspaceModel {
  return {
    root: "/ws",
    name: "ws",
    packages: [{
      id: "pkg-a", name: "pkg-a", path: "a", directory: "/ws/a", ticketsPath: "/ws/a/Tickets.json", seedRequired: true,
    }],
  };
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function stageDeps(oracle: CommandCompletionOracle, records: Array<{ stage: string; escalationLevel: number }>): StageEngineDeps {
  const model = stageWorkspace();
  const counts = new Map<StageName, number | null>([["explain", 0], ["grill", 0], ["graphify", 0], ["boundify", 0], ["split", 0]]);
  return {
    runStageCommand: async (input: StageCommandInput) => {
      records.push({ stage: input.stage, escalationLevel: input.escalationLevel ?? 0 });
      counts.set(input.stage, (counts.get(input.stage) ?? 0) + 1);
    },
    runImplementationLoop: async () => ({ processed: 0, allSelectedComplete: true, blocked: [] }),
    readWorkspace: () => model,
    readSnapshot: ({ root, plan, workspace: snapModel }): PipelineSnapshot => ({
      root,
      plan,
      rootCounts: new Map(),
      packages: snapModel.packages.map((pkg) => ({
        id: pkg.id, path: pkg.path, directory: pkg.directory, tickets: null,
        ticketSetDigest: `sha256:${pkg.id}`, endpoint: false, seedRequired: true,
        crystalToken: CRYSTAL_TOKEN_COMPLETE,
        counts: new Map(counts),
      })),
    }),
    assertPrecondition: () => {},
    assertArtifact: () => {},
    assertAcceptance: () => {},
    checkEvidence: false,
    completionOracle: oracle,
    escalationTracker: new StageEscalationTracker(),
  };
}

describe("stage engine completion escalation", () => {
  // @verifies C002
  it("C002 sends one command when accepted and escalates levels 1..3 before repair-required", async () => {
    const options: WorkspaceLoopOptions = {
      apiKey: "", model: "test", baseUrl: "http://localhost", packages: [],
      maxCount: 999, resolveEvery: 3, pushEnabled: false, slackWebhookUrl: "https://example.invalid",
      verbose: false, timeoutMs: 1000, bindReviewInOneSession: true, noFind: false,
      workspace: stageWorkspace(),
    };
    const acceptedRecords: Array<{ stage: string; escalationLevel: number }> = [];
    await runStagePlan({
      plan: parseStagePlan("explain"),
      workspace: stageWorkspace(),
      options,
      deps: stageDeps(scriptedOracle([{ accepted: true, verified: true, code: "ACCEPTED", reason: "done" }]), acceptedRecords),
    });
    assert.equal(acceptedRecords.length, 1);
    assert.equal(acceptedRecords[0]?.escalationLevel, 0);

    const rejectedRecords: Array<{ stage: string; escalationLevel: number }> = [];
    const reason = await runStagePlan({
      plan: parseStagePlan("explain"),
      workspace: stageWorkspace(),
      options,
      deps: stageDeps(scriptedOracle([{ accepted: false, verified: true, code: "STAGE_INCOMPLETE", reason: "pending" }]), rejectedRecords),
    });
    assert.equal(reason, "repair-required");
    assert.deepEqual(rejectedRecords.map((record) => record.escalationLevel), [0, 1, 2, 3]);
  });
});

describe("package loop resolve completion", () => {
  // @verifies C002
  it("C002 resends resolve with escalation levels then advances after acceptance", async () => {
    const setup = fixture("todo");
    // Rewrite tickets to status todo and make the fixture progress through ticket commands.
    const originalCwd = process.cwd();
    const commands: Array<{ command: string; escalationLevel: number }> = [];
    const nextStatus: Record<string, string> = { make: "made", plan: "planned", start: "done", review: "reviewed" };
    let resolveJudged = 0;
    const oracle = {
      judge: (request: { command: string }) => {
        if (request.command === "resolve") {
          resolveJudged += 1;
          if (resolveJudged <= 2) {
            return { accepted: false, verified: true, code: "RESOLVE_NOT_FINISHED", reason: "not complete" };
          }
        }
        return { accepted: true, verified: true, code: "ACCEPTED", reason: "done" };
      },
      capabilityOf: () => "present" as const,
      listCapabilities: () => [],
    };
    const loopDeps: PackageLoopDeps = {
      ...deps(setup.root, commands, (attempt, command) => {
        if (command === "/resolve-ticket") {
          const line = JSON.stringify({ command: "resolve-ticket", stage: "resolve", status: "COMPLETE", at: new Date().toISOString() }) + "\n";
          writeFileSync(join(setup.root, ".conver-history.jsonl"), line);
          return;
        }
        const match = /^\/(make|plan|start|review)-ticket (P\d+-\d+)$/.exec(command);
        if (match === null) return;
        const ticketsData = JSON.parse(readFileSync(setup.ticketsPath, "utf8"));
        ticketsData.phases[0].tickets[0].status = nextStatus[match[1] ?? ""] ?? ticketsData.phases[0].tickets[0].status;
        writeFileSync(setup.ticketsPath, JSON.stringify(ticketsData, null, 2));
      }, async () => ({ unfinished: false, evidence: [] })),
      completionOracle: oracle,
      escalationTracker: new StageEscalationTracker(),
    };
    process.chdir(setup.root);
    try {
      await runPackageLoop(setup.pkg, { ...setup.options, resolveEvery: 1 }, loopDeps);
    } finally {
      process.chdir(originalCwd);
    }
    const resolveCommands = commands.filter((entry) => entry.command === "/resolve-ticket");
    assert.deepEqual(resolveCommands.map((entry) => entry.escalationLevel), [0, 1, 2]);
  });
});
