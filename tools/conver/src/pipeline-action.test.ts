// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// [::TICKET::] PX-526 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-526 --for-spec --no-implementation-order`.
// [::TICKET::] PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-519 --for-spec --no-implementation-order`.
// pipeline-action.test.ts — the pure phase reducer that decides every command.
//
// These tests drive the reducer directly. They require one action per step, the
// exact barrier order, a return to implementation only on a digest change, and a
// deterministic answer for the same snapshot and state.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  PipelineActionError,
  advanceAfterImplementation,
  adoptLegacyPipelineState,
  captureStageTargets,
  createInitialPipelineState,
  deriveNextPipelineStep,
  deserializePipelineState,
  recordCrystalizeSeal,
  serializePipelineState,
} from "./pipeline-action.js";
import type { PipelineRunState } from "./pipeline-action.js";
import type { SelectionBlockInfo } from "./runner.js";
import { CRYSTAL_TOKEN_COMPLETE } from "./pipeline-snapshot.js";
import type { PipelinePackageSnapshot, PipelineSnapshot } from "./pipeline-snapshot.js";
import { parseStagePlan } from "./stage-plan.js";
import type { StageName, StagePlan } from "./stage-plan.js";
import type { TicketsJson } from "./tickets.js";

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function plan(...entries: Array<[StageName, number?]>): StagePlan {
  return { selections: entries.map(([name, count = 1]) => ({ name, count })) };
}

// [::TICKET::] PX-455, PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-455|PX-536)' --for-spec --no-implementation-order`.
function createPackage(
  id: string,
  overrides: Partial<PipelinePackageSnapshot> = {},
): PipelinePackageSnapshot {
  const pkg: PipelinePackageSnapshot = {
    id,
    path: id,
    directory: `/ws/${id}`,
    tickets: null,
    ticketSetDigest: `sha256:${id}`,
    endpoint: false,
    seedRequired: true,
    counts: new Map(),
    ...overrides,
  };
  // Older fixtures treat COMPLETE as fresh unless they explicitly test staleness.
  if (pkg.crystalToken === CRYSTAL_TOKEN_COMPLETE && pkg.crystalFresh === undefined) {
    return { ...pkg, crystalFresh: true };
  }
  return pkg;
}

// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
function ticketSetWithStatus(status: string): TicketsJson {
  return { phases: [{ id: 0, tickets: [{ id: 1, status }] }] } as TicketsJson;
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function createSnapshot(
  packages: PipelinePackageSnapshot[],
  selected: StagePlan,
  rootCounts: ReadonlyMap<StageName, number | null> = new Map(),
): PipelineSnapshot {
  return { root: "/ws", packages, rootCounts, plan: selected };
}

// [::TICKET::] PX-455, PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-455|PX-469) --for-spec --no-implementation-order`.
// [::TICKET::] PX-478, PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-478|PX-515)' --for-spec --no-implementation-order`.
function state(overrides: Partial<PipelineRunState> = {}): PipelineRunState {
  return {
    phase: "upstream",
    shipIndex: 0,
    shipRound: 1,
    evolveIndex: 0,
    baseline: new Map(),
    remainingBudget: 100,
    implementationRan: false,
    implementationSettled: false,
    shipSeals: new Map(),
    relativeProgress: new Map(),
    ...overrides,
  };
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function reviewedTickets(): TicketsJson {
  return { phases: [{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }] } as TicketsJson;
}

describe("upstream phase", () => {
  // @verifies C003
  it("C003 refuses package-scoped upstream stages when the workspace snapshot has no packages", () => {
    const snapshot = createSnapshot(
      [],
      plan(["explain", 1], ["grill", 1], ["smooth", 1]),
      new Map<StageName, number | null>([["workspacify", 1], ["educe", 1], ["smooth", 0]]),
    );
    assert.throws(
      () => deriveNextPipelineStep(snapshot, state()),
      (error: unknown) =>
        error instanceof PipelineActionError && error.code === "EMPTY_WORKSPACE_FOR_PACKAGE_STAGE",
    );
  });
  it("C003 keeps the workspacify-first fresh workspace valid when workspacify is still owed", () => {
    const selected = plan(["workspacify", 1], ["explain", 1], ["smooth", 1]);
    const snapshot = createSnapshot(
      [],
      selected,
      new Map<StageName, number | null>([["workspacify", 0], ["educe", 0], ["smooth", 0]]),
    );
    const step = deriveNextPipelineStep(snapshot, state());
    assert.equal(step.action.kind, "stage");
    if (step.action.kind !== "stage") return;
    assert.equal(step.action.stage, "workspacify");
    assert.equal(step.action.packageId, null);
  });
  it("returns the first unsatisfied package stage in canonical order", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { counts: new Map([["explain", 0], ["grill", 0]]) }),
        createPackage("pkg-b", { counts: new Map([["explain", 1], ["grill", 0]]) }),
      ],
      plan(["explain", 1], ["grill", 1]),
    );

    const step = deriveNextPipelineStep(snapshot, state());
    assert.equal(step.action.kind, "stage");
    if (step.action.kind !== "stage") return;
    assert.equal(step.action.stage, "explain");
    assert.equal(step.action.packageId, "pkg-a");
    assert.equal(step.action.layer, "upstream");
    assert.equal(step.action.round, 1);
  });

  it("skips a satisfied package and returns the next one", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { counts: new Map([["explain", 1]]) }),
        createPackage("pkg-b", { counts: new Map([["explain", 0]]) }),
      ],
      plan(["explain", 1]),
    );

    const step = deriveNextPipelineStep(snapshot, state());
    assert.equal(step.action.kind, "stage");
    if (step.action.kind !== "stage") return;
    assert.equal(step.action.packageId, "pkg-b");
  });

  it("uses the root count for a workspace-scoped stage", () => {
    const snapshot = createSnapshot(
      [createPackage("pkg-a")],
      plan(["educe", 2]),
      new Map<StageName, number | null>([["educe", 1]]),
    );

    const step = deriveNextPipelineStep(snapshot, state());
    assert.equal(step.action.kind, "stage");
    if (step.action.kind !== "stage") return;
    assert.equal(step.action.stage, "educe");
    assert.equal(step.action.packageId, null);
    assert.equal(step.action.round, 2);
  });

  it("reports the upstream pairs the recorded counts already satisfied", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { counts: new Map([["explain", 1]]) }),
        createPackage("pkg-b", { counts: new Map([["explain", 1]]) }),
      ],
      plan(["explain", 1], ["make"]),
    );

    const step = deriveNextPipelineStep(snapshot, state());
    assert.deepEqual(step.skipped, [
      { stage: "explain", packageId: "pkg-a", round: 1 },
      { stage: "explain", packageId: "pkg-b", round: 1 },
    ]);
    assert.deepEqual(step.action, { kind: "implement" });
  });

  it("advances to implementation when every upstream stage is satisfied", () => {
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { counts: new Map([["explain", 1]]) })],
      plan(["explain", 1], ["make"]),
    );

    const step = deriveNextPipelineStep(snapshot, state());
    assert.deepEqual(step.action, { kind: "implement" });
    assert.equal(step.nextState.phase, "implement");
    assert.equal(step.nextState.implementationRan, false);
  });

  it("skips explain and grill for a package that owes no seed", () => {
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { seedRequired: false, counts: new Map([["explain", 0]]) })],
      plan(["explain", 1], ["make"]),
    );

    const step = deriveNextPipelineStep(snapshot, state());
    assert.deepEqual(step.action, { kind: "implement" });
  });
});

describe("implementation phase", () => {
  it("returns implement while a package is not endpoint", () => {
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { endpoint: false })],
      plan(["make"]),
    );

    const step = deriveNextPipelineStep(snapshot, state({ phase: "implement" }));
    assert.deepEqual(step.action, { kind: "implement" });
    assert.equal(step.nextState.phase, "implement");
  });

  it("calls the implementation loop once even when every package is already endpoint", () => {
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets() })],
      plan(["make"]),
    );

    const step = deriveNextPipelineStep(
      snapshot,
      state({ phase: "implement", implementationRan: false }),
    );
    assert.deepEqual(step.action, { kind: "implement" });
  });

  it("enters ship after the implementation loop ran and every package is endpoint", () => {
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets() })],
      plan(["make"], ["crystalize"], ["drill"]),
    );

    const step = deriveNextPipelineStep(
      snapshot,
      state({ phase: "implement", implementationRan: true }),
    );
    assert.equal(step.action.kind, "stage");
    if (step.action.kind !== "stage") return;
    assert.equal(step.action.stage, "crystalize");
    assert.equal(step.action.layer, "ship");
    assert.equal(step.nextState.phase, "ship");
    assert.equal(step.nextState.baseline.get("pkg-a"), "sha256:pkg-a");
  });

  it("stops with the recorded reason", () => {
    const snapshot = createSnapshot(
      [createPackage("pkg-a")],
      plan(["make"]),
    );

    const step = deriveNextPipelineStep(
      snapshot,
      state({ phase: "implement", stopReason: "budget-exhausted" }),
    );
    assert.deepEqual(step.action, { kind: "complete", reason: "budget-exhausted" });
  });

  it("advances the budget and records a stop when no progress is made", () => {
    const advanced = advanceAfterImplementation(state({ phase: "implement", remainingBudget: 3 }), {
      processed: 1,
      allSelectedComplete: false,
    });
    assert.equal(advanced.remainingBudget, 2);
    assert.equal(advanced.stopReason, undefined);

    const stopped = advanceAfterImplementation(state({ phase: "implement", remainingBudget: 3 }), {
      processed: 0,
      allSelectedComplete: false,
    });
    assert.equal(stopped.stopReason, "implementation-stopped");

    const exhausted = advanceAfterImplementation(state({ phase: "implement", remainingBudget: 1 }), {
      processed: 1,
      allSelectedComplete: false,
    });
    assert.equal(exhausted.stopReason, "budget-exhausted");
  });
});

// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
describe("ship barrier", () => {
  it("routes an unsettled package back to implement instead of refusing (PX-512)", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets() }),
        createPackage("pkg-b", { endpoint: false, endpointCondition: "DIGEST_MISMATCH" }),
      ],
      plan(["make"], ["crystalize"]),
    );

    const step = deriveNextPipelineStep(snapshot, state({ phase: "ship" }));
    assert.equal(step.action.kind, "implement");
    assert.equal(step.nextState.phase, "implement");
    assert.equal(step.endpointIssues?.[0]?.packageId, "pkg-b");
    assert.equal(step.endpointIssues?.[0]?.condition, "DIGEST_MISMATCH");
  });

  it("runs the requested number of shipping passes", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets() }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets() }),
      ],
      plan(["crystalize", 2], ["drill"]),
    );
    let current = state({
      phase: "ship",
      baseline: new Map([["pkg-a", "sha256:pkg-a"], ["pkg-b", "sha256:pkg-b"]]),
    });
    const passes: Array<[string, number]> = [];
    for (;;) {
      const step = deriveNextPipelineStep(snapshot, current);
      if (step.action.kind !== "stage" || step.action.stage !== "crystalize") break;
      passes.push([step.action.packageId ?? "", step.action.round]);
      current = step.nextState;
    }
    assert.deepEqual(passes, [["pkg-a", 1], ["pkg-b", 1], ["pkg-a", 2], ["pkg-b", 2]]);
    const next = deriveNextPipelineStep(snapshot, current);
    assert.equal(next.action.kind, "stage");
    if (next.action.kind !== "stage") return;
    assert.equal(next.action.stage, "drill");
  });

  it("returns crystalize for each package in proved order", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets() }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets() }),
      ],
      plan(["make"], ["crystalize"], ["drill"]),
    );

    const first = deriveNextPipelineStep(
      snapshot,
      state({ phase: "ship", baseline: new Map([["pkg-a", "sha256:pkg-a"], ["pkg-b", "sha256:pkg-b"]]) }),
    );
    assert.equal(first.action.kind, "stage");
    if (first.action.kind !== "stage") return;
    assert.equal(first.action.stage, "crystalize");
    assert.equal(first.action.packageId, "pkg-a");
    assert.equal(first.nextState.shipIndex, 1);

    const second = deriveNextPipelineStep(snapshot, first.nextState);
    assert.equal(second.action.kind, "stage");
    if (second.action.kind !== "stage") return;
    assert.equal(second.action.packageId, "pkg-b");
    assert.equal(second.nextState.phase, "ship");
    assert.equal(second.nextState.shipIndex, 2);

    const third = deriveNextPipelineStep(snapshot, second.nextState);
    assert.equal(third.action.kind, "stage");
    if (third.action.kind !== "stage") return;
    assert.equal(third.action.stage, "drill");
    assert.equal(third.action.packageId, "pkg-a");
  });

// [::TICKET::] PX-483 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-483 --for-spec --no-implementation-order`.
  // @verifies C002
  it("skips a COMPLETE package and returns the next one", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets() }),
      ],
      plan(["make"], ["crystalize"], ["drill"]),
    );

    const first = deriveNextPipelineStep(
      snapshot,
      state({ phase: "ship", baseline: new Map([["pkg-a", "sha256:pkg-a"], ["pkg-b", "sha256:pkg-b"]]) }),
    );
    assert.equal(first.action.kind, "stage");
    if (first.action.kind !== "stage") return;
    assert.equal(first.action.stage, "crystalize");
    assert.equal(first.action.packageId, "pkg-b");
    assert.deepEqual(first.skipped, [{ stage: "crystalize", packageId: "pkg-a", round: 1 }]);
    assert.equal(first.nextState.shipIndex, 2);
  });

  // @verifies C002
  it("skips every leading COMPLETE package in implementation order", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE }),
        createPackage("pkg-c", { endpoint: true, tickets: reviewedTickets() }),
      ],
      plan(["crystalize"], ["drill"]),
    );

    const step = deriveNextPipelineStep(
      snapshot,
      state({
        phase: "ship",
        baseline: new Map([
          ["pkg-a", "sha256:pkg-a"],
          ["pkg-b", "sha256:pkg-b"],
          ["pkg-c", "sha256:pkg-c"],
        ]),
      }),
    );
    assert.equal(step.action.kind, "stage");
    if (step.action.kind !== "stage") return;
    assert.equal(step.action.packageId, "pkg-c");
    assert.deepEqual(step.skipped, [
      { stage: "crystalize", packageId: "pkg-a", round: 1 },
      { stage: "crystalize", packageId: "pkg-b", round: 1 },
    ]);
    assert.equal(step.nextState.shipIndex, 3);
  });

  // @verifies C002
  it("carries a trailing COMPLETE skip into the evolve phase", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets() }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const baseline = new Map([["pkg-a", "sha256:pkg-a"], ["pkg-b", "sha256:pkg-b"]]);

    const first = deriveNextPipelineStep(snapshot, state({ phase: "ship", baseline }));
    assert.equal(first.action.kind, "stage");
    if (first.action.kind !== "stage") return;
    assert.equal(first.action.packageId, "pkg-a");
    assert.equal(first.nextState.shipIndex, 1);

    const second = deriveNextPipelineStep(snapshot, first.nextState);
    assert.equal(second.action.kind, "stage");
    if (second.action.kind !== "stage") return;
    assert.equal(second.action.stage, "drill");
    assert.equal(second.action.packageId, "pkg-a");
    assert.deepEqual(second.skipped, [{ stage: "crystalize", packageId: "pkg-b", round: 1 }]);
  });

  // @verifies C002
  it("still routes a COMPLETE package that is not endpoint to implement (PX-512)", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: false, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets() }),
      ],
      plan(["make"], ["crystalize"]),
    );

    const step = deriveNextPipelineStep(snapshot, state({ phase: "ship" }));
    assert.equal(step.action.kind, "implement");
    assert.equal(step.endpointIssues?.[0]?.packageId, "pkg-a");
  });

  it("completes repair-required when implementation settled and the package is still not READY (PX-512)", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: false, endpointCondition: "STALE_REVIEW" }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets() }),
      ],
      plan(["make"], ["crystalize"]),
    );

    const step = deriveNextPipelineStep(
      snapshot,
      state({ phase: "implement", implementationRan: true, implementationSettled: true }),
    );
    assert.equal(step.action.kind, "complete");
    assert.equal(step.action.kind === "complete" ? step.action.reason : null, "repair-required");
    assert.equal(step.endpointIssues?.[0]?.condition, "STALE_REVIEW");
  });

  it("maps REVIEWED_SINCE_RESOLVE to the resolve route (PX-512)", async () => {
    const { routeUnsettledPackage } = await import("./pipeline-action.js");
    assert.equal(routeUnsettledPackage("REVIEWED_SINCE_RESOLVE"), "resolve");
    assert.equal(routeUnsettledPackage("DIGEST_MISMATCH"), "implement");
    assert.equal(routeUnsettledPackage("READY"), "implement");
  });

  // @verifies C004
  it("completes with no stage action when every package is COMPLETE", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE }),
      ],
      plan(["crystalize", 2], ["drill"]),
    );

    const step = deriveNextPipelineStep(
      snapshot,
      state({ phase: "ship", baseline: new Map([["pkg-a", "sha256:pkg-a"], ["pkg-b", "sha256:pkg-b"]]) }),
    );
    assert.deepEqual(step.action, { kind: "complete", reason: "workspace-complete" });
    assert.equal(step.skipped.filter((skip) => skip.stage === "crystalize").length, 4);
    assert.equal(step.skipped.filter((skip) => skip.stage === "drill").length, 2);
  });

  // @verifies C004
  it("completes with no stage action for an all-COMPLETE crystalize-only plan", () => {
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE })],
      plan(["crystalize"]),
    );

    const step = deriveNextPipelineStep(
      snapshot,
      state({ phase: "ship", baseline: new Map([["pkg-a", "sha256:pkg-a"]]) }),
    );
    assert.deepEqual(step.action, { kind: "complete", reason: "workspace-complete" });
    assert.deepEqual(step.skipped, [{ stage: "crystalize", packageId: "pkg-a", round: 1 }]);
  });

  // @verifies C002
  it("re-reads completion from the current snapshot on every step", () => {
    const complete = createSnapshot(
      [createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE })],
      plan(["crystalize"]),
    );
    const incomplete = createSnapshot(
      [createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: "C1" })],
      plan(["crystalize"]),
    );

    const first = deriveNextPipelineStep(complete, state({ phase: "ship" }));
    assert.deepEqual(first.action, { kind: "complete", reason: "workspace-complete" });

    const second = deriveNextPipelineStep(incomplete, state({ phase: "ship" }));
    assert.equal(second.action.kind, "stage");
    if (second.action.kind !== "stage") return;
    assert.equal(second.action.packageId, "pkg-a");
  });
});

