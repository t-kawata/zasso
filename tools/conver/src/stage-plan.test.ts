// [::TICKET::] PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-519 --for-spec --no-implementation-order`.
// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
// stage-plan.test.ts — the -T grammar, contiguous-slice validation and stage metadata.
//
// The canonical order is the pipeline's own order: workspacify, educe, explain,
// grill, smooth, graphify, boundify, split, the implementation group, crystalize, drill.
// A selected plan must be a contiguous slice of it; a gap or a reversal is a
// startup error, never a silently skipped stage.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CANONICAL_STAGE_DEFINITIONS,
  COMPACT_STAGE_NAMES,
  DEFAULT_STAGE_PLAN_RAW,
  StagePlanError,
  compactStageEnabled,
  isDefaultImplementationPlan,
  isImplementationGroupPlan,
  parseStagePlan,
  listRelativeStageNames,
  resolveStageGate,
  stageDefinition,
  stageForCommand,
} from "./stage-plan.js";

const CANONICAL_NAMES = CANONICAL_STAGE_DEFINITIONS.map((definition) => definition.name);

// @verifies C001
describe("parseStagePlan", () => {
  it("C001: parses the full canonical schema and keeps the declared repeat counts", () => {
    const plan = parseStagePlan(
      "workspacify,educe:2,explain,grill:3,smooth,graphify,boundify,split,make,plan,start,review,resolve,consolidate,find,crystalize:2,drill",
    );

    assert.deepStrictEqual(plan.selections.map((selection) => selection.name), CANONICAL_NAMES);
    assert.strictEqual(plan.selections.find((selection) => selection.name === "educe")?.count, 2);
    assert.strictEqual(plan.selections.find((selection) => selection.name === "grill")?.count, 3);
    assert.strictEqual(plan.selections.find((selection) => selection.name === "crystalize")?.count, 2);
    assert.strictEqual(plan.selections.find((selection) => selection.name === "drill")?.count, 1);
    assert.strictEqual(plan.selections.find((selection) => selection.name === "workspacify")?.count, 1);
    assert.strictEqual(plan.selections.find((selection) => selection.name === "make")?.count, 1);
  });

  // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
  it("C001: an absent -T is the full pipeline plan", () => {
    for (const raw of [undefined, ""] as const) {
      const plan = parseStagePlan(raw);
      assert.deepStrictEqual(
        plan.selections.map((selection) => selection.name),
        CANONICAL_NAMES,
      );
      const countOf = (name: string) =>
        plan.selections.find((selection) => selection.name === name)?.count;
      assert.strictEqual(countOf("educe"), 2);
      assert.strictEqual(countOf("grill"), 2);
      assert.strictEqual(countOf("smooth"), 2);
      assert.strictEqual(countOf("graphify"), 1);
      assert.strictEqual(countOf("boundify"), 1);
      assert.strictEqual(countOf("split"), 1);
      assert.strictEqual(countOf("crystalize"), 1);
      assert.strictEqual(countOf("drill"), 1);
    }
  });

  it("C001: a single token is a contiguous slice of length one", () => {
    for (const raw of ["workspacify", "educe:2", "nope"] as const) {
      if (raw === "nope") {
        assert.throws(
          () => parseStagePlan(raw),
          (error: unknown) => error instanceof StagePlanError && error.code === "UNKNOWN_STAGE",
        );
        continue;
      }
      const plan = parseStagePlan(raw);
      assert.strictEqual(plan.selections.length, 1);
      assert.strictEqual(plan.selections[0]?.name, raw.startsWith("educe") ? "educe" : "workspacify");
    }
  });

  it("C001: rejects unknown, duplicate, gapped, reversed, empty and count-on-non-repeatable tokens", () => {
    const cases: Array<[string, StagePlanError["code"]]> = [
      ["nope", "UNKNOWN_STAGE"],
      ["make,plan,make", "DUPLICATE_STAGE"],
      ["make,start", "GAP"],
      ["smooth,educe", "OUT_OF_ORDER"],
      ["make,,plan", "UNKNOWN_STAGE"],
      ["make:2", "COUNT_NOT_ALLOWED"],
      ["explain:2", "COUNT_NOT_ALLOWED"],
      ["find:2", "COUNT_NOT_ALLOWED"],
      ["educe:0", "INVALID_COUNT"],
      ["educe:-1", "INVALID_COUNT"],
      ["educe:abc", "INVALID_COUNT"],
      ["educe:1:2", "INVALID_COUNT"],
    ];

    for (const [raw, code] of cases) {
      assert.throws(
        () => parseStagePlan(raw),
        (error: unknown) => error instanceof StagePlanError && error.code === code,
        `raw=${raw}`,
      );
    }
  });

  // [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
  it("C001: the implementation-group predicate recognises only the full group", () => {
    const group = parseStagePlan("make,plan,start,review,resolve,consolidate,find");
    assert.strictEqual(isImplementationGroupPlan(group), true);
    assert.strictEqual(isImplementationGroupPlan(parseStagePlan(DEFAULT_STAGE_PLAN_RAW)), false);
    assert.strictEqual(isImplementationGroupPlan(parseStagePlan("make,plan")), false);
    assert.strictEqual(
      isImplementationGroupPlan(parseStagePlan("split,make,plan,start,review,resolve,consolidate,find")),
      false,
    );
    assert.strictEqual(isDefaultImplementationPlan(group), true, "the deprecated alias still answers");
  });
});

