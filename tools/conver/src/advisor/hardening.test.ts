// hardening.test.ts — Red tests for the PX-510 adviser hardening.
//
// Every test builds a synthetic two-package conver workspace with the real
// manifest, Tickets.json, boundary, history, session, stub and source shapes so
// the assertion fails on behavior rather than on a missing fixture field.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { buildAssetIndex } from "./asset-index.js";
import { runAdvisor } from "./adviser.js";
import { main, parseAdvisorArgs } from "./cli.js";
import { runCrossing } from "./crossing.js";
import { renderMarkdown } from "./render.js";
import type { AdvisoryReport, Finding } from "./types.js";
import { AdvisorError } from "./types.js";

// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
interface HardeningWorkspace {
  readonly root: string;
  readonly core: string;
  readonly store: string;
}

/** A ticket that carries a contract, a boundary unit and a cross-package formula. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function reviewedTicket(id: number, title: string): Record<string, unknown> {
  return {
    id,
    phaseId: 0,
    title,
    status: "reviewed",
    completedAt: "2026-12-13T00:00:00Z",
    scope: ["change-path: src/api/mod.rs"],
    contracts: [
      {
        id: "C001",
        sourceEdge: "N0001→N0002",
        precondition: "core is selected",
        postcondition: "boundary-001 is published",
        invariant: "the counterpart stays pkg-0002",
      },
    ],
    testUnit: ["UT: C001 accepts the core contract"],
    testIntegration: [],
    distribution: {
      units: [
        {
          unitId: "ctr-boundary-001",
          kind: "contract",
          role: null,
          obligation: {
            mode: "obligation",
            relation: "carries",
            subject: "boundary-001",
            direction: "provides",
            counterpart: "pkg-0002",
          },
          placement: { nodeIds: ["N0002"], paths: ["src/api"] },
        },
      ],
    },
    formulaObligations: [
      {
        id: "fx-store-score",
        body: "score = fee / weight",
        origin: { path: "SYSTEM-DESIGN.md", line: 10, quote: "store score" },
        implementation: {
          path: "crates/store/src/scoring.rs",
          symbol: "crates/store/src/scoring.rs#node_score",
          kind: "function",
        },
        design: { class: "formula", how: "store ranks candidates" },
      },
    ],
  };
}

/** Build the two-package workspace the hardening tests share. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function createHardeningWorkspace(): HardeningWorkspace {
  const root = mkdtempSync(join(tmpdir(), "conver-advisor-hardening-"));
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
  writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
  writeFileSync(
    join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
    JSON.stringify({ implementationOrder: { levels: [["pkg-0001"], ["pkg-0002"]] } }),
  );
  const core = join(root, "crates", "core");
  const store = join(root, "crates", "store");
  for (const directory of [core, store, join(core, "src"), join(store, "src"), join(root, "docs")]) {
    mkdirSync(directory, { recursive: true });
  }
  writeFileSync(
    join(core, "Tickets.json"),
    JSON.stringify({ phases: [{ id: 0, tickets: [reviewedTicket(1, "Publish boundary-001")] }] }),
  );
  writeFileSync(
    join(store, "Tickets.json"),
    JSON.stringify({
      phases: [
        {
          id: 0,
          tickets: [
            {
              id: 1,
              phaseId: 0,
              title: "Consume boundary-001",
              status: "planned",
              contracts: [
                {
                  id: "C900",
                  sourceEdge: "N0002→N0001",
                  precondition: "boundary-001 is available",
                  postcondition: "store consumes it",
                  invariant: "no local copy",
                },
              ],
              testUnit: ["UT: C900 consumes the published boundary"],
            },
          ],
        },
      ],
    }),
  );
  writeFileSync(
    join(core, ".conver-boundary.json"),
    JSON.stringify({
      version: 1,
      packageId: "pkg-0001",
      lastReviewedTicketKey: "P0-1",
      lastReviewedAt: "2026-12-13T00:00:00Z",
      reviewedSinceResolve: 3,
      ticketSetDigest: null,
      consolidate: null,
      find: null,
      completionSource: "boundary",
      adoptedAt: null,
    }),
  );
  writeFileSync(
    join(store, ".conver-boundary.json"),
    JSON.stringify({
      version: 1,
      packageId: "pkg-0002",
      lastReviewedTicketKey: null,
      lastReviewedAt: null,
      reviewedSinceResolve: 2,
      ticketSetDigest: null,
      consolidate: null,
      find: null,
      completionSource: "boundary",
      adoptedAt: null,
    }),
  );
  writeFileSync(
    join(core, ".conver-history.jsonl"),
    JSON.stringify({
      v: 1,
      runId: "run-core-resolve",
      event: "start",
      command: "resolve-ticket",
      stage: "resolve",
      packageId: "pkg-0001",
      at: "2026-12-13T00:20:00Z",
    }) + "\n",
  );
  writeFileSync(
    join(core, "src", "stub.rs"),
    "// [::STUB::] P0-1: replace the placeholder\npub fn placeholder() {}\n",
  );
  writeFileSync(
    join(store, "src", "port.rs"),
    "// StorePortTx is the transaction surface.\npub struct StorePortTx {\n    pub id: u64,\n}\n",
  );
  writeFileSync(join(root, "docs", "design.md"), "The store mentions StorePortTx from core.\n");
  mkdirSync(join(root, ".claude", "scripts"), { recursive: true });
  writeFileSync(
    join(root, ".claude", "scripts", "tool.js"),
    "// [::STUB::] MUST RESOLVE: tooling marker\nexport const value = 1;\n",
  );
  mkdirSync(join(root, ".conver", "sessions"), { recursive: true });
  writeFileSync(
    join(root, ".conver", "workspace.lock"),
    JSON.stringify({ pid: 4242, startedAt: "2026-12-13T00:00:00Z", heartbeatAt: "2026-12-13T00:01:00Z" }),
  );
  writeFileSync(
    join(root, ".conver", "sessions", "s1.json"),
    JSON.stringify({
      version: 1,
      sessionId: "s1",
      workspaceRoot: ["", "Users", "other", "shyme", "fixture"].join("/"),
      workspaceName: "fixture",
      status: "in_progress",
      updatedAt: "2026-12-13T00:30:00Z",
      watcherBackoff: { consecutiveFailures: 4 },
    }),
  );
  writeFileSync(join(root, "Malfeasance.json"), JSON.stringify({ version: 1, records: [] }));
  execFileSync("git", ["init", "-q"], { cwd: root, stdio: ["ignore", "ignore", "ignore"] });
  execFileSync("git", ["add", "."], { cwd: root, stdio: ["ignore", "ignore", "ignore"] });
  execFileSync(
    "git",
    ["-c", "user.email=fixture@example.invalid", "-c", "user.name=fixture", "commit", "-q", "-m", "fixture"],
    { cwd: root, stdio: ["ignore", "ignore", "ignore"] },
  );
  writeFileSync(join(store, "src", "port.rs"), "// StorePortTx changed after the fixture commit.\npub struct StorePortTx;\n");
  return { root, core, store };
}

/** All statements from one report. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function statements(report: AdvisoryReport): string {
  return report.findings.map((finding: Finding) => finding.statement).join("\n");
}

/** Run one advice request against a fixture. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function advise(root: string, args: readonly string[]): AdvisoryReport {
  const parsed = parseAdvisorArgs(args);
  assert.equal(parsed.kind, "advice");
  if (parsed.kind !== "advice") throw new Error("expected advice");
  return runAdvisor(parsed.request, { root });
}

/** @verifies C001 — scope closure selects only matching packages. */
describe("PX-510 scope closure", () => {
  it("selects only the named package and rejects empty selectors", () => {
    const { root } = createHardeningWorkspace();
    const report = advise(root, ["--angle=status", "--purpose=report", "--scope=package:core"]);
    const text = statements(report);
    assert.match(text, /core/);
    assert.doesNotMatch(text, /store: endpoint/);
    assert.throws(
      () => parseAdvisorArgs(["--angle=status", "--scope=package:"]),
      (error: unknown) => error instanceof AdvisorError && error.code === "INVALID_SCOPE",
    );
  });

  it("accepts a workspace-relative file scope and a glob scope", () => {
    const { root } = createHardeningWorkspace();
    const fileReport = advise(root, [
      "--angle=status",
      "--purpose=report",
      "--scope=file:crates/core/src/stub.rs",
    ]);
    assert.match(statements(fileReport), /core/);
    assert.doesNotMatch(statements(fileReport), /store: endpoint/);
    const globReport = advise(root, ["--angle=status", "--purpose=report", "--scope=glob:crates/core/**"]);
    assert.match(statements(globReport), /core/);
    assert.doesNotMatch(statements(globReport), /store: endpoint/);
    const emptyGlob = advise(root, ["--angle=status", "--purpose=report", "--scope=glob:nope/**"]);
    assert.doesNotMatch(statements(emptyGlob), /core: endpoint|store: endpoint/);
  });
});