describe("evolve phase", () => {
  it("returns drill for each package in proved order", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets() }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets() }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const baseline = new Map([["pkg-a", "sha256:pkg-a"], ["pkg-b", "sha256:pkg-b"]]);

    const step = deriveNextPipelineStep(snapshot, state({ phase: "evolve", baseline }));
    assert.equal(step.action.kind, "stage");
    if (step.action.kind !== "stage") return;
    assert.equal(step.action.stage, "drill");
    assert.equal(step.action.packageId, "pkg-a");
    assert.equal(step.action.layer, "evolve");
  });

  it("returns to implementation when a digest changed", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { ticketSetDigest: "sha256:changed" }),
        createPackage("pkg-b", { ticketSetDigest: "sha256:same" }),
      ],
      plan(["make"], ["crystalize"], ["drill"]),
    );
    const baseline = new Map([["pkg-a", "sha256:before"], ["pkg-b", "sha256:before"]]);

    const step = deriveNextPipelineStep(
      snapshot,
      state({ phase: "evolve", evolveIndex: 2, baseline }),
    );
    assert.deepEqual(step.action, { kind: "implement" });
    assert.equal(step.nextState.phase, "implement");
    assert.equal(step.nextState.implementationRan, false);
    assert.equal(step.nextState.shipIndex, 0);
    assert.equal(step.nextState.evolveIndex, 0);
  });

  it("completes when every digest is unchanged and every package is COMPLETE", () => {
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { endpoint: true, ticketSetDigest: "sha256:same", crystalToken: CRYSTAL_TOKEN_COMPLETE })],
      plan(["crystalize"], ["drill"]),
    );
    const baseline = new Map([["pkg-a", "sha256:same"]]);

    const step = deriveNextPipelineStep(
      snapshot,
      state({ phase: "evolve", evolveIndex: 1, baseline }),
    );
    assert.deepEqual(step.action, { kind: "complete", reason: "workspace-complete" });
  });

  it("returns to implementation when a package has no baseline digest", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { ticketSetDigest: "sha256:same" }),
        createPackage("pkg-new", { ticketSetDigest: "sha256:new" }),
      ],
      plan(["make"], ["crystalize"], ["drill"]),
    );
    const baseline = new Map([["pkg-a", "sha256:same"]]);

    const step = deriveNextPipelineStep(
      snapshot,
      state({ phase: "evolve", evolveIndex: 2, baseline }),
    );
    assert.equal(step.action.kind, "implement");
  });

// [::TICKET::] PX-483 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-483 --for-spec --no-implementation-order`.
  // @verifies C003
  it("skips a COMPLETE package and drills the next one", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets() }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const baseline = new Map([["pkg-a", "sha256:pkg-a"], ["pkg-b", "sha256:pkg-b"]]);

    const step = deriveNextPipelineStep(snapshot, state({ phase: "evolve", baseline }));
    assert.equal(step.action.kind, "stage");
    if (step.action.kind !== "stage") return;
    assert.equal(step.action.stage, "drill");
    assert.equal(step.action.packageId, "pkg-b");
    assert.deepEqual(step.skipped, [{ stage: "drill", packageId: "pkg-a", round: 1 }]);
    assert.equal(step.nextState.evolveIndex, 2);
  });

  // @verifies C003
  it("skips every COMPLETE package and completes when no digest changed", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const baseline = new Map([["pkg-a", "sha256:pkg-a"], ["pkg-b", "sha256:pkg-b"]]);

    const step = deriveNextPipelineStep(snapshot, state({ phase: "evolve", baseline }));
    assert.deepEqual(step.action, { kind: "complete", reason: "workspace-complete" });
    assert.deepEqual(step.skipped, [
      { stage: "drill", packageId: "pkg-a", round: 1 },
      { stage: "drill", packageId: "pkg-b", round: 1 },
    ]);
  });
});

describe("PX-515 persisted pipeline cursor and seals", () => {
  it("C001: serializes and restores the pipeline cursor and resumes at the next package", () => {
    const initial = {
      ...createInitialPipelineState(plan(["crystalize"], ["drill"]), 7),
      phase: "ship" as const,
      shipIndex: 1,
      baseline: new Map([["pkg-a", "sha256:a"]]),
      shipSeals: new Map([["pkg-a", { ticketSetDigest: "sha256:a", shipRound: 1 }]]),
    };
    const restored = deserializePipelineState(serializePipelineState(initial));
    assert.equal(restored.phase, "ship");
    assert.equal(restored.shipIndex, 1);
    assert.equal(restored.baseline.get("pkg-a"), "sha256:a");
    assert.deepEqual(restored.shipSeals.get("pkg-a"), { ticketSetDigest: "sha256:a", shipRound: 1 });

    const resumed = createInitialPipelineState(plan(["crystalize"], ["drill"]), 7, new Map(), serializePipelineState(initial));
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: "C1" }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), crystalToken: "C1" }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const step = deriveNextPipelineStep(snapshot, resumed);
    assert.equal(step.action.kind, "stage");
    if (step.action.kind !== "stage") return;
    assert.equal(step.action.stage, "crystalize");
    assert.equal(step.action.packageId, "pkg-b");
  });

  it("C001: a persisted evolve cursor reaches drill instead of crystalize", () => {
    const persisted = serializePipelineState({
      ...state(),
      phase: "evolve",
      evolveIndex: 0,
      baseline: new Map([["pkg-a", "sha256:pkg-a"]]),
    });
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: "C1" })],
      plan(["crystalize"], ["drill"]),
    );
    const step = deriveNextPipelineStep(snapshot, deserializePipelineState(persisted));
    assert.equal(step.action.kind, "stage");
    if (step.action.kind !== "stage") return;
    assert.equal(step.action.stage, "drill");
  });

  it("C002: a matching seal skips crystalize while a changed digest or round reruns it", () => {
    const sealedState = state({
      phase: "ship",
      shipSeals: new Map([["pkg-a", { ticketSetDigest: "sha256:a", shipRound: 1 }]]),
    });
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), ticketSetDigest: "sha256:a", crystalToken: "C1" }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), ticketSetDigest: "sha256:b", crystalToken: "C1" }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const skipped = deriveNextPipelineStep(snapshot, sealedState);
    assert.equal(skipped.action.kind, "stage");
    if (skipped.action.kind !== "stage") return;
    assert.equal(skipped.action.packageId, "pkg-b");
    assert.deepEqual(skipped.skipped, [{ stage: "crystalize", packageId: "pkg-a", round: 1 }]);

    const changedSnapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), ticketSetDigest: "sha256:changed", crystalToken: "C1" }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), ticketSetDigest: "sha256:b", crystalToken: "C1" }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const rerun = deriveNextPipelineStep(changedSnapshot, sealedState);
    assert.equal(rerun.action.kind, "stage");
    if (rerun.action.kind !== "stage") return;
    assert.equal(rerun.action.packageId, "pkg-a");

    const nextRound = deriveNextPipelineStep(snapshot, { ...sealedState, shipRound: 2 });
    assert.equal(nextRound.action.kind, "stage");
    if (nextRound.action.kind !== "stage") return;
    assert.equal(nextRound.action.packageId, "pkg-a");
  });

  it("C002: recordCrystalizeSeal records the digest and round for the package", () => {
    const sealed = recordCrystalizeSeal(state(), "pkg-a", "sha256:a", 1);
    assert.deepEqual(sealed.shipSeals.get("pkg-a"), { ticketSetDigest: "sha256:a", shipRound: 1 });
  });

  it("C003: residue-remaining when digest is unchanged and a package token is not COMPLETE", () => {
    for (const token of ["C1", "C?", "--"]) {
      const snapshot = createSnapshot(
        [createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), ticketSetDigest: "sha256:same", crystalToken: token })],
        plan(["crystalize"], ["drill"]),
      );
      const step = deriveNextPipelineStep(snapshot, state({ phase: "evolve", evolveIndex: 1, baseline: new Map([["pkg-a", "sha256:same"]]) }));
      assert.equal(step.action.kind, "complete");
      if (step.action.kind !== "complete") return;
      assert.equal(step.action.reason, "residue-remaining");
    }
  });

  // @verifies C002