// @verifies C001
// @verifies C002
// @verifies C006
// @verifies C007
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
describe("relative -T counts", () => {
  it("C001: parses +M for all eight upstream stages with independent counts", () => {
    const plan = parseStagePlan(
      "workspacify+1,educe+2,explain+1,grill+3,smooth+2,graphify+1,boundify+1,split+2",
    );
    const byName = new Map(plan.selections.map((selection) => [selection.name, selection]));
    const expected: Array<[string, number]> = [
      ["workspacify", 1],
      ["educe", 2],
      ["explain", 1],
      ["grill", 3],
      ["smooth", 2],
      ["graphify", 1],
      ["boundify", 1],
      ["split", 2],
    ];
    for (const [name, count] of expected) {
      assert.strictEqual(byName.get(name as never)?.mode, "relative", name);
      assert.strictEqual(byName.get(name as never)?.count, count, name);
    }
  });

  it("C001: keeps bare and :N tokens absolute in a mixed plan", () => {
    const plan = parseStagePlan("educe:3,explain+2,grill");
    assert.strictEqual(plan.selections[0]?.mode, undefined);
    assert.strictEqual(plan.selections[0]?.count, 3);
    assert.strictEqual(plan.selections[1]?.mode, "relative");
    assert.strictEqual(plan.selections[1]?.count, 2);
    assert.strictEqual(plan.selections[2]?.mode, undefined);
    assert.strictEqual(plan.selections[2]?.count, 1);
  });

  it("C001: accepts +1 and +99 and rejects malformed or out-of-range counts", () => {
    assert.strictEqual(parseStagePlan("educe+1").selections[0]?.count, 1);
    assert.strictEqual(parseStagePlan("educe+99").selections[0]?.count, 99);
    for (const raw of [
      "educe+0",
      "educe+100",
      "educe+",
      "educe++",
      "educe+x",
      "educe:2+3",
      "educe+2:3",
      "+2",
    ]) {
      assert.throws(
        () => parseStagePlan(raw),
        (error: unknown) =>
          error instanceof StagePlanError
          && (error.code === "INVALID_RELATIVE_COUNT" || error.code === "INVALID_COUNT"),
        raw,
      );
    }
  });

  it("C002: rejects +M on make..resolve", () => {
    for (const raw of [
      "make+2",
      "plan+2",
      "start+2",
      "review+2",
      "resolve+2",
    ]) {
      assert.throws(
        () => parseStagePlan(raw),
        (error: unknown) => error instanceof StagePlanError && error.code === "RELATIVE_COUNT_NOT_ALLOWED",
        raw,
      );
    }
  });

  // @verifies C001 — downstream +M grammar and ordering
  it("accepts +M on consolidate, find, crystalize and drill, including drill alone", () => {
    for (const raw of [
      "consolidate+2",
      "find+2",
      "crystalize+2",
      "drill+2",
      "crystalize+2,drill+1",
      "consolidate+2,find+1",
    ]) {
      const plan = parseStagePlan(raw);
      assert.ok(plan.selections.every((selection) => selection.mode === "relative"), raw);
    }
    assert.throws(
      () => parseStagePlan("drill"),
      (error: unknown) => error instanceof StagePlanError && error.code === "DRILL_REQUIRES_CRYSTALIZE",
    );
    assert.throws(
      () => parseStagePlan("find+1,consolidate+1"),
      (error: unknown) => error instanceof StagePlanError && error.code === "OUT_OF_ORDER",
    );
    assert.throws(
      () => parseStagePlan("crystalize+1,find+1"),
      (error: unknown) => error instanceof StagePlanError && error.code === "OUT_OF_ORDER",
    );
    assert.throws(
      () => parseStagePlan("consolidate+1,crystalize+1"),
      (error: unknown) => error instanceof StagePlanError && error.code === "GAP",
    );
  });

  it("C002: keeps :N rejected on workspacify and explain", () => {
    for (const raw of ["workspacify:2", "explain:2"]) {
      assert.throws(
        () => parseStagePlan(raw),
        (error: unknown) => error instanceof StagePlanError && error.code === "COUNT_NOT_ALLOWED",
        raw,
      );
    }
  });

  it("C006: listRelativeStageNames lists only relative selections", () => {
    assert.deepStrictEqual(listRelativeStageNames(parseStagePlan("explain+2,grill+1")), ["explain", "grill"]);
    assert.deepStrictEqual(listRelativeStageNames(parseStagePlan("grill:2,smooth")), []);
  });

  it("C007: leaves the default plan and pure :N plans unchanged", () => {
    assert.deepStrictEqual(parseStagePlan(undefined), parseStagePlan(DEFAULT_STAGE_PLAN_RAW));
    assert.deepStrictEqual(
      parseStagePlan("educe:2,explain,grill:1,smooth").selections.map((selection) => selection.mode),
      [undefined, undefined, undefined, undefined],
    );
  });
});

