// [::TICKET::] PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-528 --for-spec --no-implementation-order`.
// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// [::TICKET::] PX-526 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-526 --for-spec --no-implementation-order`.
// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
// diff.test.ts — C003: protected-state integrity and out-of-scope detection.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { repairInvalidProtectedTickets, restoreBackupRoot, snapshotWorkspace, verifyWorkspace } from "./diff.js";
import { createCommandScope } from "./scope.js";
import { createScopeWorkspace } from "./test-fixture.js";

/** @verifies C003 — protected files are restored and out-of-scope writes are named. */
describe("post-command diff (C003)", () => {
  it("restores a tampered protected lock file", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(root, ".conver/workspace.lock"), "tampered");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.ok(result.violations.some((violation) => violation.reason === "PROTECTED_STATE"));
    assert.ok(result.restored.includes(".conver/workspace.lock"));
    assert.match(snapshot.protectedContents[".conver/workspace.lock"] ?? "", /"pid":123/);
  });

  it("restores Tickets.json changed during a non-ticket command", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(core, "Tickets.json"), JSON.stringify({ phases: [{ id: 0, tickets: [] }] }));
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.ok(result.violations.some((violation) => violation.reason === "PROTECTED_STATE"));
    assert.ok(result.restored.some((path) => path.endsWith("Tickets.json")));
  });

  it("allows Tickets.json changes during a ticket command", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(core, "Tickets.json"), JSON.stringify({ phases: [{ id: 0, tickets: [] }] }));
    const result = verifyWorkspace(snapshot, root, scope, { command: "/make-ticket" });
    assert.equal(result.violations.some((violation) => violation.reason === "PROTECTED_STATE"), false);
  });

  it("restores its own Tickets.json when a ticket command leaves it empty", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/plan-ticket");
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(core, "Tickets.json"), "");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/plan-ticket" });
    assert.ok(
      result.violations.some(
        (violation) => violation.reason === "PROTECTED_STATE" && violation.path.endsWith("Tickets.json"),
      ),
    );
    assert.ok(result.restored.includes("crates/core/Tickets.json"));
    assert.equal(
      readFileSync(join(core, "Tickets.json"), "utf8"),
      snapshot.protectedContents["crates/core/Tickets.json"],
    );
  });

  it("restores another package's Tickets.json changed during a ticket command", () => {
    const { root, core, store } = createScopeWorkspace();
    const scope = createCommandScope(core, "/plan-ticket");
    const snapshot = snapshotWorkspace(root, scope);
    const storeTickets = join(store, "Tickets.json");
    const before = readFileSync(storeTickets, "utf8");
    writeFileSync(storeTickets, JSON.stringify({ phases: [{ id: 0, tickets: [{ id: 1, status: "made" }] }] }));
    const result = verifyWorkspace(snapshot, root, scope, { command: "/plan-ticket" });
    assert.ok(
      result.violations.some(
        (violation) =>
          violation.reason === "PROTECTED_STATE" && violation.path === "crates/store/Tickets.json",
      ),
    );
    assert.equal(readFileSync(storeTickets, "utf8"), before);
  });

  it("allows an append to .conver-history.jsonl but not a rewrite", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const history = join(core, ".conver-history.jsonl");
    const snapshot = snapshotWorkspace(root, scope);
    appendFileSync(history, '{"event":"start"}\n');
    const appended = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.equal(appended.violations.some((violation) => violation.reason === "PROTECTED_STATE"), false);

    const nextSnapshot = snapshotWorkspace(root, scope);
    writeFileSync(history, "");
    const rewritten = verifyWorkspace(nextSnapshot, root, scope, { command: "/resolve-ticket" });
    assert.ok(rewritten.violations.some((violation) => violation.reason === "PROTECTED_STATE"));
  });

  it("C001 accepts a newly created .conver-history.jsonl whose lines all validate as history records", () => {
    const { root, core } = createScopeWorkspace();
    const history = join(core, ".conver-history.jsonl");
    rmSync(history);
    const scope = createCommandScope(core, "/explain-seed");
    const snapshot = snapshotWorkspace(root, scope);
    const backupRoot = join(root, ".conver", "restore-backups", "2026-12-17T00-00-00-000Z");
    const content = [
      JSON.stringify({
        v: 1,
        runId: "20261217-explain-seed-000001",
        event: "start",
        command: "explain-seed",
        stage: "explain",
        packageId: "pkg-0001",
        at: "2026-12-17T00:00:00.000Z",
      }),
      JSON.stringify({
        v: 1,
        runId: "20261217-explain-seed-000001",
        event: "finish",
        command: "explain-seed",
        stage: "explain",
        packageId: "pkg-0001",
        at: "2026-12-17T00:00:01.000Z",
        status: "COMPLETE",
        addedTicketKeys: [],
      }),
    ].join("\n") + "\n";
    writeFileSync(history, content);
    const result = verifyWorkspace(snapshot, root, scope, { command: "/explain-seed", backupRoot });
    assert.equal(result.violations.some((violation) => violation.reason === "PROTECTED_STATE"), false);
    assert.equal(readFileSync(history, "utf8"), content);
    assert.equal(existsSync(join(backupRoot, "crates", "core", ".conver-history.jsonl")), false);
  });

  it("C001 still rejects a newly created .conver-history.jsonl with malformed or non-history content", () => {
    const { root, core } = createScopeWorkspace();
    const history = join(core, ".conver-history.jsonl");
    rmSync(history);
    const scope = createCommandScope(core, "/explain-seed");
    const snapshot = snapshotWorkspace(root, scope);
    const backupRoot = join(root, ".conver", "restore-backups", "2026-12-17T00-00-00-000Z");
    writeFileSync(history, "{\"v\":1,\"runId\":\"r\",\"event\":\"start\",\"command\":\"x\",\"stage\":\"unknown-stage\",\"packageId\":null,\"at\":\"2026-12-17T00:00:00.000Z\"}\n");
    const invalidRecord = verifyWorkspace(snapshot, root, scope, { command: "/explain-seed", backupRoot });
    assert.ok(invalidRecord.violations.some((violation) => violation.reason === "PROTECTED_STATE" && violation.path.endsWith(".conver-history.jsonl")));
    assert.equal(existsSync(history), false);
    writeFileSync(history, "not-json\n");
    const invalidJson = verifyWorkspace(snapshot, root, scope, { command: "/explain-seed", backupRoot });
    assert.ok(invalidJson.violations.some((violation) => violation.reason === "PROTECTED_STATE"));
    assert.equal(existsSync(history), false);
  });

  // @verifies C002
  it("C002 allows newly created own-package Tickets.json only for a ticket-writing command with valid JSON", () => {
    const { root, core, store } = createScopeWorkspace();
    const ownTickets = join(core, "Tickets.json");
    const storeTickets = join(store, "Tickets.json");
    rmSync(ownTickets);

    const ownScope = createCommandScope(core, "/split-to-tickets");
    const ownSnapshot = snapshotWorkspace(root, ownScope);
    writeFileSync(ownTickets, JSON.stringify({ round: 1, phases: [] }));
    const ownResult = verifyWorkspace(ownSnapshot, root, ownScope, { command: "/split-to-tickets" });
    assert.equal(ownResult.violations.some((violation) => violation.reason === "PROTECTED_STATE"), false);
    assert.equal(existsSync(ownTickets), true);

    rmSync(ownTickets);
    rmSync(storeTickets);
    const crossScope = createCommandScope(core, "/split-to-tickets");
    const crossSnapshot = snapshotWorkspace(root, crossScope);
    writeFileSync(storeTickets, JSON.stringify({ round: 1, phases: [] }));
    const crossResult = verifyWorkspace(crossSnapshot, root, crossScope, { command: "/split-to-tickets" });
    assert.ok(crossResult.violations.some(
      (violation) => violation.reason === "PROTECTED_STATE" && violation.path === "crates/store/Tickets.json",
    ));
    assert.equal(existsSync(storeTickets), false);

    const nonTicketScope = createCommandScope(core, "/resolve-ticket");
    const nonTicketSnapshot = snapshotWorkspace(root, nonTicketScope);
    writeFileSync(ownTickets, JSON.stringify({ round: 1, phases: [] }));
    const nonTicketResult = verifyWorkspace(nonTicketSnapshot, root, nonTicketScope, { command: "/resolve-ticket" });
    assert.ok(nonTicketResult.violations.some(
      (violation) => violation.reason === "PROTECTED_STATE" && violation.path.endsWith("Tickets.json"),
    ));
    assert.equal(existsSync(ownTickets), false);

    const invalidScope = createCommandScope(core, "/split-to-tickets");
    const invalidSnapshot = snapshotWorkspace(root, invalidScope);
    writeFileSync(ownTickets, "{invalid");
    const invalidResult = verifyWorkspace(invalidSnapshot, root, invalidScope, { command: "/split-to-tickets" });
    assert.ok(invalidResult.violations.some(
      (violation) => violation.reason === "PROTECTED_STATE" && violation.path.endsWith("Tickets.json"),
    ));
    assert.equal(existsSync(ownTickets), false);
  });

  // @verifies C002
  it("C002 rejects a newly created own-package Tickets.json that lacks a phases document", () => {
    const { root, core } = createScopeWorkspace();
    const ownTickets = join(core, "Tickets.json");
    rmSync(ownTickets);
    const scope = createCommandScope(core, "/split-to-tickets");
    const snapshot = snapshotWorkspace(root, scope);
    for (const invalidDocument of ["{}", "[]"]) {
      writeFileSync(ownTickets, invalidDocument);
      const result = verifyWorkspace(snapshot, root, scope, { command: "/split-to-tickets" });
      assert.ok(result.violations.some(
        (violation) => violation.reason === "PROTECTED_STATE" && violation.path.endsWith("Tickets.json"),
      ));
      assert.equal(existsSync(ownTickets), false);
    }
  });

  it("names a new out-of-scope file", () => {
    const { root, core, store } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(store, "src", "port.rs"), "pub trait StorePortTx {}\n");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.ok(result.violations.some((violation) => violation.reason === "OUT_OF_SCOPE"));
  });

  it("accepts a new in-scope file", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core);
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(core, "src.rs"), "pub fn ok() {}\n");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.equal(result.violations.length, 0);
  });
});

