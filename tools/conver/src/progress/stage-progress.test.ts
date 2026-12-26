// [::TICKET::] PX-471 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-471 --for-spec --no-implementation-order`.
// @verifies C001 — PX-460 shared workspacify-order cells
// @verifies C002 — PX-460 compact token format
// @verifies C004 — PX-460 degradation on a failed model build
//
// stage-progress.test.ts — the conver bridge to the shared workspacify-order cells.
//
// The parity test reads one fixture through both paths: the shared `readPipelineCells`
// and this module. It is the test that makes "shared, not copied" falsifiable.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  createOnceReporter,
  formatCrystalToken,
  formatStageToken,
  formatStageTokens,
  readCrystalToken,
  readStageTokens,
// [::TICKET::] PX-460, PX-477, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-460|PX-477|PX-537)' --for-spec --no-implementation-order`.
  type StageSource,
} from "./stage-progress.js";
import { materializeOrderWorkspace } from "../../tests/workspacify-order/helpers/order-workspace.mjs";
import { renderHeader } from "./layout.js";
import { loadWorkspace } from "../../.claude/scripts/workspacify-order/lib/workspace.mjs";
import { buildModel } from "../../.claude/scripts/workspacify-order/lib/levels.mjs";
import { readPipelineCells } from "../../.claude/scripts/workspacify-order/lib/pipeline-cells.mjs";
import { computeCrystalInputDigests } from "../../.claude/scripts/workspacify-order/lib/crystal-freshness.mjs";
import type { PipelineCell } from "../../.claude/scripts/workspacify-order/lib/pipeline-cells.mjs";

// [::TICKET::] PX-460 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-460 --for-spec --no-implementation-order`.
function cell(overrides: Partial<PipelineCell>): PipelineCell {
  return {
    key: "wtr",
    label: "WTR",
    glyph: null,
    count: null,
    present: true,
    unknownCount: false,
    ...overrides,
  };
}

// [::TICKET::] PX-460 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-460 --for-spec --no-implementation-order`.
function stageFixture() {
  const fixture = materializeOrderWorkspace({
    packages: ["pkg-0001", "pkg-0002"],
    edges: [["pkg-0002", "pkg-0001"]],
    levels: [["pkg-0001"], ["pkg-0002"]],
    documents: { explained: ["pkg-0001"], grilled: ["pkg-0001"] },
    counters: { "pkg-0001": { grillGeneration: 2, distributionGeneration: 3 } },
    rootCounters: { educe: 4, smooth: 5 },
  });
  const source: StageSource = {
    root: fixture.root,
    packages: ["pkg-0001", "pkg-0002"].map((id) => ({ path: fixture.pathOf.get(id)! })),
  };
  return { fixture, source };
}

describe("formatStageToken", () => {
  it("C002 renders ten comma-separated tokens in FIELD_SEQUENCE order", () => {
    const cells = [
      cell({ key: "wtr", label: "WTR" }),
      cell({ key: "wal", label: "WAL" }),
      cell({ key: "edu", label: "EDU", count: 12 }),
      cell({ key: "exp", label: "EXP" }),
      cell({ key: "gri", label: "GRI", count: 2 }),
      cell({ key: "seq", label: "SEQ", count: 2 }),
      cell({ key: "smo", label: "SMO", count: 156 }),
      cell({ key: "gra", label: "GRA", count: 2 }),
      cell({ key: "bou", label: "BOU", count: 2 }),
      cell({ key: "spl", label: "SPL", count: 4 }),
    ];
    assert.deepEqual(formatStageTokens(cells), [
      "W", "W", "E12", "E", "G2", "S2", "S156", "G2", "B2", "S4",
    ]);
    assert.equal(`[${formatStageTokens(cells).join(",")}]`, "[W,W,E12,E,G2,S2,S156,G2,B2,S4]");
  });

  it("C002 boundary: an absent field is - and an unknown count is ?", () => {
    assert.equal(formatStageToken(cell({ key: "spl", label: "SPL", present: false })), "-");
    assert.equal(formatStageToken(cell({ key: "seq", label: "SEQ", unknownCount: true })), "S?");
    assert.equal(formatStageToken(cell({ key: "gra", label: "GRA", count: 12 })), "G12");
    assert.equal(formatStageToken(cell({ key: "exp", label: "EXP" })), "E");
  });
});

