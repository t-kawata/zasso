// session.test.ts — session.ts のユニットテスト
//
// テスト方針:
//   runCommand / disposeSession はモック AcpSession で検証可能。
//   buildClientApp はインストール済みの @agentclientprotocol/sdk を実際に使用。
//   createSession（非公開）は claude-agent-acp バイナリ依存のため test.sh で検証。
//   withSession は createSession 経由のため実際のセッションが必要 — エラーハンドリングのみ検証。
//
// ビルド後、dist/ 以下の compiled JS に対して node --test で実行する。
import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import path from "node:path";
import { Writable, Readable } from "node:stream";
import {
  buildClientApp,
  runCommand,
  disposeSession,
  shutdownChildProcess,
  runSession,
  buildSpawnEnv,
  selectAllowedPermissionOption,
  spawnAgent,
  setAgentStderrSink,
} from "./session.js";
import * as acp from "@agentclientprotocol/sdk";
import type { AcpSession, RunCommandOptions, SessionConfig } from "./session.js";
import * as childProcess from "node:child_process";
import { CommandTimeoutError } from "./error.js";
import {
  COMPLETION_REPORT_DIRECTIVE,
  CROSS_PACKAGE_DIRECTIVE,
  SILENCE_UNTIL_COMPLETION_DIRECTIVE,
  RESUME_MARKER,
} from "./command-history.js";
import { MissingRuntimeDependencyError } from "./runtime-dependencies.js";

// --- モック用ヘルパー ---

/**
 * ChildProcess モックを生成する。
 * runCommand / shutdownChildProcess は proc.once / proc.off / proc.exitCode を
 * 使うため、EventEmitter を基底にしたモックが必要。
 */
// [::TICKET::] PX-149 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-149 --for-spec --no-implementation-order`.
// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
function mockProc(overrides?: Record<string, unknown>): any {
  const proc = new EventEmitter() as any;
  proc.exitCode = null;
  proc.signalCode = null;
  proc.kill = () => {};
  proc.stdin = { end: () => {} };
  proc.stdout = { on: () => {} };
  return Object.assign(proc, overrides);
}

/** AcpSession モックを生成する */
// [::TICKET::] PX-149 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-149 --for-spec --no-implementation-order`.
function mockSession(overrides?: Partial<AcpSession>): AcpSession {
  return {
    proc: mockProc(),
    stream: {} as any,
    sessionId: "mock-sid",
    ctx: {} as any,
    session: {
      sessionId: "mock-sid",
      prompt: () => {},
      nextUpdate: () => new Promise(() => {}),
      dispose: () => {},
    } as any,
    connection: { close: () => {} },
    ...overrides,
  };
}

/** 指定された順序で nextUpdate が値を返すモック session */
function mockSessionWithUpdates(
  updates: Array<Record<string, unknown>>,
  promptImpl?: (cmd: string) => void,
) {
  let index = 0;
  return {
    sessionId: "mock-sid",
    prompt: promptImpl ?? (() => {}),
    nextUpdate: () => {
      if (index < updates.length) {
        return Promise.resolve(updates[index++]);
      }
      return new Promise(() => {}); // ブロック
    },
    dispose: () => {},
  };
}

/**
 * process.stdout.write を差し替えて書き出された行を収集する。
 * verbose 出力は行単位で書き出されるため、書き込みの単位ではなく
 * 連結結果として検証できるようにする。
 */
function captureStdout(): { lines: string[]; restore: () => void } {
  const lines: string[] = [];
  const originalWrite = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string | Uint8Array) => {
    lines.push(chunk.toString());
    return true;
  }) as typeof process.stdout.write;
  return {
    lines,
    restore: () => {
      process.stdout.write = originalWrite;
    },
  };
}

// --- buildClientApp ---

describe("buildClientApp", () => {
  it("ClientApp インスタンスを返す", () => {
    const app = buildClientApp();
    assert.ok(app);
    assert.strictEqual(typeof app.connectWith, "function");
    assert.strictEqual(typeof app.onRequest, "function");
  });

  it("エラーなく構築できる", () => {
    assert.doesNotThrow(() => buildClientApp());
  });
});

// --- runCommand ---

describe("runCommand", () => {
  const baseOptions: RunCommandOptions = { timeoutMs: 5000, verbose: false };

  it("C002 accumulates agent_message_chunk text and returns it on stop", async () => {
    let promptArg = "";
    const session = mockSession({
      session: mockSessionWithUpdates(
        [
          {
            kind: "session_update",
            update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "result-" } },
          },
          {
            kind: "session_update",
            update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "ok" } },
          },
          { kind: "stop", response: { stopReason: "end_turn" } },
        ],
        (cmd: string) => { promptArg = cmd as any; },
      ) as any,
    });

    const result = await runCommand(session, "/test-cmd", baseOptions);
    assert.strictEqual(result, "result-ok");
    assert.ok(promptArg.startsWith("/test-cmd\n\n"));
    assert.ok(promptArg.includes(CROSS_PACKAGE_DIRECTIVE));
    assert.ok(promptArg.includes(SILENCE_UNTIL_COMPLETION_DIRECTIVE));
    assert.ok(promptArg.includes(COMPLETION_REPORT_DIRECTIVE));
  });

  it("forwards isResume into the composed prompt after a blank line", async () => {
    let promptArg = "";
    const session = mockSession({
      session: mockSessionWithUpdates(
        [{ kind: "stop", response: { stopReason: "end_turn" } }],
        (cmd: string) => { promptArg = cmd as any; },
      ) as any,
    });

    await runCommand(session, "/test-cmd", { ...baseOptions, isResume: true });
    assert.ok(promptArg.startsWith(`/test-cmd\n\n${RESUME_MARKER}\n\n`));
  });

  it("C006: forwards a promptOverride only when one is supplied", async () => {
    let promptArg = "";
    const session = mockSession({
      session: mockSessionWithUpdates(
        [{ kind: "stop", response: { stopReason: "end_turn" } }],
        (cmd: string) => { promptArg = cmd as any; },
      ) as any,
    });

    await runCommand(session, "/explain-seed", { ...baseOptions, promptOverride: "OVERRIDE" });
    assert.ok(promptArg.endsWith("\n\nOVERRIDE"));
  });