// @verifies C008
describe("stage metadata", () => {
  it("C008: defines the scope and repeatability of every stage", () => {
    const workspaceStages = CANONICAL_STAGE_DEFINITIONS
      .filter((definition) => definition.scope === "workspace")
      .map((definition) => definition.name);
    assert.deepStrictEqual(workspaceStages, ["workspacify", "educe", "smooth"]);

    const repeatable = CANONICAL_STAGE_DEFINITIONS
      .filter((definition) => definition.repeatable)
      .map((definition) => definition.name);
    assert.deepStrictEqual(repeatable, [
      "educe",
      "grill",
      "smooth",
      "graphify",
      "boundify",
      "split",
      "crystalize",
    ]);
  });

  it("C008: maps every stage to its command and the gate it owes", () => {
    assert.deepStrictEqual(stageDefinition("workspacify").commands, [
      "/workspacify-tree",
      "/workspacify-allocate",
    ]);
    assert.deepStrictEqual(stageDefinition("educe").commands, ["/educe-sequences"]);
    assert.deepStrictEqual(stageDefinition("crystalize").commands, ["/crystalize-readme"]);

    assert.strictEqual(resolveStageGate("workspacify").requiresSystemDesign, true);
    assert.strictEqual(resolveStageGate("educe").requiresTreeAndAllocate, true);
    assert.strictEqual(resolveStageGate("make").requiresExistingWorkspaceGate, true);
    assert.strictEqual(resolveStageGate("crystalize").requiresExistingWorkspaceGate, true);
  });

  it("C008: maps an executed command back to its stage", () => {
    assert.strictEqual(stageForCommand("/make-ticket"), "make");
    assert.strictEqual(stageForCommand("/plan-ticket"), "plan");
    assert.strictEqual(stageForCommand("/start-ticket"), "start");
    assert.strictEqual(stageForCommand("/review-ticket"), "review");
    assert.strictEqual(stageForCommand("/resolve-ticket"), "resolve");
    assert.strictEqual(stageForCommand("/consolidate-stubs"), "consolidate");
    assert.strictEqual(stageForCommand("/find-omissions"), "find");
    assert.strictEqual(stageForCommand("/unknown"), null);
  });
});

