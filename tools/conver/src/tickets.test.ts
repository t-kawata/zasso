// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
// [::TICKET::] PX-517 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-517 --for-spec --no-implementation-order`.
// [::TICKET::] PX-439 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-439 --for-spec --no-implementation-order`.
// tickets.test.ts — tickets.ts のユニットテスト
// ビルド後、dist/ 以下の compiled JS に対して node --test で実行する
//
// ファイル I/O を伴うテストは一時ファイルを作成して行う。
// ENOENT や JSON パースエラーは readFileSync / JSON.parse の throw がそのまま伝播することを確認する。
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import os, { tmpdir } from "node:os";
import {
  loadPendingTickets,
  checkAllReviewed,
  countPhasesAndTickets,
  clearForNextRound,
  pendingTicketsOf,
  phaseProgress,
  packageProgress,
  normalizeFindAddedTerminalTickets,
  resetFindAddedTerminalTickets,
  readTicketsJsonWithRetry,
  TICKETS_READ_RETRY_ATTEMPTS,
} from "./tickets.js";
import type { TicketsJson } from "./tickets.js";

/** テスト用に一時ディレクトリに Tickets.json を書き込み、そのパスを返す */
// [::TICKET::] PX-114 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-114 --for-spec --no-implementation-order`.
// [::TICKET::] PX-116 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-116 --for-spec --no-implementation-order`.
// [::TICKET::] PX-117 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-117 --for-spec --no-implementation-order`.
function writeTempTickets(data: object): string {
  const dir = mkdtempSync(join(tmpdir(), "tt-"));
  const path = join(dir, "Tickets.json");
  writeFileSync(path, JSON.stringify(data), "utf-8");
  return path;
}

describe("loadPendingTickets", () => {
  it("1 phase に未処理2件 + reviewed1件 → 未処理2件のみ返る", () => {
    const path = writeTempTickets({
      title: "Test",
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "todo", title: "A" },
            { id: 2, phaseId: 0, status: "done", title: "B" },
            { id: 3, phaseId: 0, status: "reviewed", title: "C" },
          ],
        },
      ],
    });
    const result = loadPendingTickets(path);
    assert.strictEqual(result.length, 2);
    assert.strictEqual(result[0].title, "A");
    assert.strictEqual(result[1].title, "B");
  });

  it("複数 phase に分散した未処理 → 全未処理を抽出", () => {
    const path = writeTempTickets({
      title: "Test",
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [{ id: 1, phaseId: 0, status: "reviewed", title: "A" }],
        },
        {
          id: 1, name: "P1",
          tickets: [{ id: 2, phaseId: 1, status: "todo", title: "B" }],
        },
      ],
    });
    const result = loadPendingTickets(path);
    assert.strictEqual(result.length, 1);
    assert.strictEqual(result[0].title, "B");
  });

  it("全 reviewed → 空配列", () => {
    const path = writeTempTickets({
      title: "Test",
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "reviewed", title: "A" },
            { id: 2, phaseId: 0, status: "reviewed", title: "B" },
          ],
        },
      ],
    });
    assert.deepStrictEqual(loadPendingTickets(path), []);
  });

  it("空の phase → 空配列", () => {
    const path = writeTempTickets({
      title: "Test",
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [],
    });
    assert.deepStrictEqual(loadPendingTickets(path), []);
  });

  it("複数 phase のチケットに正しい phaseId が付与される", () => {
    const path = writeTempTickets({
      title: "Test",
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        { id: 0, name: "P0", tickets: [{ id: 1, phaseId: 0, status: "todo", title: "A" }] },
        { id: 5, name: "P5", tickets: [{ id: 2, phaseId: 5, status: "todo", title: "B" }] },
        { id: 10, name: "P10", tickets: [{ id: 3, phaseId: 10, status: "todo", title: "C" }] },
      ],
    });
    const result = loadPendingTickets(path);
    assert.strictEqual(result.length, 3);
    assert.strictEqual(result[0].phaseId, 0);
    assert.strictEqual(result[1].phaseId, 5);
    assert.strictEqual(result[2].phaseId, 10);
  });

  it("phaseId が欠落したチケットでも自動補完される", () => {
    const path = writeTempTickets({
      title: "Test",
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 3, name: "P3",
          tickets: [
            { id: 1, status: "todo", title: "NoPhaseId" } as any,
          ],
        },
      ],
    });
    const result = loadPendingTickets(path);
    assert.strictEqual(result.length, 1);
    assert.strictEqual(result[0].phaseId, 3);
  });

  it("誤った phaseId が親 phase の id で上書きされる", () => {
    const path = writeTempTickets({
      title: "Test",
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 2, name: "P2",
          tickets: [{ id: 1, phaseId: 999, status: "todo", title: "WrongPhaseId" }],
        },
      ],
    });
    const result = loadPendingTickets(path);
    assert.strictEqual(result.length, 1);
    assert.strictEqual(result[0].phaseId, 2);
  });

  it("ファイル不在 → ENOENT を throw", () => {
    assert.throws(
      () => loadPendingTickets("/nonexistent/path/Tickets.json"),
      { code: "ENOENT" },
    );
  });

  it("不正な JSON → SyntaxError を throw", () => {
    const dir = mkdtempSync(join(tmpdir(), "tt-"));
    const path = join(dir, "bad.json");
    writeFileSync(path, "{invalid json}", "utf-8");
    assert.throws(
      () => loadPendingTickets(path),
      SyntaxError,
    );
  });
});

