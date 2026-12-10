// @verifies C001, C004
// renderer.test.ts — deterministic plain rendering and turn buffering.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import chalk from "chalk";
import { DisplayRenderer } from "./renderer.js";
import type { DisplayEvent } from "./events.js";
import { toDisplayEvent } from "./events.js";

// [::TICKET::] PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-404 --for-spec --no-implementation-order`.
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
function capture(width = 80): { renderer: DisplayRenderer; lines: string[] } {
  const lines: string[] = [];
  const renderer = new DisplayRenderer({
    width,
    color: false,
    write: (chunk) => lines.push(...chunk.split("\n")),
  });
  return { renderer, lines };
}

// The line-splitting helper above hides whether two chunks were written
// without a newline between them, which is exactly what streaming must show.
// [::TICKET::] PX-408 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-408 --for-spec --no-implementation-order`.
function captureRaw(width = 80): { renderer: DisplayRenderer; output: () => string } {
  let text = "";
  const renderer = new DisplayRenderer({
    width,
    color: false,
    write: (chunk) => {
      text += chunk;
    },
  });
  return { renderer, output: () => text };
}

describe("DisplayRenderer", () => {
  it("streams decoration dot chunks immediately instead of waiting for a boundary event", () => {
    const { renderer, output } = captureRaw();
    renderer.handle({ kind: "message", text: "●" });
    assert.equal(output().includes("●"), true);
    renderer.handle({ kind: "message", text: "●" });
    assert.equal((output().match(/●/g) ?? []).length, 2);
  });

  it("keeps buffering ordinary message chunks until a boundary event", () => {
    const { renderer, output } = captureRaw();
    renderer.handle({ kind: "message", text: "ordinary text" });
    assert.equal(output().includes("ordinary"), false);
    renderer.handle({
      kind: "tool_call",
      toolCallId: "t2",
      title: "read file",
      status: "pending",
      kindName: "read",
      content: [],
    });
    assert.equal(output().includes("ordinary text"), true);
  });

  it("prints dots immediately and still buffers following prose", () => {
    const { renderer, output } = captureRaw();
    renderer.handle({ kind: "message", text: "●" });
    renderer.handle({ kind: "message", text: "real answer" });
    assert.equal(output().includes("●"), true);
    assert.equal(output().includes("real answer"), false);
    renderer.handle({
      kind: "tool_call",
      toolCallId: "t3",
      title: "read file",
      status: "pending",
      kindName: "read",
      content: [],
    });
    assert.equal(output().includes("real answer"), true);
  });

  it("buffers message chunks and flushes them before a tool call", () => {
    const { renderer, lines } = capture();
    renderer.handle({ kind: "message", text: "hello " });
    renderer.handle({ kind: "message", text: "world" });
    renderer.handle({
      kind: "tool_call",
      toolCallId: "t1",
      title: "read file",
      status: "pending",
      kindName: "read",
      content: [],
    });
    const output = lines.join("\n");
    assert.ok(output.includes("hello world"));
    assert.ok(output.includes("read file"));
  });

  it("renders thoughts, plans, notices, usage and subagents", () => {
    const { renderer, lines } = capture();
    renderer.handle({ kind: "thought", text: "thinking" });
    renderer.handle({
      kind: "plan",
      entries: [{ content: "step one", status: "pending", priority: "high" }],
    });
    renderer.handle({ kind: "notice", severity: "warning", title: "careful", description: "detail" });
    renderer.handle({ kind: "usage", used: 10, size: 100 });
    renderer.handle({ kind: "subagent", sessionId: "s1", title: "child" });
    renderer.handle({ kind: "session_message", messageId: "m1", content: [{ type: "text", text: "msg" }] });
    const output = lines.join("\n");
    assert.ok(output.includes("thinking"));
    assert.ok(output.includes("step one"));
    assert.ok(output.includes("careful"));
    assert.ok(output.includes("10/100"));
    assert.ok(output.includes("child"));
    assert.ok(output.includes("msg"));
  });

  it("renders usage as a compact [TOKENS] segment", () => {
    const { renderer, lines } = capture();
    renderer.handle({ kind: "usage", used: 198894, size: 1048576 });
    const output = lines.join("\n");
    assert.ok(output.includes("[TOKENS] 199k/1M"), output);
    assert.ok(!output.includes("tokens 198894"), output);
  });

  it("hides the tokens segment whenever used is 0", () => {
    const { renderer, lines } = capture();
    renderer.handle({ kind: "usage", used: 0, size: 1048576 });
    renderer.handle({ kind: "usage", used: 0, size: 0 });
    const output = lines.join("\n");
    assert.ok(!output.includes("[TOKENS]"), output);
    assert.ok(!output.includes("0/"), output);
  });

  it("shows ??? for an unknown size when used is nonzero", () => {
    const { renderer, lines } = capture();
    renderer.handle({ kind: "usage", used: 500, size: 0 });
    const output = lines.join("\n");
    assert.ok(output.includes("[TOKENS] 500/???"), output);
  });

  it("renders the tokens segment in bold cyan when color is enabled", () => {
    const previousLevel = chalk.level;
    chalk.level = 3;
    try {
      const lines: string[] = [];
      const renderer = new DisplayRenderer({
        width: 80,
        color: true,
        write: (chunk) => lines.push(...chunk.split("\n")),
      });
      renderer.handle({ kind: "usage", used: 198894, size: 1048576 });
      assert.ok(
        lines.join("\n").includes("\x1b[1m\x1b[36m[TOKENS] 199k/1M\x1b[39m\x1b[22m"),
        lines.join("\n"),
      );
    } finally {
      chalk.level = previousLevel;
    }
  });

  it("renders tool diffs and terminal content", () => {
    const { renderer, lines } = capture();
    renderer.handle({
      kind: "tool_call",
      toolCallId: "t2",
      title: "edit",
      status: "in_progress",
      content: [
        { type: "text", text: "hello" },
        { type: "diff", path: "/tmp/a.ts", oldText: "old", newText: "new" },
        { type: "terminal", terminalId: "term-1" },
      ],
    });
    const output = lines.join("\n");
    assert.ok(output.includes("/tmp/a.ts"));
    assert.ok(output.includes("+new"));
    assert.ok(output.includes("-old"));
    assert.ok(output.includes("term-1"));
  });

  it("reports an unknown event instead of dropping it", () => {
    const { renderer, lines } = capture();
    renderer.handle({ kind: "other", sessionUpdate: "mystery_update" });
    assert.ok(lines.join("\n").includes("mystery_update"));
  });

  it("catches a rendering exception and continues", () => {
    const { renderer, lines } = capture();
    const evil = {
      get kind(): string {
        throw new Error("boom");
      },
    } as unknown as DisplayEvent;
    assert.doesNotThrow(() => renderer.handle(evil));
    assert.ok(lines.join("\n").includes("renderer error"));
  });

  it("renders a mixed update stream in arrival order", () => {
    const { renderer, lines } = capture();
    const events = [
      toDisplayEvent({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "first" } }),
      toDisplayEvent({
        sessionUpdate: "tool_call",
        toolCallId: "t",
        title: "tool",
        status: "pending",
        kind: "read",
      }),
      toDisplayEvent({ sessionUpdate: "agent_thought_chunk", content: { type: "text", text: "after" } }),
    ];
    for (const event of events) renderer.handle(event);
    renderer.flush();
    const output = lines.join("\n");
    assert.ok(output.indexOf("first") < output.indexOf("tool"));
    assert.ok(output.indexOf("tool") < output.indexOf("after"));
  });

  it("wraps long messages to the configured width", () => {
    const { renderer, lines } = capture(20);
    renderer.handle({ kind: "message", text: "one two three four five six seven" });
    renderer.flush();
    assert.ok(lines.every((line) => line.length <= 20));
  });

  it("strips cursor control from tool output so it cannot enter the header", () => {
    const { renderer, lines } = capture();
    renderer.handle({
      kind: "tool_call",
      toolCallId: "t1",
      title: "run",
      status: "completed",
      content: [{ type: "text", text: "one\x1b[1Atwo\x1b[2Kthree\rfour" }],
    } as never);
    const output = lines.join("\n");
    assert.ok(!output.includes("\x1b[1A"));
    assert.ok(!output.includes("\x1b[2K"));
    assert.ok(!output.includes("\r"));
    assert.ok(output.includes("onetwothreefour"));
  });

  it("strips cursor control from child stderr", () => {
    const { renderer, lines } = capture();
    renderer.writeStderr("a\x1b[1Ab\x1b[2K\n");
    const output = lines.join("\n");
    assert.ok(!output.includes("\x1b[1A"));
    assert.ok(!output.includes("\x1b[2K"));
    assert.ok(output.includes("ab"));
  });

  it("streams thought chunks onto one line with a single prefix", () => {
    const { renderer, output } = captureRaw();
    renderer.handle({ kind: "thought", text: "Let" });
    renderer.handle({ kind: "thought", text: " me" });
    assert.equal(output(), "∴ Let me");
    assert.equal((output().match(/∴ /g) ?? []).length, 1);
  });

  it("closes an open thought line before a tool call", () => {
    const { renderer, output } = captureRaw();
    renderer.handle({ kind: "thought", text: "thinking" });
    renderer.handle({
      kind: "tool_call",
      toolCallId: "t1",
      title: "read",
      status: "pending",
      content: [],
    });
    assert.ok(output().startsWith("∴ thinking\n"));
    assert.ok(output().indexOf("∴ thinking") < output().indexOf("⏺ read"));
  });

  it("closes an open thought line on flush", () => {
    const { renderer, output } = captureRaw();
    renderer.handle({ kind: "thought", text: "thinking" });
    renderer.flush();
    assert.equal(output(), "∴ thinking\n");
  });

  it("delegates resize to the thought line", () => {
    const { renderer, output } = captureRaw(80);
    renderer.handle({ kind: "thought", text: "abcdefghij" });
    renderer.resize(8);
    renderer.handle({ kind: "thought", text: "klmnop" });
    renderer.flush();
    assert.ok(output().startsWith("∴ abcdefghij\n"));
  });

  it("keeps SGR colors in tool output", () => {
    const lines: string[] = [];
    const renderer = new DisplayRenderer({
      width: 80,
      color: true,
      write: (chunk) => lines.push(...chunk.split("\n")),
    });
    renderer.handle({
      kind: "tool_call",
      toolCallId: "t1",
      title: "run",
      status: "completed",
      content: [{ type: "text", text: "\x1b[31mred\x1b[0m" }],
    } as never);
    assert.ok(lines.join("\n").includes("\x1b[31mred\x1b[0m"));
  });
});
