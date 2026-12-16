// cli.test.ts — argument parsing and the read-only CLI contract.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { main, parseAdvisorArgs } from "./cli.js";
import { AdvisorError } from "./types.js";

/** Minimal workspace root for self-check and write tests. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function createMinimalRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "conver-advisor-cli-"));
  writeFileSync(
    join(root, "WORKSPACIFY-TREE-MANIFEST.json"),
    JSON.stringify({ status: "COMPLETE", workspace: { packages: [] } }),
  );
  writeFileSync(join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
  writeFileSync(
    join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
    JSON.stringify({ implementationOrder: { levels: [] } }),
  );
  writeFileSync(join(root, "Malfeasance.json"), JSON.stringify({ version: 1, records: [] }));
  return root;
}

describe("parseAdvisorArgs", () => {
  it("parses an advice request", () => {
    const parsed = parseAdvisorArgs([
      "--angle=order,ticket",
      "--purpose=plan",
      "--scope=workspace",
      "--question=what next",
    ]);
    assert.equal(parsed.kind, "advice");
    if (parsed.kind !== "advice") return;
    assert.deepEqual(parsed.request.angles, ["order", "ticket"]);
    assert.equal(parsed.request.purpose, "plan");
    assert.deepEqual(parsed.request.scope, { kind: "workspace" });
    assert.equal(parsed.request.question, "what next");
  });

  it("parses a crossing preset", () => {
    const parsed = parseAdvisorArgs([
      "--preset=crossing",
      "--from=core",
      "--to=store",
      "--reason=StorePortTx",
      "--evidence=contract:core-P0-6",
    ]);
    assert.equal(parsed.kind, "crossing");
    if (parsed.kind !== "crossing") return;
    assert.equal(parsed.crossing.from, "core");
    assert.equal(parsed.crossing.to, "store");
    assert.deepEqual(parsed.crossing.evidence, ["contract:core-P0-6"]);
  });

  it("parses self-check", () => {
    assert.equal(parseAdvisorArgs(["--self-check"]).kind, "self-check");
  });

  it("rejects an unknown angle", () => {
    assert.throws(
      () => parseAdvisorArgs(["--angle=unknown", "--purpose=plan", "--scope=workspace"]),
      (error: unknown) => error instanceof AdvisorError && error.code === "UNSUPPORTED_ANGLE",
    );
  });
});

describe("main", () => {
  it("runs self-check without writes", () => {
    const root = createMinimalRoot();
    const output: string[] = [];
    const code = main(["--self-check"], { root, out: (text) => output.push(text) });
    assert.equal(code, 0);
    assert.ok(output.join("").includes("self-check"));
    assert.equal(existsSync(join(root, ".conver/advisories")), false);
  });

  it("writes only .conver/advisories with --write", () => {
    const root = createMinimalRoot();
    const code = main(
      ["--angle=status", "--purpose=report", "--scope=workspace", "--write"],
      { root, out: () => {} },
    );
    assert.equal(code, 0);
    const advisories = join(root, ".conver/advisories");
    assert.ok(existsSync(advisories));
    assert.equal(readdirSync(advisories).some((name) => name.endsWith(".md")), true);
  });
});

/** Write a minimal conver workspace at an explicit root with optional packages. */
// [::TICKET::] PX-520 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-520 --for-spec --no-implementation-order`.
function createWorkspaceAt(root: string, packageNames: readonly string[] = []): string {
  mkdirSync(root, { recursive: true });
  const packages = packageNames.map((name, index) => ({
    id: `pkg-${String(index + 1).padStart(4, "0")}`,
    name,
    path: `crates/${name}`,
    seed_required: true,
  }));
  writeFileSync(
    join(root, "WORKSPACIFY-TREE-MANIFEST.json"),
    JSON.stringify({ status: "COMPLETE", workspace: { packages } }),
  );
  writeFileSync(
    join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"),
    JSON.stringify({ status: "COMPLETE" }),
  );
  writeFileSync(
    join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
    JSON.stringify({ implementationOrder: { levels: packages.map((entry) => [entry.id]) } }),
  );
  writeFileSync(join(root, "Malfeasance.json"), JSON.stringify({ version: 1, records: [] }));
  for (const entry of packages) {
    const packageDirectory = join(root, entry.path);
    mkdirSync(packageDirectory, { recursive: true });
    writeFileSync(join(packageDirectory, "Tickets.json"), JSON.stringify({ phases: [] }));
  }
  return root;
}

