// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
// @verifies C004
// directory-scope.test.ts — PX-531 workspace/package/any directory inspection.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DirectoryScopeError,
  inspectDirectoryScope,
} from "./directory-scope.js";
import type { DirectoryScopeIo } from "./directory-scope.js";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function fixtureIo(): Partial<DirectoryScopeIo> {
  const workspaceRoot = "/tmp/ws";
  const files = new Set([
    `${workspaceRoot}/WORKSPACIFY-TREE-MANIFEST.json`,
    `${workspaceRoot}/SYSTEM-DESIGN.md`,
    `${workspaceRoot}/.claude/scripts/amend-rfc-up/verify-law-skill.mjs`,
    `${workspaceRoot}/.claude/scripts/amend-rfc-up/verify-okf-skill.mjs`,
    `${workspaceRoot}/.claude/commands/pickup-conver-update-candidates.md`,
    `${workspaceRoot}/.claude/scripts/pickup-conver-update-candidates/cli.js`,
    `${workspaceRoot}/crates/a/Tickets.json`,
    "/tmp/standalone/file.txt",
  ]);
  const dirs = new Set([
    workspaceRoot,
    `${workspaceRoot}/crates`,
    `${workspaceRoot}/crates/a`,
    `${workspaceRoot}/crates/ab`,
    `${workspaceRoot}/crates/abx`,
    "/tmp/standalone",
  ]);
  const manifest = JSON.stringify({
    workspace: {
      packages: [
        { id: "pkg-a", path: "crates/a" },
        { id: "pkg-ab", path: "crates/ab" },
      ],
    },
  });
  return {
    exists: (file) => files.has(file),
    isDirectory: (file) => dirs.has(file),
    isFile: (file) => files.has(file),
    readFile: () => manifest,
    realpath: (file) => file,
    hasGitUpstream: () => true,
  };
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function rejectsWith(cwd: string, spec: { name: string; directoryScope: "workspace" | "package" | "any" }, code: string): void {
  assert.throws(
    () => inspectDirectoryScope(spec, cwd, fixtureIo()),
    (error: unknown) => error instanceof DirectoryScopeError && error.code === code,
  );
}

describe("directory scope PX-531", () => {
  it("C004: accepts exact workspace root and exact package directory", () => {
    const workspace = inspectDirectoryScope(
      { name: "/educe-sequences", directoryScope: "workspace" },
      "/tmp/ws",
      fixtureIo(),
    );
    assert.equal(workspace.ok, true);
    assert.equal(workspace.cwd, "/tmp/ws");
    const packageResult = inspectDirectoryScope(
      { name: "/explain-seed", directoryScope: "package" },
      "/tmp/ws/crates/a",
      fixtureIo(),
    );
    assert.equal(packageResult.ok, true);
    assert.equal(packageResult.packageId, "pkg-a");
  });

  it("C004: rejects workspace command in package directory and package sibling prefixes", () => {
    rejectsWith("/tmp/ws/crates/a", { name: "/educe-sequences", directoryScope: "workspace" }, "PACKAGE_DIRECTORY_REQUIRED");
    rejectsWith("/tmp/ws/crates/abx", { name: "/explain-seed", directoryScope: "package" }, "PACKAGE_DIRECTORY_REQUIRED");
    rejectsWith("/tmp/ws/crates", { name: "/explain-seed", directoryScope: "package" }, "PACKAGE_DIRECTORY_REQUIRED");
  });

  it("C004: checks required files and any directory existence", () => {
    const io = fixtureIo();
    const original = io.isFile!;
    io.isFile = (file) => file === "/tmp/ws/crates/a/Tickets.json" ? false : original(file);
    assert.throws(
      () => inspectDirectoryScope(
        { name: "/condense-tickets", directoryScope: "package" },
        "/tmp/ws/crates/a",
        io,
      ),
      (error: unknown) => error instanceof DirectoryScopeError && error.code === "REQUIRED_FILE_MISSING",
    );
    rejectsWith("/missing", { name: "/suggest-min-tickets", directoryScope: "any" }, "DIRECTORY_NOT_FOUND");
    assert.equal(
      inspectDirectoryScope({ name: "/suggest-min-tickets", directoryScope: "any" }, "/tmp/standalone", fixtureIo()).ok,
      true,
    );
  });

  it("C004: checks workspace command sentinels", () => {
    assert.equal(
      inspectDirectoryScope({ name: "/workspacify-tree", directoryScope: "workspace" }, "/tmp/ws", fixtureIo()).ok,
      true,
    );
    assert.equal(
      inspectDirectoryScope({ name: "/build-law-skill", directoryScope: "workspace" }, "/tmp/ws", fixtureIo()).ok,
      true,
    );
    assert.equal(
      inspectDirectoryScope({ name: "/pickup-conver-update-candidates", directoryScope: "workspace" }, "/tmp/ws", fixtureIo()).ok,
      true,
    );
    rejectsWith("/tmp/standalone", { name: "/workspacify-tree", directoryScope: "workspace" }, "WORKSPACE_ROOT_REQUIRED");
  });
});