// @verifies C003 — phase-order-only normalization is safe self-repair
describe("PX-537 phase-order normalization guard", () => {
  const pxLastTickets = {
    phases: [
      { id: 0, name: "P0", tickets: [{ id: 1, phaseId: 0, status: "reviewed", title: "t" }] },
      { id: -1, name: "PX", tickets: [{ id: 1, phaseId: -1, status: "reviewed", title: "px" }] },
    ],
  };

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
  function boundaryWithLegacyDigest(packageId: string, legacyDigest: string) {
    return {
      version: 1,
      packageId,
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
    };
  }

  it("C003: accepts PX-first normalization, migrates the boundary digest, and records audit evidence", async () => {
    const { createHash } = await import("node:crypto");
    const { root, core } = createScopeWorkspace();
    const ticketsPath = join(core, "Tickets.json");
    const legacyDigest = "sha256:" + createHash("sha256")
      .update(["0:1:reviewed", "-1:1:reviewed"].join("\n"))
      .digest("hex");
    writeFileSync(ticketsPath, JSON.stringify(pxLastTickets, null, 2) + "\n");
    writeFileSync(
      join(core, ".conver-boundary.json"),
      JSON.stringify(boundaryWithLegacyDigest("pkg-0001", legacyDigest), null, 2) + "\n",
    );
    const scope = createCommandScope(core, "/crystalize-readme");
    const snapshot = snapshotWorkspace(root, scope);
    const backupRoot = join(root, ".conver", "restore-backups", "2026-12-25T00-00-00-000Z");
    const pxFirst = {
      phases: [pxLastTickets.phases[1], pxLastTickets.phases[0]],
    };
    writeFileSync(ticketsPath, JSON.stringify(pxFirst, null, 2) + "\n");
    const result = verifyWorkspace(snapshot, root, scope, {
      command: "/crystalize-readme",
      backupRoot,
    });
    assert.equal(result.violations.some((entry) => entry.path.endsWith("Tickets.json")), false);
    assert.equal(result.restored.some((entry) => entry.endsWith("Tickets.json")), false);
    assert.equal(result.acceptedProtectedChanges?.[0]?.kind, "phase-order");
    assert.equal(JSON.parse(readFileSync(ticketsPath, "utf8")).phases[0].id, -1);
    const boundary = JSON.parse(readFileSync(join(core, ".conver-boundary.json"), "utf8"));
    assert.notEqual(boundary.ticketSetDigest, legacyDigest);
    assert.ok(result.acceptedProtectedChanges?.[0]?.backup);
  });

  it("C003: a byte-identical restore preserves the original mtime", () => {
    const { root, core } = createScopeWorkspace();
    const ticketsPath = join(core, "Tickets.json");
    const oldTime = new Date("2026-12-01T00:00:00.000Z");
    utimesSync(ticketsPath, oldTime, oldTime);
    const originalMtime = statSync(ticketsPath).mtimeMs;
    const scope = createCommandScope(core, "/resolve-ticket");
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(ticketsPath, JSON.stringify({ phases: [{ id: 0, tickets: [] }] }));
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.ok(result.restored.includes("crates/core/Tickets.json"));
    assert.equal(Math.round(statSync(ticketsPath).mtimeMs), Math.round(originalMtime));
  });
});