/** @verifies C002 — package-wide assets are indexed and scoped. */
describe("PX-510 package-scoped facts", () => {
  it("returns only the selected package's contracts and keeps the report small", () => {
    const { root } = createHardeningWorkspace();
    const report = advise(root, ["--angle=contract", "--purpose=review", "--scope=package:core"]);
    const text = statements(report);
    assert.match(text, /P0-1\/C001/);
    assert.doesNotMatch(text, /P0-1\/C900/);
    assert.ok(report.findings.length < 20, `findings=${report.findings.length}`);
  });

  it("reports a focused ticket with its title, distribution counterpart and formula path", () => {
    const { root } = createHardeningWorkspace();
    const report = advise(root, [
      "--angle=ticket",
      "--purpose=understand",
      "--scope=package:core",
      "--question=P0-1",
    ]);
    const text = statements(report);
    assert.match(text, /Publish boundary-001/);
    assert.match(text, /pkg-0002|boundary-001/);
    assert.match(text, /crates\/store\/src\/scoring\.rs/);
  });

  it("warns when an earlier package has a pending resolve even with zero pending tickets", () => {
    const { root } = createHardeningWorkspace();
    const report = advise(root, ["--angle=order", "--purpose=plan", "--scope=package:store"]);
    assert.match(statements(report), /core.*pending resolve|pending resolve.*core/);
  });

  it("finds package stubs and labels tooling separately", () => {
    const { root } = createHardeningWorkspace();
    const report = advise(root, ["--angle=omission", "--purpose=audit", "--scope=workspace"]);
    const text = statements(report);
    assert.match(text, /crates\/core\/src\/stub\.rs|package:pkg-0001/);
    assert.match(text, /tooling|\.claude\/scripts/);
  });

  it("ignores quoted marker references and prose mentions when counting stubs", () => {
    const { root, core } = createHardeningWorkspace();
    mkdirSync(join(core, "tests"), { recursive: true });
    writeFileSync(
      join(core, "tests", "stub_reference.test.ts"),
      "assert.ok(!source.includes(\"[::STUB::] P0-1\"));\n",
    );
    writeFileSync(
      join(core, "README.md"),
      "Every incomplete implementation carries `[::STUB::]`.\n" +
        "5. Delete the trailing // [::STUB::] P0-1 marker; keep the header.\n",
    );
    writeFileSync(
      join(root, ".claude", "scripts", "doc-comment.js"),
      "// Count [::STUB::] markers in docs\n" +
        "*   // [::STUB::] <ticketKey>: <stub-reason> -- <resolve-plan>\n",
    );
    writeFileSync(
      join(core, "src", "real_stub.rs"),
      "// [::STUB::] P0-1: real placeholder\n",
    );
    const index = buildAssetIndex(root);
    assert.ok(index.stubs.some((stub) => stub.file.endsWith("real_stub.rs")));
    assert.equal(
      index.stubs.some((stub) => stub.file.endsWith("stub_reference.test.ts")),
      false,
    );
    assert.equal(index.stubs.some((stub) => stub.file.endsWith("README.md")), false);
    assert.equal(index.stubs.some((stub) => stub.file.endsWith("doc-comment.js")), false);
  });
});

