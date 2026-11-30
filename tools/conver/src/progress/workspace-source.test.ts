// @verifies C002 — PX-471 tree manifest fills the header
// @verifies C004 — PX-471 the reader settles on the ordered model
//
// workspace-source.test.ts — the dashboard's per-poll view of the workspace.
//
// A workspacify-first run starts with no packages. The reader must show the tree
// manifest's packages while the ordered model is unavailable, then keep the
// ordered model without re-reading it, and never replace a readable model with a
// failed read.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { createProgressWorkspaceReader } from "./workspace-source.js";
import type { ProgressWorkspaceReads } from "./workspace-source.js";
import type { WorkspaceModel } from "../workspace.js";
import { parseStagePlan } from "../stage-plan.js";

const ROOT = "/ws";
const PLAN = parseStagePlan("workspacify,educe");

// [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
function pkg(id: string, path: string): WorkspaceModel["packages"][number] {
  return {
    id,
    name: id,
    path,
    directory: `${ROOT}/${path}`,
    ticketsPath: `${ROOT}/${path}/Tickets.json`,
  };
}

// [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
function model(packages: Array<[string, string]>): WorkspaceModel {
  return {
    root: ROOT,
    name: "ws",
    packages: packages.map(([id, path]) => pkg(id, path)),
  };
}

const EMPTY_WORKSPACE = model([]);
const TREE_WORKSPACE = model([
  ["pkg-1", "crates/pkg-1"],
  ["pkg-2", "crates/pkg-2"],
]);
const ORDERED_WORKSPACE = model([
  ["pkg-2", "crates/pkg-2"],
  ["pkg-1", "crates/pkg-1"],
]);

// [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
function readsOf(input: {
  ordered?: () => WorkspaceModel;
  tree?: () => WorkspaceModel | null;
  counters?: { ordered: number; tree: number };
}): ProgressWorkspaceReads {
  const counters = input.counters ?? { ordered: 0, tree: 0 };
  return {
    readOrdered: () => {
      counters.ordered += 1;
      return input.ordered?.() ?? EMPTY_WORKSPACE;
    },
    readTree: () => {
      counters.tree += 1;
      return input.tree?.() ?? null;
    },
  };
}

describe("createProgressWorkspaceReader", () => {
  it("C004 returns a non-empty initial model without reading anything", () => {
    const counters = { ordered: 0, tree: 0 };
    const reader = createProgressWorkspaceReader(
      ORDERED_WORKSPACE,
      PLAN,
      readsOf({ counters }),
    );

    assert.strictEqual(reader(), ORDERED_WORKSPACE);
    assert.deepStrictEqual(counters, { ordered: 0, tree: 0 });
  });

  it("C002 returns the tree model while the ordered model is empty", () => {
    const counters = { ordered: 0, tree: 0 };
    const reader = createProgressWorkspaceReader(
      EMPTY_WORKSPACE,
      PLAN,
      readsOf({ tree: () => TREE_WORKSPACE, counters }),
    );

    assert.deepStrictEqual(reader().packages.map((entry) => entry.path), [
      "crates/pkg-1",
      "crates/pkg-2",
    ]);
    assert.deepStrictEqual(reader().packages.map((entry) => entry.path), [
      "crates/pkg-1",
      "crates/pkg-2",
    ]);
    assert.deepStrictEqual(counters, { ordered: 2, tree: 2 });
  });

  it("C002 keeps the previous tree model when the next tree read fails", () => {
    let failTree = false;
    const reader = createProgressWorkspaceReader(
      EMPTY_WORKSPACE,
      PLAN,
      readsOf({
        tree: () => {
          if (failTree) throw new Error("manifest is being rewritten");
          return TREE_WORKSPACE;
        },
      }),
    );

    assert.strictEqual(reader().packages.length, 2);
    failTree = true;
    assert.strictEqual(reader().packages.length, 2);
  });

  it("C002 returns the tree model when the ordered read throws", () => {
    const reader = createProgressWorkspaceReader(
      EMPTY_WORKSPACE,
      PLAN,
      readsOf({
        ordered: () => {
          throw new Error("allocate manifest is absent");
        },
        tree: () => TREE_WORKSPACE,
      }),
    );

    assert.strictEqual(reader().packages.length, 2);
  });

  it("C002 C004 returns the ordered model once non-empty and stops reading", () => {
    const counters = { ordered: 0, tree: 0 };
    let ordered: WorkspaceModel = EMPTY_WORKSPACE;
    const reader = createProgressWorkspaceReader(
      EMPTY_WORKSPACE,
      PLAN,
      readsOf({ ordered: () => ordered, tree: () => TREE_WORKSPACE, counters }),
    );

    assert.strictEqual(reader().packages.length, 2);
    ordered = ORDERED_WORKSPACE;
    assert.deepStrictEqual(reader().packages.map((entry) => entry.id), ["pkg-2", "pkg-1"]);
    const settledCalls = { ...counters };
    assert.deepStrictEqual(reader().packages.map((entry) => entry.id), ["pkg-2", "pkg-1"]);
    assert.deepStrictEqual(counters, settledCalls);
  });
});
