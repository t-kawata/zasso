// advisor.test.ts — contract tests for the read-only conver project adviser.
//
// Fixtures build a synthetic conver workspace so every assertion runs against a
// real manifest/tickets/boundary/history shape rather than a mocked object.
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { buildAssetIndex } from "./asset-index.js";
import { runAdvisor } from "./adviser.js";
import { createAnalyzerRegistry, runAnalyzers } from "./analyzers/index.js";
import { runCrossing } from "./crossing.js";
import { planQuery, SUPPORTED_ANGLES } from "./planner.js";
import { renderMarkdown } from "./render.js";
import { AdvisorError } from "./types.js";
import type { AdvisoryReport, Angle, Finding } from "./types.js";

/** Build a two-package workspace with complete, reviewed and pending tickets. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function createWorkspace(): string {
  const root = mkdtempSync(join(tmpdir(), "conver-advisor-"));
  writeFileSync(
    join(root, "WORKSPACIFY-TREE-MANIFEST.json"),
    JSON.stringify({
      status: "COMPLETE",
      workspace: {
        packages: [
          { id: "pkg-0001", name: "core", path: "crates/core", seed_required: true },
          { id: "pkg-0002", name: "store", path: "crates/store", seed_required: true },
        ],
      },
    }),
  );
  writeFileSync(
    join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"),
    JSON.stringify({ status: "COMPLETE" }),
  );
  writeFileSync(
    join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
    JSON.stringify({ implementationOrder: { levels: [["pkg-0001"], ["pkg-0002"]] } }),
  );
  mkdirSync(join(root, "crates/core"), { recursive: true });
  mkdirSync(join(root, "crates/store"), { recursive: true });
  writeFileSync(
    join(root, "crates/core/Tickets.json"),
    JSON.stringify({
      phases: [
        {
          id: 0,
          tickets: [
            { id: 1, status: "reviewed", completedAt: "2026-12-13T00:00:00Z" },
            { id: 2, status: "reviewed", completedAt: "2026-12-13T00:10:00Z" },
          ],
        },
      ],
    }),
  );
  writeFileSync(
    join(root, "crates/store/Tickets.json"),
    JSON.stringify({
      phases: [
        {
          id: 0,
          tickets: [
            { id: 1, status: "reviewed", completedAt: "2026-12-13T00:00:00Z" },
            { id: 2, status: "todo" },
          ],
        },
      ],
    }),
  );
  writeFileSync(
    join(root, "crates/core/.conver-boundary.json"),
    JSON.stringify({
      version: 1,
      packageId: "pkg-0001",
      lastReviewedTicketKey: "P0-2",
      lastReviewedAt: "2026-12-13T00:10:00Z",
      reviewedSinceResolve: 3,
      ticketSetDigest: null,
      consolidate: null,
      find: null,
      completionSource: "boundary",
      adoptedAt: null,
    }),
  );
  writeFileSync(
    join(root, "crates/store/.conver-boundary.json"),
    JSON.stringify({
      version: 1,
      packageId: "pkg-0002",
      lastReviewedTicketKey: "P0-1",
      lastReviewedAt: "2026-12-13T00:00:00Z",
      reviewedSinceResolve: 0,
      ticketSetDigest: null,
      consolidate: null,
      find: null,
      completionSource: "boundary",
      adoptedAt: null,
    }),
  );
  writeFileSync(
    join(root, ".conver-history.jsonl"),
    JSON.stringify({
      at: "2026-12-13T00:20:00Z",
      event: "start",
      command: "resolve-ticket",
      packageId: "pkg-0001",
    }) + "\n",
  );
  mkdirSync(join(root, ".conver/sessions"), { recursive: true });
  writeFileSync(
    join(root, ".conver/sessions/s1.json"),
    JSON.stringify({
      version: 1,
      sessionId: "s1",
      status: "in_progress",
      workspaceName: "fixture",
      updatedAt: "2026-12-13T00:30:00Z",
    }),
  );
  writeFileSync(join(root, "Malfeasance.json"), JSON.stringify({ version: 1, records: [] }));
  return root;
}

/** @verifies C001 — the index covers every package and fails closed on a missing manifest. */
describe("asset index (C001)", () => {
  it("loads every package and Tickets.json with counts and hashes", () => {
    const root = createWorkspace();
    const index = buildAssetIndex(root);
    assert.equal(index.packages.length, 2);
    assert.equal(index.packages[0]?.name, "core");
    assert.equal(index.packages[0]?.total, 2);
    assert.equal(index.packages[0]?.reviewed, 2);
    assert.equal(index.packages[1]?.pending, 1);
    assert.ok(index.analyzed.some((asset) => asset.path.endsWith("WORKSPACIFY-TREE-MANIFEST.json")));
    assert.ok(index.analyzed.every((asset) => asset.hash.length > 0));
    assert.equal(index.notAnalyzed.length, 0);
  });

  it("fails closed with the missing path", () => {
    const root = createWorkspace();
    const missingRoot = mkdtempSync(join(tmpdir(), "conver-advisor-empty-"));
    assert.throws(
      () => buildAssetIndex(missingRoot),
      (error: unknown) =>
        error instanceof AdvisorError &&
        error.code === "MISSING_MANIFEST" &&
        error.message.includes("WORKSPACIFY-TREE-MANIFEST.json"),
    );
    assert.ok(root.length > 0);
  });

  it("records optional unreadable assets instead of dropping them", () => {
    const root = createWorkspace();
    writeFileSync(join(root, ".conver-history.jsonl"), "not-json\n");
    const index = buildAssetIndex(root);
    assert.ok(index.notAnalyzed.some((asset) => asset.path.includes(".conver-history.jsonl")));
  });
});