// [::TICKET::] PX-516 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-516 --for-spec --no-implementation-order`.
  it("C003: residue-remaining resets the evolve cursor and a restored state reaches drill", () => {
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), ticketSetDigest: "sha256:same", crystalToken: "C1" })],
      plan(["crystalize"], ["drill"]),
    );
    const step = deriveNextPipelineStep(snapshot, state({
      phase: "evolve",
      evolveIndex: 1,
      baseline: new Map([["pkg-a", "sha256:same"]]),
    }));
    assert.equal(step.action.kind, "complete");
    if (step.action.kind !== "complete") return;
    assert.equal(step.action.reason, "residue-remaining");
    assert.equal(step.nextState.phase, "evolve");
    assert.equal(step.nextState.evolveIndex, 0);
    assert.equal(step.nextState.baseline.get("pkg-a"), "sha256:same");

    const restored = deserializePipelineState(serializePipelineState(step.nextState));
    assert.equal(restored.evolveIndex, 0);
    const next = deriveNextPipelineStep(snapshot, restored);
    assert.equal(next.action.kind, "stage");
    if (next.action.kind !== "stage") return;
    assert.equal(next.action.stage, "drill");
    assert.equal(next.action.packageId, "pkg-a");
  });

  // @verifies C002
  it("C003: workspace-complete keeps phase complete and a changed digest routes to implement", () => {
    const completeSnapshot = createSnapshot(
      [createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), ticketSetDigest: "sha256:same", crystalToken: CRYSTAL_TOKEN_COMPLETE })],
      plan(["crystalize"], ["drill"]),
    );
    const done = deriveNextPipelineStep(completeSnapshot, state({
      phase: "evolve",
      evolveIndex: 1,
      baseline: new Map([["pkg-a", "sha256:same"]]),
    }));
    assert.equal(done.action.kind, "complete");
    if (done.action.kind !== "complete") return;
    assert.equal(done.action.reason, "workspace-complete");
    assert.equal(done.nextState.phase, "complete");

    const changed = createSnapshot(
      [createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), ticketSetDigest: "sha256:changed", crystalToken: "C1" })],
      plan(["make"], ["crystalize"], ["drill"]),
    );
    const implementation = deriveNextPipelineStep(changed, state({
      phase: "evolve",
      evolveIndex: 1,
      baseline: new Map([["pkg-a", "sha256:same"]]),
    }));
    assert.equal(implementation.action.kind, "implement");
    assert.equal(implementation.nextState.phase, "implement");
  });

  it("C006: legacy adoption stays in ship when a COMPLETE token is stale", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: "C1", crystalFresh: true, ticketSetDigest: "sha256:a" }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE, crystalFresh: false, ticketSetDigest: "sha256:b" }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const adopted = adoptLegacyPipelineState({ snapshot, budget: 10 });
    assert.equal(adopted.phase, "ship");
    assert.equal(adopted.shipSeals.size, 1);
    assert.deepEqual(adopted.shipSeals.get("pkg-a"), { ticketSetDigest: "sha256:a", shipRound: 1 });
  });

  it("C006: legacy adoption stays in ship when any package artifact is unproven", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: "C1", crystalFresh: true, ticketSetDigest: "sha256:a" }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), crystalToken: "C?", crystalFresh: false, ticketSetDigest: "sha256:b" }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const adopted = adoptLegacyPipelineState({ snapshot, budget: 10 });
    assert.equal(adopted.phase, "ship");
    assert.equal(adopted.shipSeals.size, 1);
  });
});