describe("checkAllReviewed", () => {
  it("全チケット reviewed → true", () => {
    const path = writeTempTickets({
      title: "Test",
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "reviewed", title: "A" },
          ],
        },
      ],
    });
    assert.strictEqual(checkAllReviewed(path), true);
  });

  it("一部未処理 → false", () => {
    const path = writeTempTickets({
      title: "Test",
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "reviewed", title: "A" },
            { id: 2, phaseId: 0, status: "todo", title: "B" },
          ],
        },
      ],
    });
    assert.strictEqual(checkAllReviewed(path), false);
  });

  it("空配列 → true", () => {
    const path = writeTempTickets({
      title: "Test",
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [],
    });
    assert.strictEqual(checkAllReviewed(path), true);
  });
});

describe("round-aware status (R<round>)", () => {
  it("loadPendingTickets は R1 チケットを処理済みとして除外する", () => {
    const path = writeTempTickets({
      title: "Test",
      round: 1,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "R1", title: "A" },
            { id: 2, phaseId: 0, status: "todo", title: "B" },
          ],
        },
      ],
    });
    const result = loadPendingTickets(path);
    assert.strictEqual(result.length, 1);
    assert.strictEqual(result[0].title, "B");
  });

  it("loadPendingTickets は todo/made/planned/done を引き続き含む", () => {
    const path = writeTempTickets({
      title: "Test",
      round: 2,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "todo", title: "A" },
            { id: 2, phaseId: 0, status: "made", title: "B" },
            { id: 3, phaseId: 0, status: "planned", title: "C" },
            { id: 4, phaseId: 0, status: "done", title: "D" },
          ],
        },
      ],
    });
    assert.strictEqual(loadPendingTickets(path).length, 4);
  });

  it("checkAllReviewed は全チケットが R1 または reviewed なら true", () => {
    const path = writeTempTickets({
      title: "Test",
      round: 1,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "R1", title: "A" },
            { id: 2, phaseId: 0, status: "reviewed", title: "B" },
          ],
        },
      ],
    });
    assert.strictEqual(checkAllReviewed(path), true);
  });

  it("checkAllReviewed は R1 と並んで todo/done があれば false", () => {
    const path = writeTempTickets({
      title: "Test",
      round: 1,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "R1", title: "A" },
            { id: 2, phaseId: 0, status: "done", title: "B" },
          ],
        },
      ],
    });
    assert.strictEqual(checkAllReviewed(path), false);
  });

  it("不変条件: loadPendingTickets は R<N> のチケットを一切返さない", () => {
    const path = writeTempTickets({
      title: "Test",
      round: 1,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "R1", title: "A" },
            { id: 2, phaseId: 0, status: "todo", title: "B" },
            { id: 3, phaseId: 0, status: "R2", title: "C" },
          ],
        },
      ],
    });
    const result = loadPendingTickets(path);
    assert.ok(result.every((t) => !/^R\d+$/.test(t.status)));
  });
});

