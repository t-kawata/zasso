// assist.test.ts — PX-523: AI-support angles on the PX-522 advisory core.
//
// Fixtures use synthetic multi-package workspaces with git history so tests run
// against real manifests, Tickets.json, source, Markdown and JSON assets.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { runAdvisor } from "./adviser.js";
import { main, parseAdvisorArgs } from "./cli.js";
import { MAX_EXCERPT_CHARS } from "./language.js";
import { renderJson, renderMarkdown } from "./render.js";
import type { AdvisorRequest, Angle, Scope } from "./types.js";
import { AdvisorError } from "./types.js";

// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
const PACKAGES = [
  { id: "pkg-0001", name: "core", path: "crates/core", responsibilities: ["owns the run surface"] },
  { id: "pkg-0002", name: "store", path: "crates/store", responsibilities: ["stores state"] },
] as const;

/** Build a two-package workspace with tickets, code, manifests and git history. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function createAssistWorkspace(): string {
  const root = mkdtempSync(join(tmpdir(), "conver-advisor-assist-"));
  writeFileSync(
    join(root, "WORKSPACIFY-TREE-MANIFEST.json"),
    JSON.stringify({
      status: "COMPLETE",
      workspace: { packages: PACKAGES.map((pkg) => ({ ...pkg, seed_required: true })) },
    }),
  );
  writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
  writeFileSync(
    join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
    JSON.stringify({ implementationOrder: { levels: [["pkg-0001"], ["pkg-0002"]] } }),
  );
  writeFileSync(join(root, "Malfeasance.json"), JSON.stringify({ version: 1, records: [] }));
  const core = join(root, "crates/core");
  const store = join(root, "crates/store");
  for (const directory of [core, store, join(core, "src"), join(core, "tests")]) {
    mkdirSync(directory, { recursive: true });
  }
  writeFileSync(
    join(core, "Tickets.json"),
    JSON.stringify({
      phases: [
        {
          id: 0,
          tickets: [
            {
              id: 0,
              phaseId: 0,
              title: "Build foundation",
              status: "reviewed",
              completedAt: "2026-12-15",
              testUnit: ["UT: foundation"],
              testIntegration: [],
            },
            {
              id: 1,
              phaseId: 0,
              title: "Implement the run surface",
              status: "planned",
              background: "### Goal\nProvide the run surface.\n",
              scope: ["change-path: src/port.rs"],
              default_files: ["src/port.rs"],
              acceptanceCriteria: ["run works"],
              contracts: [
                {
                  id: "C001",
                  sourceEdge: "N0001->N0002",
                  precondition: "run is called",
                  postcondition: "run returns ok",
                  invariant: "state stays valid",
                },
              ],
              testUnit: ["UT: C001 covers run"],
              testIntegration: [],
              planTestCode: ["UT: C001 code"],
              prerequisites: [{ ticket: "P0-0", kind: "build" }],
            },
          ],
        },
      ],
    }),
  );
  writeFileSync(join(store, "Tickets.json"), JSON.stringify({ phases: [] }));
  writeFileSync(join(core, "src/port.rs"), "pub struct StorePortTx {\n    pub id: u64,\n}\n");
  writeFileSync(
    join(core, "tests/port.test.ts"),
    "// @verifies C001\n// StorePortTx test candidate\nconst ok = true;\n",
  );
  writeFileSync(join(core, "RFC.md"), "# Core RFC\n\n## Unique Section\nUNIQUE_HEADING_TOKEN\n");
  writeFileSync(
    join(core, "RFC-GRAPH.json"),
    JSON.stringify({ nodes: [{ id: "N0001", title: "Core node" }], edges: [] }),
  );
  writeFileSync(join(core, "RFC-Dirs-Tree.json"), JSON.stringify({ nodes: [], edges: [], trees: [] }));
  writeFileSync(join(core, "SEQUENCES.json"), JSON.stringify({ ownedSequenceUnits: [] }));
  writeFileSync(join(core, "CONTRACT-INVENTORY.json"), JSON.stringify({ items: [{ id: "UNIQUE_JSON_TOKEN" }] }));
  writeFileSync(join(core, "Makefile"), "test:\n\techo should-not-run > executed-marker\n\nbuild:\n\techo build\n");
  writeFileSync(
    join(core, "package.json"),
    JSON.stringify({ name: "core-fixture", scripts: { test: "node --test", build: "tsc" } }),
  );
  writeFileSync(join(core, "src/notes.md"), `LONG_TOKEN ${"x".repeat(1000)}\n`);
  writeFileSync(join(store, "README.md"), "# Store\n");
  execFileSync("git", ["init", "-q"], { cwd: root, stdio: ["ignore", "ignore", "ignore"] });
  execFileSync("git", ["add", "."], { cwd: root, stdio: ["ignore", "ignore", "ignore"] });
  execFileSync(
    "git",
    ["-c", "user.email=fixture@example.invalid", "-c", "user.name=fixture", "commit", "-q", "-m", "fixture"],
    { cwd: root, stdio: ["ignore", "ignore", "ignore"] },
  );
  return root;
}

/** Run one advice request with a loose angle type for the Red phase. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function adviseAngle(
  root: string,
  angle: string,
  options: { scope?: Scope; question?: string; purpose?: AdvisorRequest["purpose"]; diff?: Record<string, unknown> } = {},
) {
  const request = {
    angles: [angle] as unknown as Angle[],
    purpose: options.purpose ?? "understand",
    scope: options.scope ?? { kind: "package", packageId: "core" },
    ...(options.question === undefined ? {} : { question: options.question }),
    ...(options.diff === undefined ? {} : { diff: options.diff }),
  } as unknown as AdvisorRequest;
  return runAdvisor(request, { root });
}

// @verifies C001
describe("brief angle (C001)", () => {
  it("reports observed ticket context, contracts, source verification, prerequisites and artifacts", () => {
    const root = createAssistWorkspace();
    const report = adviseAngle(root, "brief", {
      purpose: "implement",
      scope: { kind: "package", packageId: "core" },
      question: "P0-1",
    });
    const text = report.findings.map((finding) => finding.statement).join("\n");
    assert.match(text, /Implement the run surface/);
    assert.match(text, /Provide the run surface/);
    assert.match(text, /C001/);
    assert.match(text, /source-verified 1\/1/);
    assert.match(text, /P0-0/);
    assert.match(text, /RFC\.md/);
    assert.ok(report.findings.every((finding) => finding.evidence.length > 0));
    assert.match(renderMarkdown(report), /Advisory only/);
    assert.equal(report.qualification?.advisoryOnly, true);
  });

  it("reports package metadata and degrades a missing ticket to an unknown finding", () => {
    const root = createAssistWorkspace();
    const packageBrief = adviseAngle(root, "brief", { scope: { kind: "package", packageId: "core" } });
    assert.match(
      packageBrief.findings.map((finding) => finding.statement).join("\n"),
      /owns the run surface/,
    );
    assert.ok(packageBrief.findings.every((finding) => finding.evidence.length > 0));
    const missing = adviseAngle(root, "brief", { question: "PX-9999" });
    assert.ok(missing.findings.some((finding) => /PX-9999/.test(finding.statement)));
    assert.ok(missing.findings.every((finding) => finding.evidence.length > 0));
  });
});

// @verifies C002
describe("preflight angle (C002)", () => {
  it("reports blockers with evidence and leaves the workspace byte-identical", () => {
    const root = createAssistWorkspace();
    const before = readFileSync(join(root, "crates/core/Tickets.json"), "utf8");
    const report = adviseAngle(root, "preflight", {
      purpose: "review",
      scope: { kind: "package", packageId: "core" },
      question: "P0-1",
    });
    assert.ok(report.findings.some((finding) => finding.id.startsWith("preflight-")));
    assert.ok(
      report.findings.some((finding) =>
        finding.evidence.some((evidence) => evidence.source.includes("Tickets.json")),
      ),
    );
    assert.ok(report.findings.every((finding) => finding.evidence.length > 0));
    const output: string[] = [];
    const code = main(
      [
        `--root=${root}`,
        "--angle=preflight",
        "--purpose=review",
        "--scope=package:core",
        "--question=P0-1",
      ],
      { out: (text) => output.push(text) },
    );
    assert.equal(code, 0);
    const after = readFileSync(join(root, "crates/core/Tickets.json"), "utf8");
    assert.equal(after, before);
  });
});

// @verifies C003
describe("search v2 (C003)", () => {
  it("returns section anchors, JSON pointers and bounded excerpts", () => {
    const root = createAssistWorkspace();
    const headingReport = adviseAngle(root, "explain", {
      scope: { kind: "package", packageId: "core" },
      question: "UNIQUE_HEADING_TOKEN",
    });
    assert.ok(
      headingReport.findings.some((finding) =>
        finding.evidence.some((evidence) => evidence.pointer.startsWith("section:")),
      ),
      headingReport.findings.map((finding) => finding.statement).join("\n"),
    );
    const jsonReport = adviseAngle(root, "asset-query", {
      scope: { kind: "workspace" },
      question: "N0001",
    });
    assert.ok(
      jsonReport.findings.some((finding) =>
        finding.evidence.some((evidence) => evidence.source.includes("RFC-GRAPH.json")),
      ),
    );
    const longReport = adviseAngle(root, "explain", {
      scope: { kind: "workspace" },
      question: "LONG_TOKEN",
    });
    const excerpts = longReport.findings.flatMap((finding) =>
      finding.evidence.map((evidence) => evidence.excerpt ?? ""),
    );
    assert.ok(excerpts.some((excerpt) => excerpt.includes("LONG_TOKEN")));
    assert.ok(excerpts.every((excerpt) => excerpt.length <= MAX_EXCERPT_CHARS));
  });

  it("reports a missing RFC node script as an explicit unknown instead of failing", () => {
    const root = createAssistWorkspace();
    const report = adviseAngle(root, "explain", {
      scope: { kind: "package", packageId: "core" },
      question: "node:N0001",
    });
    const text = report.findings.map((finding) => finding.statement).join("\n");
    assert.match(text, /observed in graph JSON/);
    assert.match(text, /bridge/i);
    assert.ok(report.findings.length > 0);
    assert.ok(report.findings.every((finding) => finding.evidence.length > 0));
  });
});

// @verifies C004
describe("symbols and impact (C004)", () => {
  it("reports outline, references and candidate impact with evidence", () => {
    const root = createAssistWorkspace();
    const outline = adviseAngle(root, "outline", {
      scope: { kind: "file", path: "crates/core/src/port.rs" },
    });
    assert.ok(
      outline.findings.some(
        (finding) =>
          finding.statement.includes("StorePortTx") &&
          finding.evidence.some((evidence) => evidence.source.includes("port.rs")),
      ),
      outline.findings.map((finding) => finding.statement).join("\n"),
    );
    const references = adviseAngle(root, "references", {
      scope: { kind: "package", packageId: "core" },
      question: "StorePortTx",
    });
    assert.ok(references.findings.some((finding) => finding.statement.includes("port.rs")));
    const impact = adviseAngle(root, "impact", {
      scope: { kind: "package", packageId: "core" },
      question: "StorePortTx",
    });
    assert.ok(impact.findings.some((finding) => /candidate/i.test(finding.statement)));
    assert.ok(impact.findings.every((finding) => finding.evidence.length > 0));
  });

  it("degrades an unresolved symbol to an advisory unknown", () => {
    const root = createAssistWorkspace();
    const impact = adviseAngle(root, "impact", {
      scope: { kind: "package", packageId: "core" },
      question: "NoSuchSymbol",
    });
    assert.ok(impact.findings.every((finding) => finding.evidence.length > 0));
    assert.ok(impact.findings.some((finding) => /candidate|no /i.test(finding.statement)));
  });

  it("leads file-scope explain with hits from the target document", () => {
    const root = createAssistWorkspace();
    writeFileSync(join(root, "crates/core/NOTE.md"), "SELECTOR_TOKEN target note\n");
    writeFileSync(join(root, "crates/core/src/a.ts"), "// SELECTOR_TOKEN source mention\n");
    const report = adviseAngle(root, "explain", {
      scope: { kind: "file", path: "crates/core/NOTE.md" },
      question: "SELECTOR_TOKEN",
    });
    assert.ok(report.findings.length > 0);
    assert.equal(report.findings[0]?.evidence[0]?.source, "crates/core/NOTE.md");
  });

  it("labels outline, references and impact output when a scan cap stops the list", () => {
    const root = createAssistWorkspace();
    const definitions = Array.from({ length: 170 }, (_, index) => `fn symbol_${index}() {}`);
    const references = Array.from(
      { length: 120 },
      (_, index) => `// OVERFLOW_TOKEN line ${index}`,
    );
    writeFileSync(
      join(root, "crates/core/src/many.rs"),
      `${definitions.join("\n")}\n${references.join("\n")}\n`,
    );
    const scope = { kind: "file" as const, path: "crates/core/src/many.rs" };
    const outline = adviseAngle(root, "outline", { scope });
    assert.ok(outline.findings.some((finding) => finding.id === "outline-truncated" && finding.severity === "warn"));
    const refs = adviseAngle(root, "references", { scope, question: "OVERFLOW_TOKEN" });
    assert.ok(refs.findings.some((finding) => finding.id === "references-truncated" && finding.severity === "warn"));
    for (let index = 0; index < 90; index += 1) {
      writeFileSync(
        join(root, `crates/core/src/impact_${index}.ts`),
        `// OVERFLOW_TOKEN impact file ${index}\n`,
      );
    }
    const impact = adviseAngle(root, "impact", {
      scope: { kind: "package", packageId: "core" },
      question: "OVERFLOW_TOKEN",
    });
    assert.ok(impact.findings.some((finding) => finding.id === "impact-truncated" && finding.severity === "warn"));
  });
});

// @verifies C005
describe("diff review and build/test discovery (C005)", () => {
  it("parses diff flags and validates conflicting options", () => {
    const staged = parseAdvisorArgs(["--angle=review", "--staged", "--scope=workspace"]);
    assert.equal(staged.kind, "advice");
    if (staged.kind !== "advice") return;
    assert.equal((staged.request as unknown as { diff?: { staged?: boolean } }).diff?.staged, true);
    assert.throws(
      () => parseAdvisorArgs(["--angle=review", "--staged", "--unstaged"]),
      (error: unknown) => error instanceof AdvisorError && error.code === "INVALID_ARGUMENT",
    );
    assert.throws(
      () => parseAdvisorArgs(["--angle=review", "--diff="]),
      (error: unknown) => error instanceof AdvisorError && error.code === "INVALID_ARGUMENT",
    );
    assert.throws(
      () => parseAdvisorArgs(["--angle=review", "--diff=HEAD", "--staged"]),
      (error: unknown) => error instanceof AdvisorError && error.code === "INVALID_ARGUMENT",
    );
  });

  it("reviews a git base diff without modifying git state", () => {
    const root = createAssistWorkspace();
    writeFileSync(
      join(root, "crates/core/src/port.rs"),
      "// " + ["TO", "DO"].join("") + " later\npub struct StorePortTx { pub id: u64 }\n",
    );
    const beforeStatus = execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
    const report = adviseAngle(root, "review", {
      purpose: "review",
      scope: { kind: "workspace" },
      diff: { base: "HEAD" },
    });
    const text = report.findings.map((finding) => finding.statement).join("\n");
    assert.ok(
      report.findings.some((finding) =>
        finding.evidence.some((evidence) => evidence.source.includes("port.rs")),
      ),
      text,
    );
    assert.match(text, new RegExp(["TO", "DO"].join("") + "|incomplete", "i"));
    const afterStatus = execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
    assert.equal(afterStatus, beforeStatus);
  });

  it("attributes changed files when the workspace is nested under a git repository root", () => {
    const parent = mkdtempSync(join(tmpdir(), "conver-advisor-nested-"));
    const root = join(parent, "workspace");
    mkdirSync(join(root, "crates", "core", "src"), { recursive: true });
    writeFileSync(
      join(root, "WORKSPACIFY-TREE-MANIFEST.json"),
      JSON.stringify({
        status: "COMPLETE",
        workspace: {
          packages: [{ id: "pkg-0001", name: "core", path: "crates/core", seed_required: true }],
        },
      }),
    );
    writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
    writeFileSync(
      join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
      JSON.stringify({ implementationOrder: { levels: [["pkg-0001"]] } }),
    );
    writeFileSync(join(root, "crates/core/Tickets.json"), JSON.stringify({ phases: [] }));
    writeFileSync(join(root, "crates/core/src/port.rs"), "pub struct StorePortTx {}\n");
    execFileSync("git", ["init", "-q"], { cwd: parent, stdio: ["ignore", "ignore", "ignore"] });
    execFileSync("git", ["add", "."], { cwd: parent, stdio: ["ignore", "ignore", "ignore"] });
    execFileSync(
      "git",
      ["-c", "user.email=fixture@example.invalid", "-c", "user.name=fixture", "commit", "-q", "-m", "fixture"],
      { cwd: parent, stdio: ["ignore", "ignore", "ignore"] },
    );
    writeFileSync(
      join(root, "crates/core/src/port.rs"),
      "// " + ["TO", "DO"].join("") + " nested change\npub struct StorePortTx {}\n",
    );
    const diffReport = adviseAngle(root, "review", {
      purpose: "review",
      scope: { kind: "workspace" },
      diff: { base: "HEAD" },
    });
    const statusReport = adviseAngle(root, "review", {
      purpose: "review",
      scope: { kind: "workspace" },
    });
    for (const report of [diffReport, statusReport]) {
      assert.ok(
        report.findings.some(
          (finding) =>
            finding.evidence.some((evidence) => evidence.source === "crates/core/src/port.rs") &&
            (finding.statement.includes(["TO", "DO"].join("")) || /incomplete/i.test(finding.statement)),
        ),
        report.findings.map((finding) => `${finding.id}: ${finding.statement}`).join("\n"),
      );
    }
  });

  it("discovers static build/test commands without executing them", () => {
    const root = createAssistWorkspace();
    assert.equal(existsSync(join(root, "crates/core/executed-marker")), false);
    const build = adviseAngle(root, "build-test", {
      purpose: "plan",
      scope: { kind: "package", packageId: "core" },
    });
    const text = build.findings.map((finding) => finding.statement).join("\n");
    assert.match(text, /make test/);
    assert.match(text, /npm run/);
    assert.ok(build.findings.every((finding) => finding.evidence.length > 0));
    assert.equal(existsSync(join(root, "crates/core/executed-marker")), false);
  });

  it("reports an invalid diff base as an explicit unknown", () => {
    const root = createAssistWorkspace();
    const report = adviseAngle(root, "review", {
      purpose: "review",
      scope: { kind: "workspace" },
      diff: { base: "does-not-exist" },
    });
    assert.ok(report.findings.length > 0);
    assert.ok(report.findings.every((finding) => finding.evidence.length > 0));
    assert.ok(report.findings.some((finding) => /diff|git|unknown/i.test(finding.statement)));
  });

  it("does not report incomplete markers from documentation or ticket JSON", () => {
    const root = createAssistWorkspace();
    writeFileSync(
      join(root, "crates/core/src/notes.md"),
      "LONG_TOKEN checklist: No occurrences of " + ["TO", "DO"].join("") + "\n",
    );
    writeFileSync(
      join(root, "crates/core/notes.json"),
      JSON.stringify({ note: ["TO", "DO"].join("") + " later" }),
    );
    const report = adviseAngle(root, "review", {
      purpose: "review",
      scope: { kind: "workspace" },
    });
    const reviewFindings = report.findings.filter((finding) => finding.angle === "review");
    for (const finding of reviewFindings) {
      assert.equal(finding.statement.includes("notes.md"), false, finding.statement);
      assert.equal(finding.statement.includes("notes.json"), false, finding.statement);
    }
  });
});

// @verifies C006
describe("advisory autonomy across new angles (C006)", () => {
  it("qualifies every new angle as advisory and scoped in Markdown and JSON", () => {
    const root = createAssistWorkspace();
    for (const angle of ["brief", "preflight", "outline", "references", "impact", "build-test"]) {
      const report = adviseAngle(root, angle, {
        purpose: "report",
        scope: { kind: "package", packageId: "core" },
      });
      const markdown = renderMarkdown(report);
      const json = renderJson(report);
      assert.match(markdown, /Advisory only/, `${angle} markdown missing banner`);
      assert.match(markdown, /limited to the analyzed scope/, `${angle} markdown missing scope`);
      assert.match(markdown, /Advisory options and next checks/, `${angle} missing options heading`);
      assert.ok(report.qualification?.scopeLimit.length, `${angle} missing scope limit`);
      assert.equal(report.qualification?.advisoryOnly, true);
      assert.ok(json.includes("advisoryOnly"));
      assert.ok(report.findings.every((finding) => finding.evidence.length > 0), `${angle} evidence missing`);
    }
  });

  it("includes new angles in help and capabilities", () => {
    const help: string[] = [];
    assert.equal(main(["--help"], { out: (text) => help.push(text) }), 0);
    for (const angle of ["brief", "preflight", "outline", "references", "impact", "build-test"]) {
      assert.ok(help.join("").includes(angle), `help missing ${angle}`);
    }
    const capabilities: string[] = [];
    assert.equal(main(["--capabilities"], { out: (text) => capabilities.push(text) }), 0);
    const parsed = JSON.parse(capabilities.join("")) as { angles: string[] };
    assert.ok(parsed.angles.includes("brief"));
    assert.ok(parsed.angles.includes("build-test"));
  });

  it("exposes session phase and CYCLE-REPORT state in diagnosis", () => {
    const root = createAssistWorkspace();
    mkdirSync(join(root, ".conver/sessions"), { recursive: true });
    writeFileSync(
      join(root, ".conver/sessions/s1.json"),
      JSON.stringify({
        version: 1,
        sessionId: "s1",
        workspaceRoot: root,
        status: "in_progress",
        phase: "implement",
        lastAction: "make",
        watcherBackoff: { consecutiveFailures: 0 },
      }),
    );
    writeFileSync(
      join(root, "CYCLE-REPORT.json"),
      JSON.stringify({ cycleVerdict: { verdict: "blocked", components: [{ size: 2 }] } }),
    );
    const report = adviseAngle(root, "diagnosis", { scope: { kind: "workspace" } });
    const text = report.findings.map((finding) => finding.statement).join("\n");
    assert.match(text, /phase=implement/);
    assert.match(text, /CYCLE-REPORT|cycle/i);
  });
});

describe("advisory usability on real-shaped workspaces", () => {
  it("leads with the requested angle before dependency angles", () => {
    const root = createAssistWorkspace();
    const brief = adviseAngle(root, "brief", {
      purpose: "implement",
      scope: { kind: "package", packageId: "core" },
    });
    assert.equal(brief.findings[0]?.angle, "brief");
    const impact = adviseAngle(root, "impact", {
      purpose: "understand",
      scope: { kind: "package", packageId: "core" },
      question: "StorePortTx",
    });
    assert.equal(impact.findings[0]?.angle, "impact");
    const review = adviseAngle(root, "review", {
      purpose: "review",
      scope: { kind: "workspace" },
    });
    assert.equal(review.findings[0]?.angle, "review");
  });

  it("reproduction commands name an executable advisor entrypoint", () => {
    const root = createAssistWorkspace();
    const report = adviseAngle(root, "status", {
      purpose: "report",
      scope: { kind: "workspace" },
    });
    assert.ok(report.reproductions.length > 0);
    for (const command of report.reproductions) {
      assert.match(command, /^node /);
      assert.doesNotMatch(command, /dist\/advisor\.js/);
      assert.doesNotMatch(command, /^node advisor\.js/);
      assert.match(command, /\.claude\/scripts\/conver\/advisor\.js/);
    }
  });

  it("names real package files in contract and ticket evidence", () => {
    const root = createAssistWorkspace();
    const contract = adviseAngle(root, "contract", {
      purpose: "review",
      scope: { kind: "package", packageId: "core" },
    });
    const contractSources = contract.findings.flatMap((finding) =>
      finding.evidence.map((evidence) => evidence.source),
    );
    assert.ok(
      contractSources.includes("crates/core/Tickets.json"),
      contractSources.join("\n"),
    );
    assert.ok(
      contractSources.every((source) => !source.startsWith("pkg-")),
      contractSources.join("\n"),
    );
    const ticket = adviseAngle(root, "ticket", {
      purpose: "implement",
      scope: { kind: "package", packageId: "core" },
      question: "P0-1",
    });
    const ticketFinding = ticket.findings.find((finding) => finding.id.startsWith("ticket-"));
    assert.ok(ticketFinding !== undefined);
    assert.equal(ticketFinding.evidence[0]?.source, "crates/core/Tickets.json");
  });
});

describe("documentation contract", () => {
  it("documents the new angles and diff flags in SKILL.md", () => {
    const skill = readFileSync(
      join(process.cwd(), ".claude/skills/conver-project-advisor/SKILL.md"),
      "utf8",
    );
    for (const term of ["brief", "preflight", "outline", "references", "impact", "build-test", "--diff", "--staged", "--unstaged"]) {
      assert.ok(skill.includes(term), `SKILL.md missing ${term}`);
    }
  });
});