describe("PX-536 two-axis work derivation", () => {
  // @verifies C001
  it("C001 routes pending non-terminal tickets to implement from ship, evolve and complete", () => {
    const pendingSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: false,
          tickets: ticketSetWithStatus("todo"),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
        }),
      ],
      plan(["make"], ["crystalize"], ["drill"]),
    );
    for (const phase of ["ship", "evolve", "complete"] as const) {
      const step = deriveNextPipelineStep(pendingSnapshot, state({ phase }));
      assert.deepEqual(step.action, { kind: "implement" });
      assert.equal(step.nextState.phase, "implement");
      assert.equal(step.nextState.implementationRan, false);
    }
    for (const status of ["todo", "made", "planned", "done", "remanded"]) {
      const snapshot = createSnapshot(
        [createPackage("pkg-a", { endpoint: false, tickets: ticketSetWithStatus(status) })],
        plan(["make"]),
      );
      const step = deriveNextPipelineStep(snapshot, state({ phase: "complete" }));
      assert.deepEqual(step.action, { kind: "implement" });
    }
  });

  // @verifies C001
  it("C001 never completes while any selected package has a non-terminal ticket", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
        }),
        createPackage("pkg-b", {
          endpoint: false,
          endpointCondition: "TERMINAL_MISSING",
          tickets: ticketSetWithStatus("todo"),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
        }),
      ],
      plan(["make"], ["crystalize"], ["drill"]),
    );
    const step = deriveNextPipelineStep(snapshot, state({ phase: "evolve" }));
    assert.deepEqual(step.action, { kind: "implement" });
  });

  // @verifies C002
  it("C002 crystalizes a stale COMPLETE token and skips only a fresh COMPLETE package", () => {
    const staleSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: false,
        }),
      ],
      plan(["crystalize"]),
    );
    const staleStep = deriveNextPipelineStep(
      staleSnapshot,
      state({ phase: "ship", baseline: new Map([["pkg-a", "sha256:pkg-a"]]) }),
    );
    assert.equal(staleStep.action.kind, "stage");
    if (staleStep.action.kind === "stage") {
      assert.equal(staleStep.action.stage, "crystalize");
      assert.equal(staleStep.action.packageId, "pkg-a");
    }
    assert.deepEqual(staleStep.skipped, []);

    const freshSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
        }),
      ],
      plan(["crystalize"]),
    );
    const freshStep = deriveNextPipelineStep(
      freshSnapshot,
      state({ phase: "ship", baseline: new Map([["pkg-a", "sha256:pkg-a"]]) }),
    );
    assert.deepEqual(freshStep.action, { kind: "complete", reason: "workspace-complete" });
    assert.deepEqual(freshStep.skipped, [{ stage: "crystalize", packageId: "pkg-a", round: 1 }]);
  });

  // @verifies C003
  it("C003 adopts evolve only when every package is endpoint READY and fresh COMPLETE", () => {
    const mixedSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: false,
          ticketSetDigest: "sha256:a",
        }),
        createPackage("pkg-b", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: "C1",
          crystalFresh: true,
          ticketSetDigest: "sha256:b",
        }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const mixedAdopted = adoptLegacyPipelineState({ snapshot: mixedSnapshot, budget: 10 });
    assert.equal(mixedAdopted.phase, "ship");
    assert.equal(mixedAdopted.shipSeals.has("pkg-b"), true);
    assert.equal(mixedAdopted.shipSeals.has("pkg-a"), false);

    const allFreshSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
        }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    assert.equal(adoptLegacyPipelineState({ snapshot: allFreshSnapshot, budget: 10 }).phase, "evolve");

    const pendingSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: false,
          tickets: ticketSetWithStatus("todo"),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
        }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const pendingAdopted = adoptLegacyPipelineState({ snapshot: pendingSnapshot, budget: 10 });
    assert.notEqual(pendingAdopted.phase, "evolve");
    assert.equal(pendingAdopted.baseline.size, 0);
    assert.deepEqual(deriveNextPipelineStep(pendingSnapshot, pendingAdopted).action, { kind: "implement" });
  });

  // @verifies C004
  it("C004 completes only when both axes hold and stops with residue-remaining otherwise", () => {
    const completeSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:same",
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
        }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const completeStep = deriveNextPipelineStep(
      completeSnapshot,
      state({ phase: "evolve", evolveIndex: 1, baseline: new Map([["pkg-a", "sha256:same"]]) }),
    );
    assert.deepEqual(completeStep.action, { kind: "complete", reason: "workspace-complete" });

    const residueSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:same",
          crystalToken: "C1",
          crystalFresh: true,
        }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const residueStep = deriveNextPipelineStep(
      residueSnapshot,
      state({ phase: "evolve", evolveIndex: 1, baseline: new Map([["pkg-a", "sha256:same"]]) }),
    );
    assert.equal(residueStep.action.kind, "complete");
    if (residueStep.action.kind === "complete") {
      assert.equal(residueStep.action.reason, "residue-remaining");
    }

    const staleCompleteSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:same",
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: false,
        }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const staleCompleteStep = deriveNextPipelineStep(
      staleCompleteSnapshot,
      state({ phase: "evolve", evolveIndex: 1, baseline: new Map([["pkg-a", "sha256:same"]]) }),
    );
    assert.equal(staleCompleteStep.action.kind, "stage");
    if (staleCompleteStep.action.kind === "stage") {
      assert.equal(staleCompleteStep.action.stage, "crystalize");
    }
  });

  // @verifies C005
  it("C005 drills only active residue and returns to implement after a digest change", () => {
    const drillSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:same",
          crystalToken: "C1",
          crystalFresh: true,
        }),
        createPackage("pkg-b", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:same",
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
        }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const drillStep = deriveNextPipelineStep(
      drillSnapshot,
      state({ phase: "evolve", baseline: new Map([["pkg-a", "sha256:same"], ["pkg-b", "sha256:same"]]) }),
    );
    assert.equal(drillStep.action.kind, "stage");
    if (drillStep.action.kind === "stage") {
      assert.equal(drillStep.action.stage, "drill");
      assert.equal(drillStep.action.packageId, "pkg-a");
    }

    const changedSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:changed",
          crystalToken: "C1",
          crystalFresh: true,
        }),
      ],
      plan(["make"], ["crystalize"], ["drill"]),
    );
    const backToImplement = deriveNextPipelineStep(
      changedSnapshot,
      state({ phase: "evolve", evolveIndex: 1, baseline: new Map([["pkg-a", "sha256:same"]]) }),
    );
    assert.deepEqual(backToImplement.action, { kind: "implement" });
  });

  // @verifies C006
  it("C006 revalidates persisted complete and residue states from the snapshot", () => {
    const persistedComplete = deserializePipelineState(serializePipelineState(state({ phase: "complete" })));
    const pendingSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: false,
          tickets: ticketSetWithStatus("todo"),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
        }),
      ],
      plan(["make"], ["crystalize"], ["drill"]),
    );
    assert.deepEqual(deriveNextPipelineStep(pendingSnapshot, persistedComplete).action, { kind: "implement" });

    const residueSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:same",
          crystalToken: "C1",
          crystalFresh: true,
        }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const resumedResidue = deriveNextPipelineStep(residueSnapshot, persistedComplete);
    assert.equal(resumedResidue.action.kind, "complete");
    if (resumedResidue.action.kind === "complete") {
      assert.notEqual(resumedResidue.action.reason, "workspace-complete");
    }

    const staleSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:same",
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: false,
        }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const resumedStale = deriveNextPipelineStep(staleSnapshot, persistedComplete);
    assert.equal(resumedStale.action.kind, "stage");
    if (resumedStale.action.kind === "stage") {
      assert.equal(resumedStale.action.stage, "crystalize");
    }
  });

  // @verifies C009
  it("C009 matches ship seals by ticketSetDigest and shipRound together", () => {
    const sealedState = state({
      phase: "ship",
      shipSeals: new Map([["pkg-a", { ticketSetDigest: "sha256:a", shipRound: 1 }]]),
    });
    const sealedSnapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), ticketSetDigest: "sha256:a", crystalToken: "C1" }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), ticketSetDigest: "sha256:b", crystalToken: "C1" }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const skipped = deriveNextPipelineStep(sealedSnapshot, sealedState);
    assert.equal(skipped.action.kind, "stage");
    if (skipped.action.kind === "stage") assert.equal(skipped.action.packageId, "pkg-b");
    assert.deepEqual(skipped.skipped, [{ stage: "crystalize", packageId: "pkg-a", round: 1 }]);

    const changedSnapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), ticketSetDigest: "sha256:changed", crystalToken: "C1" }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), ticketSetDigest: "sha256:b", crystalToken: "C1" }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const rerun = deriveNextPipelineStep(changedSnapshot, sealedState);
    assert.equal(rerun.action.kind, "stage");
    if (rerun.action.kind === "stage") assert.equal(rerun.action.packageId, "pkg-a");

    const nextRound = deriveNextPipelineStep(sealedSnapshot, { ...sealedState, shipRound: 2 });
    assert.equal(nextRound.action.kind, "stage");
    if (nextRound.action.kind === "stage") assert.equal(nextRound.action.packageId, "pkg-a");
  });

  // @verifies C001
  // @verifies C003
  it("replays the observed amend-rfc-up state without skipping pending tickets", () => {
    const observedSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: false,
          endpointCondition: "TERMINAL_MISSING",
          tickets: ticketSetWithStatus("todo"),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
          ticketSetDigest: "sha256:a",
        }),
        createPackage("pkg-b", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
          ticketSetDigest: "sha256:b",
        }),
      ],
      plan(["make"], ["crystalize"], ["drill"]),
    );
    const adopted = adoptLegacyPipelineState({ snapshot: observedSnapshot, budget: 10 });
    assert.equal(adopted.phase, "ship");
    const next = deriveNextPipelineStep(observedSnapshot, adopted);
    assert.deepEqual(next.action, { kind: "implement" });
    assert.notEqual(next.action.kind, "complete");
  });

  // @verifies C005
  it("clears relative drill progress when pending work routes back to implement", () => {
    const selected = parseStagePlan(
      "make,plan,start,review,resolve,consolidate+1,find+1,crystalize+1,drill+1",
    );
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: false,
          tickets: ticketSetWithStatus("todo"),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
        }),
      ],
      selected,
    );
    const step = deriveNextPipelineStep(
      snapshot,
      state({
        phase: "evolve",
        relativeProgress: new Map([
          ["drill", { targets: ["pkg-a"], attempt: 2, targetIndex: 0 }],
        ]),
      }),
    );
    assert.deepEqual(step.action, { kind: "implement" });
    assert.equal(step.nextState.relativeProgress.has("drill"), false);
  });

  // @verifies C002
  it("does not emit crystalize for a drill-only plan when a COMPLETE artifact is stale", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: false,
        }),
      ],
      parseStagePlan("drill+1"),
    );
    const step = deriveNextPipelineStep(snapshot, state());
    assert.equal(step.action.kind, "stage");
    if (step.action.kind === "stage") assert.equal(step.action.stage, "drill");
  });

  // @verifies C005
  it("never completes while residue lifecycle has active residue", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:same",
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
          residueLifecycle: {
            activeIds: ["RSD-0123456789ab"],
            states: { "RSD-0123456789ab": "OPEN_WORK" },
            findings: [],
            fingerprint: "rf-1",
            needsResolution: false,
            pendingRetirementIds: [],
            openTicketKeys: [],
          },
        }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const step = deriveNextPipelineStep(
      snapshot,
      state({
        phase: "evolve",
        evolveIndex: 1,
        baseline: new Map([["pkg-a", "sha256:same"]]),
      }),
    );
    assert.equal(step.action.kind, "complete");
    if (step.action.kind === "complete") {
      assert.equal(step.action.reason, "residue-remaining");
    }
  });

  // @verifies C004
  it("does not complete a crystalize-only ship pass with active residue", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: "C1",
          crystalFresh: false,
        }),
      ],
      plan(["crystalize"]),
    );
    const step = deriveNextPipelineStep(
      snapshot,
      state({
        phase: "ship",
        shipIndex: 1,
        shipRound: 1,
        shipSeals: new Map([
          ["pkg-a", { ticketSetDigest: "sha256:pkg-a", shipRound: 1 }],
        ]),
      }),
    );
    assert.equal(step.action.kind, "complete");
    if (step.action.kind === "complete") {
      assert.equal(step.action.reason, "residue-remaining");
    }
  });

  // @verifies C006
  it("does not emit crystalize from persisted complete when crystalize is not selected", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: false,
        }),
      ],
      plan(["make"]),
    );
    const step = deriveNextPipelineStep(snapshot, state({ phase: "complete" }));
    assert.equal(step.action.kind, "complete");
  });

  // @verifies C001
  it("routes a ticket added after implementation settlement back to implement", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: false,
          endpointCondition: "TERMINAL_MISSING",
          tickets: ticketSetWithStatus("todo"),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: true,
        }),
      ],
      plan(["make"], ["crystalize"], ["drill"]),
    );
    const step = deriveNextPipelineStep(
      snapshot,
      state({
        phase: "implement",
        implementationRan: true,
        implementationSettled: true,
      }),
    );
    assert.deepEqual(step.action, { kind: "implement" });
    assert.equal(step.nextState.implementationRan, false);
    assert.equal(step.nextState.implementationSettled, false);
  });

  // @verifies C002
  it("crystalizes a stale COMPLETE package even when a matching seal exists", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:a",
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
          crystalFresh: false,
        }),
      ],
      plan(["crystalize"], ["drill"]),
    );
    const sealedState = state({
      phase: "ship",
      shipSeals: new Map([["pkg-a", { ticketSetDigest: "sha256:a", shipRound: 1 }]]),
    });
    const shipStep = deriveNextPipelineStep(snapshot, sealedState);
    assert.equal(shipStep.action.kind, "stage");
    if (shipStep.action.kind === "stage") {
      assert.equal(shipStep.action.stage, "crystalize");
      assert.equal(shipStep.action.packageId, "pkg-a");
    }
    const evolveStep = deriveNextPipelineStep(
      snapshot,
      state({
        phase: "evolve",
        baseline: new Map([["pkg-a", "sha256:a"]]),
        shipSeals: new Map([["pkg-a", { ticketSetDigest: "sha256:a", shipRound: 1 }]]),
      }),
    );
    assert.equal(evolveStep.action.kind, "stage");
    if (evolveStep.action.kind === "stage") {
      assert.equal(evolveStep.action.stage, "crystalize");
      assert.equal(evolveStep.action.packageId, "pkg-a");
    }
  });
});

