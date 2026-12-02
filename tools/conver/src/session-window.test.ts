// [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
// @verifies C001
// @verifies C004
// session-window.test.ts — runCommand must consult the watcher window before prompting.
//
// step-timer.js is mocked before session.js is imported so the test can hold the
// gate open and prove the prompt has not been sent yet.
import { beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";

const waitCalls: unknown[] = [];
let waitBehavior: (config: unknown) => Promise<void> = async () => {};

mock.module("./step-timer.js", {
  exports: {
    waitForWindow: async (config: unknown): Promise<void> => {
      waitCalls.push(config);
      await waitBehavior(config);
    },
    isWithinTimeWindow: (): boolean => true,
    WINDOW_WAIT_SLEEP_MS: 1,
    checkStepDeadline: (): boolean => true,
  },
});

const { runCommand } = await import("./session.js");
import type { AcpSession, RunCommandOptions } from "./session.js";
import type { WatcherConfig } from "./watcher.js";

const WINDOW_CONFIG = {
  timezone: "UTC",
  intervalMinutes: 5,
  filters: [{ startTime: "00:00", endTime: "23:59" }],
} as unknown as WatcherConfig;

// [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
function mockProc(): AcpSession["proc"] {
  const proc = new EventEmitter() as unknown as AcpSession["proc"];
  Object.assign(proc, {
    exitCode: null,
    signalCode: null,
    kill: () => {},
    stdin: { end: () => {} },
    stdout: { on: () => {} },
  });
  return proc;
}

// [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
function mockSessionWithPrompt(prompt: () => void): AcpSession {
  return {
    proc: mockProc(),
    stream: {} as AcpSession["stream"],
    sessionId: "mock-sid",
    ctx: {} as AcpSession["ctx"],
    session: {
      sessionId: "mock-sid",
      prompt,
      nextUpdate: async () => ({ kind: "stop" }),
      dispose: () => {},
    } as unknown as AcpSession["session"],
    connection: { close: () => {} },
  };
}

// [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
function commandOptions(watcherConfig?: unknown): RunCommandOptions {
  return {
    timeoutMs: 1000,
    verbose: false,
    ...(watcherConfig === undefined ? {} : { watcherConfig }),
  } as RunCommandOptions;
}

beforeEach(() => {
  waitCalls.length = 0;
  waitBehavior = async () => {};
});

describe("runCommand — watcher window gate", () => {
  it("C001 waits for the window before prompting", async () => {
    const order: string[] = [];
    waitBehavior = async () => {
      order.push("wait");
    };
    await runCommand(
      mockSessionWithPrompt(() => order.push("prompt")),
      "/graphify",
      commandOptions(WINDOW_CONFIG),
    );

    assert.deepEqual(order, ["wait", "prompt"]);
    assert.equal(waitCalls.length, 1);
    assert.equal(waitCalls[0], WINDOW_CONFIG);
  });

  it("C001 sends no prompt until the gate resolves", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    waitBehavior = () => gate;
    let prompts = 0;

    const pending = runCommand(
      mockSessionWithPrompt(() => {
        prompts += 1;
      }),
      "/boundify",
      commandOptions(WINDOW_CONFIG),
    );
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(prompts, 0, "the prompt must wait for the window");

    release();
    await pending;
    assert.equal(prompts, 1);
  });

  it("C001 rejects without prompting when the gate rejects", async () => {
    waitBehavior = async () => {
      throw new Error("window closed");
    };
    let prompts = 0;

    await assert.rejects(
      runCommand(
        mockSessionWithPrompt(() => {
          prompts += 1;
        }),
        "/split",
        commandOptions(WINDOW_CONFIG),
      ),
      /window closed/,
    );
    assert.equal(prompts, 0);
  });

  it("C004 treats an undefined watcherConfig as a no-op", async () => {
    let prompts = 0;
    await runCommand(
      mockSessionWithPrompt(() => {
        prompts += 1;
      }),
      "/make-ticket P0-1",
      commandOptions(),
    );

    assert.equal(waitCalls.length, 1);
    assert.equal(waitCalls[0], undefined);
    assert.equal(prompts, 1);
  });
});
