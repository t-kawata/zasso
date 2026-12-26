// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// crystal-convergence-replay.test.ts — replay the crystal/rtx convergence failures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { createScopeWorkspace } from "./advisor/test-fixture.js";
import { snapshotWorkspace, verifyWorkspace } from "./advisor/diff.js";
import { createCommandScope } from "./advisor/scope.js";
import { isPackageEndpoint, readBoundaryState } from "./boundary-state.js";
import { deriveNextPipelineStep, adoptLegacyPipelineState } from "./pipeline-action.js";
import { readPipelineSnapshot } from "./pipeline-snapshot.js";
import { parseStagePlan } from "./stage-plan.js";
import type { TicketsJson } from "./tickets.js";
import {
  computeCrystalInputDigests,
  readCrystalFreshness,
} from "../.claude/scripts/workspacify-order/lib/crystal-freshness.mjs";
import { readCrystalDisplayToken } from "../.claude/scripts/workspacify-order/lib/crystal-completion.mjs";
import {
  computeCanonicalTicketSetDigest,
  computeLegacyTicketSetDigest,
  orderDocumentPhases,
} from "../.claude/scripts/workspacify-order/lib/ticket-set-digest.mjs";
import { writeCrystalPackage } from "../tests/workspacify-order/helpers/crystal-package.mjs";