describe("total and deterministic derivation", () => {
  it("returns the same step for the same snapshot and state", () => {
    const snapshot = createSnapshot(
      // @verifies C007
      // [::TICKET::] PX-467 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-467 --for-spec --no-implementation-order`.
      [createPackage("pkg-a", { counts: new Map([["split", 0]]) })],
      plan(["split"], ["make"]),
    );
    assert.deepEqual(deriveNextPipelineStep(snapshot, state()), deriveNextPipelineStep(snapshot, state()));
  });

  it("raises a named error for an unknown ticket status", () => {
    const tickets = {
      phases: [{ id: 0, tickets: [{ id: 1, status: "not-a-status" }] }],
    } as TicketsJson;
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { tickets })],
      plan(["make"]),
    );

    assert.throws(
      () => deriveNextPipelineStep(snapshot, state({ phase: "implement" })),
      (error: unknown) =>
        error instanceof PipelineActionError && error.code === "INVALID_TICKET_STATUS",
    );
  });

  it("never returns a stage outside the selected slice", () => {
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets() })],
      plan(["make"]),
    );
    const step = deriveNextPipelineStep(
      snapshot,
      state({ phase: "implement", implementationRan: true }),
    );
    assert.deepEqual(step.action, { kind: "complete", reason: "workspace-complete" });
  });
});

describe("initial state", () => {
  it("starts at upstream with the full budget", () => {
    assert.deepEqual(createInitialPipelineState(plan(["make"]), 7), {
      phase: "upstream",
      shipIndex: 0,
      shipRound: 1,
      evolveIndex: 0,
      baseline: new Map(),
      remainingBudget: 7,
      implementationRan: false,
      implementationSettled: false,
      shipSeals: new Map(),
      relativeProgress: new Map(),
    });
  });
});

// @verifies C003
// @verifies C004
// @verifies C005
// @verifies C007
describe("relative upstream counts", () => {
  it("C003: schedules exactly M attempts per package in round-major order", () => {
    const selected = parseStagePlan("grill+2");
    const snapshot = createSnapshot(
      [createPackage("pkg-a"), createPackage("pkg-b"), createPackage("pkg-c")],
      selected,
    );
    let current = createInitialPipelineState(selected, 100);
    const scheduled: string[] = [];
    for (let index = 0; index < 6; index += 1) {
      const step = deriveNextPipelineStep(snapshot, current);
      assert.equal(step.action.kind, "stage");
      if (step.action.kind !== "stage") break;
      scheduled.push(`${step.action.round}:${step.action.packageId}`);
      current = step.nextState;
    }
    assert.deepEqual(scheduled, [
      "1:pkg-a",
      "1:pkg-b",
      "1:pkg-c",
      "2:pkg-a",
      "2:pkg-b",
      "2:pkg-c",
    ]);
    assert.deepEqual(deriveNextPipelineStep(snapshot, current).action, {
      kind: "complete",
      reason: "no-selected-work",
    });
  });

  it("C003: the recorded counter never suppresses a relative attempt", () => {
    const selected = parseStagePlan("grill+2");
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { counts: new Map([["grill", 99]]) })],
      selected,
    );
    const step = deriveNextPipelineStep(snapshot, createInitialPipelineState(selected, 100));
    assert.equal(step.action.kind, "stage");
    if (step.action.kind === "stage") {
      assert.equal(step.action.stage, "grill");
      assert.equal(step.action.round, 1);
    }
  });

  it("C003: applies an independent M to each stage of one plan", () => {
    const selected = parseStagePlan("explain+2,grill+1");
    const snapshot = createSnapshot([createPackage("pkg-a"), createPackage("pkg-b")], selected);
    let current = createInitialPipelineState(selected, 100);
    const scheduled: string[] = [];
    for (let index = 0; index < 6; index += 1) {
      const step = deriveNextPipelineStep(snapshot, current);
      assert.equal(step.action.kind, "stage");
      if (step.action.kind !== "stage") break;
      scheduled.push(`${step.action.stage}:${step.action.round}:${step.action.packageId}`);
      current = step.nextState;
    }
    assert.deepEqual(scheduled, [
      "explain:1:pkg-a",
      "explain:1:pkg-b",
      "explain:2:pkg-a",
      "explain:2:pkg-b",
      "grill:1:pkg-a",
      "grill:1:pkg-b",
    ]);
  });

  it("C004: uses one root target for a workspace stage", () => {
    const selected = parseStagePlan("educe+2");
    const snapshot = createSnapshot([createPackage("pkg-a")], selected);
    const step = deriveNextPipelineStep(snapshot, createInitialPipelineState(selected, 100));
    assert.equal(step.action.kind, "stage");
    if (step.action.kind === "stage") {
      assert.equal(step.action.packageId, null);
      assert.equal(step.action.round, 1);
    }
  });

  it("C004: excludes a package that owes no seed from explain and grill", () => {
    const selected = parseStagePlan("explain+1");
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { seedRequired: false })],
      selected,
    );
    const step = deriveNextPipelineStep(snapshot, createInitialPipelineState(selected, 100));
    assert.deepEqual(step.action, { kind: "complete", reason: "no-selected-work" });
  });

  it("C005: reports the attempt index as the round and exposes the first-action summary", () => {
    const selected = parseStagePlan("grill+2");
    const snapshot = createSnapshot([createPackage("pkg-a")], selected);
    const first = deriveNextPipelineStep(snapshot, createInitialPipelineState(selected, 100));
    assert.strictEqual(first.action.kind, "stage");
    if (first.action.kind === "stage") {
      assert.strictEqual(first.action.round, 1);
    }
    assert.deepEqual(first.relative, { targets: 1, attempts: 2 });
    const second = deriveNextPipelineStep(snapshot, first.nextState);
    assert.strictEqual(second.action.kind, "stage");
    if (second.action.kind === "stage") {
      assert.strictEqual(second.action.round, 2);
    }
    assert.strictEqual(second.relative, undefined);
  });

  it("C007: leaves an absolute plan on the recorded-count path", () => {
    const selected = parseStagePlan("grill:2,smooth");
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { counts: new Map([["grill", 1]]) })],
      selected,
    );
    const step = deriveNextPipelineStep(snapshot, createInitialPipelineState(selected, 100));
    assert.strictEqual(step.action.kind, "stage");
    if (step.action.kind === "stage") {
      assert.strictEqual(step.action.round, 2);
    }
  });
});

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
describe("stage targets and skip rounds", () => {
  it("C005: captures scoped package targets and the workspace target", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { seedRequired: true }),
        createPackage("pkg-b", { seedRequired: false }),
        createPackage("pkg-c", { seedRequired: true }),
      ],
      plan(["explain", 1], ["educe", 1]),
    );
    assert.deepEqual(captureStageTargets("explain", snapshot), ["pkg-a", "pkg-c"]);
    assert.deepEqual(captureStageTargets("educe", snapshot), [null]);
  });

  it("C005: attributes skipped pairs to their round", () => {
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { counts: new Map([["graphify", 1]]) }),
        createPackage("pkg-b", { counts: new Map([["graphify", 0]]) }),
      ],
      plan(["graphify", 1]),
    );
    const step = deriveNextPipelineStep(snapshot, state());
    assert.deepEqual(step.skipped, [{ stage: "graphify", packageId: "pkg-a", round: 1 }]);
  });

  it("C004: seeds the initial relative progress", () => {
    const initial = new Map([
      ["explain" as StageName, { targets: ["pkg-a"], attempt: 2, targetIndex: 0 }],
    ]);
    assert.deepEqual(createInitialPipelineState(plan(["explain", 1]), 7, initial).relativeProgress, initial);
  });
});