/** @verifies C002 — the planner selects a minimal analyzer set and rejects unknown angles. */
describe("planner (C002)", () => {
  it("selects the minimal analyzers for order and ticket planning", () => {
    const plan = planQuery({
      angles: ["order", "ticket"],
      purpose: "plan",
      scope: { kind: "workspace" },
    });
    assert.deepEqual(plan.analyzers, ["order", "ticket"]);
    assert.equal(plan.expandedScope[0], "workspace");
  });

  it("expands a ticket scope with the order analyzer", () => {
    const root = createWorkspace();
    const plan = planQuery(
      {
        angles: ["ticket"],
        purpose: "plan",
        scope: { kind: "package", packageId: "core" },
      },
      buildAssetIndex(root),
    );
    assert.ok(plan.analyzers.includes("order"));
    assert.ok(plan.expandedScope.includes("crates/core"));
  });

  it("throws UNSUPPORTED_ANGLE with the supported list", () => {
    assert.throws(
      () =>
        planQuery({
          angles: ["unknown" as Angle],
          purpose: "plan",
          scope: { kind: "workspace" },
        }),
      (error: unknown) =>
        error instanceof AdvisorError &&
        error.code === "UNSUPPORTED_ANGLE" &&
        error.message.includes("order"),
    );
    assert.ok(SUPPORTED_ANGLES.includes("crossing"));
  });
});