describe("PX-510 search", () => {
  it("finds a definition in package source before documentation mentions", () => {
    const { root } = createHardeningWorkspace();
    const report = advise(root, [
      "--angle=explain",
      "--purpose=understand",
      "--scope=workspace",
      "--question=StorePortTx",
    ]);
    const first = report.findings[0];
    assert.ok(first !== undefined);
    assert.match(first.statement, /crates\/store\/src\/port\.rs/);
  });

  it("returns JSON pointer hits from Tickets.json", () => {
    const { root } = createHardeningWorkspace();
    const report = advise(root, [
      "--angle=asset-query",
      "--purpose=understand",
      "--scope=workspace",
      "--question=C001",
    ]);
    assert.ok(
      report.findings.some(
        (finding) =>
          finding.evidence.some((evidence) => evidence.source.includes("Tickets.json")) &&
          finding.evidence.some((evidence) => evidence.pointer.startsWith("/")),
      ),
      statements(report),
    );
  });
});

/** @verifies C003 — crossing verdict uses declared write files and distribution evidence. */
describe("PX-510 crossing", () => {
  it("does not deny on an evidence citation and denies a declared protected write", () => {
    const { root } = createHardeningWorkspace();
    const index = buildAssetIndex(root);
    const evidenceReport = runCrossing(
      {
        from: "core",
        to: "store",
        reason: "core publishes boundary-001",
        evidence: ["Tickets.json#P0-1"],
      },
      index,
    );
    assert.notEqual(evidenceReport.verdict, "DENY_PROTECTED_STATE");
    assert.equal(evidenceReport.verdict, "ALLOW_WITH_OBLIGATIONS");
    const protectedReport = runCrossing(
      {
        from: "core",
        to: "store",
        reason: "inspect a session",
        evidence: ["Tickets.json#P0-1"],
        files: [".conver/sessions/s1.json"],
      },
      index,
    );
    assert.equal(protectedReport.verdict, "DENY_PROTECTED_STATE");
  });

  it("is not ALLOW for an unknown package and uses the distribution counterpart", () => {
    const { root } = createHardeningWorkspace();
    const index = buildAssetIndex(root);
    const unknown = runCrossing(
      { from: "nope", to: "store", reason: "unknown", evidence: ["fact"] },
      index,
    );
    assert.notEqual(unknown.verdict, "ALLOW_WITH_OBLIGATIONS");
    const known = runCrossing(
      { from: "core", to: "store", reason: "publish boundary-001", evidence: ["contract:P0-1/C001"] },
      index,
    );
    assert.match(statements(known), /boundary-001/);
    assert.ok(known.obligations.length <= 12, `obligations=${known.obligations.length}`);
  });
});

