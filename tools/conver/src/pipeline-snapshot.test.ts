// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
// pipeline-snapshot.test.ts — one immutable reading of the facts a step needs.
//
// The reader composes the ticket set, its endpoint record, and the shared stage
// counters. It never decides an action; the reducer does that from this snapshot.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { computeTicketSetDigest } from "./boundary-state.js";
import type { BoundaryState } from "./boundary-state.js";
import {
  CRYSTAL_TOKEN_COMPLETE,
  PipelineSnapshotError,
  isCrystalizeArtifactFresh,
  readPipelineSnapshot,
  readTicketsFile,
} from "./pipeline-snapshot.js";
import type { PipelineSnapshotIo } from "./pipeline-snapshot.js";
import type { StageName, StagePlan } from "./stage-plan.js";
import type { TicketsJson } from "./tickets.js";
import type { WorkspaceModel, WorkspacePackage } from "./workspace.js";
import {
  computeCrystalInputDigests,
} from "../.claude/scripts/workspacify-order/lib/crystal-freshness.mjs";

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function plan(...entries: Array<[StageName, number?]>): StagePlan {
  return { selections: entries.map(([name, count = 1]) => ({ name, count })) };
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function packageEntry(id: string): WorkspacePackage {
  return {
    id,
    name: id,
    path: id,
    directory: `/ws/${id}`,
    ticketsPath: `/ws/${id}/Tickets.json`,
    seedRequired: true,
  };
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function workspace(packages: WorkspacePackage[]): WorkspaceModel {
  return { root: "/ws", name: "ws", packages };
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function reviewedTickets(): TicketsJson {
  return { phases: [{ id: 0, tickets: [{ id: 1, status: "reviewed" }] }] } as TicketsJson;
}

// [::TICKET::] PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-455 --for-spec --no-implementation-order`.
function endpointState(tickets: TicketsJson, packageId: string): BoundaryState {
  return {
    version: 1,
    packageId,
    lastReviewedTicketKey: "P0-1",
    lastReviewedAt: "2026-01-01T00:00:00.000Z",
    reviewedSinceResolve: 0,
    ticketSetDigest: computeTicketSetDigest(tickets),
    consolidate: {
      status: "COMPLETE",
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:01:00.000Z",
      addedTicketKeys: [],
    },
    find: {
      status: "COMPLETE",
      startedAt: "2026-01-01T00:01:00.000Z",
      finishedAt: "2026-01-01T00:02:00.000Z",
      addedTicketKeys: [],
    },
  };
}

describe("readPipelineSnapshot", () => {
  it("composes the ticket set, digest, endpoint and package counters", () => {
    const tickets = reviewedTickets();
    const io: Partial<PipelineSnapshotIo> = {
      readTickets: () => tickets,
      readBoundary: () => endpointState(tickets, "pkg-a"),
      readCount: (stage) => (stage === "graphify" ? 2 : 0),
      readCrystalToken: () => "--",
    };

    const snapshot = readPipelineSnapshot({
      root: "/ws",
      plan: plan(["graphify"], ["make"]),
      workspace: workspace([packageEntry("pkg-a")]),
      io,
    });

    const pkg = snapshot.packages[0];
    assert.equal(pkg?.id, "pkg-a");
    assert.equal(pkg?.tickets, tickets);
    assert.equal(pkg?.ticketSetDigest, computeTicketSetDigest(tickets));
    assert.equal(pkg?.endpoint, true);
    assert.equal(pkg?.counts.get("graphify"), 2);
  });

  it("keeps a package without Tickets.json non-endpoint", () => {
    const io: Partial<PipelineSnapshotIo> = {
      readTickets: () => null,
      readBoundary: () => null,
      readCount: () => null,
      readCrystalToken: () => "--",
    };

    const snapshot = readPipelineSnapshot({
      root: "/ws",
      plan: plan(["explain"], ["make"]),
      workspace: workspace([packageEntry("pkg-a")]),
      io,
    });

    assert.equal(snapshot.packages[0]?.tickets, null);
    assert.equal(snapshot.packages[0]?.ticketSetDigest, "");
    assert.equal(snapshot.packages[0]?.endpoint, false);
  });

  it("reads workspace counters once at the root", () => {
    const seen: Array<{ stage: StageName; packagePath?: string }> = [];
    const io: Partial<PipelineSnapshotIo> = {
      readTickets: () => null,
      readBoundary: () => null,
      readCount: (stage, target) => {
        seen.push({ stage, packagePath: target.packagePath });
        return stage === "educe" ? 2 : null;
      },
      readCrystalToken: () => "--",
    };

    const snapshot = readPipelineSnapshot({
      root: "/ws",
      plan: plan(["workspacify"], ["educe"], ["make"]),
      workspace: workspace([packageEntry("pkg-a")]),
      io,
    });

    assert.equal(snapshot.rootCounts.get("workspacify"), null);
    assert.equal(snapshot.rootCounts.get("educe"), 2);
    assert.equal(seen.some((entry) => entry.stage === "workspacify" && entry.packagePath === undefined), true);
  });

  it("passes the package path and directory to a package counter", () => {
    let received: { stage: StageName; packagePath?: string; directory?: string } | null = null;
    const io: Partial<PipelineSnapshotIo> = {
      readTickets: () => null,
      readBoundary: () => null,
      readCount: (stage, target) => {
        if (stage === "split") received = { stage, ...target };
        return null;
      },
      readCrystalToken: () => "--",
    };

    readPipelineSnapshot({
      root: "/ws",
      plan: plan(["split"], ["make"]),
      workspace: workspace([packageEntry("pkg-a")]),
      io,
    });

    assert.deepEqual(received, {
      stage: "split",
      root: "/ws",
      packagePath: "pkg-a",
      directory: "/ws/pkg-a",
    });
  });

  it("carries the seed obligation of each package", () => {
    const noSeed: WorkspacePackage = { ...packageEntry("pkg-noseed"), seedRequired: false };
    const io: Partial<PipelineSnapshotIo> = {
      readTickets: () => null,
      readBoundary: () => null,
      readCount: () => null,
      readCrystalToken: () => "--",
    };

    const snapshot = readPipelineSnapshot({
      root: "/ws",
      plan: plan(["explain"], ["make"]),
      workspace: workspace([noSeed]),
      io,
    });

    assert.equal(snapshot.packages[0]?.seedRequired, false);
  });

  it("handles a workspace with zero packages", () => {
    const io: Partial<PipelineSnapshotIo> = {
      readTickets: () => null,
      readBoundary: () => null,
      readCount: () => null,
      readCrystalToken: () => "--",
    };
    const snapshot = readPipelineSnapshot({
      root: "/ws",
      plan: plan(["workspacify"]),
      workspace: workspace([]),
      io,
    });
    assert.deepEqual(snapshot.packages, []);
  });

  it("raises a named error for unreadable Tickets.json", () => {
    const root = mkdtempSync(join(tmpdir(), "px455-snapshot-"));
    try {
      const ticketsPath = join(root, "Tickets.json");
      writeFileSync(ticketsPath, "{not json", "utf8");
      const pkg: WorkspacePackage = {
        id: "pkg-a",
        name: "pkg-a",
        path: ".",
        directory: root,
        ticketsPath,
      };
      assert.throws(
        () =>
          readPipelineSnapshot({
            root,
            plan: plan(["make"]),
            workspace: workspace([pkg]),
          }),
        (error: unknown) =>
          error instanceof PipelineSnapshotError && error.code === "TICKETS_UNREADABLE",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  // @verifies C003
  it("uses accepted stage completion for the default counter reader", () => {
// [::TICKET::] PX-475 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-475 --for-spec --no-implementation-order`.
    const root = mkdtempSync(join(tmpdir(), "px475-snapshot-"));
    try {
      mkdirSync(join(root, "smooth-sequences"), { recursive: true });
      mkdirSync(join(root, "educe-sequences"), { recursive: true });
      writeFileSync(join(root, "WORKSPACIFY-TREE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
      writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
      writeFileSync(join(root, "educe-sequences", "EVIDENCE-MANIFEST.json"), "{}");
      writeFileSync(
        join(root, "smooth-sequences", "status.json"),
        JSON.stringify({ generation: 23, verdict: { exitCode: 0 } }),
      );
      writeFileSync(
        join(root, "smooth-sequences", "COMPLETION-CERTIFICATE.json"),
        JSON.stringify({ status: "incomplete" }),
      );

      const rejected = readPipelineSnapshot({
        root,
        plan: plan(["smooth"]),
        workspace: workspace([]),
      });
      assert.equal(rejected.rootCounts.get("smooth"), null);

      writeFileSync(
        join(root, "smooth-sequences", "COMPLETION-CERTIFICATE.json"),
        JSON.stringify({ status: "complete" }),
      );
      const accepted = readPipelineSnapshot({
        root,
        plan: plan(["smooth"]),
        workspace: workspace([]),
      });
      assert.equal(accepted.rootCounts.get("smooth"), 23);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

// [::TICKET::] PX-483 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-483 --for-spec --no-implementation-order`.
describe("crystal token", () => {
  // @verifies C001
  it("stores the shared crystal token for each package", () => {
    const io: Partial<PipelineSnapshotIo> = {
      readTickets: () => null,
      readBoundary: () => null,
      readCount: () => null,
      readCrystalToken: () => CRYSTAL_TOKEN_COMPLETE,
    };

    const snapshot = readPipelineSnapshot({
      root: "/ws",
      plan: plan(["make"]),
      workspace: workspace([packageEntry("pkg-a")]),
      io,
    });

    assert.equal(snapshot.packages[0]?.crystalToken, CRYSTAL_TOKEN_COMPLETE);
  });

  // @verifies C001
  it("stores every non-COMPLETE token unchanged", () => {
    for (const token of ["--", "C?", "C1"]) {
      const io: Partial<PipelineSnapshotIo> = {
        readTickets: () => null,
        readBoundary: () => null,
        readCount: () => null,
        readCrystalToken: () => token,
      };

      const snapshot = readPipelineSnapshot({
        root: "/ws",
        plan: plan(["make"]),
        workspace: workspace([packageEntry("pkg-a")]),
        io,
      });

      assert.equal(snapshot.packages[0]?.crystalToken, token);
      assert.notEqual(snapshot.packages[0]?.crystalToken, CRYSTAL_TOKEN_COMPLETE);
    }
  });

  // @verifies C001
  it("reads the real README and status through the default reader", () => {
    const root = mkdtempSync(join(tmpdir(), "px483-snapshot-"));
    try {
      const pkg: WorkspacePackage = {
        id: "pkg-a",
        name: "pkg-a",
        path: ".",
        directory: root,
        ticketsPath: join(root, "Tickets.json"),
      };
      const read = (): string | undefined =>
        readPipelineSnapshot({
          root,
          plan: plan(["make"]),
          workspace: workspace([pkg]),
        }).packages[0]?.crystalToken;

      assert.equal(read(), "--");

      writeFileSync(join(root, "README.md"), "# Package\n", "utf8");
      writeFileSync(
        join(root, "CRYSTALIZE-Status.json"),
        JSON.stringify({ steps: { "3": "done" }, runs: 1 }),
        "utf8",
      );
      assert.equal(read(), CRYSTAL_TOKEN_COMPLETE);

      writeFileSync(join(root, "README.md"), "# <::TEMPLATE-README::>\n", "utf8");
      assert.notEqual(read(), CRYSTAL_TOKEN_COMPLETE);

      writeFileSync(join(root, "README.md"), "# <::README-RESIDUE::>\n", "utf8");
      assert.equal(read(), "C1");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
describe("PX-515 crystalize freshness", () => {
  it("accepts a completed status with residue markers when newer than changes", () => {
    const status = { steps: { "3": "done" }, updated_at: "2026-12-14T10:00:00Z" };
    assert.equal(isCrystalizeArtifactFresh({
      hasReadme: true,
      readmeText: "# Doc\n<::README-RESIDUE::>\n",
      status,
      changedAtMs: Date.parse("2026-12-14T09:00:00Z"),
    }), true);
  });

  it("rejects TEMPLATE markers, absent README, incomplete status and stale completion", () => {
    const status = { steps: { "3": "done" }, updated_at: "2026-12-14T10:00:00Z" };
    assert.equal(isCrystalizeArtifactFresh({
      hasReadme: true,
      readmeText: "# Doc\n<::TEMPLATE-README::>\n",
      status,
      changedAtMs: Date.parse("2026-12-14T09:00:00Z"),
    }), false);
    assert.equal(isCrystalizeArtifactFresh({
      hasReadme: false,
      readmeText: "",
      status,
      changedAtMs: 0,
    }), false);
    assert.equal(isCrystalizeArtifactFresh({
      hasReadme: true,
      readmeText: "# Doc\n",
      status: { steps: { "3": "pending" }, updated_at: "2026-12-14T10:00:00Z" },
      changedAtMs: 0,
    }), false);
    assert.equal(isCrystalizeArtifactFresh({
      hasReadme: true,
      readmeText: "# Doc\n",
      status,
      changedAtMs: Date.parse("2026-12-14T11:00:00Z"),
    }), false);
  });

  // @verifies C007
  it("invalidates freshness when Tickets, boundary, RFC, graph or dirs-tree changed after crystalize", () => {
// [::TICKET::] PX-536 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-536 --for-spec --no-implementation-order`.
    const root = mkdtempSync(join(tmpdir(), "px536-fresh-"));
    try {
      const pkg: WorkspacePackage = {
        id: "pkg-a",
        name: "pkg-a",
        path: ".",
        directory: root,
        ticketsPath: join(root, "Tickets.json"),
      };
      writeFileSync(join(root, "README.md"), "# Doc\n", "utf8");
      writeFileSync(
        join(root, "CRYSTALIZE-Status.json"),
        JSON.stringify({ steps: { "3": "done" }, completed_at: "2026-12-14T10:00:00Z" }),
        "utf8",
      );
      writeFileSync(join(root, "Tickets.json"), JSON.stringify(reviewedTickets()), "utf8");
      writeFileSync(join(root, "RFC.md"), "# RFC\n", "utf8");
      writeFileSync(join(root, "RFC-GRAPH.json"), "{}\n", "utf8");
      writeFileSync(join(root, "RFC-Dirs-Tree.json"), "{}\n", "utf8");
      const earlier = new Date("2026-12-14T09:00:00Z");
      const later = new Date("2026-12-14T11:00:00Z");
      const inputs = [
        "README.md",
        "Tickets.json",
        "RFC.md",
        "RFC-GRAPH.json",
        "RFC-Dirs-Tree.json",
      ];
      for (const name of inputs) utimesSync(join(root, name), earlier, earlier);
      const readFresh = (): boolean | undefined =>
        readPipelineSnapshot({
          root,
          plan: plan(["make"]),
          workspace: workspace([pkg]),
        }).packages[0]?.crystalFresh;

      assert.equal(readFresh(), true);
      for (const name of ["Tickets.json", "RFC.md", "RFC-GRAPH.json", "RFC-Dirs-Tree.json"]) {
        utimesSync(join(root, name), later, later);
        assert.equal(readFresh(), false, `${name} newer than completion must be stale`);
        utimesSync(join(root, name), earlier, earlier);
        assert.equal(readFresh(), true);
      }

      const boundary = join(root, ".conver-boundary.json");
      writeFileSync(boundary, "{}\n", "utf8");
      utimesSync(boundary, later, later);
      assert.equal(readFresh(), false, "boundary newer than completion must be stale");
      assert.equal(isCrystalizeArtifactFresh({
        hasReadme: true,
        readmeText: "# Doc\n",
        status: { steps: { "3": "done" }, updated_at: "2026-12-14T10:00:00Z" },
        changedAtMs: Number.POSITIVE_INFINITY,
      }), false, "an unreadable input instant must invalidate freshness");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("C004 keeps freshness when only mtimes change and invalidates when semantic content changes", () => {
    const root = mkdtempSync(join(tmpdir(), "px537-snapshot-fresh-"));
    try {
      const pkg: WorkspacePackage = {
        id: "pkg-a",
        name: "pkg-a",
        path: ".",
        directory: root,
        ticketsPath: join(root, "Tickets.json"),
      };
      writeFileSync(join(root, "README.md"), "# Doc\n", "utf8");
      writeFileSync(join(root, "Tickets.json"), JSON.stringify(reviewedTickets()), "utf8");
      writeFileSync(join(root, "RFC.md"), "# RFC\n", "utf8");
      writeFileSync(join(root, "RFC-GRAPH.json"), "{}\n", "utf8");
      writeFileSync(join(root, "RFC-Dirs-Tree.json"), "{}\n", "utf8");
      writeFileSync(join(root, ".conver-boundary.json"), JSON.stringify({
        version: 1,
        packageId: "pkg-a",
        ticketSetDigest: computeCrystalInputDigests({
          packageDirectory: root,
          ticketsPath: pkg.ticketsPath,
          status: null,
        }).tickets,
        consolidate: { status: "COMPLETE", startedAt: "2026-12-14T10:00:00Z", finishedAt: "2026-12-14T10:00:01Z" },
        find: { status: "COMPLETE", startedAt: "2026-12-14T10:00:02Z", finishedAt: "2026-12-14T10:00:03Z" },
      }), "utf8");
      const status = { steps: { "3": "done" }, completed_at: "2026-12-14T10:00:00Z", runs: 1 };
      const digests = computeCrystalInputDigests({
        packageDirectory: root,
        ticketsPath: pkg.ticketsPath,
        status,
      });
      writeFileSync(
        join(root, "CRYSTALIZE-Status.json"),
        JSON.stringify({ ...status, input_digests: digests }),
        "utf8",
      );
      const later = new Date("2026-12-26T10:30:00Z");
      for (const name of ["Tickets.json", ".conver-boundary.json", "RFC.md", "RFC-GRAPH.json", "RFC-Dirs-Tree.json"]) {
        utimesSync(join(root, name), later, later);
      }
      const readFresh = (): boolean | undefined =>
        readPipelineSnapshot({
          root,
          plan: plan(["make"]),
          workspace: workspace([pkg]),
        }).packages[0]?.crystalFresh;
      assert.equal(readFresh(), true);
      writeFileSync(join(root, "RFC.md"), "# RFC changed\n", "utf8");
      assert.equal(readFresh(), false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("exposes completionInstant and fresh through PipelineSnapshotIo", () => {
    const io: Partial<PipelineSnapshotIo> = {
      readTickets: () => reviewedTickets(),
      readBoundary: () => null,
      readCount: () => null,
      readCrystalToken: () => "C1",
      readCrystalFreshness: () => ({ completionInstant: 1234, fresh: true }),
    };
    const snapshot = readPipelineSnapshot({
      root: "/ws",
      plan: plan(["crystalize"], ["drill"]),
      workspace: workspace([packageEntry("pkg-a")]),
      io,
    });
    assert.equal(snapshot.packages[0]?.crystalCompletionInstant, 1234);
    assert.equal(snapshot.packages[0]?.crystalFresh, true);
  });
});

// @verifies C003 — bounded retry for transient empty or malformed Tickets.json
describe("readTicketsFile retry behavior", () => {
  it("retries a transient empty read and returns the valid snapshot", () => {
    const directory = mkdtempSync(join(tmpdir(), "snapshot-retry-"));
    const ticketsPath = join(directory, "Tickets.json");
    writeFileSync(ticketsPath, "");
    let attempts = 0;
    const parsed = readTicketsFile(ticketsPath, {
      attempts: 3,
      delayMs: 0,
      sleep: () => {},
      readFile: () => {
        attempts += 1;
        return attempts < 3 ? "" : JSON.stringify(reviewedTickets());
      },
    });
    assert.strictEqual(parsed?.phases.length, 1);
    assert.strictEqual(attempts, 3);
  });

  it("throws TICKETS_UNREADABLE after bounded attempts for persistent invalid JSON", () => {
    const directory = mkdtempSync(join(tmpdir(), "snapshot-invalid-"));
    const ticketsPath = join(directory, "Tickets.json");
    writeFileSync(ticketsPath, "{broken");
    assert.throws(
      () => readTicketsFile(ticketsPath, { attempts: 2, delayMs: 0, sleep: () => {} }),
      (error: unknown) =>
        error instanceof PipelineSnapshotError && error.code === "TICKETS_UNREADABLE",
    );
  });

  it("returns null for a missing Tickets.json without retrying", () => {
    const directory = mkdtempSync(join(tmpdir(), "snapshot-missing-"));
    const ticketsPath = join(directory, "Tickets.json");
    let attempts = 0;
    const parsed = readTicketsFile(ticketsPath, {
      sleep: () => {},
      readFile: () => {
        attempts += 1;
        return "";
      },
    });
    assert.strictEqual(parsed, null);
    assert.strictEqual(attempts, 0);
  });
});


// @verifies C001
// [::TICKET::] PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-529 --for-spec --no-implementation-order`.
describe("residue lifecycle snapshot seam", () => {
  it("attaches the lifecycle summary returned by the io seam", () => {
    const summary = {
      activeIds: ["RSD-aaaaaaaaaaaa"],
      states: { "RSD-aaaaaaaaaaaa": "OPEN_WORK" },
      findings: [],
      fingerprint: "rf-open",
      needsResolution: false,
      pendingRetirementIds: [],
      openTicketKeys: ["P0-1"],
    };
    const io: Partial<PipelineSnapshotIo> = {
      readTickets: () => reviewedTickets(),
      readBoundary: () => null,
      readCount: () => null,
      readCrystalToken: () => "C1",
      readResidueLifecycle: () => summary,
    };
    const snapshot = readPipelineSnapshot({
      root: "/ws",
      plan: plan(["crystalize"], ["drill"]),
      workspace: workspace([packageEntry("pkg-a")]),
      io,
    });
    assert.deepEqual(snapshot.packages[0]?.residueLifecycle, summary);
  });
});


// @verifies C001
describe("residue lifecycle default snapshot reader", () => {
  it("reads active residue markers and lifecycle state from package files", () => {
    const directory = mkdtempSync(join(tmpdir(), "snapshot-residue-"));
    try {
      writeFileSync(
        join(directory, "README.md"),
        [
          "# Package",
          "",
          "## L4S ECN marking and CE observation",
          "",
          "<::README-RESIDUE::>",
          "<!-- crystalize-residue: id=RSD-2dcc52583d7b level=package layer=interface element=l4s-ect1-marking -->",
          "Evidence",
          "",
        ].join("\n"),
      );
      writeFileSync(
        join(directory, "Tickets.json"),
        JSON.stringify({
          title: "fixture",
          round: 1,
          metadata: { source: "fixture", generatedAt: "2026-01-01" },
          phases: [{
            id: 1,
            name: "P1",
            tickets: [{
              id: 24,
              phaseId: 1,
              status: "reviewed",
              title: "carrier",
              residueIds: ["RSD-2dcc52583d7b"],
            }],
          }],
        }),
      );
      const entry: WorkspacePackage = {
        id: "pkg-a",
        name: "pkg-a",
        path: "pkg-a",
        directory,
        ticketsPath: join(directory, "Tickets.json"),
        seedRequired: true,
      };
      const snapshot = readPipelineSnapshot({
        root: directory,
        plan: plan(["crystalize"], ["drill"]),
        workspace: workspace([entry]),
        io: { readBoundary: () => null, readCount: () => null },
      });
      const lifecycle = snapshot.packages[0]?.residueLifecycle;
      assert.deepEqual(lifecycle?.activeIds, ["RSD-2dcc52583d7b"]);
      assert.equal(lifecycle?.states["RSD-2dcc52583d7b"], "ATTEMPTED_UNRESOLVED");
      assert.equal(lifecycle?.needsResolution, true);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
