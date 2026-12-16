// generality.test.ts — PX-522: cross-workspace generality and advisory soul.
//
// Fixtures build synthetic workspaces with arbitrary package names, layouts,
// languages and incomplete artifacts so no test depends on a named workspace.
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { buildAssetIndex } from "./asset-index.js";
import { runAdvisor } from "./adviser.js";
import { resolveCanonicalArtifacts } from "./canonical-artifacts.js";
import { main } from "./cli.js";
import { isSideEffectingScript, runReadOnlyBridge } from "./command-bridge.js";
import { isDefinitionLine, isGeneratedFile, MAX_EXCERPT_CHARS } from "./language.js";
import { renderJson, renderMarkdown } from "./render.js";
import { findContainingWorkspace, isWorkspaceRoot } from "./workspace-detect.js";
import type { AdvisorRequest } from "./types.js";
import { AdvisorError } from "./types.js";

// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
interface FixturePackage {
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly tickets?: readonly Record<string, unknown>[];
  readonly files?: Readonly<Record<string, string>>;
  readonly metadata?: Record<string, unknown>;
}

/** Write a workspacify workspace with arbitrary packages and files. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function createWorkspace(
  packages: readonly FixturePackage[] = [{ id: "pkg-0001", name: "core", path: "crates/core" }],
): string {
  const root = mkdtempSync(join(tmpdir(), "conver-advisor-general-"));
  writeTreeManifest(
    root,
    packages.map((pkg) => ({
      id: pkg.id,
      name: pkg.name,
      path: pkg.path,
      seed_required: true,
      ...(pkg.metadata ?? {}),
    })),
  );
  writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
  writeFileSync(
    join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
    JSON.stringify({ implementationOrder: { levels: packages.map((pkg) => [pkg.id]) } }),
  );
  writeFileSync(join(root, "Malfeasance.json"), JSON.stringify({ version: 1, records: [] }));
  for (const pkg of packages) {
    const directory = join(root, pkg.path);
    mkdirSync(directory, { recursive: true });
    if (pkg.tickets !== undefined) {
      writeFileSync(join(directory, "Tickets.json"), JSON.stringify({ phases: pkg.tickets }));
    }
    for (const [relative, content] of Object.entries(pkg.files ?? {})) {
      const file = join(directory, relative);
      mkdirSync(join(file, ".."), { recursive: true });
      writeFileSync(file, content);
    }
  }
  return root;
}

/** Write one tree manifest with a configurable status. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function writeTreeManifest(
  root: string,
  packages: readonly Record<string, unknown>[],
  status = "COMPLETE",
): void {
  writeFileSync(
    join(root, "WORKSPACIFY-TREE-MANIFEST.json"),
    JSON.stringify({ status, workspace: { packages } }),
  );
}

/** Run one advice request without going through the CLI parser. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function advise(root: string, request: AdvisorRequest) {
  return runAdvisor(request, { root });
}

// @verifies C001
describe("workspace resolution generality (C001)", () => {
  it("resolves the workspace root from a nested package directory during main auto-discovery", () => {
    const root = createWorkspace([{ id: "pkg-0001", name: "core", path: "crates/core" }]);
    writeFileSync(join(root, "crates/core/Tickets.json"), JSON.stringify({ phases: [] }));
    const nested = join(root, "crates", "core", "src");
    mkdirSync(nested, { recursive: true });
    const home = mkdtempSync(join(tmpdir(), "conver-general-home-"));
    const output: string[] = [];
    const errors: string[] = [];
    const code = main(["--self-check"], {
      home,
      cwd: nested,
      out: (text) => output.push(text),
      err: (text) => errors.push(text),
    });
    assert.equal(code, 0, errors.join(""));
    assert.match(output.join(""), /packages=1/);
  });

  it("accepts a package subdirectory passed to --root and resolves the containing root", () => {
    const root = createWorkspace([{ id: "pkg-0001", name: "core", path: "crates/core" }]);
    writeFileSync(join(root, "crates/core/Tickets.json"), JSON.stringify({ phases: [] }));
    const output: string[] = [];
    const errors: string[] = [];
    const code = main([`--root=${join(root, "crates", "core")}`, "--self-check"], {
      out: (text) => output.push(text),
      err: (text) => errors.push(text),
    });
    assert.equal(code, 0, errors.join(""));
    assert.match(output.join(""), /packages=1/);
  });

  it("canonicalizes a symlinked path to its ~-relative workspace root", () => {
    const home = mkdtempSync(join(tmpdir(), "conver-general-home-"));
    const workspace = join(home, "shyme", "sampleworkspace");
    mkdirSync(join(workspace, "crates"), { recursive: true });
    writeTreeManifest(workspace, []);
    writeFileSync(join(workspace, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
    writeFileSync(
      join(workspace, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
      JSON.stringify({ implementationOrder: { levels: [] } }),
    );
    const link = join(home, "workspace-link");
    symlinkSync(workspace, link, "dir");
    const output: string[] = [];
    const code = main([`--workspace-of=${join(link, "crates")}`, "--json"], {
      home,
      out: (text) => output.push(text),
    });
    assert.equal(code, 0);
    assert.deepEqual(JSON.parse(output.join("")), {
      contained: true,
      workspace: "~/shyme/sampleworkspace",
    });
  });

  it("recognizes and loads a legacy single-package conver workspace", () => {
    const home = mkdtempSync(join(tmpdir(), "conver-general-home-"));
    const root = join(home, "shyme", "legacyworkspace");
    mkdirSync(join(root, ".claude", "commands"), { recursive: true });
    writeFileSync(join(root, ".claude", "commands", "make-ticket.md"), "# make\n");
    writeFileSync(
      join(root, "Tickets.json"),
      JSON.stringify({ phases: [{ id: 0, tickets: [{ id: 1, status: "todo", title: "Legacy" }] }] }),
    );
    mkdirSync(join(root, "src"), { recursive: true });
    writeFileSync(join(root, "src", "main.py"), "# [::STUB::] P0-1: placeholder\n");
    assert.equal(findContainingWorkspace(join(root, "src"), { home }), root);
    const index = buildAssetIndex(root);
    assert.equal(index.packages.length, 1);
    assert.equal(index.packages[0]?.path, ".");
    assert.ok(index.stubs.some((stub) => stub.file.endsWith("main.py")));
    const output: string[] = [];
    const code = main([`--root=${root}`, "--self-check"], {
      home,
      out: (text) => output.push(text),
    });
    assert.equal(code, 0);
    assert.match(output.join(""), /packages=1/);
  });

  it("treats a partial manifest as an incomplete conver workspace and still produces a report", () => {
    const home = mkdtempSync(join(tmpdir(), "conver-general-home-"));
    const root = join(home, "shyme", "partialworkspace");
    mkdirSync(root, { recursive: true });
    writeTreeManifest(root, []);
    assert.equal(isWorkspaceRoot(root), true);
    assert.equal(findContainingWorkspace(root, { home }), root);
    const index = buildAssetIndex(root);
    assert.equal(index.qualification.completeness, "partial");
    assert.ok(index.incomplete.some((entry) => entry.reason.includes("ALLOCATE") || entry.reason.includes("ORDER")));
    const report = advise(root, { angles: ["status"], purpose: "report", scope: { kind: "workspace" } });
    assert.equal(report.qualification?.completeness, "partial");
    assert.ok(report.notAnalyzed.every((entry) => entry.reason.length > 0));
  });

  it("reports incomplete inputs with consequences for a non-COMPLETE manifest without refusing", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-advisor-incomplete-"));
    writeTreeManifest(root, [], "DRAFT");
    writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
    writeFileSync(
      join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
      JSON.stringify({ implementationOrder: { levels: [] } }),
    );
    const index = buildAssetIndex(root);
    assert.equal(index.qualification.completeness, "partial");
    assert.ok(index.incomplete.some((entry) => entry.reason.includes("INCOMPLETE_MANIFEST")));
    const output: string[] = [];
    const code = main([`--root=${root}`, "--self-check"], { out: (text) => output.push(text) });
    assert.equal(code, 0);
    assert.match(output.join(""), /completeness=partial|incomplete/);
  });

  it("keeps cache hits at zero filesystem existence checks", () => {
    const home = mkdtempSync(join(tmpdir(), "conver-general-home-"));
    const root = join(home, "shyme", "cached");
    mkdirSync(root, { recursive: true });
    writeTreeManifest(root, []);
    writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
    writeFileSync(
      join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
      JSON.stringify({ implementationOrder: { levels: [] } }),
    );
    assert.equal(findContainingWorkspace(root, { home }), root);
    let calls = 0;
    const exists = (target: string): boolean => {
      calls += 1;
      return existsSync(target);
    };
    assert.equal(findContainingWorkspace(join(root, "nested"), { home, exists }), root);
    assert.equal(calls, 0);
  });
});

// @verifies C002
describe("advisory output contract (C002)", () => {
  it("labels reports as advisory and limited to the analyzed scope in Markdown and JSON", () => {
    const root = createWorkspace([
      {
        id: "pkg-0001",
        name: "core",
        path: "crates/core",
        tickets: [{ id: 0, tickets: [] }],
      },
    ]);
    const report = advise(root, { angles: ["status"], purpose: "report", scope: { kind: "workspace" } });
    const markdown = renderMarkdown(report);
    const json = renderJson(report);
    assert.match(markdown, /Advisory only/i);
    assert.match(markdown, /limited to the analyzed scope/i);
    assert.match(markdown, /Incomplete or unreadable/i);
    assert.match(markdown, /Not determinable/i);
    assert.match(markdown, /AI must judge and verify/i);
    assert.ok(json.includes("advisoryOnly"));
    assert.ok(json.includes("scopeLimit"));
    assert.ok(report.qualification !== undefined);
    assert.equal(report.qualification?.advisoryOnly, true);
    assert.ok(report.qualification?.scopeLimit.length);
  });

  it("sanitizes home paths in Markdown, JSON and --write outputs", () => {
    const home = mkdtempSync(join(tmpdir(), "conver-general-home-"));
    const root = join(home, "shyme", "privatespace");
    mkdirSync(join(root, "crates", "core"), { recursive: true });
    writeTreeManifest(root, [{ id: "pkg-0001", name: "core", path: "crates/core" }]);
    writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
    writeFileSync(
      join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
      JSON.stringify({ implementationOrder: { levels: [["pkg-0001"]] } }),
    );
    writeFileSync(join(root, "crates/core/Tickets.json"), JSON.stringify({ phases: [] }));
    mkdirSync(join(root, ".conver", "sessions"), { recursive: true });
    writeFileSync(
      join(root, ".conver", "sessions", "s1.json"),
      JSON.stringify({
        version: 1,
        sessionId: "s1",
        workspaceRoot: join(home, "shyme", "privatespace"),
        status: "in_progress",
        phase: "upstream",
        watcherBackoff: { consecutiveFailures: 1 },
      }),
    );
    const request: AdvisorRequest = {
      angles: ["diagnosis", "status"],
      purpose: "diagnose",
      scope: { kind: "workspace" },
    };
    const report = advise(root, request);
    const markdown = renderMarkdown(report);
    const json = renderJson(report);
    assert.equal(markdown.includes(home), false);
    assert.equal(json.includes(home), false);
    assert.equal(existsSync(join(root, ".conver", "advisories")), false);

    const output: string[] = [];
    const code = main(
      [`--root=${root}`, "--angle=diagnosis,status", "--purpose=diagnose", "--scope=workspace", "--write"],
      { home, out: (text) => output.push(text) },
    );
    assert.equal(code, 0);
    const files = readdirSync(join(root, ".conver", "advisories"));
    assert.ok(files.some((name) => name.endsWith(".md")));
    assert.ok(files.some((name) => name.endsWith(".json")));
    for (const name of files) {
      const content = readFileSync(join(root, ".conver", "advisories", name), "utf8");
      assert.equal(content.includes(home), false, `${name} leaked home`);
    }
  });
});

// @verifies C003
describe("scope validation and file scope (C003)", () => {
  it("searches the target file when --scope=file is used", () => {
    const root = createWorkspace([
      {
        id: "pkg-0001",
        name: "core",
        path: "crates/core",
        files: { "src/port.rs": "pub struct StorePortTx { pub id: u64 }\n" },
      },
    ]);
    const report = advise(root, {
      angles: ["explain"],
      purpose: "understand",
      scope: { kind: "file", path: "crates/core/src/port.rs" },
      question: "StorePortTx",
    });
    assert.ok(
      report.findings.some((finding) => finding.statement.includes("port.rs")),
      report.findings.map((finding) => finding.statement).join("\n"),
    );
  });

  it("rejects a file scope outside the workspace root", () => {
    const root = createWorkspace();
    assert.throws(
      () =>
        advise(root, {
          angles: ["explain"],
          purpose: "understand",
          scope: { kind: "file", path: "/etc/hosts" },
          question: "localhost",
        }),
      (error: unknown) => error instanceof AdvisorError && error.code === "INVALID_SCOPE",
    );
    assert.throws(
      () =>
        advise(root, {
          angles: ["explain"],
          purpose: "understand",
          scope: { kind: "file", path: "../../../../etc/hosts" },
          question: "localhost",
        }),
      (error: unknown) => error instanceof AdvisorError && error.code === "INVALID_SCOPE",
    );
  });

  it("keeps an empty glob as an empty selection for search and outline", () => {
    const root = createWorkspace([
      {
        id: "pkg-0001",
        name: "core",
        path: "crates/core",
        files: { "src/port.rs": "pub struct StorePortTx {}\n" },
      },
    ]);
    const report = advise(root, {
      angles: ["explain", "outline"],
      purpose: "understand",
      scope: { kind: "glob", pattern: "nope/**" },
      question: "StorePortTx",
    });
    const statements = report.findings.map((finding) => finding.statement).join("\n");
    assert.doesNotMatch(statements, /port\.rs/);
    assert.ok(report.findings.length > 0);
    assert.ok(report.findings.every((finding) => finding.evidence.length > 0));
  });

  it("fails closed for an unknown package selector while keeping empty globs valid", () => {
    const root = createWorkspace([{ id: "pkg-0001", name: "core", path: "crates/core" }]);
    assert.throws(
      () =>
        advise(root, {
          angles: ["status"],
          purpose: "report",
          scope: { kind: "package", packageId: "missing-package" },
        }),
      (error: unknown) =>
        error instanceof AdvisorError &&
        error.code === "UNKNOWN_PACKAGE" &&
        error.message.includes("core"),
    );
    const emptyGlob = advise(root, {
      angles: ["status"],
      purpose: "report",
      scope: { kind: "glob", pattern: "nope/**" },
    });
    assert.ok(emptyGlob.findings.length >= 0);
  });
});

// @verifies C004
describe("language and asset generality (C004)", () => {
  it("finds Python stubs and definitions", () => {
    const root = createWorkspace([
      {
        id: "pkg-0001",
        name: "core",
        path: "crates/core",
        files: {
          "src/tool.py": "# [::STUB::] P0-1: replace the placeholder\ndef compute_score(value):\n    return value\n",
        },
      },
    ]);
    const index = buildAssetIndex(root);
    assert.ok(index.stubs.some((stub) => stub.file.endsWith("tool.py")));
    const report = advise(root, {
      angles: ["explain"],
      purpose: "understand",
      scope: { kind: "package", packageId: "core" },
      question: "compute_score",
    });
    assert.ok(
      report.findings.some(
        (finding) =>
          finding.statement.includes("tool.py") && finding.statement.includes("defines"),
      ),
      report.findings.map((finding) => finding.statement).join("\n"),
    );
    assert.equal(isDefinitionLine("def compute_score(value):", "compute_score"), true);
  });

  it("discovers package JSON assets and returns JSON pointer evidence", () => {
    const root = createWorkspace([
      {
        id: "pkg-0001",
        name: "core",
        path: "crates/core",
        files: { "CONTRACT-INVENTORY.json": '{"items":[{"id":"UNIQUE_JSON_TOKEN"}]}' },
      },
    ]);
    const index = buildAssetIndex(root);
    assert.ok(index.jsonAssets.some((asset) => asset.endsWith("CONTRACT-INVENTORY.json")));
    const report = advise(root, {
      angles: ["asset-query"],
      purpose: "understand",
      scope: { kind: "package", packageId: "core" },
      question: "UNIQUE_JSON_TOKEN",
    });
    assert.ok(
      report.findings.some(
        (finding) =>
          finding.evidence.some((evidence) => evidence.source.includes("CONTRACT-INVENTORY.json")) &&
          finding.evidence.some((evidence) => evidence.pointer.startsWith("/")),
      ),
      report.findings.map((finding) => finding.statement).join("\n"),
    );
  });

  it("marks contracts verified by @verifies annotations in source tests", () => {
    const root = createWorkspace([
      {
        id: "pkg-0001",
        name: "core",
        path: "crates/core",
        files: {
          "tests/tool.test.ts": "// @verifies C001\nconst ok = true;\n",
        },
        tickets: [
          {
            id: 0,
            tickets: [
              {
                id: 1,
                phaseId: 0,
                status: "reviewed",
                title: "Contract test",
                contracts: [
                  {
                    id: "C001",
                    precondition: "input exists",
                    postcondition: "output exists",
                    invariant: "state holds",
                  },
                ],
                testUnit: ["UT: C001 checks output"],
              },
            ],
          },
        ],
      },
    ]);
    const index = buildAssetIndex(root);
    assert.equal(index.contracts.length, 1);
    assert.equal(index.contracts[0]?.covered, true);
    assert.equal(index.contracts[0]?.sourceCovered, true);
    const report = advise(root, {
      angles: ["contract"],
      purpose: "review",
      scope: { kind: "package", packageId: "core" },
    });
    assert.match(
      report.findings.map((finding) => finding.statement).join("\n"),
      /source-verified 1\/1/,
    );
  });

  it("skips generated bundles and bounds excerpts", () => {
    const longLine = `LONG_TOKEN ${"x".repeat(1000)}`;
    const root = createWorkspace([
      {
        id: "pkg-0001",
        name: "core",
        path: "crates/core",
        files: {
          "src/notes.md": `${longLine}\n`,
          "src/port.rs": "pub struct StorePortTx {}\n",
        },
      },
    ]);
    mkdirSync(join(root, ".claude", "scripts", "conver"), { recursive: true });
    writeFileSync(
      join(root, ".claude", "scripts", "conver", "conver.js"),
      `// NEEDLE_BUNDLE ${"y".repeat(5000)}\n`,
    );
    assert.equal(isGeneratedFile(".claude/scripts/conver/conver.js"), true);
    const bundle = advise(root, {
      angles: ["explain"],
      purpose: "understand",
      scope: { kind: "workspace" },
      question: "NEEDLE_BUNDLE",
    });
    assert.equal(
      bundle.findings.some((finding) =>
        finding.evidence.some((evidence) => evidence.source.includes("conver.js")),
      ),
      false,
    );
    const longReport = advise(root, {
      angles: ["explain"],
      purpose: "understand",
      scope: { kind: "workspace" },
      question: "LONG_TOKEN",
    });
    const excerpts = longReport.findings.flatMap((finding) =>
      finding.evidence.map((evidence) => evidence.excerpt ?? ""),
    );
    assert.ok(excerpts.some((excerpt) => excerpt.includes("LONG_TOKEN")));
    assert.ok(excerpts.every((excerpt) => excerpt.length <= MAX_EXCERPT_CHARS));
  });
});

// @verifies C005
describe("canonical assets and command bridge (C005)", () => {
  it("resolves canonical and single legacy artifacts while reporting ambiguity", () => {
    const root = createWorkspace([
      {
        id: "pkg-0001",
        name: "core",
        path: "crates/core",
        files: {
          "RFC.md": "# core\n",
          "RFC-GRAPH.json": "{}",
          "RFC-Dirs-Tree.json": "{}",
          "SEQUENCES.json": "{}",
        },
      },
    ]);
    const artifacts = resolveCanonicalArtifacts(join(root, "crates/core"));
    assert.ok(artifacts.rfc?.endsWith("RFC.md"));
    assert.ok(artifacts.graph?.endsWith("RFC-GRAPH.json"));
    assert.equal(artifacts.ambiguities.length, 0);

    const legacy = mkdtempSync(join(tmpdir(), "conver-general-legacy-"));
    writeFileSync(join(legacy, "RFC-ROOT.md"), "# legacy\n");
    writeFileSync(join(legacy, "RFC-ROOT-GRAPH.json"), "{}");
    writeFileSync(join(legacy, "RFC-ROOT-Dirs-Tree.json"), "{}");
    const legacyArtifacts = resolveCanonicalArtifacts(legacy);
    assert.ok(legacyArtifacts.rfc?.endsWith("RFC-ROOT.md"));
    assert.ok(legacyArtifacts.graph?.endsWith("RFC-ROOT-GRAPH.json"));

    const ambiguous = mkdtempSync(join(tmpdir(), "conver-general-ambiguous-"));
    writeFileSync(join(ambiguous, "A-GRAPH.json"), "{}");
    writeFileSync(join(ambiguous, "B-GRAPH.json"), "{}");
    const ambiguousArtifacts = resolveCanonicalArtifacts(ambiguous);
    assert.equal(ambiguousArtifacts.graph, null);
    assert.ok(ambiguousArtifacts.ambiguities.length > 0);
  });

  it("refuses side-effecting scripts and reports bridge fallback as an unknown", () => {
    const root = createWorkspace();
    assert.equal(isSideEffectingScript(".claude/scripts/tickets/check-ticket-prerequisites.js"), true);
    assert.equal(isSideEffectingScript(".claude/scripts/conver/verify-smooth-verdict.mjs"), true);
    assert.equal(isSideEffectingScript(".claude/scripts/tickets/build-test-index.js"), true);
    assert.equal(isSideEffectingScript(".claude/scripts/conver/assist.mjs"), true);
    assert.equal(isSideEffectingScript(".claude/scripts/rfc-graph/query.js"), false);
    const denied = runReadOnlyBridge(root, {
      id: "check-ticket-prerequisites",
      relativeScript: ".claude/scripts/tickets/check-ticket-prerequisites.js",
      args: [],
      timeoutMs: 1000,
      maxOutputBytes: 4096,
    });
    assert.equal(denied.ok, false);
    assert.match(denied.reason ?? "", /side-effect|denied|read-only/i);
    const missing = runReadOnlyBridge(root, {
      id: "query",
      relativeScript: ".claude/scripts/rfc-graph/query.js",
      args: ["--id=N0001"],
      timeoutMs: 1000,
      maxOutputBytes: 4096,
    });
    assert.equal(missing.ok, false);
    assert.ok((missing.reason ?? "").length > 0);
  });
});

describe("CLI discoverability", () => {
  it("prints help and machine-readable capabilities", () => {
    const help: string[] = [];
    assert.equal(main(["--help"], { out: (text) => help.push(text) }), 0);
    assert.match(help.join(""), /conver-project-advisor/);
    assert.match(help.join(""), /--workspace-of/);
    const capabilities: string[] = [];
    assert.equal(main(["--capabilities"], { out: (text) => capabilities.push(text) }), 0);
    const parsed = JSON.parse(capabilities.join("")) as {
      angles: string[];
      purposes: string[];
      scopes: string[];
    };
    assert.ok(parsed.angles.includes("status"));
    assert.ok(parsed.purposes.includes("report"));
    assert.ok(parsed.scopes.includes("file"));
  });
});