// [::TICKET::] PX-466 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-466 --for-spec --no-implementation-order`.
  it("C004 forwards a packageReference into the composed prompt", async () => {
    let promptArg = "";
    const session = mockSession({
      session: mockSessionWithUpdates(
        [{ kind: "stop", response: { stopReason: "end_turn" } }],
        (cmd: string) => { promptArg = cmd as any; },
      ) as any,
    });

    await runCommand(session, "/make-ticket PX-1", {
      ...baseOptions,
      packageReference: "REF: doors-core",
    });
    assert.ok(promptArg.endsWith("\n\nREF: doors-core"));
    assert.ok(promptArg.indexOf(COMPLETION_REPORT_DIRECTIVE) < promptArg.indexOf("REF: doors-core"));
  });

  it("C001 forwards every update to onUpdate and calls onFlush at stop", async () => {
    const updates: string[] = [];
    let flushed = 0;
    const session = mockSession({
      session: mockSessionWithUpdates([
        {
          kind: "session_update",
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "hi" } },
        },
        {
          kind: "session_update",
          update: { sessionUpdate: "tool_call", toolCallId: "t1", title: "read", status: "pending", kind: "read" },
        },
        { kind: "stop", response: { stopReason: "end_turn" } },
      ]) as any,
    });

    await runCommand(session, "/test", {
      timeoutMs: 5000,
      verbose: false,
      onUpdate: (update) => updates.push(update.sessionUpdate),
      onFlush: () => { flushed++; },
    });
    assert.deepStrictEqual(updates, ["agent_message_chunk", "tool_call"]);
    assert.strictEqual(flushed, 1);
  });

  it("タイムアウト時に CommandTimeoutError を throw", async () => {
    const session = mockSession();
    await assert.rejects(
      () => runCommand(session, "/test", { timeoutMs: 0, verbose: false }),
      CommandTimeoutError,
    );
  });

  it("verbose=true 時 agent_message_chunk を出力", async () => {
    const captured = captureStdout();

    try {
      const session = mockSession({
        session: mockSessionWithUpdates([
          {
            kind: "session_update",
            update: { sessionUpdate: "agent_message_chunk", content: { text: "chunk1" } },
          },
          { kind: "stop", response: "" },
        ]) as any,
      });
      await runCommand(session, "/test", { timeoutMs: 5000, verbose: true });
      assert.strictEqual(captured.lines.length, 1);
      assert.ok(captured.lines[0]!.includes("chunk1"));
    } finally {
      captured.restore();
    }
  });

  it("verbose=false 時 chunk を出力しない", async () => {
    const captured = captureStdout();

    try {
      const session = mockSession({
        session: mockSessionWithUpdates([
          { kind: "session_update", update: { sessionUpdate: "agent_message_chunk" } },
          { kind: "stop", response: "" },
        ]) as any,
      });
      await runCommand(session, "/test", { timeoutMs: 5000, verbose: false });
      assert.strictEqual(captured.lines.length, 0);
    } finally {
      captured.restore();
    }
  });

  it("verbose=true 時、区切りの無いチャンクは stop で1行にまとめて改行される", async () => {
    const captured = captureStdout();

    try {
      const session = mockSession({
        session: mockSessionWithUpdates([
          {
            kind: "session_update",
            update: { sessionUpdate: "agent_message_chunk", content: { text: "chunk1" } },
          },
          {
            kind: "session_update",
            update: { sessionUpdate: "agent_message_chunk", content: { text: "chunk2" } },
          },
          { kind: "stop", response: "" },
        ]) as any,
      });

      await runCommand(session, "/test", { timeoutMs: 5000, verbose: true });

      assert.deepStrictEqual(captured.lines, ["chunk1chunk2\n"]);
    } finally {
      captured.restore();
    }
  });

  it("verbose=true 時、文末記号で区切られたチャンクは文ごとに改行される", async () => {
    const captured = captureStdout();

    try {
      const session = mockSession({
        session: mockSessionWithUpdates([
          {
            kind: "session_update",
            update: { sessionUpdate: "agent_message_chunk", content: { text: "完了しました。" } },
          },
          {
            kind: "session_update",
            update: { sessionUpdate: "agent_message_chunk", content: { text: "次の作業" } },
          },
          { kind: "stop", response: "" },
        ]) as any,
      });

      await runCommand(session, "/test", { timeoutMs: 5000, verbose: true });

      assert.deepStrictEqual(captured.lines, ["完了しました。\n", "次の作業\n"]);
    } finally {
      captured.restore();
    }
  });

  // C001: 子プロセスが stop 前に終了したら、タイムアウトを待たずに
  // command / exit code / signal を含むエラーで fail-fast する。
  // @verifies C001

  it("子プロセスが exit code 1 で終了するとタイムアウト前に reject する", async () => {
    const proc = mockProc();
    const session = mockSession({
      proc,
      session: {
        sessionId: "s",
// [::TICKET::] PX-149 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-149 --for-spec --no-implementation-order`.
        prompt() {},
        nextUpdate: () => new Promise(() => {}), // stop を返さずハングする
// [::TICKET::] PX-149 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-149 --for-spec --no-implementation-order`.
        dispose() {},
      } as any,
    });

    const pending = runCommand(session, "/resolve-ticket", {
      timeoutMs: 60_000,
      verbose: false,
    });
    setImmediate(() => proc.emit("exit", 1, null));

    await assert.rejects(pending, (err: Error) => {
      assert.ok(err.message.includes("/resolve-ticket"));
      assert.ok(err.message.includes("1"));
      return true;
    });
  });

  it("子プロセスが signal で終了すると signal を含むエラーで reject する", async () => {
    const proc = mockProc();
    const session = mockSession({
      proc,
      session: {
        sessionId: "s",
// [::TICKET::] PX-149 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-149 --for-spec --no-implementation-order`.
        prompt() {},
        nextUpdate: () => new Promise(() => {}),
// [::TICKET::] PX-149, PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-149|PX-493)' --for-spec --no-implementation-order`.
        dispose() {},
      } as any,
    });

    const pending = runCommand(session, "/resolve-ticket", {
      timeoutMs: 60_000,
      verbose: false,
    });
    setImmediate(() => proc.emit("exit", null, "SIGTERM"));

    await assert.rejects(pending, (err: Error) => {
      assert.ok(err.message.includes("SIGTERM"));
      return true;
    });
  });

  it("子プロセスが既に終了している場合は prompt を呼ばず reject する", async () => {
    let promptCalled = false;
    const session = mockSession({
      proc: mockProc({ exitCode: 3 }),
      session: {
        sessionId: "s",
// [::TICKET::] PX-149, PX-150, PX-151, PX-404, PX-473, PX-493, PX-496 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-149|PX-150|PX-151|PX-404|PX-473|PX-493|PX-496)' --for-spec --no-implementation-order`.
        prompt() { promptCalled = true; },
        nextUpdate: () => new Promise(() => {}),
// [::TICKET::] PX-149, PX-150, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-149|PX-150|PX-404) --for-spec --no-implementation-order`.
        dispose() {},
      } as any,
    });

    await assert.rejects(
      runCommand(session, "/resolve-ticket", { timeoutMs: 1000, verbose: false }),
      (err: Error) => {
        assert.ok(err.message.includes("3"));
        assert.strictEqual(promptCalled, false);
        return true;
      },
    );
  });

  it("正常完了後に exit リスナが除去される", async () => {
    const proc = mockProc();
    const session = mockSession({
      proc,
      session: mockSessionWithUpdates([
        {
          kind: "session_update",
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "ok" } },
        },
        { kind: "stop", response: { stopReason: "end_turn" } },
      ]) as any,
    });

    const result = await runCommand(session, "/test", { timeoutMs: 1000, verbose: false });
    assert.strictEqual(result, "ok");
    assert.strictEqual(proc.listenerCount("exit"), 0);
  });

  it("タイムアウト時も exit リスナが除去される", async () => {
    const proc = mockProc();
    const session = mockSession({ proc });

    await assert.rejects(
      runCommand(session, "/test", { timeoutMs: 0, verbose: false }),
      CommandTimeoutError,
    );
    assert.strictEqual(proc.listenerCount("exit"), 0);
  });

  // C001: 接続切断時に session.prompt() が reject しても、未処理 rejection にせず
  // 次の nextUpdate() 経由で同じエラーを拾って reject する。
  // @verifies C001
  it("session.prompt が reject しても unhandledRejection にならない", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (r: unknown) => { unhandled.push(r); };
    process.on("unhandledRejection", onUnhandled);
    try {
      const session = mockSession({
        session: {
          sessionId: "mock-sid",
          prompt: () => Promise.reject(new Error("ACP connection closed")),
          nextUpdate: () => Promise.reject(new Error("ACP connection closed")),
          dispose: () => {},
        } as any,
      });
      await assert.rejects(
        runCommand(session, "/resolve-ticket /tmp/x", { timeoutMs: 1000, verbose: false }),
        /ACP connection closed/,
      );
    } finally {
      process.removeListener("unhandledRejection", onUnhandled);
    }
    assert.deepStrictEqual(unhandled, []);
  });
});