describe("readStageTokens", () => {
  it("C001 every token equals the shared workspacify-order cell", (t) => {
    const { fixture, source } = stageFixture();
    t.after(() => fixture.remove());

    const loaded = loadWorkspace(fixture.root);
    const model = buildModel({
      root: loaded.root,
      treeManifest: loaded.treeManifest,
      allocateManifest: loaded.allocateManifest,
    });
    const sharedCells = readPipelineCells(model, "pkg-0001");
    const tokens = readStageTokens(source);
    const packageTokens = tokens.get(fixture.pathOf.get("pkg-0001")!)!;

    // The first ten tokens stay the shared workspacify-order cells; the eleventh
    // is the conver-local crystalize token (absent here because the fixture has
    // no README.md).
    assert.deepEqual(packageTokens.slice(0, 10), formatStageTokens(sharedCells));
    assert.equal(packageTokens.length, 11);
    assert.equal(packageTokens[10], "--");

    // The counts are the same execution counts workspacify-order prints after ":".
    const byKey = new Map(sharedCells.map((sharedCell) => [sharedCell.key, sharedCell]));
    assert.equal(byKey.get("edu")!.count, 4);
    assert.equal(byKey.get("smo")!.count, 5);
    assert.equal(byKey.get("gri")!.count, 2);
    assert.equal(byKey.get("seq")!.count, 3);
    assert.equal(byKey.get("exp")!.present, true);
  });

  it("C001 maps a package by path, not by display name", (t) => {
    const { fixture } = stageFixture();
    t.after(() => fixture.remove());
    const path = fixture.pathOf.get("pkg-0001")!;
    const anonymous: StageSource = {
      root: fixture.root,
      packages: [{ path }, { path: "crates/not-there" }],
    };
    const tokens = readStageTokens(anonymous);
    assert.ok(tokens.has(path));
    assert.equal(tokens.has("crates/not-there"), false);
  });

  it("C003 a root without stage manifests yields no tokens and no report", () => {
    const reports: string[] = [];
    const root = mkdtempSync(join(tmpdir(), "conver-stage-absent-"));
    const source: StageSource = { root, packages: [{ path: "a" }] };
    const tokens = readStageTokens(source, (message) => reports.push(message));
    assert.equal(tokens.size, 0);
    assert.deepEqual(reports, []);
  });

  it("C003 an unreadable present manifest still reports once", (t) => {
    const { fixture } = stageFixture();
    t.after(() => fixture.remove());
    writeFileSync(join(fixture.root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), "{not json", "utf8");
    const reports: string[] = [];
    const source: StageSource = {
      root: fixture.root,
      packages: [{ path: fixture.pathOf.get("pkg-0001")! }],
    };

    const tokens = readStageTokens(source, (message) => reports.push(message));

    assert.equal(tokens.size, 0);
    assert.equal(reports.length, 1);
  });

  it("C004 the once reporter forwards only the first failure", () => {
    const reports: string[] = [];
    const report = createOnceReporter((message) => reports.push(message));
    report("first");
    report("second");
    assert.deepEqual(reports, ["first"]);
  });
});

describe("formatCrystalToken", () => {
  it("C003 renders -- without a README", () => {
    assert.equal(formatCrystalToken({ hasReadme: false, readmeText: "", status: null }), "--");
  });

  it("C003 renders C? when completion is not proven", () => {
    assert.equal(formatCrystalToken({
      hasReadme: true,
      readmeText: "<::README-RESIDUE::>\n",
      status: { steps: { "3": "pending" } },
    }), "C?");
  });

  it("C003 renders the gem for a completed run with zero residue", () => {
    assert.equal(formatCrystalToken({
      hasReadme: true,
      readmeText: "# Package\n",
      status: { steps: { "3": "done" }, completed_at: "2026-12-02T00:00:00.000Z", runs: 2 },
    }), "💎");
  });

  it("C003 renders C1 for a completed legacy run with residue", () => {
    assert.equal(formatCrystalToken({
      hasReadme: true,
      readmeText: "<::README-RESIDUE::>\n",
      status: { steps: { "3": "done" }, completed_at: "2026-12-02T00:00:00.000Z" },
    }), "C1");
  });

  it("C003 renders C2 when runs is 2", () => {
    assert.equal(formatCrystalToken({
      hasReadme: true,
      readmeText: "<::README-RESIDUE::>\n",
      status: { steps: { "3": "done" }, completed_at: "2026-12-02T00:00:00.000Z", runs: 2 },
    }), "C2");
  });

  it("C003 treats runs 0 as C? and never C1", () => {
    assert.equal(formatCrystalToken({
      hasReadme: true,
      readmeText: "<::README-RESIDUE::>\n",
      status: { steps: { "3": "done" }, completed_at: "2026-12-02T00:00:00.000Z", runs: 0 },
    }), "C?");
  });

  it("C003 treats a malformed runs value as C?", () => {
    assert.equal(formatCrystalToken({
      hasReadme: true,
      readmeText: "<::README-RESIDUE::>\n",
      status: { steps: { "3": "done" }, completed_at: "2026-12-02T00:00:00.000Z", runs: "2" },
    }), "C?");
  });

  it("C003 renders C? when a completed README still carries a template", () => {
    assert.equal(formatCrystalToken({
      hasReadme: true,
      readmeText: "<::TEMPLATE-README::>\n",
      status: { steps: { "3": "done" }, completed_at: "2026-12-02T00:00:00.000Z" },
    }), "C?");
  });
});

