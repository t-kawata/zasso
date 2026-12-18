// repair-stage-counter.test.mjs — safe dry-run/apply behavior of the stage counter reconciler.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CLI = join(ROOT, ".claude", "scripts", "conver", "repair-stage-counter.js");

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "repair-stage-counter-cli-"));
  const pkgDir = join(root, "crates", "a");
  const scriptDir = join(root, ".claude", "scripts", "grill-me-for-rfc");
  mkdirSync(pkgDir, { recursive: true });
  mkdirSync(scriptDir, { recursive: true });
  writeFileSync(join(pkgDir, "Status.json"), JSON.stringify({
    state: "DONE",
    grillGeneration: 1,
    completedSessions: 1,
  }));
  writeFileSync(join(pkgDir, "RFC.md"), "# RFC\n");
  writeFileSync(join(scriptDir, "update-status.js"), [
    "const fs = require('node:fs');",
    "const path = require('node:path');",
    "const dir = process.argv[2];",
    "if (process.argv[3] !== 'begin-run') process.exit(2);",
    "const file = path.join(dir, 'Status.json');",
    "const status = JSON.parse(fs.readFileSync(file, 'utf8'));",
    "status.grillGeneration = (status.grillGeneration ?? 0) + 1;",
    "fs.writeFileSync(file, JSON.stringify(status));",
  ].join("\n"));
  return { root, pkgDir };
}

function run(args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
}

test("dry-run reports applicability without writing, and --apply reconciles once", () => {
  const { root, pkgDir } = fixture();
  try {
    const dry = run([`--root=${root}`, `--package=${pkgDir}`, "--stage=grill", "--round=2"]);
    assert.equal(dry.status, 0, dry.stdout + dry.stderr);
    assert.match(dry.stdout, /applicable: yes/);
    assert.match(dry.stdout, /dry-run only/);
    const before = JSON.parse(readFileSync(join(pkgDir, "Status.json"), "utf8"));
    assert.equal(before.grillGeneration, 1);
    assert.equal(existsSync(join(root, ".conver")), false);

    const applied = run([`--root=${root}`, `--package=${pkgDir}`, "--stage=grill", "--round=2", "--apply"]);
    assert.equal(applied.status, 0, applied.stdout + applied.stderr);
    assert.match(applied.stdout, /applied: yes/);
    const after = JSON.parse(readFileSync(join(pkgDir, "Status.json"), "utf8"));
    assert.equal(after.grillGeneration, 2);

    const again = run([`--root=${root}`, `--package=${pkgDir}`, "--stage=grill", "--round=2", "--apply"]);
    assert.equal(again.status, 1);
    assert.match(again.stdout, /already reached round 2/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("refuses an unsupported stage and rolls back a failed writer", () => {
  const { root, pkgDir } = fixture();
  try {
    const unsupported = run([`--root=${root}`, `--package=${pkgDir}`, "--stage=explain", "--round=2", "--apply"]);
    assert.equal(unsupported.status, 1);
    assert.match(unsupported.stdout, /no mechanical counter writer/);

    writeFileSync(join(root, ".claude", "scripts", "grill-me-for-rfc", "update-status.js"), "// begin-run\nprocess.exit(3);\n");
    const before = readFileSync(join(pkgDir, "Status.json"), "utf8");
    const failed = run([`--root=${root}`, `--package=${pkgDir}`, "--stage=grill", "--round=2", "--apply"]);
    assert.equal(failed.status, 1);
    assert.match(failed.stdout, /rolled back/);
    assert.equal(readFileSync(join(pkgDir, "Status.json"), "utf8"), before);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