// --- runSession ---
// @verifies C001

describe("runSession", () => {
  it("connectWith が reject しても unhandledRejection にならず reject する", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (r: unknown) => { unhandled.push(r); };
    process.on("unhandledRejection", onUnhandled);
    try {
      // connectWith はコールバックを呼ばずに即 reject する（確立前の接続切断）
      const app = { connectWith: () => Promise.reject(new Error("ACP connection closed")) } as any;
      const stream = {} as any;
      const proc = mockProc();
      await assert.rejects(
        runSession(app, stream, proc, "/tmp/x", async () => "ok"),
        /ACP connection closed/,
      );
    } finally {
      process.removeListener("unhandledRejection", onUnhandled);
    }
    assert.deepStrictEqual(unhandled, []);
  });
});

// --- runSession bypass enforcement (PX-496) ---
// Auto mode is strictly prohibited: every session must confirm
// bypassPermissions via session/set_mode before the callback and first prompt.

describe("runSession bypass enforcement (PX-496)", () => {
// [::TICKET::] PX-496 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-496 --for-spec --no-implementation-order`.
  function makeScriptedCtx(order: string[], options?: { failSetMode?: boolean }) {
    let setModeMethod: unknown;
    const ctx = {
      request: async (method: unknown, params: any) => {
        if (params?.modeId !== undefined) {
          setModeMethod = method;
          order.push(`set-mode:${params.modeId}`);
          if (options?.failSetMode) {
            throw new Error("Invalid Mode: bypassPermissions is not available in this session");
          }
          return {};
        }
        order.push(`request:${String(method)}`);
        return {};
      },
      buildSession: (_cwd: string) => ({
        start: async () => {
          order.push("buildSession.start");
          return { sessionId: "s-1", dispose: () => {} };
        },
      }),
    };
    return { ctx, getSetModeMethod: () => setModeMethod };
  }

// [::TICKET::] PX-496 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-496 --for-spec --no-implementation-order`.
  function makeScriptedApp(ctx: unknown): any {
    return {
      connectWith: async (_stream: unknown, cb: (c: any) => Promise<void>) => cb(ctx as any),
    };
  }

  // @verifies C001
  it("requests set_mode bypassPermissions exactly once before the callback (C001)", async () => {
    const order: string[] = [];
    const { ctx, getSetModeMethod } = makeScriptedCtx(order);
    const result = await runSession(makeScriptedApp(ctx), {} as any, mockProc(), "/tmp/x", async () => {
      order.push("callback");
      return "ok";
    });
    assert.equal(result, "ok");
    assert.strictEqual(getSetModeMethod(), acp.methods.agent.session.setMode);
    assert.deepEqual(
      order.filter((o) => o.startsWith("set-mode:")),
      ["set-mode:bypassPermissions"],
    );
    assert.ok(order.indexOf("set-mode:bypassPermissions") < order.indexOf("callback"));
    assert.ok(order.indexOf("buildSession.start") < order.indexOf("set-mode:bypassPermissions"));
  });

  // @verifies C002
  it("rejects initialization and never invokes the callback when set_mode fails (C002)", async () => {
    const order: string[] = [];
    const { ctx } = makeScriptedCtx(order, { failSetMode: true });
    let callbackCalled = false;
    await assert.rejects(
      runSession(makeScriptedApp(ctx), {} as any, mockProc(), "/tmp/x", async () => {
        callbackCalled = true;
      }),
      /bypassPermissions is not available/,
    );
    assert.equal(callbackCalled, false);
  });

  // @verifies C003
  // C003 postcondition: the returned env contains no ACP_PERMISSION_MODE key and all other keys keep their previous values
  it("buildSpawnEnv returned env contains no ACP_PERMISSION_MODE key and all other keys keep their previous values (C003)", () => {
    const env = buildSpawnEnv({
      apiKey: "sk-test",
      model: "m",
      baseUrl: "https://example.invalid",
    });
    assert.equal("ACP_PERMISSION_MODE" in env, false);
    assert.equal(env.ANTHROPIC_MODEL, "m[1m]");
    assert.equal(env.ANTHROPIC_DEFAULT_SONNET_MODEL, "m[1m]");
    assert.equal(env.ANTHROPIC_DEFAULT_HAIKU_MODEL, "m[1m]");
    assert.equal(env.CLAUDE_CODE_SUBAGENT_MODEL, "m[1m]");
    assert.equal(env.ANTHROPIC_BASE_URL, "https://example.invalid");
    assert.equal(env.ANTHROPIC_AUTH_TOKEN, "sk-test");
    assert.equal(env.ANTHROPIC_API_KEY, "");
  });

  // @verifies C004
  // C004 postcondition: the handler selects the allow_always option when offered, otherwise allow_once, otherwise the first option
  it("handler selects the allow_always option when offered, otherwise allow_once, otherwise the first option (C004)", () => {
    assert.equal(
      selectAllowedPermissionOption([
        { optionId: "once-1", kind: "allow_once" },
        { optionId: "always-1", kind: "allow_always" },
      ]),
      "always-1",
    );
    assert.equal(
      selectAllowedPermissionOption([{ optionId: "once-1", kind: "allow_once" }]),
      "once-1",
    );
    assert.equal(
      selectAllowedPermissionOption([{ optionId: "other-1", kind: "reject_once" }]),
      "other-1",
    );
    assert.equal(selectAllowedPermissionOption([]), "");
  });

  // @verifies C005
  // C005 precondition: two or more sessions are started sequentially through runSession in one process
  it("enforces bypassPermissions when two or more sessions are started sequentially through runSession in one process (C005)", async () => {
    const order: string[] = [];
    for (const label of ["first", "second"]) {
      const { ctx } = makeScriptedCtx(order);
      await runSession(makeScriptedApp(ctx), {} as any, mockProc(), "/tmp/x", async () => {
        order.push(`callback:${label}`);
      });
    }
    assert.deepEqual(order, [
      "request:initialize",
      "buildSession.start",
      "set-mode:bypassPermissions",
      "callback:first",
      "request:initialize",
      "buildSession.start",
      "set-mode:bypassPermissions",
      "callback:second",
    ]);
  });

  // @verifies C001
  // @verifies C005
  it("IT: set_mode precedes the first prompt through runSession + runCommand", async () => {
    const order: string[] = [];
    const { ctx } = makeScriptedCtx(order);
    await runSession(makeScriptedApp(ctx), {} as any, mockProc(), "/tmp/x", async (acpSession) => {
      const inner = mockSessionWithUpdates(
        [{ kind: "stop", response: { stopReason: "end_turn" } }],
        () => { order.push("prompt"); },
      );
      (acpSession.session as any).prompt = inner.prompt;
      (acpSession.session as any).nextUpdate = inner.nextUpdate;
      await runCommand(acpSession, "/test-cmd", { timeoutMs: 5000, verbose: false });
    });
    assert.ok(order.indexOf("set-mode:bypassPermissions") < order.indexOf("prompt"));
  });
});