// @verifies C001 — every repair is recoverable
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
describe("repair backups and out-of-scope repair (PX-512)", () => {
  it("backs up the replaced bytes before restoring a protected file", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/resolve-ticket");
    const snapshot = snapshotWorkspace(root, scope);
    const backupRoot = join(root, ".conver", "restore-backups", "2026-12-14T00-00-00-000Z");
    writeFileSync(join(core, "Tickets.json"), "tampered");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket", backupRoot });
    const violation = result.violations.find((entry) =>
      entry.reason === "PROTECTED_STATE" && entry.path.endsWith("Tickets.json"));
    assert.ok(violation?.backup);
    assert.equal(readFileSync(violation.backup, "utf8"), "tampered");
    assert.equal(
      readFileSync(join(core, "Tickets.json"), "utf8"),
      snapshot.protectedContents["crates/core/Tickets.json"],
    );
  });

  it("removes a new protected file and keeps its bytes", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/resolve-ticket");
    const snapshot = snapshotWorkspace(root, scope);
    const backupRoot = join(root, ".conver", "restore-backups", "2026-12-14T00-00-00-000Z");
    const created = join(root, ".conver", "sessions", "intruder.json");
    writeFileSync(created, "intruder");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket", backupRoot });
    assert.equal(existsSync(created), false);
    const violation = result.violations.find((entry) => entry.path.includes("intruder.json"));
    assert.ok(violation?.backup);
    assert.equal(readFileSync(violation.backup, "utf8"), "intruder");
  });

  it("restores a tracked out-of-scope file modified by the command", () => {
    const { root, core, store } = createScopeWorkspace();
    const port = join(store, "src", "port.rs");
    writeFileSync(port, "pub trait Port {}\n");
    execFileSync("git", ["add", "."], { cwd: root });
    execFileSync(
      "git",
      ["-c", "user.email=fixture@example.invalid", "-c", "user.name=fixture", "commit", "-q", "-m", "port"],
      { cwd: root },
    );
    const scope = createCommandScope(core, "/resolve-ticket");
    const snapshot = snapshotWorkspace(root, scope);
    const backupRoot = join(root, ".conver", "restore-backups", "2026-12-14T00-00-00-000Z");
    writeFileSync(port, "tampered\n");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket", backupRoot });
    assert.equal(readFileSync(port, "utf8"), "pub trait Port {}\n");
    const violation = result.violations.find((entry) => entry.reason === "OUT_OF_SCOPE");
    assert.ok(violation?.backup);
    assert.equal(readFileSync(violation.backup, "utf8"), "tampered\n");
  });

  it("does not touch an out-of-scope file that was already dirty before the command", () => {
    const { root, core, store } = createScopeWorkspace();
    const port = join(store, "src", "port.rs");
    writeFileSync(port, "dirty before\n");
    const scope = createCommandScope(core, "/resolve-ticket");
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(port, "dirty during\n");
    verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.equal(readFileSync(port, "utf8"), "dirty during\n");
  });

  it("does not treat its own backup directory as a protected change", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/resolve-ticket");
    const backupRoot = join(root, ".conver", "restore-backups", "2026-12-14T00-00-00-000Z");
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(core, "Tickets.json"), "tampered");
    verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket", backupRoot });
    const next = snapshotWorkspace(root, scope);
    assert.equal(
      Object.keys(next.protectedContents).some((entry) => entry.includes("restore-backups")),
      false,
    );
    const second = verifyWorkspace(next, root, scope, { command: "/resolve-ticket" });
    assert.equal(second.violations.length, 0);
    assert.ok(existsSync(backupRoot));
  });
});

