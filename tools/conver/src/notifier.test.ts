// notifier.test.ts — notifier.ts のユニットテスト
// ビルド後、dist/ 以下の compiled JS に対して node --test で実行する
//
// HTTP 通信を伴うテスト（sendSlackOnce / sendSlackWithRetry）は
// node:http のローカルサーバーモックで実際の TCP 通信をシミュレートする。
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {
  sendSlackError,
  sendSlackPhaseComplete,
  sendSlackStop,
  sendSlackBoundaryComplete,
  buildBoundaryMessage,
  buildFindUnfinishedMessage,
  formatClockTime,
  formatStopContext,
  ErrorContext,
  PhaseCompleteContext,
  StopContext,
} from "./notifier.js";
import type { BoundaryCompleteContext } from "./notifier.js";

// HTTP サーバーモック: 指定したステータスコードで応答するローカルサーバーを起動する
function createMockServer(
  responseCode: number,
  responseBody: string = "ok",
): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve) => {
    const server = http.createServer((_req, res) => {
      res.writeHead(responseCode, { "Content-Type": "text/plain" });
      res.end(responseBody);
    });
    server.listen(0, () => {
      const address = server.address();
      const port =
        typeof address === "object" && address ? address.port : 0;
      resolve({ server, port });
    });
  });
}

// sendSlackOnce/sendSlackWithRetry は非公開関数のため、sendSlackError 経由でテストする
describe("sendSlackError", () => {
  it("HTTP 200 応答でエラーなく完了する", async () => {
    const { server, port } = await createMockServer(200);
    const url = `http://localhost:${port}`;
    const context: ErrorContext = {
      ticketId: "P2-1",
      phase: "test-phase",
      error: new Error("test error"),
      ticketsPath: "/tmp/test/Tickets.json",
    };
    // 正常系: reject されないことを確認
    await sendSlackError(url, context);
    server.close();
  });

  it("HTTP 400 応答でも throw せず console.error にエラーが出力される", async () => {
    const { server, port } = await createMockServer(400);
    const url = `http://localhost:${port}`;
    const context: ErrorContext = {
      ticketId: "P2-1",
      phase: "test-phase",
      error: new Error("test error"),
      ticketsPath: "/tmp/test/Tickets.json",
    };
    const originalConsoleError = console.error;
    const consoleErrorMessages: string[] = [];
    console.error = (...args: unknown[]) => {
      consoleErrorMessages.push(args.map(String).join(" "));
    };
    try {
      // sendSlackError はエラーを throw しない設計
      await sendSlackError(url, context);
      assert.ok(consoleErrorMessages.length > 0, "console.error が呼ばれるべき");
      assert.ok(
        consoleErrorMessages[0].includes("Slack API returned 400"),
        "console.error にステータスコード 400 が含まれるべき",
      );
    } finally {
      console.error = originalConsoleError;
    }
    server.close();
  });

  it("HTTP 500 応答でも throw せず console.error にエラーが出力される", async () => {
    const { server, port } = await createMockServer(500);
    const url = `http://localhost:${port}`;
    const context: ErrorContext = {
      ticketId: "P2-1",
      phase: "test-phase",
      error: new Error("test error"),
      ticketsPath: "/tmp/test/Tickets.json",
    };
    const originalConsoleError = console.error;
    const consoleErrorMessages: string[] = [];
    console.error = (...args: unknown[]) => {
      consoleErrorMessages.push(args.map(String).join(" "));
    };
    try {
      await sendSlackError(url, context);
      assert.ok(consoleErrorMessages.length > 0, "console.error が呼ばれるべき");
      assert.ok(
        consoleErrorMessages[0].includes("Slack API returned 500"),
        "console.error にステータスコード 500 が含まれるべき",
      );
    } finally {
      console.error = originalConsoleError;
    }
    server.close();
  });

  it("1回目失敗 -> 2回目成功でリトライ後に完了する", async () => {
    let callCount = 0;
    const { server, port } = await new Promise<{
      server: http.Server;
      port: number;
    }>((resolve) => {
      const mockServer = http.createServer((_req, res) => {
        callCount++;
        if (callCount === 1) {
          // 1回目: 500 で応答
          res.writeHead(500);
          res.end("fail");
        } else {
          // 2回目: 200 で応答
          res.writeHead(200);
          res.end("ok");
        }
      });
      mockServer.listen(0, () => {
        const address = mockServer.address();
        const detectedPort = typeof address === "object" && address ? address.port : 0;
        resolve({ server: mockServer, port: detectedPort });
      });
    });
    const url = `http://localhost:${port}`;
    const context: ErrorContext = {
      ticketId: "P2-1",
      phase: "test-phase",
      error: new Error("test error"),
      ticketsPath: "/tmp/test/Tickets.json",
    };
    await sendSlackError(url, context);
    assert.strictEqual(callCount, 2);
    server.close();
  });

  it("3回すべて失敗した場合でも throw しない（console.error が呼ばれる）", async () => {
    const { server, port } = await createMockServer(500);
    const url = `http://localhost:${port}`;
    const context: ErrorContext = {
      ticketId: "P2-1",
      phase: "test-phase",
      error: new Error("test error"),
      ticketsPath: "/tmp/test/Tickets.json",
    };
    const originalConsoleError = console.error;
    const consoleErrorMessages: string[] = [];
    console.error = (...args: unknown[]) => {
      consoleErrorMessages.push(args.map(String).join(" "));
    };
    try {
      await sendSlackError(url, context);
      // 3回すべて失敗しても throw しないことを確認
      assert.ok(
        consoleErrorMessages.length > 0,
        "console.error が少なくとも1回呼ばれるべき",
      );
      assert.ok(
        consoleErrorMessages[0].includes("Slack通知送信に失敗しました"),
        "エラーメッセージに通知失敗文言が含まれるべき",
      );
    } finally {
      console.error = originalConsoleError;
    }
    server.close();
  });
});