describe("selection-blocked slice", () => {
  const blockedEntry: SelectionBlockInfo = {
    packageName: "a",
    packageId: "pkg-a",
    ticketKey: "P0-1",
    phaseId: 0,
    status: "todo",
    requiredStage: "make",
    command: "/make-ticket",
    reason: "stage make is not selected by -T",
  };

  it("C002: an evolve digest change without make completes implementation-not-selected", () => {
    const selected = plan(
      ["consolidate", 1],
      ["find", 1],
      ["crystalize", 1],
      ["drill", 1],
    );
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { endpoint: false, ticketSetDigest: "sha256:changed" })],
      selected,
    );
    const evolve = state({
      phase: "evolve",
      evolveIndex: 1,
      baseline: new Map([["pkg-a", "sha256:original"]]),
    });
    const step = deriveNextPipelineStep(snapshot, evolve);
    assert.equal(step.action.kind, "complete");
    if (step.action.kind === "complete") {
      assert.equal(step.action.reason, "implementation-not-selected");
    }
  });

  it("C002: the same digest change with make selected still re-enters implementation", () => {
    const selected = plan(
      ["make", 1],
      ["plan", 1],
      ["start", 1],
      ["review", 1],
      ["consolidate", 1],
      ["find", 1],
      ["crystalize", 1],
      ["drill", 1],
    );
    const snapshot = createSnapshot(
      [createPackage("pkg-a", { endpoint: false, ticketSetDigest: "sha256:changed" })],
      selected,
    );
    const evolve = state({
      phase: "evolve",
      evolveIndex: 1,
      baseline: new Map([["pkg-a", "sha256:original"]]),
    });
    assert.equal(deriveNextPipelineStep(snapshot, evolve).action.kind, "implement");
  });

  it("sets selection-blocked when the implementation loop reports a blocked package", () => {
    const next = advanceAfterImplementation(
      state({ remainingBudget: 5 }),
      { processed: 0, allSelectedComplete: false, blocked: [blockedEntry] },
    );
    assert.equal(next.stopReason, "selection-blocked");
    assert.equal(next.implementationSettled, false);
    assert.equal(deriveNextPipelineStep(
      createSnapshot([], plan(["make", 1])),
      next,
    ).action.kind, "complete");
  });

  it("keeps the existing budget and progress rules when nothing is blocked", () => {
    const next = advanceAfterImplementation(
      state({ remainingBudget: 5 }),
      { processed: 0, allSelectedComplete: false, blocked: [] },
    );
    assert.equal(next.stopReason, "implementation-stopped");
  });
});

describe("downstream relative rounds", () => {
  // @verifies C002 — forced consolidate rounds precede find rounds across every package
  it("schedules consolidate rounds then find rounds across every package without entering implementation", () => {
    const selected = parseStagePlan("consolidate+2,find+1");
    const snapshot = createSnapshot(
      [createPackage("pkg-a"), createPackage("pkg-b")],
      selected,
    );
    let current = createInitialPipelineState(selected, 100);
    const scheduled: string[] = [];
    for (let index = 0; index < 6; index += 1) {
      const step = deriveNextPipelineStep(snapshot, current);
      assert.equal(step.action.kind, "stage");
      if (step.action.kind !== "stage") break;
      scheduled.push(`${step.action.stage}:${step.action.round}:${step.action.packageId}`);
      current = step.nextState;
    }
    assert.deepEqual(scheduled, [
      "consolidate:1:pkg-a",
      "consolidate:1:pkg-b",
      "consolidate:2:pkg-a",
      "consolidate:2:pkg-b",
      "find:1:pkg-a",
      "find:1:pkg-b",
    ]);
    assert.deepEqual(deriveNextPipelineStep(snapshot, current).action, {
      kind: "complete",
      reason: "no-selected-work",
    });
  });

  // @verifies C002 — forced boundary rounds run before the normal implementation loop
  it("runs forced consolidate/find before implementation and keeps the normal loop afterwards", () => {
    const selected = parseStagePlan(
      "make,plan,start,review,resolve,consolidate+1,find+1,crystalize+1,drill+1",
    );
    const snapshot = createSnapshot(
      [createPackage("pkg-a"), createPackage("pkg-b")],
      selected,
    );
    let current = createInitialPipelineState(selected, 100);
    const stages: string[] = [];
    for (let index = 0; index < 4; index += 1) {
      const step = deriveNextPipelineStep(snapshot, current);
      assert.equal(step.action.kind, "stage");
      if (step.action.kind !== "stage") break;
      stages.push(`${step.action.stage}:${step.action.packageId}`);
      current = step.nextState;
    }
    assert.deepEqual(stages, [
      "consolidate:pkg-a",
      "consolidate:pkg-b",
      "find:pkg-a",
      "find:pkg-b",
    ]);
    assert.deepEqual(deriveNextPipelineStep(snapshot, current).action, { kind: "implement" });
  });

  // @verifies C004 — relative crystalize ignores COMPLETE and seal skips
  it("ignores COMPLETE and seal skips for relative crystalize and drill", () => {
    const selected = parseStagePlan("crystalize+1,drill+1");
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
        }),
        createPackage("pkg-b", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
        }),
      ],
      selected,
    );
    let current = state({
      phase: "ship",
      baseline: new Map([
        ["pkg-a", "sha256:pkg-a"],
        ["pkg-b", "sha256:pkg-b"],
      ]),
      shipSeals: new Map([["pkg-a", { ticketSetDigest: "sha256:pkg-a", shipRound: 1 }]]),
    });
    const executed: string[] = [];
    for (let index = 0; index < 4; index += 1) {
      const step = deriveNextPipelineStep(snapshot, current);
      assert.equal(step.action.kind, "stage");
      if (step.action.kind !== "stage") break;
      executed.push(`${step.action.stage}:${step.action.packageId}:${step.action.round}`);
      assert.deepEqual(step.skipped, []);
      current = step.nextState;
    }
    assert.deepEqual(executed, [
      "crystalize:pkg-a:1",
      "crystalize:pkg-b:1",
      "drill:pkg-a:1",
      "drill:pkg-b:1",
    ]);
  });

  // @verifies C005 — relative drill rounds are round-major and ignore COMPLETE skips
  it("runs drill relative rounds round-major and completes cleanly", () => {
    const selected = parseStagePlan("crystalize+1,drill+2");
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
        }),
        createPackage("pkg-b", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
        }),
      ],
      selected,
    );
    let current = state({
      phase: "evolve",
      baseline: new Map([
        ["pkg-a", "sha256:pkg-a"],
        ["pkg-b", "sha256:pkg-b"],
      ]),
    });
    const executed: string[] = [];
    for (let index = 0; index < 4; index += 1) {
      const step = deriveNextPipelineStep(snapshot, current);
      assert.equal(step.action.kind, "stage");
      if (step.action.kind !== "stage") break;
      executed.push(`drill:${step.action.round}:${step.action.packageId}`);
      current = step.nextState;
    }
    assert.deepEqual(executed, [
      "drill:1:pkg-a",
      "drill:1:pkg-b",
      "drill:2:pkg-a",
      "drill:2:pkg-b",
    ]);
    assert.deepEqual(deriveNextPipelineStep(snapshot, current).action, {
      kind: "complete",
      reason: "workspace-complete",
    });
  });

  // @verifies C005 — drill alone enters evolve and resets the relative cursor on digest change
  it("enters evolve for relative drill alone and resets the drill cursor when tickets change", () => {
    const selected = parseStagePlan("make,plan,start,review,resolve,consolidate+1,find+1,crystalize+1,drill+1");
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:a",
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
        }),
        createPackage("pkg-b", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:b",
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
        }),
      ],
      selected,
    );
    const baseline = new Map([
      ["pkg-a", "sha256:a"],
      ["pkg-b", "sha256:b"],
    ]);
    const driftSnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:changed",
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
        }),
        createPackage("pkg-b", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:b",
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
        }),
      ],
      selected,
    );
    let current = state({
      phase: "evolve",
      baseline,
      relativeProgress: new Map([
        ["drill", { targets: ["pkg-a", "pkg-b"], attempt: 2, targetIndex: 0 }],
      ]),
    });
    const transition = deriveNextPipelineStep(driftSnapshot, current);
    assert.deepEqual(transition.action, { kind: "implement" });
    assert.equal(transition.nextState.relativeProgress.has("drill"), false);

    const drillOnly = parseStagePlan("drill+1");
    const drillOnlySnapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          crystalToken: CRYSTAL_TOKEN_COMPLETE,
        }),
      ],
      drillOnly,
    );
    const steps = [];
    current = createInitialPipelineState(drillOnly, 100);
    for (let index = 0; index < 3; index += 1) {
      const step = deriveNextPipelineStep(drillOnlySnapshot, current);
      steps.push(step.action.kind === "stage"
        ? `drill:${step.action.packageId}`
        : step.action.kind);
      current = step.nextState;
      if (step.action.kind === "complete") break;
    }
    assert.deepEqual(steps, ["drill:pkg-a", "complete"]);
  });

  it("supports single-stage slices and asymmetric crystalize/drill rounds", () => {
    for (const [raw, expected] of [
      ["consolidate+1", ["consolidate:pkg-a", "consolidate:pkg-b"]],
      ["find+1", ["find:pkg-a", "find:pkg-b"]],
    ] as const) {
      const selected = parseStagePlan(raw);
      const snapshot = createSnapshot(
        [createPackage("pkg-a"), createPackage("pkg-b")],
        selected,
      );
      let current = createInitialPipelineState(selected, 100);
      const actions: string[] = [];
      for (let index = 0; index < expected.length; index += 1) {
        const step = deriveNextPipelineStep(snapshot, current);
        assert.equal(step.action.kind, "stage");
        if (step.action.kind !== "stage") break;
        actions.push(`${step.action.stage}:${step.action.packageId}`);
        current = step.nextState;
      }
      assert.deepEqual(actions, [...expected]);
      assert.equal(deriveNextPipelineStep(snapshot, current).action.kind, "complete");
    }

    const selected = parseStagePlan("crystalize+2,drill+1");
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: "C1" }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), crystalToken: "C1" }),
      ],
      selected,
    );
    let current = state({
      phase: "ship",
      baseline: new Map([["pkg-a", "sha256:pkg-a"], ["pkg-b", "sha256:pkg-b"]]),
    });
    const actions: string[] = [];
    for (let index = 0; index < 6; index += 1) {
      const step = deriveNextPipelineStep(snapshot, current);
      assert.equal(step.action.kind, "stage");
      if (step.action.kind !== "stage") break;
      actions.push(`${step.action.stage}:${step.action.round}:${step.action.packageId}`);
      current = step.nextState;
    }
    assert.deepEqual(actions, [
      "crystalize:1:pkg-a",
      "crystalize:1:pkg-b",
      "crystalize:2:pkg-a",
      "crystalize:2:pkg-b",
      "drill:1:pkg-a",
      "drill:1:pkg-b",
    ]);
  });

  it("resets the relative drill cursor when residue remains", () => {
    const selected = parseStagePlan("crystalize+1,drill+1");
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", {
          endpoint: true,
          tickets: reviewedTickets(),
          ticketSetDigest: "sha256:pkg-a",
        }),
      ],
      selected,
    );
    const step = deriveNextPipelineStep(
      snapshot,
      state({
        phase: "evolve",
        baseline: new Map([["pkg-a", "sha256:pkg-a"]]),
        relativeProgress: new Map([
          ["drill", { targets: ["pkg-a"], attempt: 2, targetIndex: 0 }],
        ]),
      }),
    );
    assert.deepEqual(step.action, { kind: "complete", reason: "residue-remaining" });
    assert.equal(step.nextState.relativeProgress.has("drill"), false);
  });


  it("runs a standalone crystalize+1 round even when every package is COMPLETE", () => {
    const selected = parseStagePlan("crystalize+1");
    const snapshot = createSnapshot(
      [
        createPackage("pkg-a", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE }),
        createPackage("pkg-b", { endpoint: true, tickets: reviewedTickets(), crystalToken: CRYSTAL_TOKEN_COMPLETE }),
      ],
      selected,
    );
    let current = state({
      phase: "ship",
      baseline: new Map([["pkg-a", "sha256:pkg-a"], ["pkg-b", "sha256:pkg-b"]]),
    });
    const executed: string[] = [];
    for (let index = 0; index < 2; index += 1) {
      const step = deriveNextPipelineStep(snapshot, current);
      assert.equal(step.action.kind, "stage");
      if (step.action.kind !== "stage") break;
      executed.push(`${step.action.stage}:${step.action.packageId}`);
      current = step.nextState;
    }
    assert.deepEqual(executed, ["crystalize:pkg-a", "crystalize:pkg-b"]);
    assert.deepEqual(deriveNextPipelineStep(snapshot, current).action, {
      kind: "complete",
      reason: "workspace-complete",
    });
  });

});