// [::TICKET::] PX-515 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-515 --for-spec --no-implementation-order`.
describe("PX-515 documented writer preservation", () => {
  it("C004: keeps a drill Tickets.json promotion without restore or backup", () => {
    const { root, core } = createScopeWorkspace();
    const backupRoot = join(root, ".conver", "restore-backups", "2026-12-14T00-00-00-000Z");
    const scope = createCommandScope(core, "/drill-rfc-down");
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(core, "Tickets.json"), JSON.stringify({ phases: [{ id: 0, tickets: [{ id: 1, status: "todo" }] }] }));
    const result = verifyWorkspace(snapshot, root, scope, { command: "/drill-rfc-down", backupRoot });
    assert.equal(result.violations.some((violation) => violation.reason === "PROTECTED_STATE"), false);
    assert.equal(JSON.parse(readFileSync(join(core, "Tickets.json"), "utf8")).phases[0].tickets.length, 1);
    assert.equal(existsSync(join(backupRoot, "crates", "core", "Tickets.json")), false);
  });

  it("C004: still restores Tickets.json under /crystalize-readme", () => {
    const { root, core } = createScopeWorkspace();
    const backupRoot = join(root, ".conver", "restore-backups", "2026-12-14T00-00-00-000Z");
    const scope = createCommandScope(core, "/crystalize-readme");
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(core, "Tickets.json"), JSON.stringify({ phases: [{ id: 0, tickets: [] }] }));
    const result = verifyWorkspace(snapshot, root, scope, { command: "/crystalize-readme", backupRoot });
    assert.ok(result.violations.some((violation) => violation.reason === "PROTECTED_STATE"));
    assert.ok(result.restored.some((entry) => entry.endsWith("Tickets.json")));
  });

  it("C005: keeps workspace README.md changes under /crystalize-readme", () => {
    const { root, core } = createScopeWorkspace();
    const backupRoot = join(root, ".conver", "restore-backups", "2026-12-14T00-00-00-000Z");
    writeFileSync(join(root, "README.md"), "# Workspace\n");
    const scope = createCommandScope(core, "/crystalize-readme");
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(root, "README.md"), "# Updated\n");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/crystalize-readme", backupRoot });
    assert.equal(result.violations.length, 0);
    assert.equal(readFileSync(join(root, "README.md"), "utf8"), "# Updated\n");
    assert.equal(result.restored.includes("README.md"), false);
  });
});