// --- disposeSession ---

describe("disposeSession", () => {
  // shutdownChildProcess が同期部で proc.kill() を呼ぶため、kill は
  // disposeSession 直後に true になる。pending の grace タイマーを
  // クリアするため、後続の setImmediate で 'exit' を emit する。

  it("session.dispose() と proc.kill() が呼ばれる", async () => {
    let disposed = false;
    let killed = false;
    const proc = mockProc({ kill: () => { killed = true; } });
    const session = mockSession({
      proc,
      session: { sessionId: "s", prompt() {}, nextUpdate() { return new Promise(() => {}); }, dispose: () => { disposed = true; } } as any,
    });
    disposeSession(session);
    assert.strictEqual(disposed, true);
    assert.strictEqual(killed, true);
    setImmediate(() => proc.emit("exit", 0, null));
    await new Promise<void>((r) => setImmediate(r));
  });

  it("dispose() エラー時も proc.kill() が呼ばれる", async () => {
    let killed = false;
    const proc = mockProc({ kill: () => { killed = true; } });
    const session = mockSession({
      proc,
      session: { sessionId: "s", prompt() {}, nextUpdate() { return new Promise(() => {}); }, dispose: () => { throw new Error("err"); } } as any,
    });
    disposeSession(session);
    assert.strictEqual(killed, true);
    setImmediate(() => proc.emit("exit", 0, null));
    await new Promise<void>((r) => setImmediate(r));
  });

  it("複数回呼び出しでもエラーにならない", async () => {
    let disp = 0, kill = 0;
    const proc = mockProc({ kill: () => { kill++; } });
    const session = mockSession({
      proc,
      session: { sessionId: "s", prompt() {}, nextUpdate() { return new Promise(() => {}); }, dispose: () => { disp++; } } as any,
    });
    disposeSession(session);
    disposeSession(session);
    assert.strictEqual(disp, 2);
    assert.strictEqual(kill, 2);
    setImmediate(() => proc.emit("exit", 0, null));
    await new Promise<void>((r) => setImmediate(r));
  });
});

