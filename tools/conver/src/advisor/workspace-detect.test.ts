// workspace-detect.test.ts — workspace resolution, cache fast path and sanitization.
//
// Fixtures use a temporary home so the real ~/.conver/workspaces.json is never touched.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { AdvisorError } from "./types.js";
import {
  findContainingWorkspace,
  isObviousNonWorkspacePrefix,
  isWorkspaceRoot,
  normalizeHomePath,
  readWorkspaceCache,
  resolveWorkspaceRootTarget,
  WORKSPACE_CACHE_PATH,
  writeWorkspaceCache,
} from "./workspace-detect.js";

/** Write the three workspacify manifests that define a conver workspace root. */
// [::TICKET::] PX-520 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-520 --for-spec --no-implementation-order`.
function writeWorkspaceManifests(root: string): void {
  mkdirSync(root, { recursive: true });
  writeFileSync(
    join(root, "WORKSPACIFY-TREE-MANIFEST.json"),
    JSON.stringify({ status: "COMPLETE", workspace: { packages: [] } }),
  );
  writeFileSync(
    join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"),
    JSON.stringify({ status: "COMPLETE" }),
  );
  writeFileSync(
    join(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
    JSON.stringify({ implementationOrder: { levels: [] } }),
  );
}

/** Create an isolated temporary home directory. */
// [::TICKET::] PX-520 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-520 --for-spec --no-implementation-order`.
function createTempHome(): string {
  return mkdtempSync(join(tmpdir(), "conver-ws-home-"));
}

/** Cache file location under an isolated home. */
// [::TICKET::] PX-520 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-520 --for-spec --no-implementation-order`.
function cacheFile(home: string): string {
  return join(home, ".conver", "workspaces.json");
}

// @verifies C001
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
describe("findContainingWorkspace", () => {
  it("resolves a nested directory upward to the nearest all-manifest ancestor", () => {
    const home = createTempHome();
    const root = join(home, "shyme", "gaia");
    writeWorkspaceManifests(root);
    const nested = join(root, "crates", "core", "src");
    mkdirSync(nested, { recursive: true });

    assert.equal(findContainingWorkspace(nested, { home }), root);
    assert.equal(findContainingWorkspace(root, { home }), root);
  });

  it("reports a parent holding only a subset of the manifests as an incomplete conver workspace", () => {
    const home = createTempHome();
    const partial = join(home, "shyme", "partial");
    mkdirSync(partial, { recursive: true });
    writeFileSync(join(partial, "WORKSPACIFY-TREE-MANIFEST.json"), "{}");

    assert.equal(isWorkspaceRoot(partial), true);
    assert.equal(findContainingWorkspace(join(partial, "src"), { home }), partial);
  });
});

// @verifies C002
describe("workspace-root cache fast path", () => {
  it("returns a cached root for every descendant with zero filesystem checks", () => {
    const home = createTempHome();
    const root = join(home, "shyme", "p2pbx");
    writeWorkspaceManifests(root);
    writeWorkspaceCache(home, ["~/shyme/p2pbx"]);
    rmSync(join(root, "WORKSPACIFY-TREE-MANIFEST.json"));
    let existenceChecks = 0;
    const exists = (target: string): boolean => {
      existenceChecks += 1;
      return existsSync(target);
    };

    assert.equal(findContainingWorkspace(join(root, "crates", "p2pbx-core"), { home, exists }), root);
    assert.equal(findContainingWorkspace(root, { home, exists }), root);
    assert.equal(existenceChecks, 0);
  });

  it("selects the deepest cached root and rejects a sibling sharing a string prefix", () => {
    const home = createTempHome();
    const outer = join(home, "shyme");
    const nested = join(outer, "gaia");
    writeWorkspaceCache(home, ["~/shyme/gaia"]);
    assert.equal(findContainingWorkspace(join(nested, "crates", "gaia-core"), { home }), nested);
    assert.equal(findContainingWorkspace(join(outer, "gaiax", "src"), { home }), null);

    writeWorkspaceCache(home, ["~/shyme", "~/shyme/gaia"]);
    assert.equal(findContainingWorkspace(join(nested, "crates", "gaia-core"), { home }), nested);
    assert.equal(findContainingWorkspace(join(outer, "other", "src"), { home }), outer);
  });

  it("stores sorted deduplicated workspace roots only", () => {
    const home = createTempHome();
    const first = join(home, "shyme", "a");
    const second = join(home, "shyme", "b");
    writeWorkspaceCache(home, [second, first, first]);

    const cacheFileContent = readFileSync(cacheFile(home), "utf8");
    const parsed = JSON.parse(cacheFileContent) as { version: number; workspaces: string[] };
    assert.equal(parsed.version, 1);
    assert.deepEqual(parsed.workspaces, ["~/shyme/a", "~/shyme/b"]);
    assert.deepEqual(readWorkspaceCache(home), ["~/shyme/a", "~/shyme/b"]);
  });
});

// @verifies C003
describe("cache sanitization and obvious non-workspace prefix", () => {
  it("writes ~-relative paths and never an absolute home path", () => {
    const home = createTempHome();
    const root = join(home, "shyme", "loom");
    writeWorkspaceManifests(root);

    assert.equal(WORKSPACE_CACHE_PATH, "~/.conver/workspaces.json");
    assert.equal(findContainingWorkspace(join(root, "crates"), { home }), root);
    const cacheFileContent = readFileSync(cacheFile(home), "utf8");
    assert.ok(cacheFileContent.includes("~/shyme/loom"));
    assert.equal(cacheFileContent.includes(home), false);
    assert.equal(normalizeHomePath(root, home), "~/shyme/loom");
  });

  it("ignores malformed cache entries and malformed JSON with a warning", () => {
    const home = createTempHome();
    const root = join(home, "shyme", "loom");
    mkdirSync(join(home, ".conver"), { recursive: true });
    writeFileSync(
      cacheFile(home),
      JSON.stringify({ version: 1, workspaces: [root, "~/shyme/loom", "not-relative"] }),
    );
    const invalidEntryWarnings: string[] = [];
    assert.deepEqual(
      readWorkspaceCache(home, (message) => invalidEntryWarnings.push(message)),
      ["~/shyme/loom"],
    );
    assert.ok(invalidEntryWarnings.some((message) => message.includes("CACHE_WARNING")));

    writeFileSync(cacheFile(home), "{not json");
    const malformedWarnings: string[] = [];
    assert.deepEqual(
      readWorkspaceCache(home, (message) => malformedWarnings.push(message)),
      [],
    );
    assert.ok(malformedWarnings.some((message) => message.includes("CACHE_WARNING")));

    writeWorkspaceManifests(root);
    assert.equal(
      findContainingWorkspace(join(root, "crates"), { home }),
      root,
    );
  });

  it("returns none for obvious non-workspace prefixes with zero filesystem checks", () => {
    const home = createTempHome();
    let existenceChecks = 0;
    const exists = (): boolean => {
      existenceChecks += 1;
      return true;
    };

    assert.equal(isObviousNonWorkspacePrefix(join(home, "Library", "Caches", "x"), home), true);
    assert.equal(isObviousNonWorkspacePrefix("/usr/include/stdio.h", home), true);
    assert.equal(
      findContainingWorkspace(join(home, "Library", "Caches", "x"), { home, exists }),
      null,
    );
    assert.equal(findContainingWorkspace("/usr/include/stdio.h", { home, exists }), null);
    assert.equal(existenceChecks, 0);
  });

  it("detects a workspace outside $HOME but never caches it", () => {
    const home = createTempHome();
    const outsideRoot = mkdtempSync(join(tmpdir(), "conver-outside-"));
    writeWorkspaceManifests(outsideRoot);

    assert.equal(findContainingWorkspace(join(outsideRoot, "crates"), { home }), outsideRoot);
    assert.deepEqual(readWorkspaceCache(home), []);
  });
});

describe("resolveWorkspaceRootTarget", () => {
  it("expands ~ and returns the absolute root for a conver workspace", () => {
    const home = createTempHome();
    const root = join(home, "shyme", "ok");
    writeWorkspaceManifests(root);

    assert.equal(resolveWorkspaceRootTarget("~/shyme/ok", { home }), root);
  });

  it("fails closed when the target lacks the three manifests", () => {
    const home = createTempHome();
    const missing = join(home, "shyme", "not-workspace");
    mkdirSync(missing, { recursive: true });

    assert.throws(
      () => resolveWorkspaceRootTarget(missing, { home }),
      (error: unknown) => error instanceof AdvisorError && error.code === "MISSING_MANIFEST",
    );
  });
});