// @verifies C004 — guard snapshot validates Tickets.json and never restores invalid snapshots
describe("protected Tickets.json snapshot validation", () => {
  it("retries a transient malformed Tickets.json read before storing the snapshot", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/resolve-ticket");
    let attempts = 0;
    const valid = JSON.stringify({ phases: [{ id: 0, tickets: [] }] });
    const snapshot = snapshotWorkspace(root, scope, {
      ticketsRead: {
        attempts: 3,
        delayMs: 0,
        sleep: () => {},
        readFile: (filePath: string) => {
          if (!filePath.endsWith("/crates/core/Tickets.json")) return valid;
          attempts += 1;
          return attempts < 3 ? "" : valid;
        },
      },
    });
    assert.equal(attempts, 3);
    assert.equal(snapshot.protectedContents["crates/core/Tickets.json"], valid);
  });

  it("refuses a malformed Tickets.json snapshot instead of storing empty bytes", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/resolve-ticket");
    writeFileSync(join(core, "Tickets.json"), "");
    assert.throws(
      () => snapshotWorkspace(root, scope, {
        ticketsRead: { attempts: 2, delayMs: 0, sleep: () => {}, readFile: () => "" },
      }),
      /Tickets\.json/,
    );
  });

  it("never restores an empty snapshot over a valid Tickets.json", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/resolve-ticket");
    const snapshot = snapshotWorkspace(root, scope);
    const validContent = readFileSync(join(core, "Tickets.json"), "utf8");
    const invalidSnapshot = {
      ...snapshot,
      protectedContents: {
        ...snapshot.protectedContents,
        "crates/core/Tickets.json": "",
      },
    };
    assert.throws(
      () => verifyWorkspace(invalidSnapshot, root, scope, { command: "/resolve-ticket" }),
      /Tickets\.json/,
    );
    assert.equal(readFileSync(join(core, "Tickets.json"), "utf8"), validContent);
  });

  it("restores a valid snapshot atomically without leaving temporary files", () => {
    const { root, core } = createScopeWorkspace();
    const scope = createCommandScope(core, "/resolve-ticket");
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(join(core, "Tickets.json"), "tampered");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.ok(result.restored.includes("crates/core/Tickets.json"));
    assert.equal(
      readFileSync(join(core, "Tickets.json"), "utf8"),
      snapshot.protectedContents["crates/core/Tickets.json"],
    );
  });
});