/** @verifies C004 — report boundaries are capped and diagnosed. */
describe("PX-510 diagnosis and render", () => {
  it("reports a session written on another workspace root and an unfinished run", () => {
    const { root } = createHardeningWorkspace();
    const report = advise(root, ["--angle=diagnosis", "--purpose=diagnose", "--scope=package:core"]);
    const text = statements(report);
    assert.match(text, /different workspace|another workspace|workspaceRoot/);
    assert.match(text, /run-core-resolve|start but no finish|start without finish/);
  });

  it("points unfinished-run evidence at the package history file", () => {
    const { root } = createHardeningWorkspace();
    const report = advise(root, ["--angle=diagnosis", "--purpose=diagnose", "--scope=package:core"]);
    const unfinished = report.findings.find((finding) => finding.id.startsWith("diagnosis-unfinished-"));
    assert.ok(unfinished !== undefined);
    assert.ok(
      unfinished.evidence.every(
        (evidence) =>
          evidence.source.endsWith(".conver-history.jsonl") &&
          existsSync(join(root, evidence.source)),
      ),
      JSON.stringify(unfinished.evidence),
    );
  });

  it("names package files rather than directories in boundary and audit evidence", () => {
    const { root } = createHardeningWorkspace();
    const report = advise(root, [
      "--angle=diagnosis,audit",
      "--purpose=diagnose",
      "--scope=package:core",
    ]);
    for (const finding of report.findings) {
      for (const evidence of finding.evidence) {
        assert.notEqual(evidence.source, "crates/core", finding.id);
        assert.notEqual(evidence.source, "pkg-0001", finding.id);
        if (evidence.source.endsWith(".json") || evidence.source.endsWith(".jsonl")) {
          assert.ok(existsSync(join(root, evidence.source)), `${finding.id}: ${evidence.source}`);
        }
      }
    }
  });

  it("caps Markdown while the JSON report keeps every finding", () => {
    const { root } = createHardeningWorkspace();
    const index = buildAssetIndex(root);
    const findings: Finding[] = Array.from({ length: 120 }, (_, position) => ({
      id: `f${position}`,
      angle: "status",
      severity: "info",
      statement: `finding ${position}`,
      evidence: [{ source: "fixture", pointer: String(position) }],
      obligations: [],
    }));
    const report: AdvisoryReport = {
      request: { angles: ["status"], purpose: "report", scope: { kind: "workspace" } },
      analyzed: index.analyzed,
      notAnalyzed: [],
      findings,
      obligations: [],
      minimalScope: ["crates/core"],
      unknowns: [],
      reproductions: ["node advisor.js"],
      confidence: "deterministic",
    };
    const markdown = renderMarkdown(report);
    assert.ok(markdown.split("\n").length < 200, `lines=${markdown.split("\n").length}`);
    assert.match(markdown, /and 100 more|and 110 more|more finding/);
    assert.equal(report.findings.length, 120);
  });

  it("self-check reports ticket, contract and stub counts", () => {
    const { root } = createHardeningWorkspace();
    const output: string[] = [];
    const code = main(["--self-check"], { root, out: (text) => output.push(text) });
    const text = output.join("");
    assert.equal(code, 0);
    assert.match(text, /tickets=\d+/);
    assert.match(text, /contracts=\d+/);
    assert.match(text, /stubs=\d+/);
  });
});