const COMPLETED_AT = "2026-12-25T20:59:59.428Z";
const LATER = new Date(Date.parse(COMPLETED_AT) + 4 * 60 * 60 * 1000);
const PLAN = parseStagePlan(undefined);

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function pxLastTickets(): TicketsJson {
  return {
    phases: [
      { id: 0, name: "P0", tickets: [{ id: 1, phaseId: 0, status: "reviewed", title: "t" }] },
      { id: -1, name: "PX", tickets: [{ id: 1, phaseId: -1, status: "reviewed", title: "px" }] },
    ],
  } as TicketsJson;
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function writePxLastPackage(directory: string, packageId = "pkg-0001"): TicketsJson {
  writeCrystalPackage(directory, {
    readme: "# Package\n",
    completedAt: COMPLETED_AT,
    writeTickets: false,
    writeBoundary: false,
    statusExtras: {},
  });
  const tickets = pxLastTickets();
  writeFileSync(join(directory, "Tickets.json"), JSON.stringify(tickets, null, 2) + "\n");
  const legacyDigest = computeLegacyTicketSetDigest(tickets);
  writeFileSync(join(directory, ".conver-boundary.json"), JSON.stringify({
    version: 1,
    packageId,
    lastReviewedTicketKey: "P0-1",
    lastReviewedAt: "2026-12-25T20:00:00.000Z",
    reviewedSinceResolve: 0,
    ticketSetDigest: legacyDigest,
    consolidate: {
      status: "COMPLETE",
      startedAt: "2026-12-25T20:00:01.000Z",
      finishedAt: "2026-12-25T20:00:02.000Z",
      addedTicketKeys: [],
    },
    find: {
      status: "COMPLETE",
      startedAt: "2026-12-25T20:00:03.000Z",
      finishedAt: "2026-12-25T20:00:04.000Z",
      addedTicketKeys: [],
    },
    completionSource: "boundary",
    adoptedAt: null,
  }, null, 2) + "\n");
  const statusWithoutDigests = JSON.parse(
    readFileSync(join(directory, "CRYSTALIZE-Status.json"), "utf8"),
  ) as Record<string, unknown>;
  delete statusWithoutDigests.input_digests;
  const digests = computeCrystalInputDigests({
    packageDirectory: directory,
    ticketsPath: join(directory, "Tickets.json"),
    status: statusWithoutDigests,
  });
  writeFileSync(
    join(directory, "CRYSTALIZE-Status.json"),
    JSON.stringify({ ...statusWithoutDigests, input_digests: digests }, null, 2) + "\n",
  );
  for (const name of [
    "README.md",
    "Tickets.json",
    ".conver-boundary.json",
    "CRYSTALIZE-Status.json",
    "RFC.md",
    "RFC-GRAPH.json",
    "RFC-Dirs-Tree.json",
  ]) {
    utimesSync(join(directory, name), LATER, LATER);
  }
  return tickets;
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function replayWorkspace() {
  const fixture = createScopeWorkspace();
  const packages = [
    {
      id: "pkg-0001",
      name: "core",
      path: "crates/core",
      directory: fixture.core,
      ticketsPath: join(fixture.core, "Tickets.json"),
      seedRequired: true,
    },
    {
      id: "pkg-0002",
      name: "store",
      path: "crates/store",
      directory: fixture.store,
      ticketsPath: join(fixture.store, "Tickets.json"),
      seedRequired: true,
    },
  ];
  return { ...fixture, packages, workspace: { root: fixture.root, name: "replay", packages } };
}

test("C001-C004 replay: PX-last package with restored mtime repairs safely and converges fresh", () => {
  const { root, core, store, workspace } = replayWorkspace();
  const pxLast = writePxLastPackage(core, "pkg-0001");
  writeCrystalPackage(store, { completedAt: COMPLETED_AT });
  const scope = createCommandScope(core, "/crystalize-readme");
  const snapshot = snapshotWorkspace(root, scope);
  const backupRoot = join(root, ".conver", "restore-backups", "replay");
  const canonicalTickets = orderDocumentPhases(pxLast) as unknown as TicketsJson;
  writeFileSync(join(core, "Tickets.json"), JSON.stringify(canonicalTickets, null, 2) + "\n");
  const result = verifyWorkspace(snapshot, root, scope, { command: "/crystalize-readme", backupRoot });
  assert.equal(result.violations.some((entry) => entry.path.endsWith("Tickets.json")), false);
  assert.equal(result.acceptedProtectedChanges?.[0]?.kind, "phase-order");
  assert.equal(readBoundaryState(core)?.ticketSetDigest, computeCanonicalTicketSetDigest(canonicalTickets));
  const repairedTickets = JSON.parse(readFileSync(join(core, "Tickets.json"), "utf8")) as TicketsJson;
  assert.equal(isPackageEndpoint(repairedTickets, readBoundaryState(core)), true);
  assert.equal(readCrystalFreshness(core, join(core, "Tickets.json")).fresh, true);

  const pipelineSnapshot = readPipelineSnapshot({ root, plan: PLAN, workspace });
  assert.equal(pipelineSnapshot.packages[0]?.endpoint, true);
  assert.equal(pipelineSnapshot.packages[0]?.crystalFresh, true);
  assert.equal(pipelineSnapshot.packages[1]?.endpoint, true);
  assert.equal(readCrystalDisplayToken(core), "💎");
  assert.equal(readCrystalDisplayToken(store), "💎");
  const adopted = adoptLegacyPipelineState({ snapshot: pipelineSnapshot, budget: 10 });
  const step = deriveNextPipelineStep(pipelineSnapshot, adopted);
  assert.deepEqual(step.action, { kind: "complete", reason: "workspace-complete" });
});

test("C001-C004 replay: rtx package pair with legacy boundary digests repairs and converges", () => {
  const { root, core, store, workspace } = replayWorkspace();
  writePxLastPackage(core, "pkg-0001");
  writePxLastPackage(store, "pkg-0002");
  for (const directory of [core, store]) {
    const tickets = JSON.parse(readFileSync(join(directory, "Tickets.json"), "utf8")) as TicketsJson;
    const canonical = orderDocumentPhases(tickets);
    const scope = createCommandScope(directory, "/crystalize-readme");
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(directory, "Tickets.json"), JSON.stringify(canonical, null, 2) + "\n");
    const result = verifyWorkspace(snapshot, root, scope, {
      command: "/crystalize-readme",
      backupRoot: join(root, ".conver", "restore-backups", "rtx-replay"),
    });
    assert.equal(result.violations.length, 0);
    const freshness = readCrystalFreshness(directory, join(directory, "Tickets.json"));
    assert.equal(freshness.fresh, true, `${directory}: ${JSON.stringify(freshness)}`);
  }
  const pipelineSnapshot = readPipelineSnapshot({ root, plan: PLAN, workspace });
  const adopted = adoptLegacyPipelineState({ snapshot: pipelineSnapshot, budget: 10 });
  assert.deepEqual(deriveNextPipelineStep(pipelineSnapshot, adopted).action, {
    kind: "complete",
    reason: "workspace-complete",
  });
});

test("C004-C006 amend-added ticket marks only the affected package incomplete until repaired", () => {
  const { root, core, store, workspace } = replayWorkspace();
  writeCrystalPackage(core, { completedAt: COMPLETED_AT });
  writeCrystalPackage(store, { completedAt: COMPLETED_AT });
  const before = readPipelineSnapshot({ root, plan: PLAN, workspace });
  assert.equal(before.packages.every((pkg) => pkg.endpoint && pkg.crystalFresh), true);

  const amended = JSON.parse(readFileSync(join(core, "Tickets.json"), "utf8")) as TicketsJson;
  amended.phases[0]!.tickets.push({ id: 2, phaseId: -1, status: "todo", title: "amend-added" });
  writeFileSync(join(core, "Tickets.json"), JSON.stringify(amended, null, 2) + "\n");

  const after = readPipelineSnapshot({ root, plan: PLAN, workspace });
  assert.equal(after.packages[0]?.endpoint, false);
  assert.equal(after.packages[0]?.crystalFresh, false);
  assert.equal(after.packages[1]?.endpoint, true);
  assert.equal(after.packages[1]?.crystalFresh, true);
  assert.equal(readCrystalDisplayToken(core), "C?");
  assert.equal(readCrystalDisplayToken(store), "💎");
  const adopted = adoptLegacyPipelineState({ snapshot: after, budget: 10 });
  assert.deepEqual(deriveNextPipelineStep(after, adopted).action, { kind: "implement" });
});

test("C004 forced boundary timestamp-only update keeps freshness and display diamond", () => {
  const { core } = replayWorkspace();
  writeCrystalPackage(core, { completedAt: COMPLETED_AT });
  const boundaryPath = join(core, ".conver-boundary.json");
  const boundary = JSON.parse(readFileSync(boundaryPath, "utf8")) as {
    consolidate: { startedAt: string; finishedAt: string };
  };
  boundary.consolidate.startedAt = "2026-12-26T00:00:00.000Z";
  boundary.consolidate.finishedAt = "2026-12-26T00:00:01.000Z";
  writeFileSync(boundaryPath, JSON.stringify(boundary, null, 2) + "\n");
  utimesSync(boundaryPath, LATER, LATER);
  assert.equal(readCrystalFreshness(core, join(core, "Tickets.json")).fresh, true);
  assert.equal(readCrystalDisplayToken(core), "💎");
  assert.equal(statSync(boundaryPath).mtimeMs > Date.parse(COMPLETED_AT), true);
});
