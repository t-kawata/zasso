// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// repair-registry.test.ts — whitelisted mechanical repair inspect/backup/apply/verify/rollback.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createScopeWorkspace } from "./advisor/test-fixture.js";
import {
  createDefaultRepairRegistry,
  createMechanicalRepair,
} from "./repair-registry.js";

describe("mechanical repair registry", () => {
  // @verifies C001
  it("C001 recovers corrupt Tickets.json with backup, verifies, and is idempotent", () => {
    const { root, core, store } = createScopeWorkspace();
    const registry = createDefaultRepairRegistry();
    const ticketsPath = join(core, "Tickets.json");
    const backupRoot = join(root, ".conver", "restore-backups", "2026-12-17T00-00-00-000Z");
    const context = { root, packageDirectory: core, backupRoot, nowMs: Date.parse("2026-12-17T00:00:00Z") };
    writeFileSync(ticketsPath, "");
    const failure = { code: "TICKETS_UNREADABLE", message: "empty Tickets.json" };
    const inspection = registry.inspect(failure, context);
    assert.equal(inspection.applicable, true);
    assert.equal(inspection.repairId, "repair-corrupt-tickets");
    const result = registry.run(failure, context);
    assert.equal(result.ok, true);
    assert.equal(result.applied, true);
    assert.ok(JSON.parse(readFileSync(ticketsPath, "utf8")));
    assert.ok(result.backupPath !== null && existsSync(result.backupPath));
    assert.equal(readFileSync(result.backupPath, "utf8"), "");
    assert.equal(registry.verifyFailure(failure, context).ok, true);
    const second = registry.run(failure, context);
    assert.equal(second.ok, true);
    assert.equal(second.applied, false);
    const other = registry.run({ code: "TICKETS_UNREADABLE", message: "empty" }, { ...context, packageDirectory: store });
    assert.equal(other.ok, true);
    assert.equal(other.applied, false);
  });

  // @verifies C001
  it("C001 rolls back byte-identically when a repair verifier fails", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-repair-rollback-"));
    const target = join(root, "probe.txt");
    writeFileSync(target, "original");
    const repair = createMechanicalRepair({
      id: "rollback-probe",
      failureCodes: ["STALE_LOCK"],
      targetPath: () => target,
      inspect: () => ({ applicable: true, reason: "probe" }),
      apply: () => {
        writeFileSync(target, "tampered");
        return { changed: true, description: "tampered probe" };
      },
      verify: () => ({ ok: false, reason: "verifier rejected probe" }),
    });
    const result = repair.run({ root, packageDirectory: root });
    assert.equal(result.ok, false);
    assert.equal(result.applied, false);
    assert.equal(readFileSync(target, "utf8"), "original");
    rmSync(root, { recursive: true, force: true });
  });

  // @verifies C001
  it("C001 reclaims a stale lock only when its holder is dead or past the stale window", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-repair-lock-"));
    const lockPath = join(root, ".conver", "workspace.lock");
    mkdirSync(join(root, ".conver"), { recursive: true });
    writeFileSync(lockPath, JSON.stringify({
      pid: 424242,
      startedAt: "2026-12-17T00:00:00.000Z",
      heartbeatAt: "2026-12-17T00:01:00.000Z",
    }));
    const registry = createDefaultRepairRegistry();
    const liveNowMs = Date.parse("2026-12-17T00:05:00.000Z");
    const nowMs = Date.parse("2026-12-17T00:30:00.000Z");
    const live = registry.run(
      { code: "STALE_LOCK", message: "held" },
      { root, packageDirectory: root, nowMs: liveNowMs, isAlive: () => true },
    );
    assert.equal(live.applied, false);
    assert.equal(existsSync(lockPath), true);
    const backupRoot = join(root, ".conver", "restore-backups", "lock-probe");
    const reclaimed = registry.run(
      { code: "STALE_LOCK", message: "dead holder" },
      { root, packageDirectory: root, nowMs, isAlive: () => false, backupRoot },
    );
    assert.equal(reclaimed.ok, true);
    assert.equal(reclaimed.applied, true);
    assert.equal(existsSync(lockPath), false);
    assert.ok(reclaimed.backupPath !== null && existsSync(reclaimed.backupPath));
    const again = registry.run(
      { code: "STALE_LOCK", message: "dead holder" },
      { root, packageDirectory: root, nowMs, isAlive: () => false, backupRoot },
    );
    assert.equal(again.applied, false);
    rmSync(root, { recursive: true, force: true });
  });

  // @verifies C001
  it("C001 reclaims a stale session lock when the workspace lock is absent", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-repair-session-lock-"));
    const sessionLock = join(root, ".conver", "sessions", "s-1.lock");
    mkdirSync(join(root, ".conver", "sessions"), { recursive: true });
    writeFileSync(sessionLock, JSON.stringify({
      pid: 424242,
      startedAt: "2026-12-17T00:00:00.000Z",
      heartbeatAt: "2026-12-17T00:01:00.000Z",
    }));
    const backupRoot = join(root, ".conver", "restore-backups", "session-lock-probe");
    const result = createDefaultRepairRegistry().run(
      { code: "SESSION_LOCKED", message: "session lock held" },
      {
        root,
        packageDirectory: root,
        backupRoot,
        nowMs: Date.parse("2026-12-17T00:30:00.000Z"),
        isAlive: () => false,
      },
    );
    assert.equal(result.ok, true);
    assert.equal(result.applied, true);
    assert.equal(existsSync(sessionLock), false);
    assert.ok(result.backupPath !== null && existsSync(result.backupPath));
    rmSync(root, { recursive: true, force: true });
  });

  // @verifies C001
  it("C001 leaves unregistered codes and semantic artifacts untouched", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-repair-scope-"));
    const semantic = join(root, "README.md");
    writeFileSync(semantic, "# keep\n");
    const registry = createDefaultRepairRegistry();
    const result = registry.run(
      { code: "STAGE_NOT_ACCEPTED", message: "semantic", artifactPath: "README.md" },
      { root, packageDirectory: root, artifactPath: semantic },
    );
    assert.equal(result.ok, true);
    assert.equal(result.applied, false);
    assert.equal(readFileSync(semantic, "utf8"), "# keep\n");
    assert.equal(registry.inspect({ code: "UNKNOWN_CODE", message: "x" }, { root, packageDirectory: root }).applicable, false);
    rmSync(root, { recursive: true, force: true });
  });
});