describe("corrupt Tickets.json recovery before a command", () => {
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
  it("restores an empty provider Tickets.json from git HEAD and backs up the corrupt bytes", () => {
    const { root, core, store } = createScopeWorkspace();
    const valid = readFileSync(join(store, "Tickets.json"), "utf8");
    writeFileSync(join(store, "Tickets.json"), "");
    const repairs = repairInvalidProtectedTickets(root, createCommandScope(core, "/make-ticket"), {
      nowMs: 1_700_000_000_000,
    });
    assert.equal(repairs.length, 1);
    assert.equal(repairs[0].path, "crates/store/Tickets.json");
    assert.equal(repairs[0].source, "git-head");
    assert.ok(repairs[0].backup);
    assert.equal(readFileSync(repairs[0].backup, "utf8"), "");
    assert.equal(readFileSync(join(store, "Tickets.json"), "utf8"), valid);
  });

  it("falls back to the newest valid restore backup when git HEAD is also invalid", () => {
    const { root, core, store } = createScopeWorkspace();
    const validOlder = JSON.stringify({ phases: [{ id: 0, tickets: [{ id: 1, status: "todo" }] }] });
    const older = join(root, ".conver", "restore-backups", "2026-12-15T00-00-00-000Z", "crates", "store");
    const newer = join(root, ".conver", "restore-backups", "2026-12-16T00-00-00-000Z", "crates", "store");
    mkdirSync(older, { recursive: true });
    mkdirSync(newer, { recursive: true });
    writeFileSync(join(older, "Tickets.json"), validOlder);
    writeFileSync(join(newer, "Tickets.json"), "");
    writeFileSync(join(store, "Tickets.json"), "");
    execFileSync("git", ["add", "crates/store/Tickets.json"], { cwd: root });
    execFileSync(
      "git",
      ["-c", "user.email=fixture@example.invalid", "-c", "user.name=fixture", "commit", "-q", "-m", "corrupt"],
      { cwd: root },
    );
    const repairs = repairInvalidProtectedTickets(root, createCommandScope(core, "/make-ticket"), {
      nowMs: 1_700_000_000_000,
    });
    assert.equal(repairs.length, 1);
    assert.equal(repairs[0].source, "restore-backup");
    assert.ok(repairs[0].backup);
    assert.equal(readFileSync(repairs[0].backup, "utf8"), "");
    assert.equal(readFileSync(join(store, "Tickets.json"), "utf8"), validOlder);
  });

  it("leaves a corrupt Tickets.json untouched when no valid recovery source exists", () => {
    const { root, core, store } = createScopeWorkspace();
    writeFileSync(join(store, "Tickets.json"), "");
    execFileSync("git", ["add", "crates/store/Tickets.json"], { cwd: root });
    execFileSync(
      "git",
      ["-c", "user.email=fixture@example.invalid", "-c", "user.name=fixture", "commit", "-q", "-m", "corrupt"],
      { cwd: root },
    );
    const repairs = repairInvalidProtectedTickets(root, createCommandScope(core, "/make-ticket"), {
      nowMs: 1_700_000_000_000,
    });
    assert.equal(repairs.length, 0);
    assert.equal(readFileSync(join(store, "Tickets.json"), "utf8"), "");
  });

  it("does not touch valid Tickets.json or create a backup", () => {
    const { root, core } = createScopeWorkspace();
    const repairs = repairInvalidProtectedTickets(root, createCommandScope(core, "/make-ticket"), {
      nowMs: 1_700_000_000_000,
    });
    assert.equal(repairs.length, 0);
    assert.equal(existsSync(join(root, ".conver", "restore-backups", "2023-11-14T22-13-20-000Z")), false);
  });
});