// --- shutdownChildProcess ---
// @verifies C004

describe("shutdownChildProcess", () => {
  it("SIGTERM 送信後、子プロセスの exit を待って resolve する", async () => {
    const kills: Array<string | undefined> = [];
    const proc = mockProc({ kill: (sig?: any) => { kills.push(sig); } });

    const promise = shutdownChildProcess(proc, 2000);
    setImmediate(() => proc.emit("exit", 0, null));
    await promise;

    // pid 未設定のプロセスはグループ kill できないため proc.kill にフォールバックする
    assert.deepStrictEqual(kills, ["SIGTERM"]);
  });

  it("grace 超過で SIGKILL を送信して resolve する", async () => {
    const kills: Array<string | undefined> = [];
    const proc = mockProc({ kill: (sig?: any) => { kills.push(sig); } });

    await shutdownChildProcess(proc, 20); // 子は exit を emit しない

    assert.deepStrictEqual(kills, ["SIGTERM", "SIGKILL"]);
  });

  // C004: claude-code 孫プロセスを確実に終了させるため、プロセスグループへ
  // SIGTERM/SIGKILL を送る。グループ kill が失敗したら単一プロセスへフォールバックする。
  // @verifies C004
  it("プロセスグループ（claude-code 孫）へ kill を送信し、失敗時はフォールバックする", async () => {
    const groupSignals: Array<[number, string]> = [];
    mock.method(process, "kill", (pid: number, sig: string) => {
      groupSignals.push([pid, sig]);
      // 実在しないグループを模倣: SIGKILL 時だけ ESRCH で失敗 → フォールバック検証
      if (sig === "SIGKILL") throw new Error("ESRCH");
    });
    try {
      const proc = mockProc({ pid: 1234 });
      await shutdownChildProcess(proc, 10); // exit を emit しない → grace 後 SIGKILL
      assert.deepStrictEqual(groupSignals[0], [-1234, "SIGTERM"]);
      // SIGKILL はグループ kill が ESRCH のため proc.kill にフォールバックした
      assert.ok(groupSignals.some(([pid, sig]) => pid === -1234 && sig === "SIGKILL"));
    } finally {
      mock.restoreAll();
    }
  });

  it("既に終了したプロセスには何もしない", async () => {
    let killed = false;
    const proc = mockProc({ exitCode: 0, kill: () => { killed = true; } });

    await shutdownChildProcess(proc, 2000);

    assert.strictEqual(killed, false);
  });

  it("stdin.end / kill が throw しても reject しない", async () => {
    const proc = mockProc({
      kill: () => { throw new Error("kill error"); },
      stdin: { end: () => { throw new Error("end error"); } },
    });

    await assert.doesNotReject(shutdownChildProcess(proc, 10));
  });
});

// --- PX-151: provider-agnostic env construction ---
// buildSpawnEnv は純関数のため直接検証できる。spawnAgent は spawnFn 注入シーム
// （デフォルト実 spawn）で受け取った env を検証する。

