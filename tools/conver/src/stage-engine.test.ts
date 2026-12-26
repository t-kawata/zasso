// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
// [::TICKET::] PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-519 --for-spec --no-implementation-order`.
// stage-engine.test.ts — the five-loop scheduler: cwd, counters, barriers, cycle.
//
// These tests drive runStagePlan with a fake snapshot, a fake command runner and a
// fake implementation loop. They assert the full command log, because a wrong
// phase order is the failure mode this ticket exists to prevent.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  StageEngineError,
  assertStageEvidenceAdvanced,
  classifyFailure,
  createRoundTracker,
  defaultAssertAcceptance,
  defaultAssertArtifact,
  defaultAssertPrecondition,
  digestStageEvidence,
  isFatalStageEngineErrorCode,
  runStagePlan,
} from "./stage-engine.js";
import { buildDiagnostic } from "./error.js";
import { artifactMessage, preconditionMessage } from "./stage-acceptance.js";
import type {
  ActionCommitRecord,
  PipelineStepRecord,
  StageCheckInput,
  StageCommandInput,
  StageEngineDeps,
  StageRunRecord,
} from "./stage-engine.js";
import { CRYSTAL_TOKEN_COMPLETE, PipelineSnapshotError } from "./pipeline-snapshot.js";
import type { PipelinePackageSnapshot, PipelineSnapshot } from "./pipeline-snapshot.js";
import { createInitialPipelineState, serializePipelineState } from "./pipeline-action.js";
import type { PipelineSkip } from "./pipeline-action.js";
import { parseStagePlan } from "./stage-plan.js";
import type { StageName, StagePlan } from "./stage-plan.js";
import type { WorkspaceLoopOptions } from "./runner.js";
import type { WorkspaceModel, WorkspacePackage } from "./workspace.js";
import { buildFamilyIndex } from "./package-relationship.js";
import {
  DRILL_OVERRIDE,
  EDUCE_FIXED_SPEC_OVERRIDE,
  EXPLAIN_OVERRIDE,
  GRILL_OVERRIDE,
  MAX_ESCALATIONS,
  NON_INTERACTIVE_OVERRIDE,
} from "./command-history.js";
import { promptOverrideFor } from "./stage-engine.js";
import { StageEscalationTracker } from "./command-completion.js";
import {
  PackageScopeError,
  parsePackageScopeRequest,
  selectedPackageNames,
} from "./package-scope.js";
import type { PackageScope } from "./package-scope.js";
import { PackageSelectionError } from "./package-selection.js";

const WORKSPACE_STAGES: readonly StageName[] = ["workspacify", "educe", "smooth"];
const PACKAGE_STAGES: readonly StageName[] = ["explain", "grill", "graphify", "boundify", "split"];

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function packageEntry(id: string, path: string): WorkspacePackage {
  return {
    id,
    name: id,
    path,
    directory: `/ws/${path}`,
    ticketsPath: `/ws/${path}/Tickets.json`,
    seedRequired: true,
  };
}

function workspace(): WorkspaceModel {
  return {
    root: "/ws",
    name: "ws",
    packages: [packageEntry("pkg-a", "a"), packageEntry("pkg-b", "b")],
  };
}

// A complete interface + persistence catalog: the educe command must see both
// families and the package command must see exactly its own family.
// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function familyWorkspace(): WorkspaceModel {
  const roles = ["core", "operation", "rest", "websocket", "cli", "grpc", "mcp", "a2a", "conformance"];
  const packages = roles.map((role) => ({
    id: `pkg-${role}`,
    name: `doors-${role}`,
    path: `crates/doors-${role}`,
  }));
  const backends = ["memory", "sqlite", "postgres", "mysql"].map((suffix) => ({
    id: `pkg-${suffix}`,
    name: `doors-${suffix}`,
    path: `crates/doors-${suffix}`,
  }));
  const tree = {
    status: "COMPLETE",
    workspace: {
      packages: [
        ...packages,
        { id: "pkg-port", name: "doors-store", path: "crates/doors-store" },
        ...backends,
      ],
    },
    adapters: {
      database_policy: {
        applicable: true,
        port_package: "doors-store",
        backend_prefix: "doors",
      },
    },
  };
  const postgres = {
    ...packageEntry("pkg-postgres", "crates/doors-postgres"),
    name: "doors-postgres",
    family: "persistence" as const,
  };
  return {
    root: "/ws",
    name: "ws",
    packages: [postgres],
    familyIndex: buildFamilyIndex(tree),
  };
}

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
function loopOptions(model: WorkspaceModel = workspace()): WorkspaceLoopOptions {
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
    workspace: model,
  };
}

// [::TICKET::] PX-455, PX-466, PX-484, PX-526, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-466|PX-484|PX-526|PX-527)' --for-spec --no-implementation-order`.
interface CommandRecord {
  command: string;
  cwd: string;
  stage: StageName;
  round: number;
  packageId: string | null;
  promptOverride?: string;
  packageReference?: string;
  repairDirective?: string;
  escalationLevel?: number;
  isResume?: boolean;
}