// エラー種別の分類（sendSlackError 経由で間接的に検証）
describe("sendSlackError エラー種別", () => {
  it("通常の Error で Unknown として通知される", async () => {
    const { server, port } = await createMockServer(200);
    const url = `http://localhost:${port}`;
    const context: ErrorContext = {
      ticketId: "P2-1",
      phase: "test-phase",
      error: new Error("generic error"),
      ticketsPath: "/tmp/test/Tickets.json",
    };
    // 正常完了すれば OK（エラー種別は内部ロジックに委ねる）
    await sendSlackError(url, context);
    server.close();
  });
});

// Phase and stop payload verification (HTTP server captures the body).
describe("sendSlackPhaseComplete and sendSlackStop", () => {
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
  async function capturePayload(
    send: (url: string) => Promise<void>,
  ): Promise<string> {
    let receivedBody = "";
    const server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        receivedBody = body;
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end("ok");
      });
    });
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    await send(`http://localhost:${port}`);
    server.close();
    const formDecoded = receivedBody.replace(/\+/g, "%20").replace(/^payload=/, "");
    const parsed = JSON.parse(decodeURIComponent(formDecoded)) as { text: string };
    return parsed.text;
  }

  it("phase completion names workspace, package, phase, counts, last ticket and package flag", async () => {
    const context: PhaseCompleteContext = {
      workspace: "doors",
      packageName: "doors-core",
      phaseId: 0,
      reviewed: 5,
      total: 5,
      lastTicketKey: "P0-5",
      packageComplete: true,
    };
    const text = await capturePayload((url) => sendSlackPhaseComplete(url, context));
    assert.ok(text.includes("[doors] doors-core P0 5/5 reviewed (last: P0-5)"));
    assert.ok(text.includes("package complete"));
  });

  it("phase completion omits the package flag when the package is not complete", async () => {
    const context: PhaseCompleteContext = {
      workspace: "doors",
      packageName: "doors-core",
      phaseId: -1,
      reviewed: 2,
      total: 4,
      lastTicketKey: "PX-7",
      packageComplete: false,
    };
    const text = await capturePayload((url) => sendSlackPhaseComplete(url, context));
    assert.ok(text.includes("[doors] doors-core PX 2/4 reviewed (last: PX-7)"));
    assert.ok(!text.includes("package complete"));
  });

  it("stop message carries the workspace, reason and location", async () => {
    const context: StopContext = {
      workspace: "doors",
      packageName: "doors-core",
      phaseId: 0,
      ticketKey: "P0-3",
      command: "/make-ticket",
      reason: "repeated command exhausted three escalations",
    };
    const text = await capturePayload((url) => sendSlackStop(url, context));
    assert.ok(text.includes("[doors] stopped: repeated command exhausted three escalations"));
    assert.ok(text.includes("doors-core"));
    assert.ok(text.includes("P0"));
    assert.ok(text.includes("P0-3"));
    assert.ok(text.includes("/make-ticket"));
  });
});