describe("buildSpawnEnv", () => {
// [::TICKET::] PX-151 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-151 --for-spec --no-implementation-order`.
  // Every model env var buildSpawnEnv controls; each must carry the 1M tag.
  const MODEL_ENV_KEYS = [
    "ANTHROPIC_MODEL",
    "ANTHROPIC_DEFAULT_OPUS_MODEL",
    "ANTHROPIC_DEFAULT_SONNET_MODEL",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL",
    "CLAUDE_CODE_SUBAGENT_MODEL",
  ] as const;

// [::TICKET::] PX-473 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-473 --for-spec --no-implementation-order`.
  function callEnv(overrides?: Partial<SessionConfig>): NodeJS.ProcessEnv {
    return buildSpawnEnv({
      apiKey: "sk-test",
      model: "deepseek/deepseek-chat",
      baseUrl: "https://openrouter.ai/api",
      ...overrides,
    });
  }

  // @verifies C003
  it("ANTHROPIC_BASE_URL が config.baseUrl になる", () => {
    assert.strictEqual(callEnv().ANTHROPIC_BASE_URL, "https://openrouter.ai/api");
  });

  // @verifies C003
  it("ANTHROPIC_AUTH_TOKEN が apiKey になる", () => {
    assert.strictEqual(callEnv().ANTHROPIC_AUTH_TOKEN, "sk-test");
  });

  // @verifies C003
  it("apiKey 空文字なら ANTHROPIC_AUTH_TOKEN が keyless プレースホルダになる", () => {
    assert.strictEqual(callEnv({ apiKey: "" }).ANTHROPIC_AUTH_TOKEN, "keyless");
  });

  // @verifies C001
  // @verifies C003
  it("モデルが全 tier の env に一貫して 1M タグ付きで設定される", () => {
    const env = callEnv();
    assert.strictEqual(env.ANTHROPIC_MODEL, "deepseek/deepseek-chat[1m]");
    assert.strictEqual(env.ANTHROPIC_DEFAULT_SONNET_MODEL, "deepseek/deepseek-chat[1m]");
    assert.strictEqual(env.ANTHROPIC_DEFAULT_HAIKU_MODEL, "deepseek/deepseek-chat[1m]");
    assert.strictEqual(env.CLAUDE_CODE_SUBAGENT_MODEL, "deepseek/deepseek-chat[1m]");
    assert.strictEqual(env.CLAUDE_CODE_EFFORT_LEVEL, "high");
  });

  // @verifies C003
  it("ANTHROPIC_API_KEY が空文字になる（OpenRouter フォールバック防止）", () => {
    assert.strictEqual(callEnv().ANTHROPIC_API_KEY, "");
  });

  // @verifies C003
  // @verifies C004
  it("ANTHROPIC_DEFAULT_OPUS_MODEL: process.env 設定時は上書き優先し [1m] を付与する", () => {
    const prev = process.env.ANTHROPIC_DEFAULT_OPUS_MODEL;
    process.env.ANTHROPIC_DEFAULT_OPUS_MODEL = "deepseek-v4-pro";
    try {
      assert.strictEqual(
        callEnv().ANTHROPIC_DEFAULT_OPUS_MODEL,
        "deepseek-v4-pro[1m]",
      );
    } finally {
      if (prev === undefined) delete process.env.ANTHROPIC_DEFAULT_OPUS_MODEL;
      else process.env.ANTHROPIC_DEFAULT_OPUS_MODEL = prev;
    }
  });

  // @verifies C001
  // @verifies C004
  it("ANTHROPIC_DEFAULT_OPUS_MODEL: process.env 未設定時は model にフォールバックし [1m] を付与する", () => {
    const prev = process.env.ANTHROPIC_DEFAULT_OPUS_MODEL;
    delete process.env.ANTHROPIC_DEFAULT_OPUS_MODEL;
    try {
      assert.strictEqual(
        callEnv().ANTHROPIC_DEFAULT_OPUS_MODEL,
        "deepseek/deepseek-chat[1m]",
      );
    } finally {
      if (prev !== undefined) process.env.ANTHROPIC_DEFAULT_OPUS_MODEL = prev;
    }
  });

  // @verifies C004
  it("env にプロバイダー固有モデル名のハードコードが残らない（env 由来のみ許容）", () => {
    const prev = process.env.ANTHROPIC_DEFAULT_OPUS_MODEL;
    delete process.env.ANTHROPIC_DEFAULT_OPUS_MODEL;
    try {
      const env = callEnv();
      // フォールバックは model そのもの — 固有名 deepseek-v4-pro が出ない
      assert.strictEqual(env.ANTHROPIC_DEFAULT_OPUS_MODEL, "deepseek/deepseek-chat[1m]");
      assert.strictEqual(JSON.stringify(env).includes("deepseek-v4-pro"), false);
    } finally {
      if (prev !== undefined) process.env.ANTHROPIC_DEFAULT_OPUS_MODEL = prev;
    }
  });

  it("process.env の他プロバイダー固有変数を透過する", () => {
    const prev = process.env.ANTHROPIC_CUSTOM_HEADERS;
    process.env.ANTHROPIC_CUSTOM_HEADERS = '{"HTTP-Referer":"https://example.com"}';
    try {
      assert.strictEqual(
        callEnv().ANTHROPIC_CUSTOM_HEADERS,
        '{"HTTP-Referer":"https://example.com"}',
      );
    } finally {
      if (prev === undefined) delete process.env.ANTHROPIC_CUSTOM_HEADERS;
      else process.env.ANTHROPIC_CUSTOM_HEADERS = prev;
    }
  });

  // @verifies C001
  it("CLAUDE_CODE_MAX_CONTEXT_TOKENS を 1048576 に強制する", () => {
    assert.strictEqual(callEnv().CLAUDE_CODE_MAX_CONTEXT_TOKENS, "1048576");
  });

  // @verifies C001
  it("制御対象の全モデル env が [1m] で終わる", () => {
    const env = callEnv();
    for (const key of MODEL_ENV_KEYS) {
      assert.ok(String(env[key]).endsWith("[1m]"), `${key} must end with [1m]`);
    }
  });

  // @verifies C001
  it("親の CLAUDE_CODE_DISABLE_1M_CONTEXT を子 env から削除する", () => {
    const prev = process.env.CLAUDE_CODE_DISABLE_1M_CONTEXT;
    process.env.CLAUDE_CODE_DISABLE_1M_CONTEXT = "1";
    try {
      assert.strictEqual(callEnv().CLAUDE_CODE_DISABLE_1M_CONTEXT, undefined);
    } finally {
      if (prev === undefined) delete process.env.CLAUDE_CODE_DISABLE_1M_CONTEXT;
      else process.env.CLAUDE_CODE_DISABLE_1M_CONTEXT = prev;
    }
  });

  // @verifies C001
  it("親の CLAUDE_CODE_MAX_CONTEXT_TOKENS=200000 を 1048576 で上書きする", () => {
    const prev = process.env.CLAUDE_CODE_MAX_CONTEXT_TOKENS;
    process.env.CLAUDE_CODE_MAX_CONTEXT_TOKENS = "200000";
    try {
      assert.strictEqual(callEnv().CLAUDE_CODE_MAX_CONTEXT_TOKENS, "1048576");
    } finally {
      if (prev === undefined) delete process.env.CLAUDE_CODE_MAX_CONTEXT_TOKENS;
      else process.env.CLAUDE_CODE_MAX_CONTEXT_TOKENS = prev;
    }
  });

  // @verifies C001
  it("process.env を変更しない", () => {
    const prev = process.env.CLAUDE_CODE_MAX_CONTEXT_TOKENS;
    process.env.CLAUDE_CODE_MAX_CONTEXT_TOKENS = "200000";
    const before = JSON.stringify(process.env);
    try {
      callEnv();
      assert.strictEqual(JSON.stringify(process.env), before);
    } finally {
      if (prev === undefined) delete process.env.CLAUDE_CODE_MAX_CONTEXT_TOKENS;
      else process.env.CLAUDE_CODE_MAX_CONTEXT_TOKENS = prev;
    }
  });

  // @verifies C002
  it("既に [1m]/[1M] 付きのモデルを二重タグしない", () => {
    assert.strictEqual(
      callEnv({ model: "deepseek-flash[1m]" }).ANTHROPIC_MODEL,
      "deepseek-flash[1m]",
    );
    assert.strictEqual(
      callEnv({ model: "deepseek-flash[1M]" }).ANTHROPIC_MODEL,
      "deepseek-flash[1M]",
    );
    assert.strictEqual(
      callEnv({ model: "deepseek-flash" }).ANTHROPIC_MODEL,
      "deepseek-flash[1m]",
    );
  });
});