// @verifies C004
describe("parseAdvisorArgs workspace detection and root", () => {
  it("parses --workspace-of with --json", () => {
    const parsed = parseAdvisorArgs(["--workspace-of=~/shyme/rtx", "--json"]);
    assert.equal(parsed.kind, "workspace-of");
    if (parsed.kind !== "workspace-of") return;
    assert.equal(parsed.target, "~/shyme/rtx");
    assert.equal(parsed.json, true);
  });

  it("rejects empty --workspace-of", () => {
    assert.throws(
      () => parseAdvisorArgs(["--workspace-of="]),
      (error: unknown) => error instanceof AdvisorError && error.code === "INVALID_ARGUMENT",
    );
  });

  it("rejects --workspace-of combined with advisory flags", () => {
    const conflicts = [
      ["--workspace-of=/tmp/x", "--angle=status"],
      ["--workspace-of=/tmp/x", "--self-check"],
      ["--workspace-of=/tmp/x", "--preset=crossing", "--from=a", "--to=b", "--reason=r"],
      ["--workspace-of=/tmp/x", "--write"],
    ];
    for (const argv of conflicts) {
      assert.throws(
        () => parseAdvisorArgs(argv),
        (error: unknown) => error instanceof AdvisorError && error.code === "INVALID_ARGUMENT",
        argv.join(" "),
      );
    }
  });

  it("parses --root on advice, crossing and self-check", () => {
    const advice = parseAdvisorArgs(["--root=~/shyme/rtx", "--angle=status"]);
    assert.equal(advice.kind, "advice");
    if (advice.kind === "advice") assert.equal(advice.root, "~/shyme/rtx");
    const crossing = parseAdvisorArgs([
      "--root=~/shyme/rtx",
      "--preset=crossing",
      "--from=core",
      "--to=store",
      "--reason=r",
    ]);
    assert.equal(crossing.kind, "crossing");
    if (crossing.kind === "crossing") assert.equal(crossing.root, "~/shyme/rtx");
    const selfCheck = parseAdvisorArgs(["--root=~/shyme/rtx", "--self-check"]);
    assert.equal(selfCheck.kind, "self-check");
    if (selfCheck.kind === "self-check") assert.equal(selfCheck.root, "~/shyme/rtx");
  });

  it("rejects an empty --root", () => {
    assert.throws(
      () => parseAdvisorArgs(["--root=", "--self-check"]),
      (error: unknown) => error instanceof AdvisorError && error.code === "INVALID_ARGUMENT",
    );
  });
});

// @verifies C004
describe("main --workspace-of", () => {
  it("prints JSON and a ~-relative workspace for a hit and records the cache", () => {
    const home = mkdtempSync(join(tmpdir(), "conver-cli-home-"));
    const root = createWorkspaceAt(join(home, "shyme", "crystal"));
    const output: string[] = [];
    const code = main([`--workspace-of=${join(root, "crates")}`, "--json"], {
      home,
      out: (text) => output.push(text),
    });
    assert.equal(code, 0);
    assert.deepEqual(JSON.parse(output.join("")), {
      contained: true,
      workspace: "~/shyme/crystal",
    });
    const cache = readFileSync(join(home, ".conver", "workspaces.json"), "utf8");
    assert.ok(cache.includes("~/shyme/crystal"));
    assert.equal(cache.includes(home), false);
    assert.equal(existsSync(join(root, ".conver")), false);
  });

  it("prints text hit and miss with exit 0", () => {
    const home = mkdtempSync(join(tmpdir(), "conver-cli-home-"));
    const root = createWorkspaceAt(join(home, "shyme", "crystal"));
    const hit: string[] = [];
    assert.equal(
      main([`--workspace-of=${join(root, "crates")}`], { home, out: (text) => hit.push(text) }),
      0,
    );
    assert.equal(hit.join(""), "workspace=~/shyme/crystal\n");
    const miss: string[] = [];
    assert.equal(
      main([`--workspace-of=${join(home, "Library", "Caches")}`], {
        home,
        out: (text) => miss.push(text),
      }),
      0,
    );
    assert.equal(miss.join(""), "workspace=none\n");
    const missJson: string[] = [];
    assert.equal(
      main([`--workspace-of=${join(home, "Library", "Caches")}`, "--json"], {
        home,
        out: (text) => missJson.push(text),
      }),
      0,
    );
    assert.deepEqual(JSON.parse(missJson.join("")), { contained: false, workspace: null });
  });

  it("warns on stderr for a malformed cache while detection still succeeds", () => {
    const home = mkdtempSync(join(tmpdir(), "conver-cli-home-"));
    mkdirSync(join(home, ".conver"), { recursive: true });
    writeFileSync(join(home, ".conver", "workspaces.json"), "{not json");
    const root = createWorkspaceAt(join(home, "shyme", "crystal"));
    const output: string[] = [];
    const errors: string[] = [];
    const code = main([`--workspace-of=${join(root, "crates")}`, "--json"], {
      home,
      out: (text) => output.push(text),
      err: (text) => errors.push(text),
    });
    assert.equal(code, 0);
    assert.deepEqual(JSON.parse(output.join("")), {
      contained: true,
      workspace: "~/shyme/crystal",
    });
    assert.match(errors.join(""), /CACHE_WARNING/);
  });
});