describe("countPhasesAndTickets", () => {
  // @verifies C004
  it("フェーズ/チケット数を返す（読み取り専用・副作用なし）", () => {
    const ticketsPath = writeTempTickets({
      title: "Test",
      phases: [
        { id: 0, name: "P0", tickets: [{ id: 1, phaseId: 0, status: "todo", title: "A" }] },
        { id: 1, name: "P1", tickets: [{ id: 2, phaseId: 1, status: "reviewed", title: "B" }] },
      ],
    });
    const before = readFileSync(ticketsPath, "utf-8");
    const result = countPhasesAndTickets(ticketsPath);
    assert.deepStrictEqual(result, { phaseCount: 2, ticketCount: 2 });
    // Invariant: 読み取り専用 — Tickets.json の内容が変わらない
    assert.strictEqual(readFileSync(ticketsPath, "utf-8"), before);
  });

  // @verifies C004
  it("空の phases → { phaseCount: 0, ticketCount: 0 }", () => {
    const ticketsPath = writeTempTickets({ title: "Test", phases: [] });
    assert.deepStrictEqual(countPhasesAndTickets(ticketsPath), { phaseCount: 0, ticketCount: 0 });
  });
});

// ======================================================================
// PX-145: forNextRound filtering / clearing
// ======================================================================

// @verifies C002
// [::TICKET::] PX-145 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-145 --for-spec --no-implementation-order`.
describe("loadPendingTickets forNextRound", () => {
  it("forNextRound=true のチケットを除外する", () => {
    const path = writeTempTickets({
      title: "Test",
      round: 1,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "todo", title: "normal" },
            { id: 2, phaseId: 0, status: "todo", title: "deferred", forNextRound: true },
            { id: 3, phaseId: 0, status: "reviewed", title: "done" },
          ],
        },
      ],
    });
    const result = loadPendingTickets(path);
    assert.deepStrictEqual(result.map((t) => t.id), [1]);
  });

  it("forNextRound と reviewed/R<round> の複合フィルタが機能する", () => {
    const path = writeTempTickets({
      title: "Test",
      round: 1,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "R1", title: "past-round" },
            { id: 2, phaseId: 0, status: "todo", title: "normal" },
            { id: 3, phaseId: 0, status: "todo", title: "deferred", forNextRound: true },
          ],
        },
      ],
    });
    const result = loadPendingTickets(path);
    assert.deepStrictEqual(result.map((t) => t.id), [2]);
  });

  it("forNextRound が欠落した既存チケットは処理対象として残る", () => {
    const path = writeTempTickets({
      title: "Test",
      round: 1,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [{ id: 9, phaseId: 0, status: "todo", title: "legacy" }],
        },
      ],
    });
    const result = loadPendingTickets(path);
    assert.deepStrictEqual(result.map((t) => t.id), [9]);
  });
});

// @verifies C003
// [::TICKET::] PX-145 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-145 --for-spec --no-implementation-order`.
describe("checkAllReviewed forNextRound", () => {
  it("forNextRound=true のみ未済でも true を返す（完了をブロックしない）", () => {
    const path = writeTempTickets({
      title: "Test",
      round: 1,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "reviewed", title: "done" },
            { id: 2, phaseId: 0, status: "todo", title: "deferred", forNextRound: true },
          ],
        },
      ],
    });
    assert.strictEqual(checkAllReviewed(path), true);
  });

  it("非 forNextRound の未済が残っていれば false", () => {
    const path = writeTempTickets({
      title: "Test",
      round: 1,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "todo", title: "pending" },
            { id: 2, phaseId: 0, status: "todo", title: "deferred", forNextRound: true },
          ],
        },
      ],
    });
    assert.strictEqual(checkAllReviewed(path), false);
  });
});

