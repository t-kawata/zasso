// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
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
  runWorkProgressRepair,
} from "./repair-registry.js";
import {
  computeCanonicalTicketSetDigest,
  computeLegacyTicketSetDigest,
} from "../.claude/scripts/workspacify-order/lib/ticket-set-digest.mjs";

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

  // @verifies C005
  it("C005 repairs PX phase order and migrates the matching boundary digest", () => {
    const { root, core } = createScopeWorkspace();
    const ticketsPath = join(core, "Tickets.json");
    const pxLast = {
      phases: [
        { id: 0, name: "P0", tickets: [{ id: 1, phaseId: 0, status: "reviewed", title: "t" }] },
        { id: -1, name: "PX", tickets: [{ id: 1, phaseId: -1, status: "reviewed", title: "px" }] },
      ],
    };
    writeFileSync(ticketsPath, JSON.stringify(pxLast, null, 2) + "\n");
    const boundaryPath = join(core, ".conver-boundary.json");
    const legacyDigest = computeLegacyTicketSetDigest(pxLast);
    writeFileSync(boundaryPath, JSON.stringify({
      version: 1,
      packageId: "pkg-0001",
      lastReviewedTicketKey: "P0-1",
      lastReviewedAt: "2026-12-02T00:00:00.000Z",
      reviewedSinceResolve: 0,
      ticketSetDigest: legacyDigest,
      consolidate: {
        status: "COMPLETE",
        startedAt: "2026-12-02T00:00:01.000Z",
        finishedAt: "2026-12-02T00:00:02.000Z",
        addedTicketKeys: [],
      },
      find: {
        status: "COMPLETE",
        startedAt: "2026-12-02T00:00:03.000Z",
        finishedAt: "2026-12-02T00:00:04.000Z",
        addedTicketKeys: [],
      },
      completionSource: "boundary",
      adoptedAt: null,
    }));
    const backupRoot = join(root, ".conver", "restore-backups", "work-progress");
    const result = runWorkProgressRepair({
      root,
      packageDirectories: [core],
      backupRoot,
      nowMs: Date.parse("2026-12-25T00:00:00Z"),
    });
    assert.equal(result.applied, true);
    assert.equal(JSON.parse(readFileSync(ticketsPath, "utf8")).phases[0].id, -1);
    assert.equal(
      JSON.parse(readFileSync(boundaryPath, "utf8")).ticketSetDigest,
      computeCanonicalTicketSetDigest(pxLast),
    );
    assert.ok(result.backupPath !== null && existsSync(result.backupPath));
    const again = runWorkProgressRepair({
      root,
      packageDirectories: [core],
      backupRoot,
      nowMs: Date.parse("2026-12-25T00:00:00Z"),
    });
    assert.equal(again.applied, false);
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

  // @verifies C003
  it("C003 reclaims only the explicit stale lock path and keeps live or unrelated session locks", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-repair-session-lock-"));
    const sessions = join(root, ".conver", "sessions");
    mkdirSync(sessions, { recursive: true });
    const workspaceLock = join(root, ".conver", "workspace.lock");
    const sessionLock = join(sessions, "s-1.lock");
    const unrelatedLock = join(sessions, "other.lock");
    const liveLock = join(sessions, "live.lock");
    const staleRecord = (pid: number) => JSON.stringify({
      pid,
      startedAt: "2026-12-17T00:00:00.000Z",
      heartbeatAt: "2026-12-17T00:01:00.000Z",
    });
    writeFileSync(workspaceLock, staleRecord(424242));
    writeFileSync(sessionLock, staleRecord(424243));
    writeFileSync(unrelatedLock, staleRecord(424244));
    writeFileSync(liveLock, JSON.stringify({
      pid: process.pid,
      startedAt: new Date().toISOString(),
      heartbeatAt: new Date().toISOString(),
    }));
    const backupRoot = join(root, ".conver", "restore-backups", "lock-probe");
    const registry = createDefaultRepairRegistry();
    const context = {
      root,
      packageDirectory: root,
      backupRoot,
      nowMs: Date.parse("2026-12-17T00:30:00.000Z"),
      isAlive: (pid: number) => pid === process.pid,
    };
    const live = registry.run({ code: "STALE_LOCK", message: "live" }, { ...context, lockPath: liveLock });
    assert.equal(live.applied, false);
    assert.equal(existsSync(liveLock), true);
    const reclaimed = registry.run(
      { code: "STALE_LOCK", message: "session stale" },
      { ...context, lockPath: sessionLock },
    );
    assert.equal(reclaimed.ok, true);
    assert.equal(reclaimed.applied, true);
    assert.equal(existsSync(sessionLock), false);
    assert.ok(reclaimed.backupPath !== null && existsSync(reclaimed.backupPath));
    assert.equal(existsSync(unrelatedLock), true);
    assert.equal(existsSync(workspaceLock), true);
    const unregistered = registry.run(
      { code: "SESSION_LOCKED", message: "live holder" },
      { ...context, lockPath: liveLock },
    );
    assert.equal(unregistered.applied, false);
    assert.equal(existsSync(liveLock), true);
    rmSync(root, { recursive: true, force: true });
  });

  // @verifies C001
  it("C001 recovers a Tickets.json larger than one megabyte from git HEAD and contains apply exceptions", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-repair-large-"));
    try {
      const pkgDir = join(root, "crates", "a");
      mkdirSync(pkgDir, { recursive: true });
      const ticketsPath = join(pkgDir, "Tickets.json");
      const validLarge = JSON.stringify({
        round: 1,
        phases: [],
        metadata: { padding: "x".repeat(1_200_000) },
      });
      execFileSync("git", ["init", "-q"], { cwd: root });
      writeFileSync(ticketsPath, validLarge);
      execFileSync("git", ["add", "."], { cwd: root });
      execFileSync(
        "git",
        ["-c", "user.email=fixture@example.invalid", "-c", "user.name=fixture", "commit", "-qm", "seed"],
        { cwd: root },
      );
      writeFileSync(ticketsPath, "{not json");
      const backupRoot = join(root, ".conver", "restore-backups", "large-probe");
      const registry = createDefaultRepairRegistry();
      const failure = { code: "TICKETS_UNREADABLE", message: "malformed large Tickets.json" };
      assert.equal(registry.inspect(failure, { root, packageDirectory: pkgDir }).applicable, true);
      const result = registry.run(failure, { root, packageDirectory: pkgDir, backupRoot, nowMs: Date.now() });
      assert.equal(result.ok, true);
      assert.equal(result.applied, true);
      assert.ok(Array.isArray(JSON.parse(readFileSync(ticketsPath, "utf8")).phases));
      assert.equal(readFileSync(result.backupPath!, "utf8"), "{not json");
      assert.equal(registry.run(failure, { root, packageDirectory: pkgDir, backupRoot }).applied, false);
      const throwing = createMechanicalRepair({
        id: "px528-throwing-apply",
        failureCodes: ["TICKETS_UNREADABLE"],
        targetPath: () => ticketsPath,
        inspect: () => ({ applicable: true, reason: "throw probe" }),
        apply: () => { throw new Error("EACCES"); },
        verify: () => ({ ok: true, reason: "never" }),
      });
      writeFileSync(ticketsPath, "original-bytes");
      const contained = throwing.run({ root, packageDirectory: pkgDir, backupRoot });
      assert.equal(contained.ok, false);
      assert.equal(contained.applied, false);
      assert.equal(readFileSync(ticketsPath, "utf8"), "original-bytes");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  // @verifies C001
  it("C001 contains inspection and target-resolution exceptions without touching the target", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-repair-inspect-"));
    try {
      const target = join(root, "Tickets.json");
      writeFileSync(target, "original-bytes");
      const throwingInspect = createMechanicalRepair({
        id: "px529-throwing-inspect",
        failureCodes: ["TICKETS_UNREADABLE"],
        targetPath: () => target,
        inspect: () => { throw new Error("EACCES inspect"); },
        apply: () => ({ changed: true, description: "never" }),
        verify: () => ({ ok: true, reason: "never" }),
      });
      const inspectFailure = throwingInspect.run({ root, packageDirectory: root });
      assert.equal(inspectFailure.ok, false);
      assert.equal(inspectFailure.applied, false);
      assert.match(inspectFailure.reason, /inspection failed: EACCES inspect/);
      assert.equal(readFileSync(target, "utf8"), "original-bytes");

      const throwingTarget = createMechanicalRepair({
        id: "px529-throwing-target",
        failureCodes: ["TICKETS_UNREADABLE"],
        targetPath: () => { throw new Error("ENOENT target"); },
        inspect: () => ({ applicable: true, reason: "target probe" }),
        apply: () => ({ changed: true, description: "never" }),
        verify: () => ({ ok: true, reason: "never" }),
      });
      const targetFailure = throwingTarget.run({ root, packageDirectory: root });
      assert.equal(targetFailure.ok, false);
      assert.equal(targetFailure.applied, false);
      assert.match(targetFailure.reason, /target resolution failed: ENOENT target/);
      assert.equal(readFileSync(target, "utf8"), "original-bytes");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  // @verifies C001
  it("C001 rejects schema-invalid recovery sources without overwriting unrecoverable data", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-repair-schema-"));
    try {
      const pkgDir = join(root, "crates", "a");
      const backupDir = join(root, ".conver", "restore-backups", "2026-12-17T00-00-00-000Z", "crates", "a");
      mkdirSync(pkgDir, { recursive: true });
      mkdirSync(backupDir, { recursive: true });
      const ticketsPath = join(pkgDir, "Tickets.json");
      writeFileSync(ticketsPath, "{not json");
      writeFileSync(join(backupDir, "Tickets.json"), "{}");
      const registry = createDefaultRepairRegistry();
      const inspection = registry.inspect(
        { code: "TICKETS_UNREADABLE", message: "invalid schema source" },
        { root, packageDirectory: pkgDir },
      );
      assert.equal(inspection.applicable, false);
      assert.equal(readFileSync(ticketsPath, "utf8"), "{not json");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  // @verifies C001
  it("C001 reconciles a completed grill counter through the documented begin-run writer with backup", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-stage-counter-"));
    try {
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
        "fs.appendFileSync(path.join(dir, '.conver-history.jsonl'), JSON.stringify({ event: 'start' }));",
      ].join("\n"));
      const registry = createDefaultRepairRegistry();
      const context = {
        root,
        packageDirectory: pkgDir,
        stage: "grill",
        round: 2,
        stageActionAccepted: true,
        backupRoot: join(root, ".conver", "restore-backups", "test"),
        nowMs: 1,
      };
      const inspection = registry.inspect({ code: "STAGE_NOT_ADVANCING", message: "stale counter" }, context);
      assert.equal(inspection.applicable, true);
      assert.equal(inspection.repairId, "reconcile-stage-counter");
      const result = registry.run({ code: "STAGE_NOT_ADVANCING", message: "stale counter" }, context);
      assert.equal(result.ok, true);
      assert.equal(result.applied, true);
      assert.ok(result.backupPath !== null && existsSync(result.backupPath));
      const status = JSON.parse(readFileSync(join(pkgDir, "Status.json"), "utf8")) as { grillGeneration: number };
      assert.equal(status.grillGeneration, 2);
      assert.ok(readFileSync(join(pkgDir, ".conver-history.jsonl"), "utf8").includes('"start"'));
      const second = registry.run({ code: "STAGE_NOT_ADVANCING", message: "stale counter" }, context);
      assert.equal(second.ok, true);
      assert.equal(second.applied, false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  // @verifies C001
  it("C001 rolls back a counter reconciliation when verification fails and refuses without acceptance", () => {
    const root = mkdtempSync(join(tmpdir(), "conver-stage-counter-rollback-"));
    try {
      const pkgDir = join(root, "crates", "a");
      const scriptDir = join(root, ".claude", "scripts", "grill-me-for-rfc");
      mkdirSync(pkgDir, { recursive: true });
      mkdirSync(scriptDir, { recursive: true });
      const statusBefore = JSON.stringify({ state: "DONE", grillGeneration: 1, completedSessions: 1 });
      writeFileSync(join(pkgDir, "Status.json"), statusBefore);
      writeFileSync(join(pkgDir, "RFC.md"), "# RFC\n");
      writeFileSync(join(scriptDir, "update-status.js"), "// begin-run\nprocess.exit(0);\n");
      const registry = createDefaultRepairRegistry();
      const context = {
        root,
        packageDirectory: pkgDir,
        stage: "grill",
        round: 2,
        stageActionAccepted: false,
        nowMs: 1,
      };
      const inspection = registry.inspect({ code: "STAGE_NOT_ADVANCING", message: "stale" }, context);
      assert.equal(inspection.applicable, false);
      const refused = registry.run({ code: "STAGE_NOT_ADVANCING", message: "stale" }, context);
      assert.equal(refused.applied, false);
      assert.equal(readFileSync(join(pkgDir, "Status.json"), "utf8"), statusBefore);

      const applied = registry.run(
        { code: "STAGE_NOT_ADVANCING", message: "stale" },
        { ...context, stageActionAccepted: true },
      );
      assert.equal(applied.ok, false);
      assert.equal(applied.applied, false);
      assert.equal(readFileSync(join(pkgDir, "Status.json"), "utf8"), statusBefore);
      assert.equal(existsSync(join(pkgDir, ".conver-history.jsonl")), false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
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