// @verifies C001
describe("drill stage", () => {
  it("C001: drill is the last canonical stage and is not repeatable", () => {
    const names = CANONICAL_STAGE_DEFINITIONS.map((definition) => definition.name);
    assert.strictEqual(names[names.length - 1], "drill");
    assert.strictEqual(names[names.length - 2], "crystalize");
    assert.strictEqual(stageDefinition("drill").repeatable, false);
    assert.strictEqual(stageDefinition("drill").scope, "package");
    assert.deepStrictEqual(stageDefinition("drill").commands, ["/drill-rfc-down"]);
    assert.strictEqual(stageForCommand("/drill-rfc-down"), "drill");
  });

  it("C001: accepts a contiguous slice that ends at drill", () => {
    const plan = parseStagePlan("crystalize:2,drill");
    assert.deepStrictEqual(plan.selections.map((selection) => selection.name), ["crystalize", "drill"]);
    assert.strictEqual(plan.selections[0]?.count, 2);
    assert.strictEqual(plan.selections[1]?.count, 1);
  });

  it("C001: refuses a count on drill", () => {
    assert.throws(
      () => parseStagePlan("drill:2"),
      (error: unknown) => error instanceof StagePlanError && error.code === "COUNT_NOT_ALLOWED",
    );
  });

  it("C001: refuses drill without crystalize", () => {
    assert.throws(
      () => parseStagePlan("drill"),
      (error: unknown) => error instanceof StagePlanError && error.code === "DRILL_REQUIRES_CRYSTALIZE",
    );
  });

  it("C001: keeps the order rules around drill", () => {
    assert.throws(
      () => parseStagePlan("drill,crystalize"),
      (error: unknown) => error instanceof StagePlanError && error.code === "OUT_OF_ORDER",
    );
    assert.throws(
      () => parseStagePlan("find,drill"),
      (error: unknown) => error instanceof StagePlanError && error.code === "GAP",
    );
  });

  it("C001: drill owes the existing package gate", () => {
    assert.deepStrictEqual(resolveStageGate("drill"), {
      requiresSystemDesign: false,
      requiresTreeAndAllocate: false,
      requiresExistingWorkspaceGate: true,
    });
  });
});

// @verifies C003
// @verifies C004
// [::TICKET::] PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-535 --for-spec --no-implementation-order`.
describe("compact stage selection (PX-535)", () => {
  it("C003: limits compactable stages to plan, start and review", () => {
    assert.deepStrictEqual([...COMPACT_STAGE_NAMES], ["plan", "start", "review"]);
    for (const stage of COMPACT_STAGE_NAMES) {
      assert.strictEqual(compactStageEnabled("all", stage), true);
    }
    assert.strictEqual(compactStageEnabled("all", "make"), false);
    assert.strictEqual(compactStageEnabled("all", "resolve"), false);
    assert.strictEqual(compactStageEnabled("all", "workspacify"), false);
  });

  it("C004: returns false for off, undefined and unselected stages", () => {
    assert.strictEqual(compactStageEnabled("off", "plan"), false);
    assert.strictEqual(compactStageEnabled(undefined, "plan"), false);
    assert.strictEqual(compactStageEnabled(["plan"], "plan"), true);
    assert.strictEqual(compactStageEnabled(["plan"], "start"), false);
    assert.strictEqual(compactStageEnabled(["start", "review"], "review"), true);
  });
});