// @verifies C004
// [::TICKET::] PX-145 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-145 --for-spec --no-implementation-order`.
describe("clearForNextRound", () => {
  it("全チケットの forNextRound フラグを除去する", () => {
    const ticketsPath = writeTempTickets({
      title: "Test",
      round: 1,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "todo", title: "a", forNextRound: true },
            { id: 2, phaseId: 0, status: "reviewed", title: "b" },
          ],
        },
      ],
    });
    clearForNextRound(ticketsPath);
    const data = JSON.parse(readFileSync(ticketsPath, "utf-8"));
    for (const phase of data.phases) {
      for (const ticket of phase.tickets) {
        assert.ok(ticket.forNextRound !== true);
      }
    }
  });

  it("冪等 — 2回呼んでも結果が変わらない", () => {
    const ticketsPath = writeTempTickets({
      title: "Test",
      round: 1,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [{ id: 1, phaseId: 0, status: "todo", title: "a", forNextRound: true }],
        },
      ],
    });
    clearForNextRound(ticketsPath);
    const first = readFileSync(ticketsPath, "utf-8");
    clearForNextRound(ticketsPath);
    const second = readFileSync(ticketsPath, "utf-8");
    assert.strictEqual(first, second);
  });

  it("home 配下の絶対パスを ~ に変換して書き戻す", () => {
    const home = os.homedir();
    const ticketsPath = writeTempTickets({
      title: "Test",
      round: 1,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [{
            id: 1,
            phaseId: 0,
            status: "todo",
            title: "a",
            forNextRound: true,
            notes: `see ${home}/shyme/zasso/x.md`,
          }],
        },
      ],
    });
    clearForNextRound(ticketsPath);
    const data = JSON.parse(readFileSync(ticketsPath, "utf-8"));
    assert.strictEqual(data.phases[0].tickets[0].notes, "see ~/shyme/zasso/x.md");
  });

  it("他フィールド（status/title/round）を変更しない", () => {
    const ticketsPath = writeTempTickets({
      title: "Test",
      round: 2,
      metadata: { source: "r.md", generatedAt: "2026-06-25" },
      phases: [
        {
          id: 0, name: "P0",
          tickets: [{ id: 1, phaseId: 0, status: "todo", title: "a", forNextRound: true }],
        },
      ],
    });
    clearForNextRound(ticketsPath);
    const data = JSON.parse(readFileSync(ticketsPath, "utf-8"));
    assert.strictEqual(data.round, 2);
    assert.strictEqual(data.phases[0].tickets[0].title, "a");
    assert.strictEqual(data.phases[0].tickets[0].status, "todo");
  });
});

// @verifies C002
// @verifies C004
describe("normalizeFindAddedTerminalTickets", () => {
  it("resets a reviewed find-added ticket to todo, clears workflow timestamps and preserves content fields", () => {
    const contracts = [
      { id: "C001", precondition: "p", postcondition: "q", invariant: "r" },
    ];
    const original = {
      title: "fixture",
      round: 2,
      metadata: { source: "rfc.md", generatedAt: "2026-12-16" },
      phases: [
        {
          id: 0,
          name: "P0",
          tickets: [
            {
              id: 2,
              phaseId: 0,
              status: "reviewed",
              title: "added",
              made_at: "2026-12-15T00:00:00.000Z",
              planned_at: "2026-12-15T00:01:00.000Z",
              done_at: "2026-12-15T00:02:00.000Z",
              reviewed_at: "2026-12-15T00:03:00.000Z",
              completedAt: "2026-12-15T00:04:00.000Z",
              contracts,
              origin: { kind: "omission", sourceTicket: "P0-1" },
              testUnit: ["UT: keep"],
              testIntegration: ["IT: keep"],
              notes: "keep notes",
              changes: [{ before: "a", after: "b" }],
            },
          ],
        },
      ],
    };
    const snapshot = structuredClone(original);

    const result = normalizeFindAddedTerminalTickets(
      original as unknown as TicketsJson,
      ["P0-2"],
    );

    assert.deepStrictEqual(result.resetKeys, ["P0-2"]);
    assert.notStrictEqual(result.data, original);
    assert.notStrictEqual(result.data.phases[0], original.phases[0]);
    const ticket = result.data.phases[0]?.tickets[0] as unknown as
      | Record<string, unknown>
      | undefined;
    assert.ok(ticket);
    assert.strictEqual(ticket.status, "todo");
    for (const field of [
      "made_at",
      "planned_at",
      "done_at",
      "reviewed_at",
      "completedAt",
    ]) {
      assert.strictEqual(field in ticket, false, `${field} cleared`);
    }
    assert.deepStrictEqual(ticket.contracts, contracts);
    assert.deepStrictEqual(ticket.origin, {
      kind: "omission",
      sourceTicket: "P0-1",
    });
    assert.deepStrictEqual(ticket.testUnit, ["UT: keep"]);
    assert.deepStrictEqual(ticket.testIntegration, ["IT: keep"]);
    assert.strictEqual(ticket.notes, "keep notes");
    assert.deepStrictEqual(ticket.changes, [{ before: "a", after: "b" }]);
    assert.deepStrictEqual(original, snapshot);
  });

  it("resets R1/R2 additions, leaves todo additions and non-added terminal tickets alone, and is idempotent", () => {
    const original = {
      round: 1,
      phases: [
        {
          id: 0,
          name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "reviewed", title: "original" },
            { id: 2, phaseId: 0, status: "todo", title: "added-todo" },
            { id: 3, phaseId: 0, status: "R1", title: "added-r1" },
            { id: 4, phaseId: 0, status: "R2", title: "added-r2" },
          ],
        },
      ],
    };

    const result = normalizeFindAddedTerminalTickets(
      original as unknown as TicketsJson,
      ["P0-2", "P0-3", "P0-4"],
    );

    assert.deepStrictEqual(result.resetKeys, ["P0-3", "P0-4"]);
    assert.deepStrictEqual(
      result.data.phases[0]?.tickets.map((ticket) => ticket.status),
      ["reviewed", "todo", "todo", "todo"],
    );
    const second = normalizeFindAddedTerminalTickets(result.data, ["P0-2", "P0-3", "P0-4"]);
    assert.deepStrictEqual(second.resetKeys, []);
    assert.deepStrictEqual(second.data, result.data);
  });

  it("ignores unknown added keys and preserves unrelated metadata and phases", () => {
    const original = {
      title: "fixture",
      round: 3,
      metadata: { source: "rfc.md", generatedAt: "2026-12-16" },
      phases: [
        {
          id: 1,
          name: "P1",
          tickets: [{ id: 1, phaseId: 1, status: "reviewed", title: "other" }],
        },
      ],
    };

    const result = normalizeFindAddedTerminalTickets(
      original as unknown as TicketsJson,
      ["P9-99"],
    );

    assert.deepStrictEqual(result.resetKeys, []);
    assert.deepStrictEqual(result.data, original);
  });
});