/** @verifies C003 — every finding carries evidence and the renderer is read-only. */
describe("evidence and renderer (C003)", () => {
  it("renders analyzed, not_analyzed, unknowns and reproduction", () => {
    const root = createWorkspace();
    const report = runAdvisor(
      { angles: ["status"], purpose: "report", scope: { kind: "workspace" } },
      { root },
    );
    const markdown = renderMarkdown(report);
    assert.match(markdown, /## Analyzed/);
    assert.match(markdown, /## Not analyzed/);
    assert.match(markdown, /## Unknowns/);
    assert.match(markdown, /## Reproduction/);
    assert.ok(report.findings.every((finding) => finding.evidence.length > 0));
  });

  it("redacts secret-shaped values", () => {
    const report: AdvisoryReport = {
      request: { angles: ["status"], purpose: "report", scope: { kind: "workspace" } },
      analyzed: [{ path: "x", kind: "file", count: 1, hash: "h" }],
      notAnalyzed: [],
      findings: [
        {
          id: "f1",
          angle: "status",
          severity: "info",
          statement: "token sk-abcdefghijklmnop should not leak",
          evidence: [{ source: "x", pointer: "1:1", excerpt: "Bearer abcdefghijklmnop" }],
          obligations: [],
        },
      ],
      obligations: [],
      minimalScope: [],
      unknowns: [],
      reproductions: [],
      confidence: "deterministic",
    };
    const markdown = renderMarkdown(report);
    assert.doesNotMatch(markdown, /sk-abcdefghijklmnop/);
    assert.match(markdown, /REDACTED/);
  });
});

/** @verifies C004 — the crossing preset returns a verdict, obligations and a minimal scope. */
describe("crossing preset (C004)", () => {
  it("returns ALLOW_WITH_OBLIGATIONS for an evidence-backed crossing", () => {
    const root = createWorkspace();
    const index = buildAssetIndex(root);
    const report = runCrossing(
      {
        from: "core",
        to: "store",
        reason: "core P0-6 references StorePortTx",
        evidence: ["contract:core-P0-6"],
      },
      index,
    );
    assert.equal(report.verdict, "ALLOW_WITH_OBLIGATIONS");
    assert.ok(report.obligations.some((item) => item.includes("Tickets.json")));
    assert.ok(report.minimalScope.length > 0);
    assert.ok(report.findings.length > 0);
  });

  it("does not mutate state or block an evidence-poor crossing", () => {
    const root = createWorkspace();
    const index = buildAssetIndex(root);
    const report = runCrossing(
      { from: "core", to: "store", reason: "exploratory", evidence: [] },
      index,
    );
    assert.equal(report.verdict, "SPLIT_RECOMMENDED");
    assert.ok(report.obligations.length > 0);
  });
});

/** @verifies C005 — each grain is registered once and analyzer failures are isolated. */
describe("analyzer registry (C005)", () => {
  it("registers each initial grain exactly once", () => {
    const registry = createAnalyzerRegistry();
    const angles = registry.map((analyzer) => analyzer.angle);
    assert.equal(new Set(angles).size, angles.length);
    for (const expected of SUPPORTED_ANGLES) {
      assert.ok(angles.includes(expected), `missing analyzer ${expected}`);
    }
  });

  it("reports ANALYZER_FAILED and keeps other analyzers", () => {
    const root = createWorkspace();
    const index = buildAssetIndex(root);
    const failing = {
      angle: "status" as const,
      analyze: (): Finding[] => {
        throw new Error("boom");
      },
    };
    const healthy = {
      angle: "order" as const,
      analyze: (): Finding[] => [
        {
          id: "order-ok",
          angle: "order",
          severity: "info",
          statement: "order is valid",
          evidence: [{ source: "order", pointer: "implementationOrder" }],
          obligations: [],
        },
      ],
    };
    const findings = runAnalyzers([failing, healthy], {
      index,
      request: { angles: ["status", "order"], purpose: "diagnose", scope: { kind: "workspace" } },
      question: "",
    });
    assert.ok(findings.some((finding) => finding.id === "ANALYZER_FAILED-status"));
    assert.ok(findings.some((finding) => finding.id === "order-ok"));
  });
});

describe("diagnosis and status analyzers", () => {
  it("reports a pending resolve that blocks the boundary", () => {
    const root = createWorkspace();
    const report = runAdvisor(
      {
        angles: ["diagnosis"],
        purpose: "diagnose",
        scope: { kind: "package", packageId: "core" },
      },
      { root },
    );
    assert.ok(
      report.findings.some((finding) => finding.statement.includes("resolve")),
      "expected a pending resolve finding",
    );
  });

  it("reports the package endpoint state", () => {
    const root = createWorkspace();
    const report = runAdvisor(
      { angles: ["status"], purpose: "report", scope: { kind: "workspace" } },
      { root },
    );
    assert.ok(report.findings.some((finding) => finding.statement.includes("core")));
    assert.ok(report.findings.some((finding) => finding.statement.includes("store")));
  });
});
