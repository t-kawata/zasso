// stage-progress.test.ts — the relative-run progress fingerprint.
//
// A relative stage must report whether an attempt changed the workspace. The
// counter is the signal for educe, grill, smooth, graphify, boundify and split;
// workspacify and explain expose only a 0/1 completion counter, so their
// published artifacts are hashed instead.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { readStageProgress } from "./stage-progress.js";

const SHA256 = /^sha256:[0-9a-f]{64}$/;

// @verifies C008
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
describe("readStageProgress", () => {
  it("C008: hashes the explain artifact and reports absence", () => {
    const directory = mkdtempSync(join(tmpdir(), "px469-progress-"));
    try {
      const input = {
        stage: "explain" as const,
        root: directory,
        packagePath: ".",
        directory,
        cwd: directory,
        packageId: "pkg-a",
      };
      assert.strictEqual(readStageProgress(input), "absent");

      writeFileSync(join(directory, "EXPLAIN-RFC-SEED.md"), "one\n");
      const first = readStageProgress(input);
      assert.match(first, SHA256);

      writeFileSync(join(directory, "EXPLAIN-RFC-SEED.md"), "two\n");
      assert.notStrictEqual(readStageProgress(input), first);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("C008: hashes the workspacify manifests", () => {
    const root = mkdtempSync(join(tmpdir(), "px469-progress-"));
    try {
      const input = { stage: "workspacify" as const, root, cwd: root, packageId: null };
      assert.strictEqual(readStageProgress(input), "absent");

      writeFileSync(join(root, "WORKSPACIFY-TREE-MANIFEST.json"), JSON.stringify({ status: "COMPLETE" }));
      const first = readStageProgress(input);
      assert.match(first, SHA256);

      writeFileSync(
        join(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"),
        JSON.stringify({ status: "COMPLETE" }),
      );
      assert.notStrictEqual(readStageProgress(input), first);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("C008: reads the counter for a package stage and reports unknown without a directory", () => {
    const directory = mkdtempSync(join(tmpdir(), "px469-progress-"));
    try {
      writeFileSync(join(directory, "Status.json"), JSON.stringify({ grillGeneration: 3 }));
      assert.strictEqual(
        readStageProgress({
          stage: "grill",
          root: directory,
          packagePath: ".",
          directory,
          cwd: directory,
          packageId: "pkg-a",
        }),
        "3",
      );
      assert.strictEqual(
        readStageProgress({
          stage: "grill",
          root: directory,
          packagePath: ".",
          cwd: directory,
          packageId: "pkg-a",
        }),
        "unknown",
      );
      // A workspace-scoped counter needs no package directory: an absent root
      // record is "null", not the package-stage "unknown".
      assert.strictEqual(
        readStageProgress({
          stage: "educe",
          root: directory,
          cwd: directory,
          packageId: null,
        }),
        "null",
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