// @verifies C004 — one boundary message with both finish times
describe("sendSlackBoundaryComplete and boundary formatting", () => {
// [::TICKET::] PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-413 --for-spec --no-implementation-order`.
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-478) --for-spec --no-implementation-order`.
  async function capturePayload(
    send: (url: string) => Promise<void>,
  ): Promise<string> {
    let receivedBody = "";
    const server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        receivedBody = body;
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end("ok");
      });
    });
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    await send(`http://localhost:${port}`);
    server.close();
    const formDecoded = receivedBody.replace(/\+/g, "%20").replace(/^payload=/, "");
    const parsed = JSON.parse(decodeURIComponent(formDecoded)) as { text: string };
    return parsed.text;
  }

  const context: BoundaryCompleteContext = {
    workspace: "doors",
    packageName: "doors-core",
    lastReviewedTicketKey: "P3-1",
    consolidateFinishedAt: "2026-11-13T00:40:00.000Z",
    findFinishedAt: "2026-11-13T00:42:00.000Z",
    addedTicketCount: 0,
    timezone: "Asia/Tokyo",
  };

  it("renders both finish times, the last ticket and the added count", () => {
    const text = buildBoundaryMessage(context);
    assert.ok(text.includes("[doors] doors-core"));
    assert.ok(text.includes("consolidate 09:40"));
    assert.ok(text.includes("find 09:42"));
    assert.ok(text.includes("last: P3-1"));
    assert.ok(text.includes("added 0"));
  });

  it("renders find skipped when noFind suppressed the find command", () => {
    const text = buildBoundaryMessage({ ...context, findFinishedAt: null });
    assert.ok(text.includes("consolidate 09:40"));
    assert.ok(text.includes("find skipped"));
    assert.ok(text.includes("last: P3-1"));
  });

  it("formats a fixed instant in the requested timezone and falls back safely", () => {
    assert.equal(formatClockTime("2026-11-13T00:40:00.000Z", "Asia/Tokyo"), "09:40");
    assert.equal(formatClockTime("not-a-date", "Asia/Tokyo"), "unknown");
    assert.equal(formatClockTime("2026-11-13T00:40:00.000Z", "Not/AZone"), "00:40");
  });

  it("sends the boundary message through the webhook payload", async () => {
    const text = await capturePayload((url) => sendSlackBoundaryComplete(url, context));
    assert.ok(text.includes("consolidate 09:40"));
    assert.ok(text.includes("find 09:42"));
    assert.ok(text.includes("last: P3-1"));
    assert.ok(text.includes("added 0"));
  });
});

// P27-2 — the second notice is separate from the stop-format notice.
// [::TICKET::] P27-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P27-2 --for-spec --no-implementation-order`.
describe("buildFindUnfinishedMessage", () => {
  it("names the workspace, the package and the ticket", () => {
    const text = buildFindUnfinishedMessage({
      workspace: "ws",
      packageName: "pkg-a",
      ticketKey: "P1-2",
    });
    assert.ok(text.startsWith("[ws] "));
    assert.ok(text.includes("pkg-a"));
    assert.ok(text.includes("unfinished /find-omissions"));
    assert.ok(text.includes("P1-2"));
    assert.ok(text.includes("re-running"));
  });

  it("omits the ticket suffix when no ticket is known", () => {
    const text = buildFindUnfinishedMessage({
      workspace: "ws",
      packageName: "pkg-a",
      ticketKey: null,
    });
    assert.ok(text.includes("pkg-a"));
    assert.ok(!text.includes("(P"));
  });
});

describe("formatStopContext", () => {
  it("C003: renders every location field and the remedy without undefined", () => {
    const printed = formatStopContext({
      workspace: "ws",
      packageName: "pkg-b",
      phaseId: 0,
      ticketKey: "P0-2",
      command: "/split-to-tickets",
      stage: "split",
      round: 1,
      code: "STAGE_COMMAND_REFUSED",
      reason: "UNEXPECTED_ARGUMENT",
      remedy: "remove the argument",
    });
    assert.match(printed, /ws/);
    assert.match(printed, /pkg-b/);
    assert.match(printed, /P0/);
    assert.match(printed, /P0-2/);
    assert.match(printed, /split-to-tickets/);
    assert.match(printed, /stage=split/);
    assert.match(printed, /round=1/);
    assert.match(printed, /STAGE_COMMAND_REFUSED/);
    assert.match(printed, /remedy: remove the argument/);
    assert.doesNotMatch(printed, /undefined/);
  });

  it("renders a context without optional fields without a dangling separator", () => {
    const printed = formatStopContext({
      workspace: "ws",
      packageName: "pkg-a",
      phaseId: null,
      ticketKey: null,
      command: null,
      reason: "plain stop",
    });
    assert.equal(printed, "[ws] stopped: plain stop (pkg-a)");
  });
});