// @verifies C002
// @verifies C004
describe("resetFindAddedTerminalTickets", () => {
  it("writes only reset terminal additions with home-relative serialization", () => {
    const home = os.homedir();
    const ticketsPath = writeTempTickets({
      title: "fixture",
      round: 1,
      phases: [
        {
          id: 0,
          name: "P0",
          tickets: [
            { id: 1, phaseId: 0, status: "reviewed", title: "original" },
            {
              id: 2,
              phaseId: 0,
              status: "reviewed",
              title: "added-terminal",
              reviewed_at: "2026-12-15T00:00:00.000Z",
              notes: `see ${home}/shyme/zasso/x.md`,
            },
            { id: 3, phaseId: 0, status: "todo", title: "added-todo" },
          ],
        },
      ],
    });

    const resetKeys = resetFindAddedTerminalTickets(ticketsPath, ["P0-2", "P0-3"]);

    assert.deepStrictEqual(resetKeys, ["P0-2"]);
    const data = JSON.parse(readFileSync(ticketsPath, "utf-8"));
    const tickets = data.phases[0].tickets as Array<Record<string, unknown>>;
    assert.strictEqual(tickets[0]?.status, "reviewed");
    assert.strictEqual(tickets[1]?.status, "todo");
    assert.strictEqual("reviewed_at" in (tickets[1] ?? {}), false);
    assert.strictEqual(tickets[1]?.notes, "see ~/shyme/zasso/x.md");
    assert.strictEqual(tickets[2]?.status, "todo");
  });

  it("leaves the file bytes unchanged when no added ticket is terminal and treats empty keys as a no-op", () => {
    const ticketsPath = writeTempTickets({
      title: "fixture",
      round: 1,
      phases: [
        {
          id: 0,
          name: "P0",
          tickets: [{ id: 2, phaseId: 0, status: "todo", title: "added" }],
        },
      ],
    });
    const before = readFileSync(ticketsPath, "utf-8");

    assert.deepStrictEqual(resetFindAddedTerminalTickets(ticketsPath, ["P0-2"]), []);
    assert.strictEqual(readFileSync(ticketsPath, "utf-8"), before);
    assert.deepStrictEqual(resetFindAddedTerminalTickets(ticketsPath, []), []);
    assert.strictEqual(readFileSync(ticketsPath, "utf-8"), before);
  });
});

describe("pendingTicketsOf — array order", () => {
// [::TICKET::] PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-404 --for-spec --no-implementation-order`.
// [::TICKET::] PX-403 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-403 --for-spec --no-implementation-order`.
  it("preserves phase array order and ticket array order without sorting by id", () => {
    const data = {
      round: 1,
      phases: [
        { id: 1, name: "P1", tickets: [
          { id: 9, phaseId: 1, status: "todo", title: "nine" },
          { id: 2, phaseId: 1, status: "made", title: "two" },
        ] },
        { id: 0, name: "P0", tickets: [
          { id: 7, phaseId: 0, status: "done", title: "seven" },
        ] },
      ],
    };
    const pending = pendingTicketsOf(data as never);
    assert.deepStrictEqual(pending.map((ticket) => `${ticket.phaseId}:${ticket.id}`), [
      "1:9",
      "1:2",
      "0:7",
    ]);
  });
});