// [::TICKET::] PX-455, PX-483 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-483) --for-spec --no-implementation-order`.
interface FakeState {
  readonly counts: Map<string, number>;
  readonly endpoints: Set<string>;
  readonly digests: Map<string, string>;
  readonly drillAdds: Set<string>;
  readonly crystalComplete: Set<string>;
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function key(stage: StageName, directory: string): string {
  return `${stage}:${directory}`;
}

// [::TICKET::] PX-455, PX-483 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-483) --for-spec --no-implementation-order`.
function createFakeState(overrides: Partial<FakeState> = {}): FakeState {
  return {
    counts: new Map(),
    endpoints: new Set(["pkg-a", "pkg-b"]),
    digests: new Map(),
    drillAdds: new Set(),
    crystalComplete: new Set(),
    ...overrides,
  };
}

// [::TICKET::] PX-455, PX-483, PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-483|PX-536)' --for-spec --no-implementation-order`.
function snapshotOf(
  state: FakeState,
  plan: StagePlan,
  model: WorkspaceModel,
  root = "/ws",
): PipelineSnapshot {
  const packages: PipelinePackageSnapshot[] = model.packages.map((pkg) => ({
    id: pkg.id,
    path: pkg.path,
    directory: pkg.directory,
    tickets: null,
    ticketSetDigest: state.digests.get(pkg.id) ?? `sha256:${pkg.id}`,
    endpoint: state.endpoints.has(pkg.id),
    seedRequired: true,
    crystalToken: state.crystalComplete.has(pkg.id) ? CRYSTAL_TOKEN_COMPLETE : "C?",
    crystalFresh: state.crystalComplete.has(pkg.id),
    counts: new Map(PACKAGE_STAGES.map((stage) => [stage, state.counts.get(key(stage, pkg.directory)) ?? 0])),
  }));
  return {
    root,
    plan,
    rootCounts: new Map(WORKSPACE_STAGES.map((stage) => [stage, state.counts.get(key(stage, root)) ?? 0])),
    packages,
  };
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
interface FakeDeps {
  readonly deps: StageEngineDeps;
  readonly records: CommandRecord[];
  readonly calls: string[];
  selected(): readonly StageName[] | undefined;
  loopPackages(): readonly string[] | undefined;
}

// [::TICKET::] PX-455, PX-475, PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-475|PX-478) --for-spec --no-implementation-order`.
function createFakeDeps(
  state: FakeState,
  overrides: Partial<StageEngineDeps> = {},
  model: WorkspaceModel = workspace(),
): FakeDeps {
  const records: CommandRecord[] = [];
  const calls: string[] = [];
  let selectedSeen: readonly StageName[] | undefined;
  let packagesSeen: readonly string[] | undefined;

  const deps: StageEngineDeps = {
    runStageCommand: async (input: StageCommandInput) => {
      records.push({ ...input });
      state.counts.set(key(input.stage, input.cwd), (state.counts.get(key(input.stage, input.cwd)) ?? 0) + 1);
      if (input.stage === "drill" && input.packageId !== null && state.drillAdds.has(input.packageId)) {
        state.drillAdds.delete(input.packageId);
        state.digests.set(input.packageId, `sha256:${input.packageId}:changed`);
      }
    },
    runImplementationLoop: async (options: WorkspaceLoopOptions) => {
      calls.push("loop");
      selectedSeen = options.selectedImplementationStages === undefined
        ? undefined
        : [...options.selectedImplementationStages];
      packagesSeen = options.packages;
      for (const pkg of options.workspace.packages) state.endpoints.add(pkg.id);
      return { processed: 1, allSelectedComplete: true, blocked: [] };
    },
    readWorkspace: (_plan, orderStartStage) => {
      calls.push(orderStartStage);
      return model;
    },
    readSnapshot: ({ root, plan, workspace: snapModel }) => snapshotOf(state, plan, snapModel, root),
    assertPrecondition: () => {},
    assertArtifact: () => {},
    assertAcceptance: () => {},
    checkEvidence: false,
    ...overrides,
  };

  return {
    deps,
    records,
    calls,
    selected: () => selectedSeen,
    loopPackages: () => packagesSeen,
  };
}

describe("runStagePlan — command contract", () => {
  it("uses the root for workspace stages and the package directory for package stages", async () => {
    const originalCwd = process.cwd();
    const fake = createFakeDeps(createFakeState());

    await runStagePlan({
      plan: parseStagePlan("educe,explain,grill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.deepStrictEqual(
      fake.records.map((record) => `${record.stage}:${record.cwd}`),
      ["educe:/ws", "explain:/ws/a", "explain:/ws/b", "grill:/ws/a", "grill:/ws/b"],
    );
    assert.strictEqual(process.cwd(), originalCwd);
  });

  it("runs a package stage N rounds across every package and a workspace stage N times", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("grill:2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.deepStrictEqual(
      fake.records
        .filter((record) => record.stage === "grill")
        .map((record) => `${record.round}:${record.packageId}`),
      ["1:pkg-a", "1:pkg-b", "2:pkg-a", "2:pkg-b"],
    );

    const smoothFake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("smooth:2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: smoothFake.deps,
    });
    assert.deepStrictEqual(
      smoothFake.records
        .filter((record) => record.stage === "smooth")
        .map((record) => `${record.round}:${record.cwd}`),
      ["1:/ws", "2:/ws"],
    );
  });

  it("marks the second and later rounds of a stage as resume sends", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("smooth:2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    const rounds = fake.records.filter((record) => record.stage === "smooth");
    assert.deepStrictEqual(rounds.map((record) => record.round), [1, 2]);
    assert.strictEqual(rounds[0]?.isResume, false);
    assert.strictEqual(rounds[1]?.isResume, true);
  });

  it("skips a stage whose recorded count already reached the target", async () => {
    const state = createFakeState({
      counts: new Map([
        [key("graphify", "/ws/a"), 1],
        [key("graphify", "/ws/b"), 2],
      ]),
    });
    const fake = createFakeDeps(state);

    await runStagePlan({
      plan: parseStagePlan("graphify:2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.deepStrictEqual(
      fake.records.filter((record) => record.stage === "graphify").map((record) => `${record.round}:${record.packageId}`),
      ["2:pkg-a"],
    );
  });

  it("runs when the count cannot be proved", async () => {
    const state = createFakeState({
      counts: new Map([[key("split", "/ws/a"), 0], [key("split", "/ws/b"), 0]]),
    });
    const fake = createFakeDeps(state);
    await runStagePlan({
      plan: parseStagePlan("split,make"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.strictEqual(fake.records.filter((record) => record.stage === "split").length, 2);
  });

  it("sends the declared prompt override to educe, explain, grill and drill", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("educe,explain,grill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    const educeOverride = fake.records.find((record) => record.stage === "educe")?.promptOverride;
    assert.ok(educeOverride?.includes(EDUCE_FIXED_SPEC_OVERRIDE));
    assert.ok(educeOverride?.includes(NON_INTERACTIVE_OVERRIDE));
    assert.strictEqual(fake.records.find((record) => record.stage === "explain")?.promptOverride, EXPLAIN_OVERRIDE);
    assert.strictEqual(fake.records.find((record) => record.stage === "grill")?.promptOverride, GRILL_OVERRIDE);

    const drillFake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: drillFake.deps,
    });
    const drill = drillFake.records.find((record) => record.stage === "drill");
    assert.strictEqual(drill?.command, "/drill-rfc-down");
    assert.strictEqual(drill?.promptOverride, DRILL_OVERRIDE);
    assert.strictEqual(drill?.cwd, "/ws/a");
    assert.strictEqual(drill?.round, 1);
  });

  it("C005 injects one non-interactive override for every upstream stage that lacked a programmatic override", () => {
    for (const stage of ["workspacify", "smooth", "graphify", "boundify", "split"] as const) {
      assert.strictEqual(promptOverrideFor(stage), NON_INTERACTIVE_OVERRIDE);
    }
    const educe = promptOverrideFor("educe") ?? "";
    assert.ok(educe.includes(EDUCE_FIXED_SPEC_OVERRIDE));
    assert.ok(educe.includes(NON_INTERACTIVE_OVERRIDE));
    assert.strictEqual(promptOverrideFor("explain"), EXPLAIN_OVERRIDE);
    assert.strictEqual(promptOverrideFor("grill"), GRILL_OVERRIDE);
    assert.strictEqual(promptOverrideFor("drill"), DRILL_OVERRIDE);
  });

  it("runs workspacify's two commands consecutively and re-reads the model for educe", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("workspacify,educe"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.deepStrictEqual(fake.records.map((record) => record.command), [
      "/workspacify-tree",
      "/workspacify-allocate",
      "/educe-sequences",
    ]);
    assert.deepStrictEqual(fake.calls, ["educe"]);
  });

  it("re-reads the model after split and delegates the implementation group once", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("split,make,plan"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.deepStrictEqual(fake.records.map((record) => record.command), [
      "/split-to-tickets",
      "/split-to-tickets",
    ]);
    assert.deepStrictEqual(fake.calls, ["split", "split", "make", "loop"]);
    assert.deepStrictEqual(fake.selected(), ["make", "plan"]);
  });

  // split is the per-package producer of Tickets.json, so its own gate must
  // govern the re-read. The implementation gate applied here would demand every
  // package's tickets after the first package split and stop the stage.
  it("re-reads after split with the split gate", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("split"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.deepStrictEqual(fake.calls, ["split", "split"]);
  });

  it("completes a split-only plan while some packages still owe Tickets.json", async () => {
    const fake = createFakeDeps(createFakeState(), {
      readWorkspace: (_plan, orderStartStage) => {
        if (orderStartStage === "make") {
          throw new Error("Tickets.json is missing for a package split has not reached yet");
        }
        return workspace();
      },
    });

    const reason = await runStagePlan({
      plan: parseStagePlan("split+1"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.strictEqual(reason, "no-selected-work");
  });

  it("still applies the implementation gate before delegating after split", async () => {
    const fake = createFakeDeps(createFakeState(), {
      readWorkspace: (_plan, orderStartStage) => {
        if (orderStartStage === "make") {
          throw new Error("Tickets.json is missing for the implementation entry");
        }
        return workspace();
      },
    });

    await assert.rejects(
      () =>
        runStagePlan({
          plan: parseStagePlan("split,make"),
          workspace: workspace(),
          options: loopOptions(),
          deps: fake.deps,
        }),
      /implementation entry/,
    );
  });

  // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
  it("delegates the implementation group as one no-filter loop", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("make,plan,start,review,resolve,consolidate,find"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.strictEqual(fake.records.length, 0);
    assert.deepStrictEqual(fake.calls, ["make", "loop"]);
    assert.strictEqual(fake.selected(), undefined);
  });

  // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
  it("C003: a skipped split still reads the implementation order before the loop", async () => {
    const state = createFakeState({
      counts: new Map([
        [key("split", "/ws/a"), 1],
        [key("split", "/ws/b"), 1],
      ]),
    });
    const fake = createFakeDeps(state);

    await runStagePlan({
      plan: parseStagePlan("split,make"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.deepStrictEqual(fake.calls, ["make", "loop"]);
    assert.strictEqual(fake.records.some((record) => record.stage === "split"), false);
  });

  // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
  it("C003: the loop never receives the build-order model", async () => {
    let loopPackages: string[] = [];
    const state = createFakeState({
      counts: new Map([
        [key("split", "/ws/a"), 1],
        [key("split", "/ws/b"), 1],
      ]),
    });
    const fake = createFakeDeps(state, {
      readWorkspace: (_plan, orderStartStage) =>
        orderStartStage === "make"
          ? workspace()
          : { ...workspace(), packages: [...workspace().packages].reverse() },
      runImplementationLoop: async (options) => {
        loopPackages = options.workspace.packages.map((pkg) => pkg.id);
        return { processed: 1, allSelectedComplete: true, blocked: [] };
      },
    });

    await runStagePlan({
      plan: parseStagePlan("split,make"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.deepStrictEqual(loopPackages, ["pkg-a", "pkg-b"]);
  });

  // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
  it("C004: a stage whose counter never advances becomes a repairable blocked action instead of looping", async () => {
    const records: StageCommandInput[] = [];
    const blocked: string[] = [];
    const state = createFakeState();
    const fake = createFakeDeps(state);
    const deps: StageEngineDeps = {
      ...fake.deps,
      runStageCommand: async (input) => {
        records.push(input);
        const before = new Map(state.counts);
        state.counts.clear();
        for (const [countKey, value] of before) state.counts.set(countKey, value);
      },
    };

    const reason = await runStagePlan({
      plan: parseStagePlan("educe:2"),
      workspace: workspace(),
      options: loopOptions(),
      deps,
      onStageBlocked: (record) => blocked.push(record.code),
    });
    assert.equal(reason, "repair-required");
    assert.deepStrictEqual(blocked, ["STAGE_NOT_ADVANCING"]);
    assert.strictEqual(records.filter((record) => record.stage === "educe").length, 1);
  });

  // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
  it("C004: an advancing counter is not stopped", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("educe:2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.strictEqual(fake.records.filter((record) => record.stage === "educe").length, 2);
  });

  // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
  it("C001: grill round 2 runs only for a package below the target", async () => {
    const state = createFakeState({
      counts: new Map([
        [key("grill", "/ws/a"), 1],
        [key("grill", "/ws/b"), 2],
      ]),
    });
    const fake = createFakeDeps(state);

    await runStagePlan({
      plan: parseStagePlan("grill:2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.deepStrictEqual(
      fake.records.map((record) => `${record.round}:${record.packageId}`),
      ["2:pkg-a"],
    );
  });

  // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
  it("C003: the full plan skips upstream at target and ships every package", async () => {
    const packages = Array.from({ length: 23 }, (_, index) =>
      packageEntry(`pkg-${index}`, `pkg-${index}`),
    );
    const model: WorkspaceModel = { root: "/ws", name: "ws", packages };
    const counts = new Map<string, number>([
      [key("workspacify", "/ws"), 1],
      [key("educe", "/ws"), 2],
      [key("smooth", "/ws"), 2],
    ]);
    for (const pkg of packages) {
      counts.set(key("explain", pkg.directory), 1);
      counts.set(key("grill", pkg.directory), 2);
      counts.set(key("graphify", pkg.directory), 1);
      counts.set(key("boundify", pkg.directory), 1);
      counts.set(key("split", pkg.directory), 1);
    }
    const state = createFakeState({
      counts,
      endpoints: new Set(packages.map((pkg) => pkg.id)),
    });
    const fake = createFakeDeps(state, {}, model);

    const outcome = await runStagePlan({
      plan: parseStagePlan(
        "workspacify,educe:2,explain,grill:2,smooth:2,graphify:1,boundify:1,split:1,make,plan,start,review,resolve,consolidate,find,crystalize,drill",
      ),
      workspace: model,
      options: loopOptions(model),
      deps: fake.deps,
    });

    assert.strictEqual(outcome, "residue-remaining", "the plan returns its completion reason");
    const upstreamStages = new Set([
      "workspacify",
      "educe",
      "explain",
      "grill",
      "smooth",
      "graphify",
      "boundify",
      "split",
    ]);
    assert.strictEqual(
      fake.records.filter((record) => upstreamStages.has(record.stage)).length,
      0,
    );
    assert.strictEqual(fake.calls.filter((call) => call === "loop").length, 1);
    assert.strictEqual(fake.records.filter((record) => record.stage === "crystalize").length, 23);
    assert.strictEqual(fake.records.filter((record) => record.stage === "drill").length, 23);
    assert.strictEqual(fake.records.at(-1)?.stage, "drill");
  });

  it("reports skip, run, delegate and complete decisions with metrics", async () => {
    const state = createFakeState({
      counts: new Map([
        [key("split", "/ws/a"), 1],
        [key("split", "/ws/b"), 0],
      ]),
    });
    const fake = createFakeDeps(state);
    const steps: PipelineStepRecord[] = [];

    await runStagePlan({
      plan: parseStagePlan("split,make"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onPipelineStep: (record) => steps.push(record),
    });

    assert.deepStrictEqual(steps.map((step) => step.decision), ["skip", "run", "delegate", "complete"]);
    assert.strictEqual(steps[0]?.stage, "split");
    assert.strictEqual(steps[0]?.packageId, "pkg-a");
    assert.strictEqual(steps[1]?.packageId, "pkg-b");
    assert.strictEqual(steps[1]?.round, 1);
    const final = steps[steps.length - 1];
    assert.strictEqual(final?.runs, 1);
    assert.strictEqual(final?.skips, 1);
    assert.strictEqual(final?.cycles, 0);
    assert.strictEqual(final?.reason, "workspace-complete");
  });

  it("stops on a non-zero stage command and sends no later command", async () => {
    const recorded: StageCommandInput[] = [];
    const fake = createFakeDeps(createFakeState(), {
      runStageCommand: async (input) => {
        recorded.push({ ...input });
        throw new Error("command failed");
      },
    });
    await assert.rejects(() =>
      runStagePlan({
        plan: parseStagePlan("explain,grill"),
        workspace: workspace(),
        options: loopOptions(),
        deps: fake.deps,
      }),
    );
    assert.strictEqual(recorded.length, 1);
  });
});

describe("runStagePlan — command activity", () => {
  it("reports every stage command with the package that owns it, in order", async () => {
    const fake = createFakeDeps(createFakeState());
    const events: string[] = [];

    await runStagePlan({
      plan: parseStagePlan("workspacify,educe,explain"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onCommandStart: (activity) => events.push(`start:${activity.packageName}:${activity.command}`),
      onCommandEnd: () => events.push("end"),
    });

    assert.deepStrictEqual(events, [
      "start:ws:/workspacify-tree",
      "end",
      "start:ws:/workspacify-allocate",
      "end",
      "start:ws:/educe-sequences",
      "end",
      "start:pkg-a:/explain-seed",
      "end",
      "start:pkg-b:/explain-seed",
      "end",
    ]);
  });

  it("starts the activity before the command runs and ends it after", async () => {
    const fake = createFakeDeps(createFakeState());
    const order: string[] = [];
    const deps: StageEngineDeps = {
      ...fake.deps,
      runStageCommand: async (input) => {
        order.push(`run:${input.command}`);
        await fake.deps.runStageCommand(input);
      },
    };

    await runStagePlan({
      plan: parseStagePlan("educe"),
      workspace: workspace(),
      options: loopOptions(),
      deps,
      onCommandStart: (activity) => order.push(`start:${activity.command}`),
      onCommandEnd: () => order.push("end"),
    });

    assert.deepStrictEqual(order, [
      "start:/educe-sequences",
      "run:/educe-sequences",
      "end",
    ]);
  });

  it("ends the activity when the stage command throws", async () => {
    const fake = createFakeDeps(createFakeState(), {
      runStageCommand: async () => {
        throw new Error("command failed");
      },
    });
    const events: string[] = [];

    await assert.rejects(() =>
      runStagePlan({
        plan: parseStagePlan("educe"),
        workspace: workspace(),
        options: loopOptions(),
        deps: fake.deps,
        onCommandStart: () => events.push("start"),
        onCommandEnd: () => events.push("end"),
      }),
    );

    assert.deepStrictEqual(events, ["start", "end"]);
  });

  it("reports no activity for the delegated implementation group", async () => {
    const fake = createFakeDeps(createFakeState());
    const events: string[] = [];

    await runStagePlan({
      plan: parseStagePlan("make,plan,start,review,resolve,consolidate,find"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onCommandStart: (activity) => events.push(activity.command),
      onCommandEnd: () => events.push("end"),
    });

    assert.deepStrictEqual(events, []);
    assert.deepStrictEqual(fake.calls, ["make", "loop"]);
  });
});

describe("runStagePlan — barriers and cycle", () => {
  it("routes a non-endpoint package away from crystalize and sends no shipping command (PX-512)", async () => {
    const state = createFakeState({ endpoints: new Set(["pkg-a"]) });
    // The loop reports completion without making the package endpoint: the
    // snapshot changed under the run, so the ship barrier must stay closed.
    const fake = createFakeDeps(state, {
      runImplementationLoop: async () => ({
        processed: 1,
        allSelectedComplete: true,
        blocked: [],
      }),
    });

    const reason = await runStagePlan({
      plan: parseStagePlan("crystalize"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.equal(reason, "repair-required");
    assert.equal(
      fake.records.filter((record) => record.stage === "crystalize").length,
      0,
      "ship must not enter while a package is not READY",
    );
  });

  it("runs crystalize for every package before any drill", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.deepStrictEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      [
        "crystalize:pkg-a",
        "crystalize:pkg-b",
        "drill:pkg-a",
        "drill:pkg-b",
      ],
    );
  });

  // @verifies C002
  it("skips crystalize and drill for a COMPLETE package", async () => {
    const state = createFakeState({ crystalComplete: new Set(["pkg-a"]) });
    const fake = createFakeDeps(state);

    const result = await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.deepStrictEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      ["crystalize:pkg-b", "drill:pkg-b"],
    );
    assert.strictEqual(result, "residue-remaining");
  });

  // @verifies C004
  it("records no ship or evolve command when every package is COMPLETE", async () => {
    const state = createFakeState({ crystalComplete: new Set(["pkg-a", "pkg-b"]) });
    const fake = createFakeDeps(state);

    const result = await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.deepStrictEqual(fake.records, []);
    assert.strictEqual(result, "workspace-complete");
  });

  // @verifies C003
  it("skips a COMPLETE package in every shipping pass", async () => {
    const state = createFakeState({ crystalComplete: new Set(["pkg-a"]) });
    const fake = createFakeDeps(state);

    await runStagePlan({
      plan: parseStagePlan("crystalize:2,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.deepStrictEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}:${record.round}`),
      ["crystalize:pkg-b:1", "crystalize:pkg-b:2", "drill:pkg-b:1"],
    );
  });

  // @verifies C002
  it("does not mention a COMPLETE package outside the -P scope", async () => {
    const state = createFakeState({ crystalComplete: new Set(["pkg-a"]) });
    const fake = createFakeDeps(state);

    await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      packageScopeRequest: parsePackageScopeRequest(["pkg-b"], true),
    });

    assert.deepStrictEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      ["crystalize:pkg-b", "drill:pkg-b"],
    );
  });

  it("returns to implementation when drill adds a ticket, then completes when it adds none", async () => {
    const state = createFakeState({ drillAdds: new Set(["pkg-b"]) });
    const fake = createFakeDeps(state);
    const steps: PipelineStepRecord[] = [];

    await runStagePlan({
      plan: parseStagePlan("make,plan,start,review,resolve,consolidate,find,crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onPipelineStep: (record) => steps.push(record),
    });

    const stages = fake.records.map((record) => `${record.stage}:${record.packageId ?? "root"}`);
    assert.deepStrictEqual(stages, [
      "crystalize:pkg-a",
      "crystalize:pkg-b",
      "drill:pkg-a",
      "drill:pkg-b",
      "crystalize:pkg-b",
      "drill:pkg-a",
      "drill:pkg-b",
    ]);
    assert.strictEqual(fake.calls.filter((call) => call === "loop").length, 2);
    const final = steps.find((step) => step.decision === "complete");
    assert.strictEqual(final?.cycles, 1);
  });

  it("ends after evolve when tickets were added but implementation is outside the slice", async () => {
    const state = createFakeState({ drillAdds: new Set(["pkg-b"]) });
    const fake = createFakeDeps(state);

    await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.strictEqual(fake.calls.includes("loop"), false);
    assert.deepStrictEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      ["crystalize:pkg-a", "crystalize:pkg-b", "drill:pkg-a", "drill:pkg-b"],
    );
  });

  it("stops before ship when the implementation budget is exhausted", async () => {
    const state = createFakeState({ endpoints: new Set() });
    const fake = createFakeDeps(state, {
      runImplementationLoop: async () => {
        fake.calls.push("loop");
        return { processed: 1, allSelectedComplete: false, blocked: [] };
      },
    });

    await runStagePlan({
      plan: parseStagePlan("find,crystalize"),
      workspace: workspace(),
      options: { ...loopOptions(), maxCount: 1 },
      deps: fake.deps,
    });

    assert.strictEqual(fake.records.length, 0);
    assert.strictEqual(fake.calls.filter((call) => call === "loop").length, 1);
  });

  // @verifies C005
  it("repairs work progress before isolating a repeated action; no WORK_NO_PROGRESS hard stop", async () => {
    const fakeState = createFakeState({ endpoints: new Set() });
    const blocked: string[] = [];
    let repairCalls = 0;
    const fake = createFakeDeps(fakeState, {
      runImplementationLoop: async () => {
        fake.calls.push("loop");
        return { processed: 1, allSelectedComplete: false, blocked: [] };
      },
      repairWorkProgress: () => {
        repairCalls += 1;
        fakeState.crystalComplete.add("pkg-a");
        fakeState.crystalComplete.add("pkg-b");
        return {
          ok: true,
          applied: true,
          repairId: "repair-work-progress",
          reason: "repaired",
          backupPath: null,
        };
      },
    });
    await runStagePlan({
      plan: parseStagePlan("find,crystalize"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onStageBlocked: (record) => blocked.push(record.code),
    });
    assert.ok(repairCalls >= 1);
    assert.equal(blocked.includes("WORK_NO_PROGRESS"), false);
  });

  // @verifies C005
  it("isolates an irrecoverable repeated action with a bounded repair attempt count", async () => {
    const fakeState = createFakeState({ endpoints: new Set() });
    const blocked: string[] = [];
    let repairCalls = 0;
    const fake = createFakeDeps(fakeState, {
      runImplementationLoop: async () => {
        fake.calls.push("loop");
        return { processed: 1, allSelectedComplete: false, blocked: [] };
      },
      repairWorkProgress: () => {
        repairCalls += 1;
        return {
          ok: true,
          applied: false,
          repairId: "repair-work-progress",
          reason: "nothing to repair",
          backupPath: null,
        };
      },
    });
    const reason = await runStagePlan({
      plan: parseStagePlan("find,crystalize"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onStageBlocked: (record) => blocked.push(record.code),
    });
    assert.equal(reason, "repair-required");
    assert.equal(blocked.includes("WORK_NO_PROGRESS"), false);
    assert.ok(blocked.includes("STAGE_ACTION_ISOLATED"));
    assert.ok(repairCalls >= 1 && repairCalls <= 2);
  });

  // @verifies C008
  it("exempts relative crystalize and drill from the work-progress guard", async () => {
    const fake = createFakeDeps(createFakeState({ crystalComplete: new Set(["pkg-a", "pkg-b"]) }));
    await runStagePlan({
      plan: parseStagePlan("crystalize+1,drill+1"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.deepEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      ["crystalize:pkg-a", "crystalize:pkg-b", "drill:pkg-a", "drill:pkg-b"],
    );
  });
});

describe("runStagePlan — pickup at the implementation boundary", () => {
  it("runs pickup at the workspace root after every split and before the loop", async () => {
    const state = createFakeState();
    const order: string[] = [];
    const fake = createFakeDeps(state, {
      runStageCommand: async (input) => {
        order.push(`${input.stage}:${input.packageId ?? "root"}`);
        const stageKey = key(input.stage, input.cwd);
        state.counts.set(stageKey, (state.counts.get(stageKey) ?? 0) + 1);
      },
      beforeImplementation: async ({ root }) => {
        order.push(`pickup:${root}`);
      },
      runImplementationLoop: async () => {
        order.push("loop");
        return { processed: 1, allSelectedComplete: true, blocked: [] };
      },
    });

    await runStagePlan({
      plan: parseStagePlan("split,make"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.deepStrictEqual(order, [
      "split:pkg-a",
      "split:pkg-b",
      "pickup:/ws",
      "loop",
    ]);
  });

  it("does not run pickup when the plan never enters implementation", async () => {
    let called = false;
    const fake = createFakeDeps(createFakeState(), {
      beforeImplementation: async () => {
        called = true;
      },
    });

    await runStagePlan({
      plan: parseStagePlan("split"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.strictEqual(called, false);
  });

  it("runs pickup before every implementation entry", async () => {
    const state = createFakeState({ drillAdds: new Set(["pkg-b"]) });
    const roots: string[] = [];
    const fake = createFakeDeps(state, {
      beforeImplementation: async ({ root }) => {
        roots.push(root);
      },
    });

    await runStagePlan({
      plan: parseStagePlan(
        "make,plan,start,review,resolve,consolidate,find,crystalize,drill",
      ),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.deepStrictEqual(roots, ["/ws", "/ws"]);
  });
});

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
describe("default stage gates", () => {
// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
  function checkInput(stage: StageName, cwd: string, pkg: WorkspacePackage | null): StageCheckInput {
    return { stage, cwd, pkg, workspace: workspace() };
  }

  it("requires RFC, GRAPH and Dirs-Tree before drill", () => {
    const root = mkdtempSync(join(tmpdir(), "px455-gate-"));
    try {
      const cwd = join(root, "pkg-a");
      mkdirSync(cwd, { recursive: true });
      const pkg: WorkspacePackage = { ...packageEntry("pkg-a", "pkg-a"), directory: cwd, ticketsPath: join(cwd, "Tickets.json") };
      assert.throws(
        () => defaultAssertPrecondition(checkInput("drill", cwd, pkg)),
        (error: unknown) => error instanceof StageEngineError && error.code === "MISSING_STAGE_INPUT",
      );
      writeFileSync(join(cwd, "RFC.md"), "# rfc\n");
      writeFileSync(join(cwd, "RFC-GRAPH.json"), "{}");
      writeFileSync(join(cwd, "RFC-Dirs-Tree.json"), "{}");
      assert.doesNotThrow(() => defaultAssertPrecondition(checkInput("drill", cwd, pkg)));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("requires Tickets.json after drill", () => {
    const root = mkdtempSync(join(tmpdir(), "px455-gate-"));
    try {
      const cwd = join(root, "pkg-a");
      mkdirSync(cwd, { recursive: true });
      const pkg: WorkspacePackage = { ...packageEntry("pkg-a", "pkg-a"), directory: cwd, ticketsPath: join(cwd, "Tickets.json") };
      assert.throws(
        () => defaultAssertArtifact(checkInput("drill", cwd, pkg)),
        (error: unknown) => error instanceof StageEngineError && error.code === "MISSING_STAGE_ARTIFACT",
      );
      writeFileSync(join(cwd, "Tickets.json"), "{}");
      assert.doesNotThrow(() => defaultAssertArtifact(checkInput("drill", cwd, pkg)));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("requires Tickets.json before crystalize", () => {
    const root = mkdtempSync(join(tmpdir(), "px472-crystalize-gate-"));
    try {
      const cwd = join(root, "pkg-a");
      mkdirSync(cwd, { recursive: true });
      const pkg: WorkspacePackage = { ...packageEntry("pkg-a", "pkg-a"), directory: cwd, ticketsPath: join(cwd, "Tickets.json") };

      assert.throws(
        () => defaultAssertPrecondition(checkInput("crystalize", cwd, pkg)),
        (error: unknown) => error instanceof StageEngineError && error.code === "MISSING_STAGE_INPUT",
      );
      writeFileSync(join(cwd, "Tickets.json"), "{}");
      assert.doesNotThrow(() => defaultAssertPrecondition(checkInput("crystalize", cwd, pkg)));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("requires SYSTEM-DESIGN.md before workspacify", async () => {
    const root = mkdtempSync(join(tmpdir(), "px455-gate-"));
    const model: WorkspaceModel = { root, name: "ws", packages: [] };
    try {
      const state = createFakeState();
      const fake = createFakeDeps(state, {
        assertPrecondition: undefined,
        readSnapshot: ({ plan, workspace: snapModel }) => snapshotOf(state, plan, snapModel, root),
      });
      const reason = await runStagePlan({
        plan: parseStagePlan("workspacify"),
        workspace: model,
        options: loopOptions(model),
        deps: fake.deps,
      });
      assert.equal(reason, "repair-required");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

// @verifies C001
// @verifies C002
describe("package reference injection", () => {
  it("C001 C002 attaches the family reference to package stages and to workspace-root educe", async () => {
    const model = familyWorkspace();
    const fake = createFakeDeps(
      createFakeState({ endpoints: new Set([model.packages[0]?.id ?? ""]) }),
      {},
      model,
    );

    await runStagePlan({
      plan: parseStagePlan("educe,explain"),
      workspace: model,
      options: loopOptions(model),
      deps: fake.deps,
    });

    const educe = fake.records.find((record) => record.stage === "educe");
    assert.match(educe?.packageReference ?? "", /doors-core=domain API/);
    assert.match(educe?.packageReference ?? "", /doors-store=StorePort/);

    const explain = fake.records.find((record) => record.stage === "explain");
    assert.match(explain?.packageReference ?? "", /doors-store=StorePort/);
    assert.doesNotMatch(explain?.packageReference ?? "", /doors-core=domain API/);
  });
});

// @verifies C003
// @verifies C004
// @verifies C005
// @verifies C008
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
describe("relative stage counts", () => {
  it("C003 C005: grill+2 runs every package twice, round-major, with resume on attempt 2", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("grill+2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    const grill = fake.records.filter((record) => record.stage === "grill");
    assert.deepStrictEqual(
      grill.map((record) => `${record.round}:${record.packageId}`),
      ["1:pkg-a", "1:pkg-b", "2:pkg-a", "2:pkg-b"],
    );
    assert.deepStrictEqual(grill.map((record) => record.isResume), [false, false, true, true]);
  });

  it("C003: workspacify+2 runs both commands twice", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("workspacify+2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.deepStrictEqual(
      fake.records.map((record) => record.command),
      ["/workspacify-tree", "/workspacify-allocate", "/workspacify-tree", "/workspacify-allocate"],
    );
  });

  it("C004: explain+1 runs only for packages that owe a seed", async () => {
    const fake = createFakeDeps(createFakeState(), {
      readSnapshot: ({ root, plan, workspace: snapModel }) => ({
        root,
        plan,
        rootCounts: new Map(),
        packages: snapModel.packages.map((pkg) => ({
          id: pkg.id,
          path: pkg.path,
          directory: pkg.directory,
          tickets: null,
          ticketSetDigest: `sha256:${pkg.id}`,
          endpoint: false,
          seedRequired: pkg.id === "pkg-a",
          counts: new Map(),
        })),
      }),
    });
    await runStagePlan({
      plan: parseStagePlan("explain+1"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.deepStrictEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      ["explain:pkg-a"],
    );
  });

  it("C008: records advanced when the progress fingerprint changes", async () => {
    const fake = createFakeDeps(createFakeState());
    fake.deps.readProgress = () => String(fake.records.length);
    const progress: Array<{ stage: string; changed: boolean }> = [];
    await runStagePlan({
      plan: parseStagePlan("grill+2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onRelativeProgress: (record) => {
        progress.push({ stage: record.stage, changed: record.changed });
      },
    });
    assert.strictEqual(progress.length, 4);
    assert.ok(progress.every((record) => record.changed));
  });

  it("C008: records unchanged without changing the scheduled count", async () => {
    const fake = createFakeDeps(createFakeState());
    fake.deps.readProgress = () => "counter";
    const progress: Array<{ stage: string; changed: boolean }> = [];
    await runStagePlan({
      plan: parseStagePlan("grill+2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onRelativeProgress: (record) => {
        progress.push({ stage: record.stage, changed: record.changed });
      },
    });
    assert.strictEqual(fake.records.filter((record) => record.stage === "grill").length, 4);
    assert.strictEqual(progress.length, 4);
    assert.ok(progress.every((record) => record.changed === false));
  });
});

describe("runStagePlan — package scope", () => {
  const select = (names: string[]) => parsePackageScopeRequest(names, true);

  it("runs a relative package stage only for selected packages", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("graphify+1"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      packageScopeRequest: select(["pkg-b"]),
    });

    assert.deepStrictEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      ["graphify:pkg-b"],
    );
  });

  it("runs an absolute package stage only for selected packages, round-major", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("graphify:2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      packageScopeRequest: select(["pkg-b"]),
    });

    assert.deepStrictEqual(
      fake.records.map((record) => `${record.round}:${record.packageId}`),
      ["1:pkg-b", "2:pkg-b"],
    );
  });

  it("does not evaluate a precondition for an unselected package", async () => {
    const fake = createFakeDeps(createFakeState(), {
      assertPrecondition: ({ pkg }) => {
        if (pkg?.id === "pkg-a") throw new Error("unselected package was evaluated");
      },
    });
    await runStagePlan({
      plan: parseStagePlan("graphify+1"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      packageScopeRequest: select(["pkg-b"]),
    });

    assert.deepStrictEqual(
      fake.records.map((record) => record.packageId),
      ["pkg-b"],
    );
  });

  it("passes resolved full names and the full workspace to the implementation loop", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("split,make,plan"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      packageScopeRequest: select(["pkg-b"]),
    });

    assert.deepStrictEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      ["split:pkg-b"],
    );
    assert.deepStrictEqual(fake.loopPackages(), ["pkg-b"]);
    assert.ok(fake.calls.includes("loop"));
  });

  it("runs shipping only for selected packages and settles them alone", async () => {
    const state = createFakeState({ endpoints: new Set(["pkg-b"]) });
    const fake = createFakeDeps(state);
    await runStagePlan({
      plan: parseStagePlan("crystalize"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      packageScopeRequest: select(["pkg-b"]),
    });

    assert.deepStrictEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      ["crystalize:pkg-b"],
    );
  });

  it("runs evolution only for selected packages", async () => {
    const state = createFakeState({ endpoints: new Set(["pkg-b"]) });
    const fake = createFakeDeps(state);
    await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      packageScopeRequest: select(["pkg-b"]),
    });

    assert.deepStrictEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      ["crystalize:pkg-b", "drill:pkg-b"],
    );
  });

  it("defers resolution until workspacify publishes packages", async () => {
    const fake = createFakeDeps(createFakeState());
    const resolved: Array<readonly string[]> = [];
    await runStagePlan({
      plan: parseStagePlan("workspacify,educe,explain"),
      workspace: { root: "/ws", name: "ws", packages: [] },
      options: loopOptions(),
      deps: fake.deps,
      packageScopeRequest: select(["pkg-b"]),
      allowWorkspaceScope: true,
      onPackageScopeResolved: (scope: PackageScope) => {
        resolved.push(selectedPackageNames(scope));
      },
    });

    assert.deepStrictEqual(fake.records.map((record) => record.command), [
      "/workspacify-tree",
      "/workspacify-allocate",
      "/educe-sequences",
      "/explain-seed",
    ]);
    assert.deepStrictEqual(
      fake.records.filter((record) => record.stage === "explain").map((record) => record.packageId),
      ["pkg-b"],
    );
    assert.deepStrictEqual(resolved, [["pkg-b"]]);
  });

  it("fails before educe when the deferred selection cannot resolve", async () => {
    const fake = createFakeDeps(createFakeState());
    await assert.rejects(
      runStagePlan({
        plan: parseStagePlan("workspacify,educe,explain"),
        workspace: { root: "/ws", name: "ws", packages: [] },
        options: loopOptions(),
        deps: fake.deps,
        packageScopeRequest: select(["missing"]),
        allowWorkspaceScope: true,
      }),
      (error: unknown) =>
        error instanceof PackageSelectionError && error.code === "UNKNOWN",
    );

    assert.deepStrictEqual(fake.records.map((record) => record.command), [
      "/workspacify-tree",
      "/workspacify-allocate",
    ]);
  });

  it("fails closed when a selected package disappears after a structural stage", async () => {
    const reduced: WorkspaceModel = {
      root: "/ws",
      name: "ws",
      packages: [packageEntry("pkg-a", "a")],
    };
    const fake = createFakeDeps(createFakeState(), {
      readWorkspace: () => reduced,
    });
    await assert.rejects(
      runStagePlan({
        plan: parseStagePlan("split,make"),
        workspace: workspace(),
        options: loopOptions(),
        deps: fake.deps,
        packageScopeRequest: select(["pkg-b"]),
      }),
      (error: unknown) =>
        error instanceof PackageScopeError && error.code === "STALE",
    );
  });

  it("rejects an empty selection before any command", async () => {
    const fake = createFakeDeps(createFakeState());
    await assert.rejects(
      runStagePlan({
        plan: parseStagePlan("graphify+1"),
        workspace: workspace(),
        options: loopOptions(),
        deps: fake.deps,
        packageScopeRequest: { given: true, raw: [], names: [] },
      }),
      (error: unknown) =>
        error instanceof PackageScopeError && error.code === "EMPTY",
    );
    assert.strictEqual(fake.records.length, 0);
  });

  it("rejects a plan with no package-scoped stage before any command", async () => {
    const fake = createFakeDeps(createFakeState());
    await assert.rejects(
      runStagePlan({
        plan: parseStagePlan("workspacify,educe"),
        workspace: workspace(),
        options: loopOptions(),
        deps: fake.deps,
        packageScopeRequest: select(["pkg-b"]),
      }),
      (error: unknown) =>
        error instanceof PackageScopeError && error.code === "UNUSED",
    );
    assert.strictEqual(fake.records.length, 0);
  });
});

describe("runStagePlan — gaia-shaped selection", () => {
  it("runs graphify, boundify and split for exactly the three selected packages", async () => {
    const model: WorkspaceModel = {
      root: "/ws",
      name: "gaia",
      packages: [
        { ...packageEntry("pkg-0001", "crates/foundation/gaia-foundation"), name: "gaia-foundation" },
        { ...packageEntry("pkg-0030", "crates/gaia-grpc"), name: "gaia-grpc" },
        { ...packageEntry("pkg-0031", "crates/gaia-mcp"), name: "gaia-mcp" },
        { ...packageEntry("pkg-0032", "crates/gaia-a2a"), name: "gaia-a2a" },
      ],
    };
    const fake = createFakeDeps(createFakeState(), {}, model);

    await runStagePlan({
      plan: parseStagePlan("graphify+1,boundify+1,split+1"),
      workspace: model,
      options: loopOptions(model),
      deps: fake.deps,
      packageScopeRequest: parsePackageScopeRequest(
        ["gaia-grpc", "gaia-mcp", "gaia-a2a"],
        true,
      ),
    });

    assert.deepStrictEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      [
        "graphify:pkg-0030",
        "graphify:pkg-0031",
        "graphify:pkg-0032",
        "boundify:pkg-0030",
        "boundify:pkg-0031",
        "boundify:pkg-0032",
        "split:pkg-0030",
        "split:pkg-0031",
        "split:pkg-0032",
      ],
    );
    assert.ok(
      fake.records.every((record) => record.packageId !== "pkg-0001"),
      "the unselected foundation package must never receive a command",
    );
  });
});

// @verifies C001
// @verifies C002
// @verifies C006
// [::TICKET::] PX-472 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-472 --for-spec --no-implementation-order`.
describe("split evidence gates", () => {
// [::TICKET::] PX-472 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-472 --for-spec --no-implementation-order`.
  function checkInput(stage: StageName, cwd: string, pkg: WorkspacePackage | null): StageCheckInput {
    return { stage, cwd, pkg, workspace: workspace() };
  }

  it("accepts a *-SPLIT-Status.json record without Tickets.json", () => {
    const root = mkdtempSync(join(tmpdir(), "px472-split-evidence-"));
    try {
      const cwd = join(root, "pkg-a");
      mkdirSync(cwd, { recursive: true });
      writeFileSync(join(cwd, "RFC-SPLIT-Status.json"), JSON.stringify({ runs: 1 }));
      const pkg: WorkspacePackage = { ...packageEntry("pkg-a", "pkg-a"), directory: cwd, ticketsPath: join(cwd, "Tickets.json") };

      assert.doesNotThrow(() => defaultAssertArtifact(checkInput("split", cwd, pkg)));
      assert.strictEqual(existsSync(join(cwd, "Tickets.json")), false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("rejects a directory with no split evidence", () => {
    const root = mkdtempSync(join(tmpdir(), "px472-split-empty-"));
    try {
      const cwd = join(root, "pkg-a");
      mkdirSync(cwd, { recursive: true });
      const pkg: WorkspacePackage = { ...packageEntry("pkg-a", "pkg-a"), directory: cwd, ticketsPath: join(cwd, "Tickets.json") };

      assert.throws(
        () => defaultAssertArtifact(checkInput("split", cwd, pkg)),
        (error: unknown) => error instanceof StageEngineError && error.code === "MISSING_STAGE_ARTIFACT",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("never requires Tickets.json at the split entry", () => {
    const root = mkdtempSync(join(tmpdir(), "px472-split-entry-"));
    try {
      const cwd = join(root, "pkg-a");
      mkdirSync(cwd, { recursive: true });
      writeFileSync(join(cwd, "RFC.md"), "# rfc\n");
      writeFileSync(join(cwd, "RFC-GRAPH.json"), "{}");
      const pkg: WorkspacePackage = { ...packageEntry("pkg-a", "pkg-a"), directory: cwd, ticketsPath: join(cwd, "Tickets.json") };

      assert.doesNotThrow(() => defaultAssertPrecondition(checkInput("split", cwd, pkg)));
      assert.strictEqual(existsSync(join(cwd, "Tickets.json")), false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("completes split+1 with the real gates when one package has no Tickets.json", async () => {
    const root = mkdtempSync(join(tmpdir(), "px472-split-real-"));
    try {
      const directories = ["pkg-a", "pkg-b"].map((name) => join(root, name));
      directories.forEach((directory, index) => {
        mkdirSync(directory, { recursive: true });
        writeFileSync(join(directory, "RFC.md"), "# rfc\n");
        writeFileSync(join(directory, "RFC-GRAPH.json"), "{}");
        writeFileSync(join(directory, "RFC-SPLIT-Status.json"), JSON.stringify({ runs: 1 }));
        if (index === 0) writeFileSync(join(directory, "Tickets.json"), JSON.stringify({ phases: [] }));
      });
      const model: WorkspaceModel = {
        root,
        name: "ws",
        packages: ["pkg-a", "pkg-b"].map((id, index) => ({
          ...packageEntry(id, id),
          directory: directories[index] as string,
          ticketsPath: join(directories[index] as string, "Tickets.json"),
        })),
      };
      const fake = createFakeDeps(createFakeState(), {
        assertPrecondition: defaultAssertPrecondition,
        assertArtifact: defaultAssertArtifact,
      }, model);

      const reason = await runStagePlan({
        plan: parseStagePlan("split+1"),
        workspace: model,
        options: loopOptions(model),
        deps: fake.deps,
      });

      assert.deepStrictEqual(
        fake.records.map((record) => `${record.stage}:${record.packageId}`),
        ["split:pkg-a", "split:pkg-b"],
      );
      assert.strictEqual(reason, "no-selected-work");
      assert.strictEqual(existsSync(join(directories[1] as string, "Tickets.json")), false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
describe("stage round tracking", () => {
  const stageAction = (
    stage: StageName,
    packageId: string | null,
    round: number,
  ) => ({ kind: "stage" as const, layer: "upstream" as const, stage, packageId, round });

  it("C005: completes a relative round after the last target action", () => {
    const plan = parseStagePlan("explain+1");
    const tracker = createRoundTracker(plan);
    const snapshot = snapshotOf(createFakeState(), plan, workspace());
    assert.deepEqual(tracker.recordRun(stageAction("explain", "pkg-a", 1), new Map(), snapshot), []);
    assert.deepEqual(
      tracker.recordRun(
        stageAction("explain", "pkg-b", 1),
        new Map([["explain", { targets: ["pkg-a", "pkg-b"], attempt: 2, targetIndex: 0 }]]),
        snapshot,
      ),
      [{ stage: "explain", round: 1, totalRounds: 1, targets: ["pkg-a", "pkg-b"], ran: 2, skipped: 0 }],
    );
  });

  it("C005: completes each absolute and workspace round", () => {
    const grill = parseStagePlan("grill:2");
    const grillSnapshot = snapshotOf(createFakeState(), grill, workspace());
    const grillTracker = createRoundTracker(grill);
    assert.deepEqual(grillTracker.recordRun(stageAction("grill", "pkg-a", 1), new Map(), grillSnapshot), []);
    assert.deepEqual(
      grillTracker.recordRun(stageAction("grill", "pkg-b", 1), new Map(), grillSnapshot),
      [{ stage: "grill", round: 1, totalRounds: 2, targets: ["pkg-a", "pkg-b"], ran: 2, skipped: 0 }],
    );

    const educe = parseStagePlan("educe:2");
    const educeSnapshot = snapshotOf(createFakeState(), educe, workspace());
    const educeTracker = createRoundTracker(educe);
    assert.deepEqual(educeTracker.recordRun(stageAction("educe", null, 1), new Map(), educeSnapshot), [
      { stage: "educe", round: 1, totalRounds: 2, targets: [null], ran: 1, skipped: 0 },
    ]);
  });

  it("C005: suppresses a fully skipped round", () => {
    const plan = parseStagePlan("graphify:1");
    const tracker = createRoundTracker(plan);
    const snapshot = snapshotOf(createFakeState(), plan, workspace());
    const skips: PipelineSkip[] = [
      { stage: "graphify", packageId: "pkg-a", round: 1 },
      { stage: "graphify", packageId: "pkg-b", round: 1 },
    ];
    tracker.recordSkips(skips);
    assert.deepEqual(tracker.flushAll(snapshot), []);
  });
});

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
describe("runStagePlan — session progress", () => {
  it("C004: resumes from initialRelativeProgress and skips completed targets", async () => {
    const fake = createFakeDeps(createFakeState());
    await runStagePlan({
      plan: parseStagePlan("explain+1"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      initialRelativeProgress: new Map([
        ["explain", { targets: ["pkg-a", "pkg-b"], attempt: 1, targetIndex: 1 }],
      ]),
    });
    assert.deepEqual(
      fake.records.filter((record) => record.stage === "explain").map((record) => record.packageId),
      ["pkg-b"],
    );
  });

  it("C005: reports completed rounds with the action commit", async () => {
    const fake = createFakeDeps(createFakeState());
    const commits: ActionCommitRecord[] = [];
    await runStagePlan({
      plan: parseStagePlan("explain+1"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onActionCommitted: async (record) => {
        commits.push(record);
      },
    });
    assert.equal(commits.length, 2);
    assert.deepEqual(commits[0]?.completedRounds, []);
    assert.deepEqual(commits[1]?.completedRounds, [
      { stage: "explain", round: 1, totalRounds: 1, targets: ["pkg-a", "pkg-b"], ran: 2, skipped: 0 },
    ]);
  });
});

// @verifies C002
// @verifies C004
// @verifies C005
describe("runStagePlan — acceptance gate", () => {
  it("calls acceptance after the artifact gate and before stage end", async () => {
    const order: string[] = [];
    const fake = createFakeDeps(createFakeState(), {
      assertArtifact: () => order.push("artifact"),
      assertAcceptance: () => order.push("acceptance"),
    });

    await runStagePlan({
      plan: parseStagePlan("explain"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onStageEnd: () => order.push("end"),
    });

    assert.deepEqual(order, [
      "artifact", "acceptance", "end",
      "artifact", "acceptance", "end",
    ]);
  });

  it("throws STAGE_NOT_ACCEPTED before stage end and relative progress", async () => {
    const fake = createFakeDeps(createFakeState(), {
      assertAcceptance: () => {
        throw new StageEngineError(
          "STAGE_NOT_ACCEPTED",
          "stage explain ended without reaching its terminal state",
        );
      },
    });
    let ended = 0;
    let progressed = 0;

    await assert.rejects(
      runStagePlan({
        plan: parseStagePlan("explain+1"),
        workspace: workspace(),
        options: loopOptions(),
        deps: fake.deps,
        onStageEnd: () => {
          ended += 1;
        },
        onRelativeProgress: () => {
          progressed += 1;
        },
      }),
      (error: unknown) =>
        error instanceof StageEngineError && error.code === "STAGE_NOT_ACCEPTED",
    );

    assert.equal(ended, 0);
    assert.equal(progressed, 0);
  });

  it("passes the last command response to acceptance", async () => {
    let seen = "";
    const base = createFakeDeps(createFakeState(), {
      assertAcceptance: (input) => {
        seen = input.lastCommandResponse ?? "";
      },
    });
    const deps: StageEngineDeps = {
      ...base.deps,
      runStageCommand: async (input) => {
        await base.deps.runStageCommand(input);
        return "agent final message";
      },
    };

    await runStagePlan({
      plan: parseStagePlan("explain"),
      workspace: workspace(),
      options: loopOptions(),
      deps,
    });

    assert.equal(seen, "agent final message");
  });

  it("throws STAGE_NOT_ACCEPTED for a partial graphify status", () => {
    const root = mkdtempSync(join(tmpdir(), "px475-engine-"));
    try {
      const cwd = join(root, "pkg-a");
      mkdirSync(cwd, { recursive: true });
      writeFileSync(
        join(cwd, "RFC-GRAPHIFY-Status.json"),
        JSON.stringify({ currentStep: 1, steps: { "0": "done", "1": "pending" } }),
      );
      const pkg: WorkspacePackage = {
        ...packageEntry("pkg-a", "pkg-a"),
        directory: cwd,
        ticketsPath: join(cwd, "Tickets.json"),
      };

      assert.throws(
        () =>
          defaultAssertAcceptance({
            stage: "graphify",
            cwd,
            pkg,
            workspace: workspace(),
          }),
        (error: unknown) =>
          error instanceof StageEngineError &&
          error.code === "STAGE_NOT_ACCEPTED" &&
          /GRAPHIFY_STEPS_INCOMPLETE/.test(error.message),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("distinguishes precondition and artifact messages", () => {
    assert.match(preconditionMessage("graphify", "/ws/RFC.md"), /before it runs/);
    assert.match(artifactMessage("graphify", "/ws/RFC-GRAPH.json"), /ran but did not produce/);
  });

  it("classifies post-start stage errors as repairable", () => {
    for (const code of [
      "MISSING_STAGE_INPUT",
      "MISSING_STAGE_ARTIFACT",
      "STAGE_NOT_ACCEPTED",
      "STAGE_NOT_ADVANCING",
      "STAGE_COMMAND_REFUSED",
      "HARNESS_DRIFT",
    ] as const) {
      assert.equal(isFatalStageEngineErrorCode(code), false);
      assert.equal(
        classifyFailure(new StageEngineError(code, "x"), { kind: "stage" }),
        "REPAIRABLE",
      );
    }
    assert.equal(classifyFailure(new Error("bad argument"), { kind: "cli" }), "INVOCATION_CONTRACT");
    assert.equal(classifyFailure(new Error("unknown"), { kind: "stage" }), "REPAIRABLE");
  });
});

describe("REPAIRABLE stage failures", () => {
// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
  function repairableDiagnostic(): ReturnType<typeof buildDiagnostic> {
    return buildDiagnostic({
      code: "MISSING_STAGE_ARTIFACT",
      problem: "stage graphify ran but did not produce RFC-GRAPH.json",
      cause: "the command returned without writing its output",
      why: "the next stage consumes the graph",
      remedy: "rerun /graphify-rfc after repairing the command",
      recheck: "RFC-GRAPH.json exists and parses",
    });
  }

  it("re-invokes the command with the repair directive and completes", async () => {
    let attempts = 0;
    const fake = createFakeDeps(createFakeState(), {
      assertArtifact: () => {
        attempts += 1;
        if (attempts === 1) {
          throw new StageEngineError(
            "MISSING_STAGE_ARTIFACT",
            "artifact absent",
            undefined,
            repairableDiagnostic(),
            "REPAIRABLE",
          );
        }
      },
    });
    const reason = await runStagePlan({
      plan: parseStagePlan("graphify"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      packageScopeRequest: parsePackageScopeRequest(["pkg-a"], true),
    });
    assert.equal(reason, "no-selected-work");
    assert.equal(fake.records.length, 2);
    assert.match(fake.records[1]?.repairDirective ?? "", /Remedy: rerun \/graphify-rfc/);
  });

  it("C004 sends escalation levels 0,1,2,3 and returns repair-required with ESCALATION_EXHAUSTED", async () => {
    const blocked: Array<{ code: string }> = [];
    const fake = createFakeDeps(createFakeState(), {
      assertArtifact: () => {
        throw new StageEngineError(
          "MISSING_STAGE_ARTIFACT",
          "artifact absent",
          undefined,
          repairableDiagnostic(),
          "REPAIRABLE",
        );
      },
    });
    const reason = await runStagePlan({
      plan: parseStagePlan("graphify"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      packageScopeRequest: parsePackageScopeRequest(["pkg-a"], true),
      onStageBlocked: (record) => blocked.push({ code: record.code }),
    });
    assert.equal(reason, "repair-required");
    assert.equal(fake.records.length, MAX_ESCALATIONS + 1);
    assert.deepStrictEqual(fake.records.map((record) => record.escalationLevel ?? 0), [0, 1, 2, 3]);
    assert.equal(blocked[0]?.code, "ESCALATION_EXHAUSTED");
  });

  /** One package fails its acceptance gate; the other must still run. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
  async function runIsolationFixture(): Promise<{
    reason: string;
    blocked: string[];
    ranB: number;
  }> {
    const blocked: string[] = [];
    const fake = createFakeDeps(createFakeState(), {
      assertAcceptance: (input) => {
        if (input.pkg?.id !== "pkg-a") return;
        throw new StageEngineError(
          "STAGE_NOT_ACCEPTED",
          "pkg-a acceptance failed",
          undefined,
          repairableDiagnostic(),
          "REPAIRABLE",
        );
      },
    });
    const reason = await runStagePlan({
      plan: parseStagePlan("graphify"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onStageBlocked: (record) => blocked.push(record.packageId ?? "-"),
    });
    return {
      reason,
      blocked,
      ranB: fake.records.filter((record) => record.packageId === "pkg-b").length,
    };
  }

  // @verifies C005
  it("C005 precondition: an action makes no progress or repeats a violation", async () => {
    const fixture = await runIsolationFixture();
    assert.deepEqual(fixture.blocked, ["pkg-a"]);
  });

  it("C005 postcondition: the action is recorded as blocked and other packages continue", async () => {
    const fixture = await runIsolationFixture();
    assert.ok(fixture.ranB >= 1, "pkg-b must still run after pkg-a is blocked");
  });

  it("C005 invariant: no internal failure waits; the workspace stops only when every selected action is blocked", async () => {
    const fixture = await runIsolationFixture();
    assert.equal(fixture.reason, "repair-required");
    assert.deepEqual(fixture.blocked, ["pkg-a"]);
  });
});

describe("stage command refusal and evidence freshness", () => {
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
  function refusalFixture(): { root: string; pkg: WorkspacePackage } {
    const root = mkdtempSync(join(tmpdir(), "px478-refusal-"));
    const directory = join(root, "pkg-a");
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "Tickets.json"), JSON.stringify({ phases: [] }));
    writeFileSync(join(directory, "RFC.md"), "# rfc\n");
    writeFileSync(join(directory, "RFC-GRAPH.json"), "{}");
    writeFileSync(join(directory, "RFC-Dirs-Tree.json"), "{}");
    return {
      root,
      pkg: {
        ...packageEntry("pkg-a", "a"),
        directory,
        ticketsPath: join(directory, "Tickets.json"),
      },
    };
  }

  it("C004: a refused split with a pre-existing Tickets.json fails with the response text", () => {
    const { root, pkg } = refusalFixture();
    try {
      const input: StageCheckInput = {
        stage: "split",
        cwd: pkg.directory,
        pkg,
        workspace: { root, name: "ws", packages: [pkg] },
        lastCommandResponse:
          "[ERROR] intermediate narration\n" +
          'CONVER_REFUSAL {"code":"UNEXPECTED_ARGUMENT","cause":"the command takes no argument","remedy":"rerun with no argument"}',
      };
      assert.throws(
        () => defaultAssertArtifact(input),
        (error: unknown) => {
          assert.ok(error instanceof StageEngineError);
          assert.equal(error.code, "STAGE_COMMAND_REFUSED");
          assert.match(error.message, /UNEXPECTED_ARGUMENT/);
          assert.match(error.message, /last command response/);
          assert.match(error.message, /split/);
          return true;
        },
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("C004: a refusal still fails after the evidence digest changed", () => {
    const { root, pkg } = refusalFixture();
    try {
      const before = digestStageEvidence("split", pkg.directory, pkg);
      writeFileSync(
        join(pkg.directory, "Tickets.json"),
        JSON.stringify({ phases: [{ id: 0, tickets: [] }] }),
      );
      const after = digestStageEvidence("split", pkg.directory, pkg);
      assert.notEqual(after, before);
      // Freshness alone sees progress; the refusal gate still fails the stage.
      assert.doesNotThrow(() =>
        assertStageEvidenceAdvanced(
          "split",
          pkg.directory,
          pkg,
          before,
          "[ERROR] UNEXPECTED_ARGUMENT",
        ),
      );
      assert.throws(
        () =>
          defaultAssertArtifact({
            stage: "split",
            cwd: pkg.directory,
            pkg,
            workspace: { root, name: "ws", packages: [pkg] },
            lastCommandResponse:
              'CONVER_REFUSAL {"code":"UNEXPECTED_ARGUMENT","remedy":"rerun with no argument"}',
          }),
        (error: unknown) =>
          error instanceof StageEngineError &&
          error.code === "STAGE_COMMAND_REFUSED",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("reports an unchanged evidence digest as STAGE_NOT_ADVANCING", () => {
    const { root, pkg } = refusalFixture();
    try {
      const before = digestStageEvidence("split", pkg.directory, pkg);
      assert.throws(
        () => assertStageEvidenceAdvanced("split", pkg.directory, pkg, before, ""),
        (error: unknown) =>
          error instanceof StageEngineError &&
          error.code === "STAGE_NOT_ADVANCING" &&
          error.message.includes(before ?? ""),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("annotates a stage failure with stage, package, round and cwd", async () => {
    const fake = createFakeDeps(createFakeState());
    await assert.rejects(
      () =>
        runStagePlan({
          plan: parseStagePlan("split"),
          workspace: workspace(),
          options: loopOptions(),
          deps: {
            ...fake.deps,
            assertArtifact: () => {
              throw new StageEngineError("MISSING_STAGE_ARTIFACT", "missing");
            },
          },
        }),
      (error: unknown) => {
        assert.ok(error instanceof StageEngineError);
        assert.equal(error.code, "MISSING_STAGE_ARTIFACT");
        assert.equal(error.detail?.stage, "split");
        assert.equal(error.detail?.round, 1);
        assert.equal(error.detail?.cwd, "/ws/a");
        return true;
      },
    );
  });
});

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
describe("PX-515 pipeline persistence and completion", () => {
  it("C001: commits pipelineState on state-only transitions and crystalize seals", async () => {
    const fake = createFakeDeps(createFakeState());
    const commits: ActionCommitRecord[] = [];
    const reason = await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onActionCommitted: async (record) => { commits.push(record); },
    });
    assert.equal(reason, "residue-remaining");
    assert.ok(commits.length > 0);
    assert.ok(commits.every((record) => record.pipelineState !== undefined));
    const finalState = commits.at(-1)?.pipelineState;
    assert.equal(finalState?.shipSeals.get("pkg-a")?.shipRound, 1);
    assert.equal(finalState?.shipSeals.get("pkg-b")?.ticketSetDigest, "sha256:pkg-b");
  });

  it("C001: resumes a ship pass at the persisted shipIndex", async () => {
    const fake = createFakeDeps(createFakeState());
    const initial = {
      phase: "ship" as const,
      shipIndex: 1,
      shipRound: 1,
      evolveIndex: 0,
      baseline: { "pkg-a": "sha256:pkg-a", "pkg-b": "sha256:pkg-b" },
      remainingBudget: 999,
      implementationRan: false,
      implementationSettled: false,
      shipSeals: {},
    };
    await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      initialPipelineState: initial,
    });
    assert.equal(fake.records[0]?.stage, "crystalize");
    assert.equal(fake.records[0]?.packageId, "pkg-b");
    assert.equal(fake.records.some((record) => record.stage === "crystalize" && record.packageId === "pkg-a"), false);
  });

  it("C001: resumes directly at drill from a persisted evolve state", async () => {
    const fake = createFakeDeps(createFakeState());
    const initial = {
      phase: "evolve" as const,
      shipIndex: 2,
      shipRound: 1,
      evolveIndex: 0,
      baseline: { "pkg-a": "sha256:pkg-a", "pkg-b": "sha256:pkg-b" },
      remainingBudget: 999,
      implementationRan: false,
      implementationSettled: false,
      shipSeals: { "pkg-a": { ticketSetDigest: "sha256:pkg-a", shipRound: 1 }, "pkg-b": { ticketSetDigest: "sha256:pkg-b", shipRound: 1 } },
    };
    await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      initialPipelineState: initial,
    });
    assert.equal(fake.records.some((record) => record.stage === "crystalize"), false);
    assert.deepEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      ["drill:pkg-a", "drill:pkg-b"],
    );
  });

  it("C001: commits a state-only phase transition when implementation is delegated", async () => {
    const fake = createFakeDeps(createFakeState({ crystalComplete: new Set(["pkg-a", "pkg-b"]) }));
    const commits: ActionCommitRecord[] = [];
    await runStagePlan({
      plan: parseStagePlan("make,plan,start,review,resolve,consolidate,find,crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onActionCommitted: async (record) => { commits.push(record); },
    });
    const phaseCommit = commits.find((record) => record.lastAction === null && record.pipelineState.phase === "implement");
    assert.ok(phaseCommit !== undefined);
  });

  it("C003: completes residue-remaining when a package token is not COMPLETE", async () => {
    const fake = createFakeDeps(createFakeState());
    const reason = await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.equal(reason, "residue-remaining");
  });

  // @verifies C003
// [::TICKET::] PX-516 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-516 --for-spec --no-implementation-order`.
  it("C003: persists the state-only evolve cursor reset on residue-remaining", async () => {
    const fake = createFakeDeps(createFakeState());
    const commits: ActionCommitRecord[] = [];
    const reason = await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onActionCommitted: async (record) => { commits.push(record); },
    });
    assert.equal(reason, "residue-remaining");
    const resetCommit = commits.find((record) =>
      record.pipelineState.phase === "evolve" && record.pipelineState.evolveIndex === 0);
    assert.ok(resetCommit !== undefined, "residue-remaining persists an evolve cursor reset");
    const restored = createInitialPipelineState(
      parseStagePlan("crystalize,drill"),
      999,
      new Map(),
      serializePipelineState(resetCommit.pipelineState),
    );
    assert.equal(restored.evolveIndex, 0);
  });

  // @verifies C003
  it("C003: non-residue completion gains no forced state-only commit", async () => {
    const fake = createFakeDeps(createFakeState({ crystalComplete: new Set(["pkg-a", "pkg-b"]) }));
    const commits: ActionCommitRecord[] = [];
    const reason = await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onActionCommitted: async (record) => { commits.push(record); },
    });
    assert.equal(reason, "workspace-complete");
    assert.deepEqual(commits, []);
  });
});

// @verifies C003, C006 — relative boundary seam and full-plan forced rerun cycle
describe("runStagePlan — downstream relative forced rounds", () => {
  it("C003: runs consolidate then find through runBoundaryStage without the implementation loop", async () => {
    const state = createFakeState();
    const boundaryCalls: string[] = [];
    const fake = createFakeDeps(state, {
      runBoundaryStage: async ({ pkg, stage, round }) => {
        boundaryCalls.push(`${stage}:${round}:${pkg.id}`);
      },
    });
    const reason = await runStagePlan({
      plan: parseStagePlan("consolidate+1,find+1"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.deepEqual(boundaryCalls, [
      "consolidate:1:pkg-a",
      "consolidate:1:pkg-b",
      "find:1:pkg-a",
      "find:1:pkg-b",
    ]);
    assert.equal(fake.calls.includes("loop"), false);
    assert.equal(reason, "no-selected-work");
  });

  it("C006: runs forced boundary rounds, implementation, then crystalize/drill and repeats on drill additions", async () => {
    const state = createFakeState({
      crystalComplete: new Set(["pkg-a", "pkg-b"]),
      drillAdds: new Set(["pkg-b"]),
    });
    const fake = createFakeDeps(state);
    const order: string[] = [];
    fake.deps.runBoundaryStage = async ({ pkg, stage, round }) => {
      order.push(`boundary:${stage}:${round}:${pkg.id}`);
    };
    const baseRunStageCommand = fake.deps.runStageCommand;
    fake.deps.runStageCommand = async (input) => {
      if (input.stage === "crystalize" || input.stage === "drill") {
        order.push(`stage:${input.stage}:${input.packageId}`);
      }
      await baseRunStageCommand(input);
    };
    const baseLoop = fake.deps.runImplementationLoop;
    fake.deps.runImplementationLoop = async (options) => {
      order.push("implement");
      return baseLoop(options);
    };

    const reason = await runStagePlan({
      plan: parseStagePlan(
        "make,plan,start,review,resolve,consolidate+1,find+1,crystalize+1,drill+1",
      ),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.equal(reason, "workspace-complete");
    assert.deepEqual(order, [
      "boundary:consolidate:1:pkg-a",
      "boundary:consolidate:1:pkg-b",
      "boundary:find:1:pkg-a",
      "boundary:find:1:pkg-b",
      "implement",
      "stage:crystalize:pkg-a",
      "stage:crystalize:pkg-b",
      "stage:drill:pkg-a",
      "stage:drill:pkg-b",
      "implement",
      "stage:crystalize:pkg-a",
      "stage:crystalize:pkg-b",
      "stage:drill:pkg-a",
      "stage:drill:pkg-b",
    ]);
  });

  // @verifies C005
  it("C005 clears relative drill progress after a drill-added ticket returns to implementation", async () => {
    let endpoint = false;
    let status = "todo";
    let digest = "sha256:start";
    let crystalFresh = true;
    let drillCount = 0;
    const model: WorkspaceModel = {
      root: "/ws",
      name: "ws",
      packages: [packageEntry("pkg-a", "a")],
    };
    const fake = createFakeDeps(createFakeState({ endpoints: new Set(["pkg-a"]) }), {
      readSnapshot: ({ root, plan }) => ({
        root,
        plan,
        rootCounts: new Map(),
        packages: [{
          id: "pkg-a",
          path: "a",
          directory: "/ws/a",
          tickets: {
            phases: [{ id: 0, tickets: [{ id: 1, status }] }],
          } as NonNullable<PipelinePackageSnapshot["tickets"]>,
          ticketSetDigest: digest,
          endpoint,
          endpointCondition: endpoint ? "READY" : "TERMINAL_MISSING",
          seedRequired: true,
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh,
          counts: new Map(),
        }],
      }),
      runImplementationLoop: async () => {
        fake.calls.push("loop");
        status = "reviewed";
        endpoint = true;
        digest = fake.calls.filter((call) => call === "loop").length === 1
          ? "sha256:implemented-1"
          : "sha256:implemented-2";
        crystalFresh = false;
        return { processed: 1, allSelectedComplete: true, blocked: [] };
      },
      runBoundaryStage: async () => {},
    });
    const baseRunStageCommand = fake.deps.runStageCommand;
    fake.deps.runStageCommand = async (input) => {
      await baseRunStageCommand(input);
      if (input.stage === "crystalize") crystalFresh = true;
      if (input.stage === "drill" && drillCount === 0) {
        drillCount += 1;
        status = "todo";
        endpoint = false;
        digest = "sha256:drill-added";
        crystalFresh = false;
      }
    };

    await runStagePlan({
      plan: parseStagePlan(
        "make,plan,start,review,resolve,consolidate+1,find+1,crystalize+1,drill+1",
      ),
      workspace: model,
      options: loopOptions(model),
      deps: fake.deps,
    });

    assert.deepEqual(
      fake.records.map((record) => `${record.stage}:${record.packageId}`),
      ["crystalize:pkg-a", "drill:pkg-a", "crystalize:pkg-a", "drill:pkg-a"],
    );
    assert.equal(fake.calls.filter((call) => call === "loop").length, 2);
  });

  it("C006: standalone combined relative slice stops repair-required when find leaves a package non-endpoint", async () => {
    const state = createFakeState({ endpoints: new Set(["pkg-a"]) });
    const boundaryCalls: string[] = [];
    const fake = createFakeDeps(state, {
      runBoundaryStage: async ({ pkg, stage, round }) => {
        boundaryCalls.push(`${stage}:${round}:${pkg.id}`);
      },
    });
    const reason = await runStagePlan({
      plan: parseStagePlan("consolidate+1,find+1,crystalize+1,drill+1"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.equal(reason, "repair-required");
    assert.equal(boundaryCalls.length, 4);
    assert.equal(
      fake.records.filter((record) => record.stage === "crystalize" || record.stage === "drill").length,
      0,
    );
    assert.equal(fake.calls.includes("loop"), false);
  });


  it("C006: standalone all-four relative slice runs boundary then crystalize/drill without implementation", async () => {
    const state = createFakeState({ crystalComplete: new Set(["pkg-a", "pkg-b"]) });
    const fake = createFakeDeps(state);
    const order: string[] = [];
    fake.deps.runBoundaryStage = async ({ pkg, stage, round }) => {
      order.push(`boundary:${stage}:${round}:${pkg.id}`);
    };
    const baseRunStageCommand = fake.deps.runStageCommand;
    fake.deps.runStageCommand = async (input) => {
      if (input.stage === "crystalize" || input.stage === "drill") {
        order.push(`stage:${input.stage}:${input.packageId}`);
      }
      await baseRunStageCommand(input);
    };

    const reason = await runStagePlan({
      plan: parseStagePlan("consolidate+1,find+1,crystalize+1,drill+1"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.equal(reason, "workspace-complete");
    assert.deepEqual(order, [
      "boundary:consolidate:1:pkg-a",
      "boundary:consolidate:1:pkg-b",
      "boundary:find:1:pkg-a",
      "boundary:find:1:pkg-b",
      "stage:crystalize:pkg-a",
      "stage:crystalize:pkg-b",
      "stage:drill:pkg-a",
      "stage:drill:pkg-b",
    ]);
    assert.equal(fake.calls.includes("loop"), false);
  });

  it("C006: make..find relative prefix stops after the normal loop without crystalize/drill", async () => {
    const state = createFakeState();
    const fake = createFakeDeps(state);
    const order: string[] = [];
    fake.deps.runBoundaryStage = async ({ pkg, stage, round }) => {
      order.push(`boundary:${stage}:${round}:${pkg.id}`);
    };
    const baseLoop = fake.deps.runImplementationLoop;
    fake.deps.runImplementationLoop = async (options) => {
      order.push("implement");
      return baseLoop(options);
    };

    const reason = await runStagePlan({
      plan: parseStagePlan("make,plan,start,review,resolve,consolidate+1,find+1"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });

    assert.equal(reason, "workspace-complete");
    assert.deepEqual(order, [
      "boundary:consolidate:1:pkg-a",
      "boundary:consolidate:1:pkg-b",
      "boundary:find:1:pkg-a",
      "boundary:find:1:pkg-b",
      "implement",
    ]);
  });

  // @verifies C002
  it("C002 seeds the first stage send with the prior repair directive and resets escalation per repair cycle", async () => {
    const fake = createFakeDeps(createFakeState(), {
      escalationTracker: new StageEscalationTracker(),
      assertArtifact: () => {
        throw new StageEngineError(
          "MISSING_STAGE_ARTIFACT",
          "artifact absent",
          undefined,
          buildDiagnostic({
            code: "MISSING_STAGE_ARTIFACT",
            problem: "artifact absent",
            cause: "test",
            why: "test",
            remedy: "repair",
            recheck: "artifact exists",
          }),
          "REPAIRABLE",
        );
      },
    });
    const reason = await runStagePlan({
      plan: parseStagePlan("graphify"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      packageScopeRequest: parsePackageScopeRequest(["pkg-a"], true),
      initialRepairDirective: "# Prior repair\nProblem: previous failure",
    });
    assert.equal(reason, "repair-required");
    assert.equal(fake.records[0]?.repairDirective, "# Prior repair\nProblem: previous failure");
    assert.deepEqual(fake.records.map((record) => record.escalationLevel ?? 0), [0, 1, 2, 3]);
  });

  // @verifies C005
  it("C005 lets other packages run after one package exhausts repair without STAGE_NOT_ADVANCING", async () => {
    const state = createFakeState();
    const blocked: string[] = [];
    const fake = createFakeDeps(state, {
      escalationTracker: new StageEscalationTracker(),
      assertAcceptance: (input) => {
        if (input.pkg?.id !== "pkg-a") return;
        throw new StageEngineError(
          "STAGE_NOT_ACCEPTED",
          "pkg-a acceptance failed",
          undefined,
          buildDiagnostic({
            code: "STAGE_NOT_ACCEPTED",
            problem: "pkg-a failed",
            cause: "test",
            why: "test",
            remedy: "repair pkg-a",
            recheck: "acceptance passes",
          }),
          "REPAIRABLE",
        );
      },
    });
    const originalRun = fake.deps.runStageCommand;
    (fake.deps as { runStageCommand: typeof originalRun }).runStageCommand = async (input) => {
      const countsBefore = new Map(state.counts);
      await originalRun(input);
      if (input.packageId === "pkg-a") {
        state.counts.clear();
        for (const [key, value] of countsBefore) state.counts.set(key, value);
      }
    };
    const reason = await runStagePlan({
      plan: parseStagePlan("graphify"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onStageBlocked: (record) => blocked.push(record.packageId ?? "-"),
    });
    assert.equal(reason, "repair-required");
    assert.equal(blocked.includes("pkg-a"), true);
    assert.ok(fake.records.some((record) => record.stage === "graphify" && record.cwd === "/ws/b"));
    assert.ok(fake.records.some((record) => record.stage === "graphify" && record.cwd === "/ws/a"));
  });

  it("treats an unchanged stage counter after a completed action as repairable STAGE_NOT_ADVANCING with a diagnostic", async () => {
    const state = createFakeState({
      counts: new Map([
        [key("grill", "/ws/a"), 1],
        [key("grill", "/ws/b"), 2],
      ]),
    });
    const fake = createFakeDeps(state, {
      checkEvidence: true,
      readProgress: () => "1",
      escalationTracker: new StageEscalationTracker(),
    });
    const reason = await runStagePlan({
      plan: parseStagePlan("grill:2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
    });
    assert.equal(reason, "repair-required");
    const pkgARecords = fake.records.filter(
      (record) => record.stage === "grill" && record.packageId === "pkg-a",
    );
    assert.equal(pkgARecords.length, MAX_ESCALATIONS + 1);
    assert.ok(pkgARecords[1]?.repairDirective?.includes("recorded progress"));
    assert.ok(pkgARecords[1]?.repairDirective?.includes("documented begin-run"));
  });

  it("mechanically reconciles a stale grill counter through the documented begin-run writer after a completed action", async () => {
    const root = mkdtempSync(join(tmpdir(), "conver-stage-counter-wiring-"));
    try {
      const pkgDir = join(root, "crates", "a");
      const scriptDir = join(root, ".claude", "scripts", "grill-me-for-rfc");
      mkdirSync(pkgDir, { recursive: true });
      mkdirSync(scriptDir, { recursive: true });
      writeFileSync(join(pkgDir, "Status.json"), JSON.stringify({
        state: "DONE",
        grillGeneration: 1,
        completedSessions: 1,
      }));
      writeFileSync(join(pkgDir, "RFC.md"), "# RFC\n");
      writeFileSync(join(scriptDir, "update-status.js"), [
        "const fs = require('node:fs');",
        "const path = require('node:path');",
        "const dir = process.argv[2];",
        "if (process.argv[3] !== 'begin-run') process.exit(2);",
        "const file = path.join(dir, 'Status.json');",
        "const status = JSON.parse(fs.readFileSync(file, 'utf8'));",
        "status.grillGeneration = (status.grillGeneration ?? 0) + 1;",
        "fs.writeFileSync(file, JSON.stringify(status));",
      ].join("\n"));
      const pkg: WorkspacePackage = {
        id: "pkg-a",
        name: "pkg-a",
        path: "crates/a",
        directory: pkgDir,
        ticketsPath: join(pkgDir, "Tickets.json"),
        seedRequired: true,
      };
      const model: WorkspaceModel = { root, name: "ws", packages: [pkg] };
      const state = createFakeState({
        counts: new Map([[key("grill", pkgDir), 1]]),
      });
      const fake = createFakeDeps(state, { checkEvidence: true }, model);
      const reason = await runStagePlan({
        plan: parseStagePlan("grill:2"),
        workspace: model,
        options: loopOptions(),
        deps: fake.deps,
      });
      assert.notEqual(reason, "repair-required");
      const status = JSON.parse(readFileSync(join(pkgDir, "Status.json"), "utf8")) as { grillGeneration: number };
      assert.equal(status.grillGeneration, 2);
      assert.equal(fake.records.filter((record) => record.packageId === "pkg-a").length, 1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("isolates a package whose stage action repeats without advancing and lets other packages run", async () => {
    const state = createFakeState({
      counts: new Map([
        [key("grill", "/ws/a"), 1],
        [key("grill", "/ws/b"), 1],
      ]),
    });
    const blocked: Array<{ packageId: string | null; code: string; diagnostic?: unknown }> = [];
    const fake = createFakeDeps(state);
    const originalRun = fake.deps.runStageCommand;
    fake.deps.runStageCommand = async (input) => {
      const countsBefore = new Map(state.counts);
      await originalRun(input);
      state.counts.clear();
      for (const [countKey, value] of countsBefore) state.counts.set(countKey, value);
    };
    const reason = await runStagePlan({
      plan: parseStagePlan("grill:2"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onStageBlocked: (record) => blocked.push({
        packageId: record.packageId,
        code: record.code,
        ...(record.diagnostic === undefined ? {} : { diagnostic: record.diagnostic }),
      }),
    });
    assert.equal(reason, "repair-required");
    assert.deepStrictEqual(blocked.map((record) => record.packageId), ["pkg-a", "pkg-b"]);
    for (const record of blocked) {
      assert.equal(record.code, "STAGE_NOT_ADVANCING");
      assert.ok(record.diagnostic !== undefined);
    }
  });

  // @verifies C001
  it("C001 mechanically recovers corrupt Tickets.json encountered while reading the snapshot", async () => {
    const root = mkdtempSync(join(tmpdir(), "conver-snapshot-repair-"));
    try {
      const packageDirectory = join(root, "crates", "a");
      mkdirSync(packageDirectory, { recursive: true });
      const ticketsPath = join(packageDirectory, "Tickets.json");
      writeFileSync(ticketsPath, "{not json");
      const backupDirectory = join(
        root,
        ".conver",
        "restore-backups",
        "2026-12-17T00-00-00-000Z",
        "crates",
        "a",
      );
      mkdirSync(backupDirectory, { recursive: true });
      writeFileSync(join(backupDirectory, "Tickets.json"), JSON.stringify({ phases: [] }));
      const model: WorkspaceModel = {
        root,
        name: "ws",
        packages: [{
          id: "pkg-a",
          name: "a",
          path: "crates/a",
          directory: packageDirectory,
          ticketsPath,
        }],
      };
      const state = createFakeState();
      let firstRead = true;
      const fake = createFakeDeps(state, {
        readSnapshot: ({ root: snapshotRoot, plan, workspace: snapshotModel }) => {
          if (firstRead) {
            firstRead = false;
            throw new PipelineSnapshotError(
              "TICKETS_UNREADABLE",
              `${ticketsPath}: invalid JSON`,
              ticketsPath,
            );
          }
          return snapshotOf(state, plan, snapshotModel, snapshotRoot);
        },
      }, model);
      await runStagePlan({
        plan: parseStagePlan("graphify"),
        workspace: model,
        options: loopOptions(),
        deps: fake.deps,
      });
      assert.equal(JSON.parse(readFileSync(ticketsPath, "utf8")).phases.length, 0);
      assert.ok(fake.records.some((record) => record.stage === "graphify" && record.packageId === "pkg-a"));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });


  // @verifies C004
  // @verifies C005
  it("C004 C005 blocks one package across later stages, preserves other package progress, and carries the full diagnostic", async () => {
    const state = createFakeState();
    const blocked: Array<{
      packageId: string | null;
      diagnostic?: {
        code: string;
        problem: string;
        cause: string;
        why: string;
        remedy: string;
        recheck: string;
      };
    }> = [];
    const diagnostic = buildDiagnostic({
      code: "STAGE_NOT_ACCEPTED",
      problem: "pkg-a explain failed",
      cause: "missing seed result",
      why: "the next stage needs the completed explanation",
      remedy: "repair the seed explanation and rerun",
      recheck: "explain acceptance passes",
    });
    const fake = createFakeDeps(state, {
      assertAcceptance: (input: StageCheckInput) => {
        if (input.stage === "explain" && input.pkg?.id === "pkg-a") {
          throw new StageEngineError(
            "STAGE_NOT_ACCEPTED",
            "pkg-a explain failed",
            undefined,
            diagnostic,
            "REPAIRABLE",
          );
        }
      },
    });
    const reason = await runStagePlan({
      plan: parseStagePlan("explain,grill,smooth,graphify,boundify,split,make"),
      workspace: workspace(),
      options: loopOptions(),
      deps: fake.deps,
      onStageBlocked: (record) => blocked.push(record),
    });
    assert.equal(reason, "repair-required");
    assert.equal(fake.calls.includes("loop"), false);
    assert.equal(fake.records.some((record) =>
      record.packageId === "pkg-a" && record.stage !== "explain"), false);
    assert.ok(fake.records.some((record) => record.stage === "explain" && record.packageId === "pkg-b"));
    assert.ok(fake.records.some((record) => record.stage === "grill" && record.packageId === "pkg-b"));
    assert.equal(blocked[0]?.packageId, "pkg-a");
    const blockedDiagnostic = blocked[0]?.diagnostic;
    assert.ok(blockedDiagnostic !== undefined);
    assert.equal(blockedDiagnostic.code, "ESCALATION_EXHAUSTED");
    assert.equal(blockedDiagnostic.cause, diagnostic.problem);
    assert.ok(blockedDiagnostic.problem.includes("stage explain remained incomplete"));
    assert.ok(blockedDiagnostic.why.includes("fourth consecutive"));
    assert.ok(blockedDiagnostic.remedy.includes("inspect the explain result"));
    assert.ok(blockedDiagnostic.recheck.includes("completion oracle accepts explain"));
  });

  // @verifies C007
  it("C007 rethrows an unrepairable snapshot error after one audited mechanical attempt", async () => {
    const root = mkdtempSync(join(tmpdir(), "conver-snapshot-unrepairable-"));
    try {
      const packageDirectory = join(root, "crates", "a");
      mkdirSync(packageDirectory, { recursive: true });
      const ticketsPath = join(packageDirectory, "Tickets.json");
      writeFileSync(ticketsPath, "{not json");
      const model: WorkspaceModel = {
        root,
        name: "ws",
        packages: [{
          id: "pkg-a",
          name: "a",
          path: "crates/a",
          directory: packageDirectory,
          ticketsPath,
        }],
      };
      const state = createFakeState();
      const fake = createFakeDeps(state, {
        readSnapshot: () => {
          throw new PipelineSnapshotError(
            "TICKETS_UNREADABLE",
            `${ticketsPath}: invalid JSON`,
            ticketsPath,
          );
        },
      }, model);
      await assert.rejects(
        () => runStagePlan({
          plan: parseStagePlan("graphify"),
          workspace: model,
          options: loopOptions(),
          deps: fake.deps,
        }),
        (error: unknown) =>
          error instanceof PipelineSnapshotError && error.code === "TICKETS_UNREADABLE",
      );
      assert.equal(fake.records.length, 0);
      assert.equal(readFileSync(ticketsPath, "utf8"), "{not json");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

});


// @verifies C005
// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
describe("residue resolution stage routing", () => {
  it("C005 routes an unresolved residue to repair-required with RESIDUE_RESOLUTION_REQUIRED", async () => {
    const fakeState = createFakeState();
    const fake = createFakeDeps(fakeState);
    const blocked: Array<{ code: string; packageId: string | null }> = [];
    const commits: ActionCommitRecord[] = [];
    const reason = await runStagePlan({
      plan: parseStagePlan("crystalize,drill"),
      workspace: workspace(),
      options: loopOptions(),
      deps: {
        ...fake.deps,
        readSnapshot: ({ root, plan, workspace: snapModel }) => {
          const snapshot = snapshotOf(fakeState, plan, snapModel, root);
          return {
            ...snapshot,
            packages: snapshot.packages.map((pkg) => pkg.id === "pkg-a"
              ? {
                  ...pkg,
                  residueLifecycle: {
                    activeIds: ["RSD-aaaaaaaaaaaa"],
                    states: { "RSD-aaaaaaaaaaaa": "ATTEMPTED_UNRESOLVED" },
                    findings: [],
                    fingerprint: "rf-1",
                    needsResolution: true,
                    pendingRetirementIds: [],
                    openTicketKeys: [],
                  },
                }
              : pkg),
          };
        },
      },
      onStageBlocked: (record) => blocked.push(record),
      onActionCommitted: async (record) => { commits.push(record); },
    });
    assert.equal(reason, "repair-required");
    assert.equal(blocked[0]?.code, "RESIDUE_RESOLUTION_REQUIRED");
    assert.equal(blocked[0]?.packageId, "pkg-a");
    const resetCommit = commits.find((record) =>
      record.pipelineState.phase === "evolve" && record.pipelineState.evolveIndex === 0);
    assert.ok(resetCommit !== undefined, "the evolve cursor reset is persisted for repair");
  });
});