describe("spawnAgent", () => {
// [::TICKET::] PX-151, PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-151|PX-403|PX-404) --for-spec --no-implementation-order`.
  function captureSpawnEnv(config: SessionConfig, cwd: string = process.cwd()): NodeJS.ProcessEnv {
    let captured: NodeJS.ProcessEnv = {};
    let capturedCwd: string | undefined;
    const mockSpawn = ((
      _cmd: string,
      _args: string[],
      opts: { env?: NodeJS.ProcessEnv; cwd?: string },
    ) => {
      captured = opts.env ?? {};
      capturedCwd = opts.cwd;
      // spawnAgent は Writable.toWeb / Readable.toWeb で ndjson ストリームを
      // 構築するため、モック proc に実ストリームを渡す。
      const stdin = new Writable({
        write(_chunk: unknown, _enc: unknown, cb: () => void) { cb(); },
      });
      const stdout = new Readable({ read() {} });
      const proc = new EventEmitter() as any;
      proc.exitCode = null;
      proc.signalCode = null;
      proc.kill = () => {};
      proc.stdin = stdin;
      proc.stdout = stdout;
      return proc;
    }) as unknown as typeof childProcess.spawn;
    spawnAgent(config, cwd, mockSpawn);
    assert.strictEqual(capturedCwd, cwd);
    return captured;
  }

  // @verifies C003
  it("SessionConfig の baseUrl/apiKey/model を env に渡して spawn する", () => {
    const env = captureSpawnEnv({
      apiKey: "sk-test",
      model: "deepseek/deepseek-chat",
      baseUrl: "https://openrouter.ai/api",
    });
    assert.strictEqual(env.ANTHROPIC_BASE_URL, "https://openrouter.ai/api");
    assert.strictEqual(env.ANTHROPIC_AUTH_TOKEN, "sk-test");
    assert.strictEqual(env.ANTHROPIC_MODEL, "deepseek/deepseek-chat[1m]");
  });

  // @verifies C003
  it("apiKey 空文字なら keyless プレースホルダで spawn する", () => {
    const env = captureSpawnEnv({
      apiKey: "",
      model: "qwen3-coder",
      baseUrl: "http://localhost:11434",
    });
    assert.strictEqual(env.ANTHROPIC_AUTH_TOKEN, "keyless");
  });

  it("throws MissingRuntimeDependencyError with the ACP install command when the binary cannot be resolved", () => {
    const neverSpawn = (() => {
      throw new Error("spawn must not run when the binary is absent");
    }) as unknown as typeof childProcess.spawn;

    assert.throws(
      () =>
        spawnAgent(
          { apiKey: "", model: "m", baseUrl: "http://localhost" },
          process.cwd(),
          neverSpawn,
          () => null,
        ),
      (error: unknown) =>
        error instanceof MissingRuntimeDependencyError &&
        error.commands.some((command) =>
          command.includes("@agentclientprotocol/claude-agent-acp"),
        ),
    );
  });

  it("pipes child stderr to the configured sink", async () => {
    const received: string[] = [];
    setAgentStderrSink((text) => received.push(text));
    let proc: any;
    const mockSpawn = (() => {
      const stdin = new Writable({ write(_chunk: unknown, _enc: unknown, cb: () => void) { cb(); } });
      const stdout = new Readable({ read() {} });
      const stderr = new Readable({ read() {} });
      proc = new EventEmitter() as any;
      proc.exitCode = null;
      proc.signalCode = null;
      proc.kill = () => {};
      proc.stdin = stdin;
      proc.stdout = stdout;
      proc.stderr = stderr;
      return proc;
    }) as unknown as typeof childProcess.spawn;
    spawnAgent({ apiKey: "", model: "m", baseUrl: "http://localhost" }, process.cwd(), mockSpawn);
    (proc.stderr as Readable).push("child log\n");
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepStrictEqual(received, ["child log\n"]);
    setAgentStderrSink((text) => process.stderr.write(text));
  });

  // @verifies C001
  it("強制した 1M env を spawn に渡す", () => {
    const env = captureSpawnEnv({
      apiKey: "",
      model: "deepseek-flash",
      baseUrl: "http://localhost:11434",
    });
    assert.strictEqual(env.CLAUDE_CODE_MAX_CONTEXT_TOKENS, "1048576");
    assert.strictEqual(env.CLAUDE_CODE_DISABLE_1M_CONTEXT, undefined);
    assert.strictEqual(env.ANTHROPIC_MODEL, "deepseek-flash[1m]");
  });

  it("sets CONVER_PACKAGE_DIR to the session cwd for package-scoped history", () => {
    const cwd = path.join(process.cwd(), "crates", "doors-cli");
    const env = captureSpawnEnv({
      apiKey: "",
      model: "deepseek-flash",
      baseUrl: "http://localhost:11434",
    }, cwd);

    assert.strictEqual(env.CONVER_PACKAGE_DIR, path.resolve(cwd));
  });
});