describe("readCrystalToken", () => {
  it("C003 returns -- when README.md is absent", (t) => {
    const directory = mkdtempSync(join(tmpdir(), "conver-crystal-"));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    writeFileSync(join(directory, "CRYSTALIZE-Status.json"), JSON.stringify({ steps: { "3": "done" } }));
    assert.equal(readCrystalToken(directory), "--");
  });

  it("C003 returns C? for an unreadable status", (t) => {
    const directory = mkdtempSync(join(tmpdir(), "conver-crystal-"));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    writeFileSync(join(directory, "README.md"), "<::README-RESIDUE::>\n");
    writeFileSync(join(directory, "CRYSTALIZE-Status.json"), "{not json");
    assert.equal(readCrystalToken(directory), "C?");
  });
});

describe("readStageTokens crystal token", () => {
  it("C002 appends one crystal token after the shared cells", (t) => {
    const { fixture, source } = stageFixture();
    t.after(() => fixture.remove());
    const directory = join(fixture.root, fixture.pathOf.get("pkg-0001")!);
    const tickets = {
      phases: [{
        id: -1,
        name: "PX",
        tickets: [{ id: 1, phaseId: -1, status: "reviewed", title: "ticket-1" }],
      }],
    };
    const digest = "sha256:" + createHash("sha256").update("-1:1:reviewed").digest("hex");
    writeFileSync(join(directory, "Tickets.json"), JSON.stringify(tickets));
    writeFileSync(join(directory, ".conver-boundary.json"), JSON.stringify({
      version: 1,
      packageId: "pkg-0001",
      lastReviewedTicketKey: "PX-1",
      lastReviewedAt: "2026-12-02T00:00:00.000Z",
      reviewedSinceResolve: 0,
      ticketSetDigest: digest,
      consolidate: { status: "COMPLETE", startedAt: "2026-12-02T00:00:01.000Z", finishedAt: "2026-12-02T00:00:02.000Z", addedTicketKeys: [] },
      find: { status: "COMPLETE", startedAt: "2026-12-02T00:00:03.000Z", finishedAt: "2026-12-02T00:00:04.000Z", addedTicketKeys: [] },
      completionSource: "boundary",
      adoptedAt: null,
    }));
    writeFileSync(join(directory, "README.md"), "# Package\n");
    writeFileSync(join(directory, "RFC.md"), "# RFC\n");
    writeFileSync(join(directory, "RFC-GRAPH.json"), "{}\n");
    writeFileSync(join(directory, "RFC-Dirs-Tree.json"), "{}\n");
    const statusWithoutDigests = {
      steps: { "3": "done" },
      completed_at: "2026-12-02T00:00:00.000Z",
      runs: 2,
    };
    const inputDigests = computeCrystalInputDigests({
      packageDirectory: directory,
      ticketsPath: join(directory, "Tickets.json"),
      status: statusWithoutDigests,
    });
    writeFileSync(join(directory, "CRYSTALIZE-Status.json"), JSON.stringify({
      ...statusWithoutDigests,
      input_digests: inputDigests,
    }));
    const packageTokens = readStageTokens(source).get(fixture.pathOf.get("pkg-0001")!);
    assert.equal(packageTokens!.length, 11);
    assert.equal(packageTokens![10], "💎");
  });

  it("C002 appends C2 when the completed run left residue", (t) => {
    const { fixture, source } = stageFixture();
    t.after(() => fixture.remove());
    const directory = join(fixture.root, fixture.pathOf.get("pkg-0001")!);
    writeFileSync(join(directory, "README.md"), "<::README-RESIDUE::>\n");
    writeFileSync(join(directory, "CRYSTALIZE-Status.json"), JSON.stringify({
      steps: { "3": "done" },
      completed_at: "2026-12-02T00:00:00.000Z",
      runs: 2,
    }));
    const packageTokens = readStageTokens(source).get(fixture.pathOf.get("pkg-0001")!);
    assert.equal(packageTokens![10], "C2");
  });
});

describe("renderHeader crystal token", () => {
  it("C002 renders the crystal token without shifting the percent column", () => {
    const header = renderHeader(
      {
        packages: [{
          name: "pkg",
          path: "pkg",
          phases: [],
          stages: [...Array(10).fill("-"), "C2"],
        }],
      },
      { terminalWidth: 80, color: false, shortNames: ["pkg"] },
    );
    assert.ok(header[0]!.includes("C2"));
    assert.ok(header[0]!.endsWith("  0%"));
  });
});
