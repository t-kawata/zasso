// meta-proxy.test.ts — the turn-coalescing proxy must turn Meta's split
// commentary/tool-call responses back into one continuous Anthropic turn.
//
// The upstream fake speaks the Meta Responses shape; the client side of each
// assertion speaks the Anthropic Messages shape Claude Code expects. A
// commentary-only upstream response must never reach the client as
// stop_reason "end_turn" while a tool call is still coming.
import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import {
  createMetaProxyServer,
  startMetaProxy,
// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
  type MetaProxyOptions,
// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
  type UpstreamFetch,
} from "./meta-proxy.js";

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
interface FakeUpstream {
  fetchImpl: UpstreamFetch;
  calls: Array<Record<string, unknown>>;
  headersList: Array<Record<string, string>>;
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function fakeUpstream(responses: unknown[]): FakeUpstream {
  const calls: Array<Record<string, unknown>> = [];
  const headersList: Array<Record<string, string>> = [];
  let index = 0;
  const fetchImpl: UpstreamFetch = async (_url, init) => {
    calls.push(JSON.parse(init.body) as Record<string, unknown>);
    headersList.push(init.headers);
    const payload = responses[Math.min(index, responses.length - 1)];
    index += 1;
    return {
      status: 200,
      ok: true,
      text: async () => JSON.stringify(payload),
    };
  };
  return { fetchImpl, calls, headersList };
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function responsesPayload(
  output: unknown[],
  usage: Record<string, unknown> = { input_tokens: 100, output_tokens: 20 },
): unknown {
  return { id: "resp_test", object: "response", status: "completed", model: "muse-ember-1.1", output, usage };
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function commentaryItem(text: string): unknown {
  return {
    type: "message",
    role: "assistant",
    phase: "commentary",
    status: "completed",
    content: [{ type: "output_text", text }],
  };
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function finalItem(text: string): unknown {
  return {
    type: "message",
    role: "assistant",
    status: "completed",
    content: [{ type: "output_text", text }],
  };
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function functionCallItem(name: string, args: Record<string, unknown>): unknown {
  return {
    type: "function_call",
    call_id: "call_1",
    name,
    arguments: JSON.stringify(args),
    status: "completed",
  };
}

const TOOL = {
  name: "get_weather",
  description: "Get weather for a city",
  input_schema: {
    type: "object",
    properties: { city: { type: "string" } },
    required: ["city"],
    additionalProperties: false,
  },
};

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function anthropicRequest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    model: "muse-ember-1.1[1m]",
    max_tokens: 512,
    system: "You are a test agent.",
    messages: [
      { role: "user", content: "What is the weather in Tokyo? Use the tool." },
    ],
    tools: [TOOL],
    stream: false,
    ...overrides,
  };
}

async function withProxy<T>(
  options: MetaProxyOptions,
  run: (baseUrl: string) => Promise<T>,
): Promise<T> {
  const server = createMetaProxyServer(options);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await run(`http://127.0.0.1:${port}`);
  } finally {
    server.close();
    // Destroy keep-alive sockets so close() cannot stall the test process.
    server.closeAllConnections?.();
  }
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
async function postMessage(baseUrl: string, body: Record<string, unknown>): Promise<Response> {
  return fetch(`${baseUrl}/v1/messages`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer test-key",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });
}

describe("meta proxy request conversion", () => {
  it("@verifies C003 strips the [1m] context tag and converts tools, system, and max_tokens", async () => {
    const upstream = fakeUpstream([
      responsesPayload([finalItem("done")]),
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 200);
    });
    assert.equal(upstream.calls.length, 1);
    const sent = upstream.calls[0]!;
    assert.equal(sent.model, "muse-ember-1.1");
    assert.equal(sent.instructions, "You are a test agent.");
    assert.equal(sent.max_output_tokens, 512);
    assert.equal(sent.stream, false);
    const tools = sent.tools as Array<Record<string, unknown>>;
    assert.equal(tools[0]!.type, "function");
    assert.equal(tools[0]!.name, "get_weather");
    assert.deepEqual(tools[0]!.parameters, TOOL.input_schema);
  });

  it("@verifies C003 honors system-role messages as instructions and prefers bearer over x-api-key", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/v1/messages`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer real-token",
          "x-api-key": "stale-placeholder",
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify(anthropicRequest({
          system: "TOP-SYSTEM",
          messages: [
            { role: "system", content: "SYS-ROLE-TEXT" },
            { role: "user", content: "hello" },
          ],
        })),
      });
      assert.equal(res.status, 200);
      await res.json();
    });
    assert.equal(upstream.headersList[0]!.authorization, "Bearer real-token");
    const instructions = String(upstream.calls[0]!.instructions ?? "");
    assert.ok(instructions.includes("TOP-SYSTEM"), instructions);
    assert.ok(instructions.includes("SYS-ROLE-TEXT"), instructions);
  });

  it("@verifies C003 replays assistant tool_use and user tool_result as function_call items", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("sunny")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest({
        messages: [
          { role: "user", content: "weather?" },
          {
            role: "assistant",
            content: [
              { type: "thinking", thinking: "internal", signature: "sig" },
              { type: "text", text: "checking" },
              { type: "tool_use", id: "toolu_1", name: "get_weather", input: { city: "Tokyo" } },
            ],
          },
          {
            role: "user",
            content: [
              { type: "tool_result", tool_use_id: "toolu_1", content: [{ type: "text", text: "sunny, 24C" }] },
            ],
          },
        ],
      }));
      assert.equal(res.status, 200);
    });
    const input = upstream.calls[0]!.input as Array<Record<string, unknown>>;
    const serialized = JSON.stringify(input);
    assert.ok(serialized.includes('"type":"function_call"'), serialized);
    assert.ok(serialized.includes('"call_id":"toolu_1"'), serialized);
    assert.ok(serialized.includes('"type":"function_call_output"'), serialized);
    assert.ok(serialized.includes("sunny, 24C"), serialized);
    // function_call_output must be a top-level input item: nested inside a
    // user content array the upstream rejects it (measured live: HTTP 400
    // 'input[3].content did not match any supported type' in the gaia E2E).
    assert.ok(input.some((item) => item.type === "function_call_output"), serialized);
    for (const item of input) {
      if (item.role === "user") {
        const parts = item.content as Array<Record<string, unknown>>;
        assert.ok(parts.every((part) => part.type !== "function_call_output"), serialized);
      }
    }
    // Reasoning is not replayed: the stateless conversion re-derives it.
    assert.ok(!serialized.includes('"type":"reasoning"'), serialized);
    assert.ok(!serialized.includes("internal"), serialized);
  });
});

describe("meta proxy turn coalescing", () => {
  it("@verifies C002 merges a commentary-only response with the following tool call", async () => {
    const commentary = commentaryItem("I'll check the weather now.");
    const upstream = fakeUpstream([
      responsesPayload([commentary]),
      responsesPayload([
// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
        functionCallItem("get_weather", { city: "Tokyo" }),
      ], { input_tokens: 110, output_tokens: 30 }),
    ]);
    let body: Record<string, unknown> = {};
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 200);
      body = await res.json() as Record<string, unknown>;
    });
    assert.equal(upstream.calls.length, 2, "commentary-only response must be continued upstream, not returned");
    const secondInput = upstream.calls[1]!.input as unknown[];
    assert.deepEqual(secondInput[secondInput.length - 1], commentary);
    assert.equal(body.stop_reason, "tool_use");
    const content = body.content as Array<Record<string, unknown>>;
    assert.equal(content[0]!.type, "text");
    assert.match(String(content[0]!.text), /check the weather/);
    assert.equal(content[1]!.type, "tool_use");
    assert.equal(content[1]!.name, "get_weather");
    assert.deepEqual(content[1]!.input, { city: "Tokyo" });
    const usage = body.usage as Record<string, unknown>;
    assert.equal(usage.input_tokens, 110);
  });

  it("@verifies C002 returns end_turn for a genuine final answer with a single upstream call", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("The weather is sunny.")])]);
    let body: Record<string, unknown> = {};
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 200);
      body = await res.json() as Record<string, unknown>;
    });
    assert.equal(upstream.calls.length, 1);
    assert.equal(body.stop_reason, "end_turn");
    assert.equal((body.content as Array<Record<string, unknown>>)[0]!.type, "text");
  });

  it("@verifies C002 bounds coalescing so a permanently-commentary upstream cannot loop forever", async () => {
    const upstream = fakeUpstream([
      responsesPayload([commentaryItem("still narrating")]),
      responsesPayload([commentaryItem("still narrating again")]),
      responsesPayload([commentaryItem("and again")]),
    ]);
    let body: Record<string, unknown> = {};
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 200);
      body = await res.json() as Record<string, unknown>;
    });
    // One initial call plus one bounded continuation, never more.
    assert.equal(upstream.calls.length, 2);
    assert.equal(body.stop_reason, "end_turn");
  });

  it("@verifies C002 passes through a same-response commentary plus tool call without extra calls", async () => {
    const upstream = fakeUpstream([
      responsesPayload([
        commentaryItem("Checking now."),
// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
        functionCallItem("get_weather", { city: "Tokyo" }),
      ]),
    ]);
    let body: Record<string, unknown> = {};
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 200);
      body = await res.json() as Record<string, unknown>;
    });
    assert.equal(upstream.calls.length, 1);
    assert.equal(body.stop_reason, "tool_use");
    assert.equal((body.content as unknown[]).length, 2);
  });
});

describe("meta proxy response shapes", () => {
  it("@verifies C003 synthesizes Anthropic SSE for streaming requests", async () => {
    const upstream = fakeUpstream([
      responsesPayload([
        commentaryItem("Checking now."),
// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
        functionCallItem("get_weather", { city: "Tokyo" }),
      ]),
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest({ stream: true }));
      assert.equal(res.status, 200);
      assert.match(res.headers.get("content-type") ?? "", /text\/event-stream/);
      const text = await res.text();
      for (const event of ["message_start", "content_block_start", "content_block_delta", "content_block_stop", "message_delta", "message_stop"]) {
        assert.ok(text.includes(`"type":"${event}"`), `missing ${event} in: ${text.slice(0, 400)}`);
      }
      assert.ok(text.includes('"type":"tool_use"'), text.slice(0, 600));
      assert.ok(text.includes('"stop_reason":"tool_use"'), text.slice(0, 600));
      assert.ok(text.indexOf("message_start") < text.indexOf("message_stop"));
    });
  });

  it("@verifies C003 maps an upstream error to the Anthropic error shape", async () => {
    const failing: UpstreamFetch = async () => ({
      status: 404,
      ok: false,
      text: async () => JSON.stringify({ error: { code: "model_not_found", message: "no such model", type: "invalid_request_error" } }),
    });
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: failing }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 404);
      const body = await res.json() as { type: string; error: { type: string; message: string } };
      assert.equal(body.type, "error");
      assert.match(body.error.message, /no such model/);
    });
  });

  it("@verifies C001 answers health and count_tokens probes", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const health = await fetch(`${baseUrl}/health`);
      assert.equal(health.status, 200);
      const count = await fetch(`${baseUrl}/v1/messages/count_tokens`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer test-key" },
        body: JSON.stringify({ model: "muse-ember-1.1", messages: [{ role: "user", content: "hello world" }] }),
      });
      assert.equal(count.status, 200);
      const counted = await count.json() as { input_tokens: number };
      assert.ok(counted.input_tokens > 0);
    });
  });
});

describe("startMetaProxy lifecycle", () => {
  it("@verifies C005 fails with copy-paste remedy commands when the proxy bundle is missing", async () => {
    await assert.rejects(
      startMetaProxy({ upstream: "https://api.meta.ai", proxyPath: "/nonexistent/meta-proxy.js" }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /node --version/);
        assert.match(error.message, /build-conver\.mjs|meta-proxy/);
        return true;
      },
    );
  });

  it("@verifies C004 starts on an ephemeral port and stops without leaving the child behind", async () => {
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    // The compiled sibling (dist/meta-proxy.js) is the standalone entry.
    const here = path.dirname(new URL(import.meta.url).pathname);
    const proxyPath = path.join(here, "meta-proxy.js");
    assert.ok(fs.existsSync(proxyPath), `proxy bundle must exist beside the test: ${proxyPath}`);
    const started = await startMetaProxy({ upstream: "http://127.0.0.1:9", proxyPath });
    try {
      assert.ok(started.port > 0);
      const health = await fetch(`http://127.0.0.1:${started.port}/health`);
      assert.equal(health.status, 200);
    } finally {
      const exited = once(started.child, "exit");
      started.stop();
      await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))]);
    }
    assert.notEqual(started.child.exitCode, null, "proxy child must be dead after stop()");
    void os;
  });
});

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function reasoningItem(id = "rs_1", text = "plan the work"): unknown {
  return {
    type: "reasoning",
    id,
    status: "completed",
    summary: [{ type: "summary_text", text }],
  };
}