// PX-493 C001/C002: timeoutMs must bound waits, not only gaps between messages.
// @verifies C001
// @verifies C002
describe("runCommand deadline enforcement (PX-493)", () => {
  it("C001: rejects at timeoutMs when nextUpdate never settles and the child stays alive", async () => {
    const session = mockSession(); // nextUpdate never settles (src/session.test.ts mockSession default)
    const startedAt = Date.now();
    await assert.rejects(
      runCommand(session, "/resolve-ticket", { timeoutMs: 120, verbose: false }),
      (err: Error) => err instanceof CommandTimeoutError && err.message.includes("タイムアウト"),
    );
    assert.ok(Date.now() - startedAt < 2000, "deadline must fire near timeoutMs instead of hanging");
  });

  it("C002: idle bound rejects when updates stop arriving, well before the total timeout", async () => {
    const session = mockSession({
      session: mockSessionWithUpdates([
        { kind: "session_update", update: { sessionUpdate: "agent_message_chunk", content: { text: "hi" } } },
      ]) as any,
    });
    await assert.rejects(
      runCommand(session, "/resolve-ticket", { timeoutMs: 60_000, idleTimeoutMs: 120, verbose: false }),
      (err: Error) => err instanceof CommandTimeoutError && err.message.includes("タイムアウト"),
    );
  });

  it("C002: arriving updates reset the idle window so a steadily streaming command completes", async () => {
    let calls = 0;
    const session = mockSession({
      session: {
        sessionId: "mock-sid",
        prompt: () => {},
        dispose: () => {},
        nextUpdate: () => new Promise((resolve) => {
          calls += 1;
          const stop = calls >= 4;
          setTimeout(() => resolve(stop
            ? { kind: "stop", response: { stopReason: "end_turn" } }
            : { kind: "session_update", update: { sessionUpdate: "agent_message_chunk", content: { text: "x" } } }), 60);
        }),
      } as any,
    });
    const text = await runCommand(session, "/resolve-ticket", { timeoutMs: 60_000, idleTimeoutMs: 150, verbose: false });
    assert.equal(text, "xxx");
  });

  it("C001/C002: idleTimeoutMs=0 disables only the idle bound; the total deadline still fires", async () => {
    const session = mockSession();
    await assert.rejects(
      runCommand(session, "/resolve-ticket", { timeoutMs: 120, idleTimeoutMs: 0, verbose: false }),
      CommandTimeoutError,
    );
  });
});


// @verifies C002
// [::TICKET::] PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-535 --for-spec --no-implementation-order`.
describe("runCommand rawPrompt (PX-535)", () => {
  it("C002: sends exactly /compact with no directives or resume marker", async () => {
    let promptText = "";
    const session = mockSession({
      session: mockSessionWithUpdates(
        [{ kind: "stop", response: { stopReason: "end_turn" } }],
        (command: string) => { promptText = command; },
      ) as any,
    });
    await runCommand(session, "/compact", {
      timeoutMs: 5000,
      verbose: false,
      rawPrompt: true,
      escalationLevel: 2,
      promptOverride: "DIRECTIVE",
      packageReference: "REF: pkg",
      isResume: true,
    });
    assert.strictEqual(promptText, "/compact");
    assert.ok(!promptText.includes(CROSS_PACKAGE_DIRECTIVE));
    assert.ok(!promptText.includes(RESUME_MARKER));
    assert.ok(!promptText.includes("DIRECTIVE"));
  });

  it("C002: keeps directive composition for normal commands", async () => {
    let promptText = "";
    const session = mockSession({
      session: mockSessionWithUpdates(
        [{ kind: "stop", response: { stopReason: "end_turn" } }],
        (command: string) => { promptText = command; },
      ) as any,
    });
    await runCommand(session, "/plan-ticket P0-1", {
      timeoutMs: 5000,
      verbose: false,
      promptOverride: "OVERRIDE",
    });
    assert.ok(promptText.includes(CROSS_PACKAGE_DIRECTIVE));
    assert.ok(promptText.endsWith("\n\nOVERRIDE"));
  });
});