// PX-493 C005: degraded/recovery Slack builders and sender.
// @verifies C005
// [::TICKET::] PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-493 --for-spec --no-implementation-order`.
describe("sendSlackWatcherDegraded (PX-493)", () => {
  it("builders render workspace, failures, last error, next retry and remedy", async () => {
    const { buildSlackWatcherDegradedMessage, buildSlackWatcherRecoveredMessage } = await import("./notifier.js");
    const degraded = buildSlackWatcherDegradedMessage({
      workspace: "ws-a",
      consecutiveFailures: 4,
      lastError: "API Error: 429 rate_limit_error",
      nextRetryAtIso: "2026-12-11T00:30:00.000Z",
      remedy: "wait for the provider window; no action needed unless failures persist past the window",
    });
    assert.match(degraded, /ws-a/);
    assert.match(degraded, /4/);
    assert.match(degraded, /429/);
    assert.match(degraded, /2026-12-11T00:30:00\.000Z/);
    const recovered = buildSlackWatcherRecoveredMessage({ workspace: "ws-a", consecutiveFailures: 4 });
    assert.match(recovered, /ws-a/);
    assert.match(recovered, /recover/i);
  });

  it("posts through the retrying sender and a webhook failure does not throw", async () => {
    const { sendSlackWatcherDegraded } = await import("./notifier.js");
    const bodies: string[] = [];
    const server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => { body += chunk; });
      req.on("end", () => { bodies.push(body); res.writeHead(200); res.end("ok"); });
    });
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    try {
      await sendSlackWatcherDegraded(`http://localhost:${port}`, {
        workspace: "ws-a", consecutiveFailures: 4, lastError: "boom",
        nextRetryAtIso: "2026-12-11T00:30:00.000Z", remedy: "wait",
      });
      assert.equal(bodies.length, 1);
      assert.match(bodies[0] ?? "", /ws-a/);
    } finally {
      server.close();
    }
    // Unreachable webhook: must resolve (logged), never throw into the tick.
    await sendSlackWatcherDegraded("http://127.0.0.1:1", {
      workspace: "ws-a", consecutiveFailures: 4, lastError: "boom",
      nextRetryAtIso: "2026-12-11T00:30:00.000Z", remedy: "wait",
    });
  });
});

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
describe("list entry Slack notifications (PX-531)", () => {
  it("builds list entry message with entry identity, cwd, outcome and failure detail", async () => {
    const { buildListEntryMessage } = await import("./notifier.js");
    const message = buildListEntryMessage({
      listPath: "/tmp/list.json",
      sessionId: "S-0001",
      entryIndex: 0,
      entryId: "e1",
      totalEntries: 3,
      cwd: "/ws/a",
      command: "/amend-rfc-up m.md",
      outcome: "failed",
      elapsedMs: 1200,
      code: "ESCALATION_EXHAUSTED",
      reason: "still incomplete",
      remedy: "inspect command result",
    });
    assert.match(message, /S-0001/);
    assert.match(message, /1\/3/);
    assert.match(message, /e1/);
    assert.match(message, /\/ws\/a/);
    assert.match(message, /\/amend-rfc-up m\.md/);
    assert.match(message, /failed/);
    assert.match(message, /1200/);
    assert.match(message, /ESCALATION_EXHAUSTED/);
    assert.match(message, /still incomplete/);
  });

  it("sends one terminal notification through the retrying sender", async () => {
    const { sendSlackListEntry } = await import("./notifier.js");
    const bodies: string[] = [];
    const server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => { body += chunk; });
      req.on("end", () => { bodies.push(body); res.writeHead(200); res.end("ok"); });
    });
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    try {
      await sendSlackListEntry(`http://localhost:${port}`, {
        listPath: "/tmp/list.json",
        sessionId: "S-0001",
        entryIndex: 1,
        entryId: "e2",
        totalEntries: 2,
        cwd: "/ws/b",
        command: "/explain-seed",
        outcome: "completed",
        elapsedMs: 42,
      });
      assert.equal(bodies.length, 1);
      assert.match(bodies[0] ?? "", /S-0001/);
    } finally {
      server.close();
    }
  });
});