// @verifies C005
describe("main --root", () => {
  it("analyzes another workspace and writes advisories under the target root", () => {
    const home = mkdtempSync(join(tmpdir(), "conver-cli-home-"));
    const target = createWorkspaceAt(join(home, "shyme", "rtx"));
    const other = createWorkspaceAt(mkdtempSync(join(tmpdir(), "conver-cli-other-")));
    const output: string[] = [];
    const errors: string[] = [];
    const code = main(
      [
        "--root=~/shyme/rtx",
        "--angle=status",
        "--purpose=report",
        "--scope=workspace",
        "--write",
        "--json",
      ],
      {
        home,
        root: other,
        out: (text) => output.push(text),
        err: (text) => errors.push(text),
      },
    );
    assert.equal(code, 0, errors.join(""));
    const raw = output.join("");
    const report = JSON.parse(raw) as { reproductions: string[] };
    assert.ok(report.reproductions.some((line) => line.includes("--root=~/shyme/rtx")));
    assert.equal(raw.includes(home), false);
    assert.equal(existsSync(join(target, ".conver", "advisories")), true);
    assert.equal(existsSync(join(other, ".conver", "advisories")), false);
  });

  it("uses the target workspace for self-check", () => {
    const home = mkdtempSync(join(tmpdir(), "conver-cli-home-"));
    createWorkspaceAt(join(home, "shyme", "rtx"), ["core"]);
    const other = createWorkspaceAt(mkdtempSync(join(tmpdir(), "conver-cli-other-")));
    const output: string[] = [];
    const code = main(["--root=~/shyme/rtx", "--self-check"], {
      home,
      root: other,
      out: (text) => output.push(text),
    });
    assert.equal(code, 0);
    assert.ok(output.join("").includes("packages=1"));
  });

  it("uses the target workspace for crossing", () => {
    const home = mkdtempSync(join(tmpdir(), "conver-cli-home-"));
    createWorkspaceAt(join(home, "shyme", "rtx"), ["core", "store"]);
    const other = createWorkspaceAt(mkdtempSync(join(tmpdir(), "conver-cli-other-")));
    const output: string[] = [];
    const code = main(
      [
        "--root=~/shyme/rtx",
        "--preset=crossing",
        "--from=core",
        "--to=store",
        "--reason=cross",
        "--json",
      ],
      { home, root: other, out: (text) => output.push(text) },
    );
    assert.equal(code, 0);
    const report = JSON.parse(output.join("")) as { reproductions: string[]; verdict: string };
    assert.equal(typeof report.verdict, "string");
    assert.ok(report.reproductions.some((line) => line.includes("--root=~/shyme/rtx")));
    assert.ok(output.join("").includes("core"));
  });

  it("fails closed with MISSING_MANIFEST for a non-workspace root", () => {
    const home = mkdtempSync(join(tmpdir(), "conver-cli-home-"));
    const missing = join(home, "not-a-workspace");
    mkdirSync(missing, { recursive: true });
    const errors: string[] = [];
    const code = main([`--root=${missing}`, "--self-check"], {
      home,
      err: (text) => errors.push(text),
    });
    assert.equal(code, 2);
    assert.match(errors.join(""), /MISSING_MANIFEST/);
    assert.equal(existsSync(join(missing, ".conver")), false);
  });
});