const ORDER_SIDECAR = "WORKSPACIFY-IMPLEMENTATION-ORDER.json";
const SMOOTH_RECEIPT = "SMOOTH-VERDICT.json";

/** A valid implementation-order document for the two-package fixture tree. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function validOrderSidecar(): string {
  return JSON.stringify({
    schemaVersion: 1,
    buildOrder: { levels: [["pkg-0001"], ["pkg-0002"]] },
    implementationOrder: { levels: [["pkg-0001"], ["pkg-0002"]] },
    prerequisites: [],
  });
}

/** A valid smooth-verdict receipt for the two-package fixture tree. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function validSmoothReceipt(): string {
  return JSON.stringify({
    schemaVersion: 4,
    verdictPass: true,
    formulaCompleteness: { status: "pass" },
    statusDigest: "a".repeat(64),
    inputDigest: "b".repeat(64),
    artifactDigest: "c".repeat(64),
    worklistDigest: "d".repeat(64),
    viewDigests: { "pkg-0001": "e".repeat(64), "pkg-0002": "f".repeat(64) },
    mapDigests: { "pkg-0001": "1".repeat(64), "pkg-0002": "2".repeat(64) },
    formulaDigests: { "pkg-0001": null, "pkg-0002": "3".repeat(64) },
  });
}

// @verifies C002
describe("workspace output contracts (PX-530 C002)", () => {
  it("C002: keeps a new valid implementation-order sidecar written by an owning package command", () => {
    for (const command of ["/split-to-tickets", "/condense-tickets"]) {
      const { root, core } = createScopeWorkspace({ seedOrderSidecar: false });
      const sidecar = join(root, ORDER_SIDECAR);
      const scope = createCommandScope(core, command);
      const snapshot = snapshotWorkspace(root, scope);
      const content = validOrderSidecar();
      writeFileSync(sidecar, content);
      const result = verifyWorkspace(snapshot, root, scope, { command });
      assert.equal(result.violations.length, 0);
      assert.equal(readFileSync(sidecar, "utf8"), content);
      assert.equal(existsSync(join(root, ".conver", "restore-backups")), false);
    }
  });

  it("C002: keeps a new valid smooth-verdict receipt written by /graphify-rfc", () => {
    const { root, core } = createScopeWorkspace();
    const receiptPath = join(root, SMOOTH_RECEIPT);
    const scope = createCommandScope(core, "/graphify-rfc");
    const snapshot = snapshotWorkspace(root, scope);
    const content = validSmoothReceipt();
    writeFileSync(receiptPath, content);
    const result = verifyWorkspace(snapshot, root, scope, { command: "/graphify-rfc" });
    assert.equal(result.violations.length, 0);
    assert.equal(readFileSync(receiptPath, "utf8"), content);
    assert.equal(existsSync(join(root, ".conver", "restore-backups")), false);
  });

  it("C002: keeps a valid update to an existing tracked sidecar instead of restoring HEAD", () => {
    const { root, core } = createScopeWorkspace();
    const sidecar = join(root, ORDER_SIDECAR);
    const scope = createCommandScope(core, "/split-to-tickets");
    const snapshot = snapshotWorkspace(root, scope);
    const content = validOrderSidecar();
    writeFileSync(sidecar, content);
    const result = verifyWorkspace(snapshot, root, scope, { command: "/split-to-tickets" });
    assert.equal(result.violations.length, 0);
    assert.equal(readFileSync(sidecar, "utf8"), content);
  });

  it("C002: allows an owning command to leave the declared sidecar absent fail-closed", () => {
    const { root, core } = createScopeWorkspace();
    const sidecar = join(root, ORDER_SIDECAR);
    const scope = createCommandScope(core, "/split-to-tickets");
    const snapshot = snapshotWorkspace(root, scope);
    rmSync(sidecar);
    const result = verifyWorkspace(snapshot, root, scope, { command: "/split-to-tickets" });
    assert.equal(result.violations.length, 0);
    assert.equal(existsSync(sidecar), false);
  });
});

// @verifies C003
describe("workspace output contracts (PX-530 C003)", () => {
  it("C003: restores an invalid update to a pre-existing dirty sidecar and backs up the invalid bytes", () => {
    const { root, core } = createScopeWorkspace();
    const sidecar = join(root, ORDER_SIDECAR);
    const prior = validOrderSidecar();
    writeFileSync(sidecar, prior);
    const scope = createCommandScope(core, "/split-to-tickets");
    const snapshot = snapshotWorkspace(root, scope);
    const backupRoot = restoreBackupRoot(root, 1_700_000_000_000);
    writeFileSync(sidecar, "{invalid");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/split-to-tickets", backupRoot });
    const violation = result.violations.find((entry) => entry.path === ORDER_SIDECAR);
    assert.ok(violation);
    assert.equal(violation.reason, "OUT_OF_SCOPE");
    assert.equal(readFileSync(sidecar, "utf8"), prior);
    assert.equal(readFileSync(join(backupRoot, ORDER_SIDECAR), "utf8"), "{invalid");
  });

  it("C003: removes a new invalid sidecar after backing up its bytes", () => {
    const { root, core } = createScopeWorkspace({ seedOrderSidecar: false });
    const sidecar = join(root, ORDER_SIDECAR);
    const scope = createCommandScope(core, "/split-to-tickets");
    const snapshot = snapshotWorkspace(root, scope);
    const backupRoot = restoreBackupRoot(root, 1_700_000_000_000);
    writeFileSync(sidecar, "{invalid");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/split-to-tickets", backupRoot });
    assert.ok(result.violations.some((entry) => entry.path === ORDER_SIDECAR && entry.reason === "OUT_OF_SCOPE"));
    assert.equal(existsSync(sidecar), false);
    assert.equal(readFileSync(join(backupRoot, ORDER_SIDECAR), "utf8"), "{invalid");
  });

  it("C003: restores a sidecar deleted by a non-owning command and reports OUT_OF_SCOPE", () => {
    const { root, core } = createScopeWorkspace();
    const sidecar = join(root, ORDER_SIDECAR);
    const prior = readFileSync(sidecar, "utf8");
    const scope = createCommandScope(core, "/resolve-ticket");
    const snapshot = snapshotWorkspace(root, scope);
    rmSync(sidecar);
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.ok(result.violations.some((entry) => entry.path === ORDER_SIDECAR && entry.reason === "OUT_OF_SCOPE"));
    assert.equal(readFileSync(sidecar, "utf8"), prior);
  });

  it("C003: deletes a sidecar created by a non-owning command", () => {
    const { root, core } = createScopeWorkspace({ seedOrderSidecar: false });
    const sidecar = join(root, ORDER_SIDECAR);
    const scope = createCommandScope(core, "/resolve-ticket");
    const snapshot = snapshotWorkspace(root, scope);
    writeFileSync(sidecar, validOrderSidecar());
    const result = verifyWorkspace(snapshot, root, scope, { command: "/resolve-ticket" });
    assert.ok(result.violations.some((entry) => entry.path === ORDER_SIDECAR && entry.reason === "OUT_OF_SCOPE"));
    assert.equal(existsSync(sidecar), false);
  });

  it("C003: restores an invalid update to a pre-existing dirty smooth-verdict receipt", () => {
    const { root, core } = createScopeWorkspace();
    const receiptPath = join(root, SMOOTH_RECEIPT);
    const prior = validSmoothReceipt();
    writeFileSync(receiptPath, prior);
    const scope = createCommandScope(core, "/graphify-rfc");
    const snapshot = snapshotWorkspace(root, scope);
    const backupRoot = restoreBackupRoot(root, 1_700_000_000_000);
    writeFileSync(receiptPath, "{\"verdictPass\":false}");
    const result = verifyWorkspace(snapshot, root, scope, { command: "/graphify-rfc", backupRoot });
    const violation = result.violations.find((entry) => entry.path === SMOOTH_RECEIPT);
    assert.ok(violation);
    assert.equal(violation.reason, "OUT_OF_SCOPE");
    assert.equal(readFileSync(receiptPath, "utf8"), prior);
    assert.equal(readFileSync(join(backupRoot, SMOOTH_RECEIPT), "utf8"), "{\"verdictPass\":false}");
  });
});