async function captureStderr<T>(run: () => Promise<T>): Promise<{ result: T; lines: string[] }> {
  const original = process.stderr.write.bind(process.stderr);
  const lines: string[] = [];
  process.stderr.write = ((chunk: unknown) => {
    lines.push(String(chunk));
    return true;
  }) as typeof process.stderr.write;
  try {
    return { result: await run(), lines };
  } finally {
    process.stderr.write = original;
  }
}

describe("meta proxy lossless passthrough (R6)", () => {
  it("@verifies C003 preserves upstream block order including reasoning, commentary, call, final text", async () => {
    const upstream = fakeUpstream([
      responsesPayload([
        reasoningItem("rs_1", "plan the work"),
        commentaryItem("Checking now."),
// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
        functionCallItem("get_weather", { city: "Tokyo" }),
        finalItem("after call text"),
      ]),
    ]);
    let body: Record<string, unknown> = {};
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 200);
      body = await res.json() as Record<string, unknown>;
    });
    const content = body.content as Array<Record<string, unknown>>;
    assert.deepEqual(content.map((b) => b.type), ["thinking", "text", "tool_use", "text"]);
    assert.equal(content[0]!.signature, "rs_1");
    assert.match(String(content[0]!.thinking), /plan the work/);
    assert.equal(content[1]!.text, "Checking now.");
    assert.equal(content[3]!.text, "after call text");
    assert.equal(body.stop_reason, "tool_use");
  });

  it("@verifies C003 omits usage fields upstream did not provide and copies provided ones", async () => {
    const noCache = fakeUpstream([
      responsesPayload([finalItem("ok")], { input_tokens: 10, output_tokens: 5 }),
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: noCache.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      const body = await res.json() as Record<string, unknown>;
      assert.deepEqual(body.usage, { input_tokens: 10, output_tokens: 5 });
    });
    const withCache = fakeUpstream([
      responsesPayload([finalItem("ok")], {
        input_tokens: 10,
        output_tokens: 5,
        input_tokens_details: { cached_tokens: 7 },
      }),
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: withCache.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      const body = await res.json() as Record<string, unknown>;
      assert.deepEqual(body.usage, { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 7 });
    });
  });

  it("@verifies C003 restores reasoning from the LRU when the client replays the thinking block", async () => {
    const reasoning = reasoningItem("rs_9", "plan the work");
    const upstream = fakeUpstream([
      responsesPayload([reasoning, commentaryItem("Checking now.")]),
      responsesPayload([functionCallItem("get_weather", { city: "Tokyo" })]),
      responsesPayload([finalItem("done")]),
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const first = await postMessage(baseUrl, anthropicRequest());
      assert.equal(first.status, 200);
      const firstBody = await first.json() as Record<string, unknown>;
      const content = firstBody.content as Array<Record<string, unknown>>;
      assert.equal(content[0]!.type, "thinking");
      assert.equal(content[0]!.signature, "rs_9");
      const second = await postMessage(baseUrl, anthropicRequest({
        messages: [
          { role: "user", content: "weather?" },
          {
            role: "assistant",
            content: [
              { type: "thinking", thinking: "plan the work", signature: "rs_9" },
              { type: "text", text: "Checking now." },
              { type: "tool_use", id: "call_1", name: "get_weather", input: { city: "Tokyo" } },
            ],
          },
          {
            role: "user",
            content: [
              { type: "tool_result", tool_use_id: "call_1", content: [{ type: "text", text: "sunny" }] },
            ],
          },
        ],
      }));
      assert.equal(second.status, 200);
    });
    assert.equal(upstream.calls.length, 3);
    const replayInput = upstream.calls[2]!.input as Array<Record<string, unknown>>;
    const restored = replayInput.filter((item) => item.type === "reasoning");
    assert.deepEqual(restored, [reasoning]);
  });

  it("@verifies C003 warns once when replayed reasoning has been evicted from the LRU", async () => {
    const upstream = fakeUpstream([
      responsesPayload([reasoningItem("rs_1"), finalItem("one")]),
      responsesPayload([reasoningItem("rs_2"), finalItem("two")]),
      responsesPayload([reasoningItem("rs_3"), finalItem("three")]),
      responsesPayload([finalItem("four")]),
      responsesPayload([finalItem("five")]),
    ]);
    const replayEvicted = (baseUrl: string): Promise<Response> => postMessage(baseUrl, anthropicRequest({
      messages: [
        { role: "user", content: "again?" },
        {
          role: "assistant",
          content: [{ type: "thinking", thinking: "plan the work", signature: "rs_1" }],
        },
      ],
    }));
    await withProxy(
      { upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl, reasoningLruCapacity: 2 },
      async (baseUrl) => {
        for (let i = 0; i < 3; i += 1) {
          const res = await postMessage(baseUrl, anthropicRequest());
          assert.equal(res.status, 200);
          await res.json();
        }
        const captured = await captureStderr(async () => {
          const fourth = await replayEvicted(baseUrl);
          assert.equal(fourth.status, 200);
          await fourth.json();
          const fifth = await replayEvicted(baseUrl);
          assert.equal(fifth.status, 200);
          await fifth.json();
        });
        const reasoningWarns = captured.lines.filter((line) => /reasoning/i.test(line));
        assert.equal(reasoningWarns.length, 1, `expected exactly one warn-once line, got: ${captured.lines.join(" | ")}`);
      },
    );
    const lastInput = upstream.calls[upstream.calls.length - 1]!.input as Array<Record<string, unknown>>;
    assert.equal(lastInput.some((item) => item.type === "reasoning"), false);
  });

  it("@verifies C003 forwards request metadata and warns on tool_result non-text parts and nameless tools", async () => {
    const upstream = fakeUpstream([
      responsesPayload([finalItem("ok")]),
      responsesPayload([finalItem("ok again")]),
    ]);
    const requestBody = anthropicRequest({
      metadata: { user_id: "user-1", trace: "t-2" },
      tools: [{ description: "nameless tool must warn, not vanish silently" }, TOOL],
      messages: [
        { role: "user", content: "weather?" },
        {
          role: "assistant",
          content: [{ type: "tool_use", id: "toolu_9", name: "get_weather", input: { city: "Tokyo" } }],
        },
        {
          role: "user",
          content: [
            {
              type: "tool_result",
              tool_use_id: "toolu_9",
              content: [
                { type: "text", text: "sunny" },
                { type: "image", source: { type: "base64", media_type: "image/png", data: "AAAA" } },
              ],
            },
          ],
        },
      ],
    });
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const captured = await captureStderr(async () => {
        for (let attempt = 0; attempt < 2; attempt += 1) {
          const res = await postMessage(baseUrl, requestBody);
          assert.equal(res.status, 200);
          await res.json();
        }
      });
      const toolResultWarns = captured.lines.filter((line) => line.includes("tool_result"));
      assert.equal(toolResultWarns.length, 1, `expected one warn-once for tool_result image part, got: ${captured.lines.join(" | ")}`);
      const namelessWarns = captured.lines.filter((line) => line.includes("without a name"));
      assert.equal(namelessWarns.length, 1, `expected one warn-once for nameless tool, got: ${captured.lines.join(" | ")}`);
    });
    assert.deepEqual(upstream.calls[0]!.metadata, { user_id: "user-1", trace: "t-2" });
    const tools = upstream.calls[0]!.tools as Array<Record<string, unknown>>;
    assert.equal(tools.length, 1);
    assert.equal(tools[0]!.name, "get_weather");
  });

  it("@verifies C003 warns once on unknown upstream item types instead of dropping silently", async () => {
    const unknownItem = { type: "web_search_call", id: "ws_1", status: "completed" };
    const upstream = fakeUpstream([
      responsesPayload([unknownItem, finalItem("ok")]),
      responsesPayload([unknownItem, finalItem("ok again")]),
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const captured = await captureStderr(async () => {
        const first = await postMessage(baseUrl, anthropicRequest());
        assert.equal(first.status, 200);
        await first.json();
        const second = await postMessage(baseUrl, anthropicRequest());
        assert.equal(second.status, 200);
        const body = await second.json() as Record<string, unknown>;
        assert.equal(body.stop_reason, "end_turn");
      });
      const warns = captured.lines.filter((line) => line.includes("web_search_call"));
      assert.equal(warns.length, 1, `expected exactly one warn-once line, got: ${captured.lines.join(" | ")}`);
    });
  });
});