describe("phaseProgress and packageProgress", () => {
  const data = {
    round: 1,
    phases: [
      { id: 0, name: "P0", tickets: [
        { id: 1, phaseId: 0, status: "reviewed", title: "a" },
        { id: 2, phaseId: 0, status: "R1", title: "b" },
        { id: 3, phaseId: 0, status: "done", title: "c" },
      ] },
      { id: 1, name: "P1", tickets: [
        { id: 1, phaseId: 1, status: "reviewed", title: "d" },
      ] },
    ],
  };

  it("reports phase completion, counts and the last ticket key", () => {
    const progress = phaseProgress(data as never, 0);
    assert.deepStrictEqual(progress, {
      phaseId: 0,
      total: 3,
      reviewed: 2,
      lastTicketKey: "P0-3",
      complete: false,
    });
    assert.strictEqual(phaseProgress(data as never, 1).complete, true);
  });

  it("reports package completion only when every ticket is terminal", () => {
    assert.deepStrictEqual(packageProgress(data as never), {
      total: 4,
      reviewed: 3,
      allTerminal: false,
    });
  });

  it("treats an empty package as complete with zero tickets", () => {
    assert.deepStrictEqual(packageProgress({ round: 1, phases: [] } as never), {
      total: 0,
      reviewed: 0,
      allTerminal: true,
    });
  });
});

// @verifies C002 — Tickets.json writes use the shared atomic helper
describe("atomic Tickets.json writes", () => {
  it("clearForNextRound keeps reviewed status while writing through the atomic helper", () => {
    const ticketsPath = writeTempTickets({
      title: "Test",
      round: 1,
      phases: [{
        id: 0,
        name: "P0",
        tickets: [
          { id: 1, phaseId: 0, status: "reviewed", title: "done", forNextRound: true },
          { id: 2, phaseId: 0, status: "todo", title: "open" },
        ],
      }],
    });
    clearForNextRound(ticketsPath);
    const data = JSON.parse(readFileSync(ticketsPath, "utf-8"));
    assert.strictEqual(data.phases[0].tickets[0].status, "reviewed");
    assert.strictEqual(data.phases[0].tickets[1].status, "todo");
  });
});

// @verifies C003 — bounded retry for transient empty or malformed Tickets.json
describe("readTicketsJsonWithRetry", () => {
  it("retries an empty or invalid read and returns the first valid JSON", () => {
    const sequence = ["", "{broken", '{"phases":[{"id":0,"tickets":[]}]}'];
    let attempts = 0;
    const parsed = readTicketsJsonWithRetry("/tmp/Tickets.json", {
      attempts: 3,
      delayMs: 0,
      sleep: () => {},
      readFile: () => {
        const value = sequence[attempts] ?? "";
        attempts += 1;
        return value;
      },
    });
    assert.strictEqual(parsed.phases.length, 1);
    assert.strictEqual(attempts, 3);
  });

  it("throws the last SyntaxError after bounded attempts for persistent corruption", () => {
    let attempts = 0;
    assert.throws(
      () => readTicketsJsonWithRetry("/tmp/Tickets.json", {
        attempts: TICKETS_READ_RETRY_ATTEMPTS,
        delayMs: 0,
        sleep: () => {},
        readFile: () => {
          attempts += 1;
          return "{broken";
        },
      }),
      SyntaxError,
    );
    assert.strictEqual(attempts, TICKETS_READ_RETRY_ATTEMPTS);
  });

  it("does not retry a missing file", () => {
    const directory = mkdtempSync(join(tmpdir(), "tickets-retry-"));
    const missing = join(directory, "Missing.json");
    let attempts = 0;
    const originalRead = readFileSync;
    try {
      assert.throws(
        () => readTicketsJsonWithRetry(missing, {
          sleep: () => {},
          readFile: (path) => {
            attempts += 1;
            return originalRead(path, "utf-8");
          },
        }),
        (error: unknown) => error instanceof Error && (error as NodeJS.ErrnoException).code === "ENOENT",
      );
    } finally {
      assert.strictEqual(attempts, 1);
    }
  });
});