// @verifies C004
describe("blocked package containment", () => {
  it("C004 skips the blocked package in later upstream stages and prevents implement delegation", () => {
    const selected = plan(["explain", 1], ["grill", 1], ["graphify", 1], ["make", 1]);
    const packages = [
      createPackage("pkg-a", {
        counts: new Map([["explain", 0], ["grill", 0], ["graphify", 0]]),
      }),
      createPackage("pkg-b", {
        counts: new Map([["explain", 0], ["grill", 0], ["graphify", 0]]),
      }),
    ];
    const blockedSnapshot: PipelineSnapshot = {
      ...createSnapshot(packages, selected),
      blockedActions: new Set(["explain:pkg-a"]),
    };
    const first = deriveNextPipelineStep(blockedSnapshot, state());
    assert.equal(first.action.kind, "stage");
    if (first.action.kind === "stage") {
      assert.equal(first.action.stage, "explain");
      assert.equal(first.action.packageId, "pkg-b");
    }

    const pkgBDone = [
      createPackage("pkg-a", {
        counts: new Map([["explain", 0], ["grill", 0], ["graphify", 0]]),
      }),
      createPackage("pkg-b", {
        counts: new Map([["explain", 1], ["grill", 1], ["graphify", 1]]),
      }),
    ];
    const stillBlocked: PipelineSnapshot = {
      ...createSnapshot(pkgBDone, selected),
      blockedActions: new Set(["explain:pkg-a"]),
    };
    const step = deriveNextPipelineStep(stillBlocked, state());
    assert.equal(step.action.kind, "complete");
    if (step.action.kind === "complete") {
      assert.equal(step.action.reason, "repair-required");
    }
  });
});


// @verifies C005
// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
describe("residue lifecycle convergence", () => {
  it("routes an attempted-unresolved residue to residue-resolution-required instead of re-entering implement", () => {
    const lifecycle = {
      activeIds: ["RSD-aaaaaaaaaaaa"],
      states: { "RSD-aaaaaaaaaaaa": "ATTEMPTED_UNRESOLVED" },
      findings: [{ code: "RESIDUE_RESOLUTION_REQUIRED", id: "RSD-aaaaaaaaaaaa" }],
      fingerprint: "rf-1",
      needsResolution: true,
      pendingRetirementIds: [],
      openTicketKeys: [],
    };
    const snapshot = createSnapshot(
      [createPackage("pkg-a", {
        endpoint: true,
        tickets: reviewedTickets(),
        ticketSetDigest: "sha256:changed",
        crystalToken: "C1",
        residueLifecycle: lifecycle,
      })],
      plan(["crystalize"], ["drill"]),
    );
    const current = state({
      phase: "evolve",
      evolveIndex: 1,
      baseline: new Map([["pkg-a", "sha256:same"]]),
      residueBaseline: new Map([["pkg-a", "rf-1"]]),
    });
    const step = deriveNextPipelineStep(snapshot, current);
    assert.deepEqual(step.action, { kind: "complete", reason: "residue-resolution-required" });
    assert.equal(step.nextState.phase, "evolve");
    assert.equal(step.nextState.evolveIndex, 0);
    assert.deepEqual(step.residueResolutionIssues?.map((issue) => issue.packageId), ["pkg-a"]);
  });

  it("keeps workspace-complete when every package is COMPLETE with no active residue", () => {
    const snapshot = createSnapshot(
      [createPackage("pkg-a", {
        endpoint: true,
        tickets: reviewedTickets(),
        ticketSetDigest: "sha256:same",
        crystalToken: CRYSTAL_TOKEN_COMPLETE,
        residueLifecycle: {
          activeIds: [],
          states: {},
          findings: [],
          fingerprint: "rf-0",
          needsResolution: false,
          pendingRetirementIds: [],
          openTicketKeys: [],
        },
      })],
      plan(["crystalize"], ["drill"]),
    );
    const step = deriveNextPipelineStep(snapshot, state({
      phase: "evolve",
      evolveIndex: 1,
      baseline: new Map([["pkg-a", "sha256:same"]]),
      residueBaseline: new Map([["pkg-a", "rf-0"]]),
    }));
    assert.deepEqual(step.action, { kind: "complete", reason: "workspace-complete" });
  });

  it("round-trips the residue baseline through persisted state", () => {
    const initial = state({
      phase: "evolve",
      residueBaseline: new Map([["pkg-a", "rf-1"]]),
    });
    const restored = deserializePipelineState(serializePipelineState(initial));
    assert.equal(restored.residueBaseline?.get("pkg-a"), "rf-1");
  });
});
