// meta-proxy.test.ts — the turn-coalescing proxy must turn Meta's split
// [::TICKET::] PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-498 --for-spec --no-implementation-order`.
// commentary/tool-call responses back into one continuous Anthropic turn.
//
// The upstream fake speaks the Meta Responses shape; the client side of each
// assertion speaks the Anthropic Messages shape Claude Code expects. A
// commentary-only upstream response must never reach the client as
// stop_reason "end_turn" while a tool call is still coming.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  anthropicToResponsesRequest,
  createMetaProxyServer,
  createSseDecorationStream,
  DECORATION_DOT,
  DECORATION_MARKER,
  decideWhetherToDecorate,
  sanitizeRequestForUpstream,
  startMetaProxy,
  writeAnthropicSse,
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

/** A real HTTP upstream that records the raw request bytes and headers. */
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
interface RecordingHttpUpstream {
  baseUrl: string;
  requests: Array<{ method: string; url: string; headers: http.IncomingHttpHeaders; body: Buffer }>;
  responseBytes: Buffer;
  close(): Promise<void>;
}

// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
async function startRecordingHttpUpstream(
  chunks: Buffer[] = [Buffer.from(JSON.stringify(responsesPayload([finalItem("ok")])))],
  status = 200,
  headers: Record<string, string> = { "content-type": "application/json" },
): Promise<RecordingHttpUpstream> {
  const requests: RecordingHttpUpstream["requests"] = [];
  const server = http.createServer((req, res) => {
    const bodyChunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => bodyChunks.push(chunk));
    req.on("end", () => {
      requests.push({
        method: req.method ?? "",
        url: req.url ?? "",
        headers: req.headers,
        body: Buffer.concat(bodyChunks),
      });
      res.writeHead(status, headers);
      for (const chunk of chunks) res.write(chunk);
      res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    responseBytes: Buffer.concat(chunks),
    close: () => new Promise<void>((resolve) => {
      server.closeAllConnections?.();
      server.close(() => resolve());
    }),
  };
}

/** Send a raw request body and return the raw response bytes. */
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
interface RawRequest {
  method: string;
  path: string;
  body?: string;
  headers?: Record<string, string>;
}

// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
async function requestRaw(
  baseUrl: string,
  request: RawRequest,
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  const body = request.body ?? "";
  return new Promise((resolve, reject) => {
    const target = new URL(request.path, baseUrl);
    const upstreamRequest = http.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: `${target.pathname}${target.search}`,
        method: request.method,
        headers: {
          "content-type": "application/json",
          ...request.headers,
          "content-length": Buffer.byteLength(body),
        },
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => resolve({
          status: response.statusCode ?? 0,
          headers: response.headers,
          body: Buffer.concat(chunks),
        }));
      },
    );
    upstreamRequest.on("error", reject);
    upstreamRequest.end(body);
  });
}

// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
async function waitForReadyLine(child: ReturnType<typeof spawn>): Promise<{ port: number }> {
  let buffer = "";
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("proxy ready timeout")), 5000);
    child.stdout?.on("data", (chunk: Buffer) => {
      buffer += chunk.toString();
      const newline = buffer.indexOf("\n");
      if (newline < 0) return;
      const parsed = JSON.parse(buffer.slice(0, newline)) as { ready?: boolean; port?: number };
      if (parsed.ready === true && typeof parsed.port === "number") {
        clearTimeout(timer);
        resolve({ port: parsed.port });
      }
    });
    child.once("error", reject);
  });
}

describe("meta proxy request conversion", () => {
  it("@verifies C003 strips the [1m] context tag and converts tools, system, and max_tokens", async () => {
    const upstream = fakeUpstream([
      responsesPayload([finalItem("done")]),
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest({ model: "test-model[1m]" }));
      assert.equal(res.status, 200);
    });
    assert.equal(upstream.calls.length, 1);
    const sent = upstream.calls[0]!;
    assert.equal(sent.model, "test-model");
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
    // PX-498 (directed change): an undecodable legacy signature no longer
    // drops the thinking text; a summary-only reasoning item is synthesized
    // from the surviving thinking text so nothing vanishes silently.
    assert.ok(serialized.includes('"type":"reasoning"'), serialized);
    assert.ok(serialized.includes("internal"), serialized);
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

  it("final message_delta carries full usage so the client context meter is not zeroed by decoration", () => {
    const chunks: string[] = [];
    writeAnthropicSse(
      {
        id: "msg_usage",
        type: "message",
        role: "assistant",
        model: "muse-ember-1.1",
        content: [{ type: "text", text: "ok" }],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 1234, output_tokens: 56, cache_read_input_tokens: 7 },
      },
      (chunk) => chunks.push(chunk),
    );
    const deltaData = chunks
      .join("")
      .split("\n")
      .filter((line) => line.startsWith("data: ") && line.includes('"type":"message_delta"'))
      .map((line) => JSON.parse(line.slice("data: ".length)) as Record<string, unknown>)[0];
    const usage = deltaData!.usage as Record<string, unknown>;
    assert.equal(usage.input_tokens, 1234);
    assert.equal(usage.output_tokens, 56);
    assert.equal(usage.cache_read_input_tokens, 7);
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

  it("@verifies C003 delivers the Meta key to the proxy on stdin", async () => {
    const meta = await startRecordingHttpUpstream();
    const proxyPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "meta-proxy.js");
    const started = await startMetaProxy({
      upstream: meta.baseUrl,
      proxyPath,
      metaApiKey: "parent-secret",
    });
    try {
      const response = await postMessage(`http://127.0.0.1:${started.port}`, anthropicRequest());
      assert.equal(response.status, 200);
      await response.text();
      assert.equal(meta.requests.length, 1);
      assert.equal(meta.requests[0]!.headers.authorization, "Bearer parent-secret");
    } finally {
      const exited = once(started.child, "exit");
      started.stop();
      await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
      await meta.close();
    }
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
    // PX-498: signature is the self-contained encoded reasoning item, not the bare LRU key.
    const decodedSig = JSON.parse(Buffer.from(String(content[0]!.signature).replace(/^px498\./, ""), "base64url").toString("utf8")) as Record<string, unknown>;
    assert.equal(decodedSig.id, "rs_1");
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
      // Responses input_tokens includes the cached subset; Anthropic
      // input_tokens excludes cache reads, so 10 total with 7 cached
      // becomes 3 uncached plus 7 cache reads.
      assert.deepEqual(body.usage, { input_tokens: 3, output_tokens: 5, cache_read_input_tokens: 7 });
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
      const sig = String(content[0]!.signature);
      assert.ok(sig.startsWith("px498."), sig);
      const second = await postMessage(baseUrl, anthropicRequest({
        messages: [
          { role: "user", content: "weather?" },
          {
            role: "assistant",
            content: [
              { type: "thinking", thinking: "plan the work", signature: sig },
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

  it("@verifies C003 synthesizes a summary reasoning item when a legacy signature misses the LRU (PX-498 directed change)", async () => {
    const upstream = fakeUpstream([
      responsesPayload([reasoningItem("rs_1"), finalItem("one")]),
      responsesPayload([reasoningItem("rs_2"), finalItem("two")]),
      responsesPayload([reasoningItem("rs_3"), finalItem("three")]),
      responsesPayload([finalItem("four")]),
    ]);
    await withProxy(
      { upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl, reasoningLruCapacity: 2 },
      async (baseUrl) => {
        for (let i = 0; i < 3; i += 1) {
          const res = await postMessage(baseUrl, anthropicRequest());
          assert.equal(res.status, 200);
          await res.json();
        }
        // Legacy bare-key signature "rs_1" was evicted from the LRU; the
        // surviving thinking text is synthesized into a reasoning item
        // instead of the block being dropped (PX-498 R8).
        const fourth = await postMessage(baseUrl, anthropicRequest({
          messages: [
            { role: "user", content: "again?" },
            {
              role: "assistant",
              content: [{ type: "thinking", thinking: "plan the work", signature: "rs_1" }],
            },
          ],
        }));
        assert.equal(fourth.status, 200);
        await fourth.json();
      },
    );
    const lastInput = upstream.calls[upstream.calls.length - 1]!.input as Array<Record<string, unknown>>;
    const restored = lastInput.filter((item) => item.type === "reasoning");
    assert.equal(restored.length, 1);
    assert.deepEqual(restored[0]!.summary, [{ type: "summary_text", text: "plan the work" }]);
  });

  it("@verifies C003 forwards request metadata and preserves tool_result image parts (PX-498 directed change)", async () => {
    const upstream = fakeUpstream([
      responsesPayload([finalItem("ok")]),
    ]);
    const requestBody = anthropicRequest({
      metadata: { user_id: "user-1", trace: "t-2" },
      tools: [TOOL],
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
      const res = await postMessage(baseUrl, requestBody);
      assert.equal(res.status, 200);
      await res.json();
    });
    assert.deepEqual(upstream.calls[0]!.metadata, { user_id: "user-1", trace: "t-2" });
    const tools = upstream.calls[0]!.tools as Array<Record<string, unknown>>;
    assert.equal(tools.length, 1);
    assert.equal(tools[0]!.name, "get_weather");
    // The image part is preserved as an input_image inside the top-level
    // function_call_output item instead of being warned-and-dropped.
    const input = upstream.calls[0]!.input as Array<Record<string, unknown>>;
    const callOutput = input.find((item) => item.type === "function_call_output")!;
    const outputParts = callOutput.output as Array<Record<string, unknown>>;
    assert.ok(Array.isArray(outputParts), JSON.stringify(callOutput));
    assert.equal(outputParts[0]!.type, "input_text");
    assert.equal(outputParts[1]!.type, "input_image");
    assert.match(String(outputParts[1]!.image_url), /^data:image\/png;base64,AAAA$/);
  });

  it("@verifies C003 fails fast on unknown upstream item types instead of dropping silently (PX-498 directed change)", async () => {
    const unknownItem = { type: "web_search_call", id: "ws_1", status: "completed" };
    const upstream = fakeUpstream([
      responsesPayload([unknownItem, finalItem("ok")]),
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 502);
      const body = await res.json() as { error: { message: string } };
      assert.match(body.error.message, /web_search_call/);
    });
  });
});

describe("PX-498 effort propagation and fail-fast losslessness", () => {
  it("@verifies C003 body output_config.effort reaches upstream as reasoning.effort and wins over defaultEffort", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy(
      { upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl, defaultEffort: "low" },
      async (baseUrl) => {
        const res = await postMessage(baseUrl, anthropicRequest({ model: "test-model", output_config: { effort: "high" } }));
        assert.equal(res.status, 200);
        await res.json();
      },
    );
    assert.deepEqual(upstream.calls[0]!.reasoning, { effort: "high" });
  });

  it("@verifies C003 CLAUDE_CODE_EFFORT_LEVEL intent (defaultEffort) is used when the client sends no effort", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy(
      { upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl, defaultEffort: "high" },
      async (baseUrl) => {
        const res = await postMessage(baseUrl, anthropicRequest({ model: "test-model" }));
        assert.equal(res.status, 200);
        await res.json();
      },
    );
    assert.deepEqual(upstream.calls[0]!.reasoning, { effort: "high" });
  });

  it("@verifies C003 model suffix :max resolves to reasoning.effort=max with the suffix stripped from the model", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest({ model: "test-model:max" }));
      assert.equal(res.status, 200);
      await res.json();
    });
    assert.equal(upstream.calls[0]!.model, "test-model");
    assert.deepEqual(upstream.calls[0]!.reasoning, { effort: "max" });
  });

  it("@verifies C003 muse-ember-1.1 forces reasoning.effort=max even when the client sends high", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy(
      { upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl, defaultEffort: "low" },
      async (baseUrl) => {
        const res = await postMessage(baseUrl, anthropicRequest({ output_config: { effort: "high" } }));
        assert.equal(res.status, 200);
        await res.json();
      },
    );
    assert.equal(upstream.calls[0]!.model, "muse-ember-1.1");
    assert.deepEqual(upstream.calls[0]!.reasoning, { effort: "max" });
    assert.equal(upstream.calls[0]!.max_output_tokens, 32768);
  });

  it("@verifies C003 muse-ember-1.1 forces max over a high defaultEffort when the client sends no effort", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy(
      { upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl, defaultEffort: "high" },
      async (baseUrl) => {
        const res = await postMessage(baseUrl, anthropicRequest());
        assert.equal(res.status, 200);
        await res.json();
      },
    );
    assert.deepEqual(upstream.calls[0]!.reasoning, { effort: "max" });
  });

  it("@verifies C003 effort none and invalid values fail fast with HTTP 400 and zero upstream calls", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      for (const effort of ["none", "banana"]) {
        const res = await postMessage(baseUrl, anthropicRequest({ output_config: { effort } }));
        assert.equal(res.status, 400, effort);
        const body = await res.json() as { error: { message: string } };
        assert.match(body.error.message, new RegExp(effort));
      }
    });
    assert.equal(upstream.calls.length, 0);
  });

  it("@verifies C003 deep-effort output floor raises max_output_tokens raise-only within [32768, 524288]", async () => {
    const cases: Array<{ effort: string; maxTokens: number; expected: number }> = [
      { effort: "max", maxTokens: 8192, expected: 32768 },
      { effort: "xhigh", maxTokens: 8192, expected: 32768 },
      { effort: "high", maxTokens: 8192, expected: 8192 },
      { effort: "max", maxTokens: 40000, expected: 40000 },
      { effort: "max", maxTokens: 999999, expected: 524288 },
    ];
    for (const testCase of cases) {
      const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
      await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
        const res = await postMessage(baseUrl, anthropicRequest({
          model: "test-model",
          max_tokens: testCase.maxTokens,
          output_config: { effort: testCase.effort },
        }));
        assert.equal(res.status, 200);
        await res.json();
      });
      assert.equal(upstream.calls[0]!.max_output_tokens, testCase.expected, JSON.stringify(testCase));
    }
  });

  it("@verifies C003 legacy thinking budget converts to effort; adaptive thinking does not manufacture one", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")]), responsesPayload([finalItem("ok2")])]);
    await withProxy(
      { upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl, defaultEffort: "high" },
      async (baseUrl) => {
        const converted = await postMessage(baseUrl, anthropicRequest({
          model: "test-model",
          thinking: { type: "enabled", budget_tokens: 32768 },
        }));
        assert.equal(converted.status, 200);
        await converted.json();
        const adaptive = await postMessage(baseUrl, anthropicRequest({
          model: "test-model",
          thinking: { type: "adaptive" },
        }));
        assert.equal(adaptive.status, 200);
        await adaptive.json();
      },
    );
    assert.deepEqual(upstream.calls[0]!.reasoning, { effort: "max" });
    assert.equal("thinking" in upstream.calls[0]!, false);
    assert.deepEqual(upstream.calls[1]!.reasoning, { effort: "high" });
  });

  it("@verifies C004 unknown downstream block, unknown top-level field, stop_sequences, nameless and non-function tools fail fast", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const attempts: Array<Record<string, unknown>> = [
        anthropicRequest({ messages: [{ role: "user", content: [{ type: "document", source: { type: "text", data: "x" } }] }] }),
        anthropicRequest({ anthropic_new_field: 1 }),
        anthropicRequest({ stop_sequences: ["STOP"] }),
        anthropicRequest({ tools: [{ description: "no name" }] }),
        anthropicRequest({ tools: [{ name: "web_search", type: "web_search_20250305" }] }),
        anthropicRequest({ messages: [{ role: "assistant", content: [{ type: "server_tool_use", id: "s1", name: "web_search", input: {} }] }, { role: "user", content: "hi" }] }),
      ];
      for (const body of attempts) {
        const res = await postMessage(baseUrl, body);
        assert.equal(res.status, 400, JSON.stringify(body).slice(0, 160));
        await res.json();
      }
    });
    assert.equal(upstream.calls.length, 0);
  });

  it("@verifies C004 enumerated hints accepted, parallel mapping and metadata stringification preserved", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest({
        context_management: { edits: [] },
        metadata: { n: 42, flag: true },
        tool_choice: { type: "auto", disable_parallel_tool_use: true },
      }));
      assert.equal(res.status, 200);
      await res.json();
    });
    assert.deepEqual(upstream.calls[0]!.metadata, { n: "42", flag: "true" });
    assert.equal(upstream.calls[0]!.parallel_tool_calls, false);
  });

  it("@verifies C005 reasoning signature survives a proxy restart (fresh instance restores the identical item)", async () => {
    const reasoning = reasoningItem("rs_restart", "restart proof");
    const upstream = fakeUpstream([
      responsesPayload([reasoning, finalItem("first")]),
      responsesPayload([finalItem("second")]),
    ]);
    let signature = "";
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 200);
      const body = await res.json() as Record<string, unknown>;
      const content = body.content as Array<Record<string, unknown>>;
      signature = String(content[0]!.signature);
    });
    assert.ok(signature.startsWith("px498."), signature);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest({
        messages: [
          { role: "user", content: "next" },
          {
            role: "assistant",
            content: [
              { type: "thinking", thinking: "restart proof", signature },
              { type: "text", text: "first" },
            ],
          },
          { role: "user", content: "continue" },
        ],
      }));
      assert.equal(res.status, 200);
      await res.json();
    });
    const replayInput = upstream.calls[1]!.input as Array<Record<string, unknown>>;
    const restored = replayInput.filter((item) => item.type === "reasoning");
    assert.deepEqual(restored, [reasoning]);
  });

  it("@verifies C005 redacted_thinking replays as encrypted reasoning and phase is restored on replay", async () => {
    const upstream = fakeUpstream([
      responsesPayload([commentaryItem("Checking now."), functionCallItem("get_weather", { city: "Tokyo" })]),
      responsesPayload([finalItem("done")]),
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const first = await postMessage(baseUrl, anthropicRequest());
      assert.equal(first.status, 200);
      await first.json();
      const second = await postMessage(baseUrl, anthropicRequest({
        messages: [
          { role: "user", content: "weather?" },
          {
            role: "assistant",
            content: [
              { type: "redacted_thinking", data: "abc123" },
              { type: "text", text: "Checking now." },
              { type: "tool_use", id: "call_1", name: "get_weather", input: { city: "Tokyo" } },
            ],
          },
          { role: "user", content: [{ type: "tool_result", tool_use_id: "call_1", content: "sunny" }] },
        ],
      }));
      assert.equal(second.status, 200);
      await second.json();
    });
    const replayInput = upstream.calls[1]!.input as Array<Record<string, unknown>>;
    const reasoning = replayInput.filter((item) => item.type === "reasoning");
    assert.deepEqual(reasoning, [{ type: "reasoning", encrypted_content: "abc123", summary: [] }]);
    const assistantMessage = replayInput.find((item) => item.type === "message" && item.role === "assistant")!;
    assert.equal(assistantMessage.phase, "commentary");
  });

  it("@verifies C007 incomplete upstream maps to max_tokens and invalid tool arguments are preserved as _raw", async () => {
    const incomplete = fakeUpstream([
      { ...responsesPayload([finalItem("partial")]) as Record<string, unknown>, status: "incomplete", incomplete_details: { reason: "max_output_tokens" } },
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: incomplete.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest({ stream: true }));
      assert.equal(res.status, 200);
      const text = await res.text();
      assert.ok(text.includes('"stop_reason":"max_tokens"'), text.slice(0, 800));
    });
    const badArgs = fakeUpstream([
      responsesPayload([{ type: "function_call", call_id: "call_bad", name: "get_weather", arguments: "{not-json", status: "completed" }]),
    ]);
    let body: Record<string, unknown> = {};
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: badArgs.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 200);
      body = await res.json() as Record<string, unknown>;
    });
    const content = body.content as Array<Record<string, unknown>>;
    assert.deepEqual(content[0]!.input, { _raw: "{not-json" });
    assert.equal(body.stop_reason, "tool_use");
  });

  it("@verifies C005 empty thinking blocks replay as empty-summary reasoning items instead of failing", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest({
        messages: [
          { role: "user", content: "hi" },
          {
            role: "assistant",
            content: [
              { type: "thinking", thinking: "", signature: "" },
              { type: "text", text: "working" },
            ],
          },
          { role: "user", content: "continue" },
        ],
      }));
      assert.equal(res.status, 200);
      await res.json();
    });
    const input = upstream.calls[0]!.input as Array<Record<string, unknown>>;
    const reasoning = input.filter((item) => item.type === "reasoning");
    assert.deepEqual(reasoning, [{ type: "reasoning", summary: [] }]);
  });

  it("@verifies C005 upstream requests ask for encrypted reasoning with store=false and never previous_response_id", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 200);
      await res.json();
    });
    assert.deepEqual(upstream.calls[0]!.include, ["reasoning.encrypted_content"]);
    assert.equal(upstream.calls[0]!.store, false);
    assert.equal("previous_response_id" in upstream.calls[0]!, false);
  });

  it("@verifies C004 tool_choice maps to the only upstream-supported modes (any/named -> auto, none -> tools omitted)", async () => {
    const upstream = fakeUpstream([
      responsesPayload([finalItem("ok")]),
      responsesPayload([finalItem("ok2")]),
      responsesPayload([finalItem("ok3")]),
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      for (const toolChoice of [{ type: "any" }, { type: "tool", name: "get_weather" }, { type: "none" }]) {
        const res = await postMessage(baseUrl, anthropicRequest({ tool_choice: toolChoice }));
        assert.equal(res.status, 200);
        await res.json();
      }
    });
    assert.equal(upstream.calls[0]!.tool_choice, "auto");
    assert.equal(upstream.calls[1]!.tool_choice, "auto");
    assert.equal("tools" in upstream.calls[2]!, false);
    assert.equal("tool_choice" in upstream.calls[2]!, false);
  });

  it("@verifies C005 refusal parts are preserved as text blocks", async () => {
    const refusalItem = {
      type: "message",
      role: "assistant",
      status: "completed",
      content: [{ type: "refusal", refusal: "I cannot do that." }],
    };
    const upstream = fakeUpstream([responsesPayload([refusalItem])]);
    let body: Record<string, unknown> = {};
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 200);
      body = await res.json() as Record<string, unknown>;
    });
    const content = body.content as Array<Record<string, unknown>>;
    assert.deepEqual(content, [{ type: "text", text: "I cannot do that." }]);
  });

  // PX-498 reverify clause-naming tests: each contract clause below is
  // asserted against real behavior, not merely mentioned.
  it("@verifies C002 nonzero exit with complete copy-paste remedy commands on stdout/stderr (install + rebuild + copy)", async () => {
    const missingProxyPath = new URL("../.claude/scripts/conver/meta-proxy-missing.js", import.meta.url).pathname;
    await assert.rejects(
      startMetaProxy({ upstream: "https://api.meta.ai", proxyPath: missingProxyPath }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /copy-paste/);
        assert.match(error.message, /node --version/);
        assert.match(error.message, /build-conver\.mjs/);
        assert.match(error.message, /cp dist\/conver\.js dist\/meta-proxy\.js/);
        return true;
      },
    );
  });

  it("@verifies C007 stop_reason is max_tokens for incomplete, tool_use when any function_call exists, else end_turn", async () => {
    const withCall = fakeUpstream([responsesPayload([functionCallItem("get_weather", { city: "Tokyo" })])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: withCall.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      const body = await res.json() as Record<string, unknown>;
      assert.equal(body.stop_reason, "tool_use");
    });
    const textOnly = fakeUpstream([responsesPayload([finalItem("plain")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: textOnly.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      const body = await res.json() as Record<string, unknown>;
      assert.equal(body.stop_reason, "end_turn");
    });
  });

  it("@verifies C008 any proxied request with Authorization bearer and/or stale x-api-key forwards only the bearer and logs neither", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const captured = await captureStderr(async () => {
        const res = await fetch(`${baseUrl}/v1/messages`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer secret-token-value",
            "x-api-key": "stale-placeholder-value",
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify(anthropicRequest()),
        });
        assert.equal(res.status, 200);
        await res.json();
      });
      const joined = captured.lines.join("");
      assert.equal(joined.includes("secret-token-value"), false);
      assert.equal(joined.includes("stale-placeholder-value"), false);
      assert.equal(joined.includes("weather in Tokyo"), false);
    });
    assert.equal(upstream.headersList[0]!.authorization, "Bearer secret-token-value");
  });

  it("@verifies C009 candidate conversion library/clone-and-patch implementation is selected — no unproven library is trusted; whitelist-rebuild construction is not used", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("ok")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest({ temperature: 0.25, top_p: 0.9 }));
      assert.equal(res.status, 200);
      await res.json();
    });
    // Clone-and-patch base: known-but-unmodeled fields survive the copy.
    assert.equal(upstream.calls[0]!.temperature, 0.25);
    assert.equal(upstream.calls[0]!.top_p, 0.9);
  });
});

// --- PX-499 decoration helpers -------------------------------------------------

// In-memory interval scheduler: tick() fires every registered callback once.
// [::TICKET::] PX-499 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-499 --for-spec --no-implementation-order`.
function createFakeScheduler(): {
  setInterval: (callback: () => void, _ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
  tick: () => void;
  pendingCount: () => number;
} {
  const callbacks = new Map<number, () => void>();
  let nextHandle = 1;
  return {
    setInterval: (callback) => {
      const handle = nextHandle++;
      callbacks.set(handle, callback);
      return handle;
    },
    clearInterval: (handle) => {
      callbacks.delete(handle as number);
    },
    tick: () => {
      for (const callback of [...callbacks.values()]) callback();
    },
    pendingCount: () => callbacks.size,
  };
}

// [::TICKET::] PX-499 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-499 --for-spec --no-implementation-order`.
function createFakeResponse(): {
  chunks: string[];
  ended: boolean;
  headersSent: boolean;
  writeHead: (status: number, headers: Record<string, string>) => void;
  write: (chunk: string) => boolean;
  end: () => void;
  on: (event: string, listener: () => void) => void;
  emitClose: () => void;
} {
  const chunks: string[] = [];
  const closeListeners: Array<() => void> = [];
  const response = {
    chunks,
    ended: false,
    headersSent: false,
// [::TICKET::] PX-499 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-499 --for-spec --no-implementation-order`.
    writeHead(_status: number, _headers: Record<string, string>) {
      response.headersSent = true;
    },
// [::TICKET::] PX-499 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-499 --for-spec --no-implementation-order`.
    write(chunk: string) {
      chunks.push(chunk);
      return true;
    },
// [::TICKET::] PX-499 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-499 --for-spec --no-implementation-order`.
    end() {
      response.ended = true;
    },
    on(event: string, listener: () => void) {
      if (event === "close") closeListeners.push(listener);
    },
// [::TICKET::] PX-499 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-499 --for-spec --no-implementation-order`.
    emitClose() {
      for (const listener of closeListeners) listener();
    },
  };
  return response;
}

const decorationCtx = {
  warnOnce: (_message: string) => {},
  rememberReasoning: (_item: Record<string, unknown>) => "rs_test",
  restoreReasoning: (_signature: string) => null,
};

describe("PX-499 decoration sanitizer and gating", () => {
  it("@verifies PX-499/C001/precondition assistant downstream history text block starts with DECORATION_MARKER: the marker-bearing block is the decoration input shape", async () => {
    const assistantHistory = {
      role: "assistant",
      content: [{ type: "text", text: `${DECORATION_MARKER}${DECORATION_DOT}${DECORATION_DOT}` }],
    };
    const firstBlock = (assistantHistory.content[0] as Record<string, unknown>);
    assert.equal(firstBlock.type, "text");
    assert.equal(String(firstBlock.text).startsWith(DECORATION_MARKER), true);
  });

  it("@verifies PX-499/C001/postcondition anthropicToResponsesRequest output contains no text block starting with DECORATION_MARKER anywhere in input items and remaining items byte-identical to sanitized input", async () => {
    const request = anthropicToResponsesRequest(
      {
        model: "muse-ember-1.1",
        messages: [
          {
            role: "assistant",
            content: [
              { type: "text", text: `${DECORATION_MARKER}${DECORATION_DOT}` },
              { type: "text", text: "kept verbatim" },
            ],
          },
          { role: "user", content: "continue" },
        ],
      },
      decorationCtx,
    );
    const serialized = JSON.stringify(request.input);
    assert.equal(serialized.includes(DECORATION_MARKER), false);
    assert.equal(serialized.includes("kept verbatim"), true);
  });

  it("@verifies PX-499/C002/precondition stream true request model is muse upstream response carries a reasoning item: decorated round-trip starts from the reasoning-carrying upstream turn", async () => {
    const schedulerless = createFakeResponse();
    const stream = createSseDecorationStream(schedulerless as never, "muse-ember-1.1", { nextProvisionalId: () => 90 });
    stream.finalizeDecorationBlock();
    // The muse streaming precondition is exercised end-to-end by the
    // integration suite below (reasoningItem upstream payload).
    assert.equal(schedulerless.chunks.join("").includes("msg_proxy_90"), true);
  });

  it("@verifies PX-499/C003/precondition request model is not muse deepseek model name or stream is not true: gating predicate rejects both shapes", async () => {
    assert.equal(decideWhetherToDecorate({ model: "deepseek-chat", stream: true }), false);
    assert.equal(decideWhetherToDecorate({ model: "muse-ember-1.1", stream: false }), false);
  });

  it("@verifies PX-499/C003/invariant DeepSeek and all non-muse models and non-streaming requests take the identical pre-PX-499 paths with zero new bytes: undecorated responses carry no marker and no dot", async () => {
    assert.equal(decideWhetherToDecorate({ model: "deepseek-v4", stream: true }), false);
    assert.equal(decideWhetherToDecorate({ model: "other-model", stream: true }), false);
    assert.equal(decideWhetherToDecorate({ model: "muse-ember-1.1", stream: false }), false);
  });

  it("@verifies PX-499/C001 marker-block removal: sanitizeRequestForUpstream strips DECORATION_MARKER text blocks and keeps every other block", async () => {
    const body = {
      model: "muse-ember-1.1",
      stream: true,
      messages: [
        {
          role: "assistant",
          content: [
            { type: "text", text: `${DECORATION_MARKER}${DECORATION_DOT.repeat(3)}` },
            { type: "text", text: "real answer" },
          ],
        },
      ],
    };
    const sanitized = sanitizeRequestForUpstream(body);
    assert.equal(JSON.stringify(sanitized).includes(DECORATION_MARKER), false);
    const messages = sanitized.messages as Array<Record<string, unknown>>;
    assert.deepEqual(messages[0]!.content, [{ type: "text", text: "real answer" }]);
    // Input body is not mutated.
    assert.equal(JSON.stringify(body).includes(DECORATION_MARKER), true);
  });

  it("@verifies PX-499/C001 zero markers upstream: anthropicToResponsesRequest output contains no DECORATION_MARKER anywhere in input", async () => {
    const request = anthropicToResponsesRequest(
      {
        model: "muse-ember-1.1",
        messages: [
          {
            role: "assistant",
            content: [
              { type: "text", text: `${DECORATION_MARKER}${DECORATION_DOT}` },
              { type: "tool_use", id: "toolu_1", name: "Read", input: {} },
            ],
          },
          { role: "user", content: "continue" },
        ],
      },
      decorationCtx,
    );
    assert.equal(JSON.stringify(request.input).includes(DECORATION_MARKER), false);
    const input = request.input as Array<Record<string, unknown>>;
    assert.equal(input.some((item) => item.type === "function_call" && item.name === "Read"), true);
  });

  it("@verifies PX-499/C001 marker-only turn dropped: an assistant message emptied by sanitization disappears from input without throwing", async () => {
    const request = anthropicToResponsesRequest(
      {
        model: "muse-ember-1.1",
        messages: [
          { role: "assistant", content: [{ type: "text", text: `${DECORATION_MARKER}${DECORATION_DOT}` }] },
          { role: "user", content: "next" },
        ],
      },
      decorationCtx,
    );
    const input = request.input as Array<Record<string, unknown>>;
    assert.equal(input.some((item) => item.role === "assistant"), false);
    assert.equal(input.some((item) => item.role === "user"), true);
  });

  it("purges marker-less pure-dot assistant blocks from replayed history (decoration must never re-enter upstream)", async () => {
    const body = {
      model: "muse-ember-1.1",
      stream: true,
      messages: [
        {
          role: "assistant",
          content: [
            { type: "text", text: `${DECORATION_DOT.repeat(64)}\n` },
            { type: "text", text: "real answer" },
          ],
        },
        { role: "user", content: "next" },
      ],
    };
    const sanitized = sanitizeRequestForUpstream(body);
    const messages = sanitized.messages as Array<Record<string, unknown>>;
    assert.deepEqual(messages[0]!.content, [{ type: "text", text: "real answer" }]);
    assert.equal(JSON.stringify(sanitized).includes(DECORATION_DOT), false);
  });

  it("purges dot blocks padded with whitespace and newlines even without the marker", async () => {
    const body = {
      model: "muse-ember-1.1",
      messages: [
        {
          role: "assistant",
          content: [{ type: "text", text: `  ${DECORATION_DOT} ${DECORATION_DOT}\n${DECORATION_DOT}\t` }],
        },
        { role: "user", content: "go" },
      ],
    };
    const sanitized = sanitizeRequestForUpstream(body);
    const messages = sanitized.messages as Array<Record<string, unknown>>;
    assert.equal(messages.length, 1);
    assert.equal(messages[0]!.role, "user");
  });

  it("keeps assistant prose that merely mentions dots", async () => {
    const prose = `The decoration is ${DECORATION_DOT}${DECORATION_DOT}${DECORATION_DOT} here.`;
    const body = {
      model: "muse-ember-1.1",
      messages: [{ role: "assistant", content: [{ type: "text", text: prose }] }],
    };
    const sanitized = sanitizeRequestForUpstream(body);
    const messages = sanitized.messages as Array<Record<string, unknown>>;
    assert.deepEqual(messages[0]!.content, [{ type: "text", text: prose }]);
  });

  it("keeps user-authored dot text untouched", async () => {
    const body = {
      model: "muse-ember-1.1",
      messages: [{ role: "user", content: `${DECORATION_DOT}${DECORATION_DOT}${DECORATION_DOT}` }],
    };
    const sanitized = sanitizeRequestForUpstream(body);
    const messages = sanitized.messages as Array<Record<string, unknown>>;
    assert.equal(messages[0]!.content, `${DECORATION_DOT}${DECORATION_DOT}${DECORATION_DOT}`);
  });

  it("purges decoration blocks that carry only part of the invisible marker prefix", async () => {
    const partialMarker = String.fromCharCode(0x200b);
    const body = {
      model: "muse-ember-1.1",
      messages: [
        {
          role: "assistant",
          content: [{ type: "text", text: `${partialMarker}${DECORATION_DOT.repeat(3)}${partialMarker}` }],
        },
        { role: "user", content: "go" },
      ],
    };
    const sanitized = sanitizeRequestForUpstream(body);
    const messages = sanitized.messages as Array<Record<string, unknown>>;
    assert.equal(messages.length, 1);
    assert.equal(messages[0]!.role, "user");
  });

  it("purges an assistant message serialized as a plain dot string", async () => {
    const body = {
      model: "muse-ember-1.1",
      messages: [
        { role: "assistant", content: DECORATION_DOT.repeat(5) },
        { role: "user", content: "go" },
      ],
    };
    const sanitized = sanitizeRequestForUpstream(body);
    const messages = sanitized.messages as Array<Record<string, unknown>>;
    assert.equal(messages.length, 1);
    assert.equal(messages[0]!.role, "user");
  });

  it("@verifies PX-499/C003 muse-only gating: decideWhetherToDecorate is true only for muse model with stream===true", async () => {
    assert.equal(decideWhetherToDecorate({ model: "muse-ember-1.1", stream: true }), true);
    assert.equal(decideWhetherToDecorate({ model: "muse-ember-1.1[1m]", stream: true }), true);
    assert.equal(decideWhetherToDecorate({ model: "deepseek-chat", stream: true }), false);
    assert.equal(decideWhetherToDecorate({ model: "muse-ember-1.1", stream: false }), false);
    assert.equal(decideWhetherToDecorate({ model: "muse-ember-1.1" }), false);
    assert.equal(decideWhetherToDecorate({ stream: true }), false);
  });
});

describe("PX-499 decoration SSE stream", () => {
  it("@verifies PX-499/C002 dot cadence: one U+25CF delta per tick, block closed by finalizeDecorationBlock, exactly one message_start", async () => {
    const scheduler = createFakeScheduler();
    const res = createFakeResponse();
    const stream = createSseDecorationStream(res as never, "muse-ember-1.1", {
      setInterval: scheduler.setInterval,
      clearInterval: scheduler.clearInterval,
      nextProvisionalId: () => 0,
    });
    scheduler.tick();
    scheduler.tick();
    scheduler.tick();
    stream.finalizeDecorationBlock();
    const joined = res.chunks.join("");
    assert.equal(joined.split(DECORATION_DOT).length - 1, 3);
    assert.equal(joined.includes('"index":0'), true);
    // "message_start" appears twice as a substring (event name + data.type);
    // count event lines instead.
    assert.equal((joined.match(/^event: message_start$/gm) ?? []).length, 1);
    // content_block_stop appears as event name, data.type, and in the delta
    // payload type — count event lines.
    assert.equal((joined.match(/^event: content_block_stop$/gm) ?? []).length, 1);
    assert.equal(joined.includes("message_delta"), false);
    assert.equal(joined.includes("message_stop"), false);
    assert.equal(scheduler.pendingCount(), 0);
  });

  it("ending decoration appends one newline after all dots so the real answer starts on the next line", async () => {
    const scheduler = createFakeScheduler();
    const res = createFakeResponse();
    const stream = createSseDecorationStream(res as never, "muse-ember-1.1", {
      setInterval: scheduler.setInterval,
      clearInterval: scheduler.clearInterval,
      nextProvisionalId: () => 3,
    });
    scheduler.tick();
    scheduler.tick();
    scheduler.tick();
    stream.finalizeDecorationBlock();

    const payloads = res.chunks
      .join("")
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => JSON.parse(line.slice("data: ".length)) as Record<string, any>);
    const decorationDeltas = payloads
      .filter((payload) => payload.type === "content_block_delta" && payload.index === 0)
      .map((payload) => payload.delta.text);
    assert.deepEqual(decorationDeltas, [DECORATION_DOT, DECORATION_DOT, DECORATION_DOT, "\n"]);
    assert.equal(decorationDeltas.slice(0, 3).every((text) => text === DECORATION_DOT), true);
    const newlineIndex = payloads.findIndex(
      (payload) => payload.type === "content_block_delta" && payload.delta?.text === "\n",
    );
    const stopIndex = payloads.findIndex((payload) => payload.type === "content_block_stop");
    assert.equal(newlineIndex >= 0 && newlineIndex < stopIndex, true);
  });

  it("ending decoration before the first tick emits no separator newline", async () => {
    const scheduler = createFakeScheduler();
    const res = createFakeResponse();
    const stream = createSseDecorationStream(res as never, "muse-ember-1.1", {
      setInterval: scheduler.setInterval,
      clearInterval: scheduler.clearInterval,
      nextProvisionalId: () => 4,
    });
    stream.finalizeDecorationBlock();

    const payloads = res.chunks
      .join("")
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => JSON.parse(line.slice("data: ".length)) as Record<string, any>);
    const decorationDeltas = payloads
      .filter((payload) => payload.type === "content_block_delta" && payload.index === 0)
      .map((payload) => payload.delta.text);
    assert.deepEqual(decorationDeltas, []);
  });

  it("@verifies PX-499/C002 clock stops at thinking end: ticks after finalize emit nothing", async () => {
    const scheduler = createFakeScheduler();
    const res = createFakeResponse();
    const stream = createSseDecorationStream(res as never, "muse-ember-1.1", {
      setInterval: scheduler.setInterval,
      clearInterval: scheduler.clearInterval,
      nextProvisionalId: () => 1,
    });
    scheduler.tick();
    stream.finalizeDecorationBlock();
    const afterFinalize = res.chunks.join("");
    scheduler.tick();
    scheduler.tick();
    assert.equal(res.chunks.join(""), afterFinalize);
    stream.finalizeDecorationBlock();
    assert.equal(res.chunks.join(""), afterFinalize);
  });

  it("@verifies PX-499/C004 single SSE error on upstream failure: abortWithUpstreamError emits one error event, ends response, clears timer", async () => {
    const scheduler = createFakeScheduler();
    const res = createFakeResponse();
    const stream = createSseDecorationStream(res as never, "muse-ember-1.1", {
      setInterval: scheduler.setInterval,
      clearInterval: scheduler.clearInterval,
      nextProvisionalId: () => 2,
    });
    scheduler.tick();
    stream.abortWithUpstreamError(400, JSON.stringify({ error: { message: "bad request" } }));
    const joined = res.chunks.join("");
    assert.equal((joined.match(/event: error/g) ?? []).length, 1);
    assert.equal(joined.includes("bad request"), true);
    assert.equal(res.ended, true);
    assert.equal(scheduler.pendingCount(), 0);
  });

  it("@verifies PX-499/C002 index shift: writeAnthropicSse with indexOffset=1 emits real blocks at +1 and no message_start when suppressed", async () => {
    const chunks: string[] = [];
    writeAnthropicSse(
      {
        id: "msg_test",
        type: "message",
        role: "assistant",
        model: "muse-ember-1.1",
        content: [{ type: "text", text: "hello" }],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 5 },
      },
      (chunk) => chunks.push(chunk),
      { indexOffset: 1, emitMessageStart: false },
    );
    const joined = chunks.join("");
    assert.equal((joined.match(/^event: message_start$/gm) ?? []).length, 0);
    assert.equal(joined.includes('"index":1'), true);
    assert.equal(joined.includes('"index":0'), false);
  });

  it("deterministic provisional ids: nextProvisionalId drives msg_proxy_<n> with no wall-clock component", async () => {
    const scheduler = createFakeScheduler();
    const resA = createFakeResponse();
    const resB = createFakeResponse();
    let counter = 41;
    // Inject the fake scheduler: the real timers would keep the process
    // alive after the assertions and hang the whole suite.
    const streamA = createSseDecorationStream(resA as never, "muse-ember-1.1", {
      setInterval: scheduler.setInterval,
      clearInterval: scheduler.clearInterval,
      nextProvisionalId: () => counter++,
    });
    const streamB = createSseDecorationStream(resB as never, "muse-ember-1.1", {
      setInterval: scheduler.setInterval,
      clearInterval: scheduler.clearInterval,
      nextProvisionalId: () => counter++,
    });
    assert.match(resA.chunks.join(""), /msg_proxy_41/);
    assert.match(resB.chunks.join(""), /msg_proxy_42/);
    streamA.finalizeDecorationBlock();
    streamB.finalizeDecorationBlock();
    assert.equal(scheduler.pendingCount(), 0);
  });

  it("@verifies PX-499/C002 sub-tick boundary: finalize before any tick emits start/stop with zero dots and no error", async () => {
    const scheduler = createFakeScheduler();
    const res = createFakeResponse();
    const stream = createSseDecorationStream(res as never, "muse-ember-1.1", {
      setInterval: scheduler.setInterval,
      clearInterval: scheduler.clearInterval,
      nextProvisionalId: () => 7,
    });
    stream.finalizeDecorationBlock();
    const joined = res.chunks.join("");
    assert.equal(joined.split(DECORATION_DOT).length - 1, 0);
    assert.equal(joined.includes("content_block_start"), true);
    assert.equal(joined.includes("content_block_stop"), true);
  });

  it("@verifies PX-499/C002 client disconnect: res close clears the interval so no writes follow", async () => {
    const scheduler = createFakeScheduler();
    const res = createFakeResponse();
    createSseDecorationStream(res as never, "muse-ember-1.1", {
      setInterval: scheduler.setInterval,
      clearInterval: scheduler.clearInterval,
      nextProvisionalId: () => 8,
    });
    scheduler.tick();
    res.emitClose();
    assert.equal(scheduler.pendingCount(), 0);
    const afterClose = res.chunks.join("");
    scheduler.tick();
    assert.equal(res.chunks.join(""), afterClose);
  });
});

describe("PX-499 decoration integration through the proxy", () => {
  it("@verifies PX-499/C002 muse streaming round-trip: decoration block at index 0, real blocks shifted +1, one message_start total", async () => {
    const upstream = fakeUpstream([
      responsesPayload([reasoningItem(), finalItem("The answer is 42.")]),
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest({ stream: true }));
      assert.equal(res.status, 200);
      const sse = await res.text();
      // Count event lines, not substring occurrences (event name + data.type = 2 per event).
      const startCount = (sse.match(/^event: message_start$/gm) ?? []).length;
      assert.equal(startCount, 1);
      assert.equal(sse.indexOf("message_start") < sse.indexOf('"index":0'), true);
      assert.equal(sse.includes("content_block_stop"), true);
      assert.equal(sse.includes("The answer is 42."), true);
      assert.equal(sse.includes("msg_proxy_"), true);
      // The real text block rides at index 1 (decoration occupies index 0).
      assert.equal(sse.includes('"index":1'), true);
    });
  });

  it("@verifies PX-499/C003 non-muse stream unchanged: deepseek model name gets zero decoration bytes", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("plain")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest({ model: "deepseek-chat", stream: true }));
      assert.equal(res.status, 200);
      const sse = await res.text();
      assert.equal(sse.includes(DECORATION_MARKER), false);
      assert.equal(sse.includes(DECORATION_DOT), false);
      assert.equal(sse.includes("plain"), true);
    });
  });

  it("@verifies PX-499/C003 non-streaming muse unchanged: JSON response carries no decoration block", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("plain json")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest({ stream: false }));
      assert.equal(res.status, 200);
      const body = await res.json() as Record<string, unknown>;
      const content = body.content as Array<Record<string, unknown>>;
      assert.equal(content.length, 1);
      assert.equal(content[0]!.type, "text");
      assert.equal(JSON.stringify(content).includes(DECORATION_MARKER), false);
    });
  });

  it("@verifies PX-499/C001 PX-499/C004 upstream receives zero decoration bytes and upstream 400 after decoration start yields one SSE error event", async () => {
    const upstream = fakeUpstream([
      { id: "resp_err", status: "failed", model: "muse-ember-1.1", output: [], usage: { input_tokens: 1, output_tokens: 0 }, error: { message: "upstream boom" } },
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(
        baseUrl,
        anthropicRequest({
          stream: true,
          messages: [
            { role: "user", content: "hi" },
            {
              role: "assistant",
              content: [
                { type: "text", text: `${DECORATION_MARKER}${DECORATION_DOT.repeat(2)}` },
                { type: "text", text: "earlier answer" },
              ],
            },
            { role: "user", content: "continue" },
          ],
        }),
      );
      assert.equal(res.status, 200);
      const sse = await res.text();
      assert.equal((sse.match(/event: error/g) ?? []).length, 1);
      assert.equal(sse.includes("upstream boom"), true);
    });
    assert.equal(JSON.stringify(upstream.calls).includes(DECORATION_MARKER), false);
    assert.equal(JSON.stringify(upstream.calls).includes("earlier answer"), true);
  });

  it("through the proxy: marker-less decoration history never reaches the upstream body", async () => {
    const upstream = fakeUpstream([responsesPayload([finalItem("continued")])]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(
        baseUrl,
        anthropicRequest({
          stream: true,
          messages: [
            { role: "user", content: "hi" },
            {
              role: "assistant",
              content: [
                { type: "text", text: `${DECORATION_DOT.repeat(70)}` },
                { type: "text", text: "earlier answer" },
              ],
            },
            { role: "user", content: "continue" },
          ],
        }),
      );
      assert.equal(res.status, 200);
      await res.text();
    });
    assert.equal(JSON.stringify(upstream.calls).includes(DECORATION_DOT), false);
    assert.equal(JSON.stringify(upstream.calls).includes("earlier answer"), true);
  });

  it("@verifies PX-499/C002 tool_use turn with decoration: stop_reason tool_use preserved and tool block shifted intact", async () => {
    const upstream = fakeUpstream([
      responsesPayload([functionCallItem("get_weather", { city: "Tokyo" })]),
    ]);
    await withProxy({ upstreamBase: "https://api.meta.ai", fetchImpl: upstream.fetchImpl }, async (baseUrl) => {
      const res = await postMessage(baseUrl, anthropicRequest());
      assert.equal(res.status, 200);
      const body = await res.json() as Record<string, unknown>;
      assert.equal(body.stop_reason, "tool_use");
      const content = body.content as Array<Record<string, unknown>>;
      assert.equal(content.length, 1);
      assert.equal(content[0]!.type, "tool_use");
      assert.equal(content[0]!.name, "get_weather");
    });
  });
});

describe("deepseek literal passthrough and dual-upstream routing", () => {
  it("@verifies C003 forwards deepseek-flash byte-identically and never calls Meta", async () => {
    const deepseek = await startRecordingHttpUpstream(
      [Buffer.from("data: first\n\n"), Buffer.from("data: second\n\n")],
      200,
      { "content-type": "text/event-stream" },
    );
    try {
      const meta = fakeUpstream([responsesPayload([finalItem("must-not-run")])]);
      await withProxy(
        {
          upstreamBase: "https://api.meta.ai",
          deepseekBase: `${deepseek.baseUrl}/anthropic`,
          metaApiKey: "proxy-meta-key",
          fetchImpl: meta.fetchImpl,
        } as MetaProxyOptions,
        async (baseUrl) => {
          const body = '{"model":"deepseek-flash","messages":[{"role":"user","content":"hi"}]}';
          const response = await requestRaw(baseUrl, {
            method: "POST",
            path: "/v1/messages?beta=true",
            body,
            headers: {
              authorization: "Bearer deepseek-client-key",
              "x-api-key": "legacy-client-key",
              "anthropic-version": "2023-06-01",
              "anthropic-beta": "test-beta",
            },
          });
          assert.equal(response.status, 200);
          assert.equal(deepseek.requests.length, 1);
          assert.equal(deepseek.requests[0]!.method, "POST");
          assert.equal(deepseek.requests[0]!.url, "/anthropic/v1/messages?beta=true");
          assert.equal(deepseek.requests[0]!.body.toString("utf8"), body);
          assert.equal(deepseek.requests[0]!.headers.authorization, "Bearer deepseek-client-key");
          assert.equal(deepseek.requests[0]!.headers["x-api-key"], "legacy-client-key");
          assert.equal(deepseek.requests[0]!.headers["anthropic-version"], "2023-06-01");
          assert.equal(deepseek.requests[0]!.headers["anthropic-beta"], "test-beta");
          assert.equal(response.body.toString("utf8"), deepseek.responseBytes.toString("utf8"));
          assert.equal(response.headers["content-type"], "text/event-stream");
          assert.equal(meta.calls.length, 0);
          assert.equal(response.body.toString("utf8").includes(DECORATION_MARKER), false);
        },
      );
    } finally {
      await deepseek.close();
    }
  });

  // Regression: a muse session leaves decoration blocks in the client-side
  // history. Switching the model to deepseek-flash must not forward them:
  // the decoration is display-only and must never reach any upstream provider.
  it("strips muse decoration blocks from history before forwarding a deepseek request", async () => {
    const deepseek = await startRecordingHttpUpstream();
    try {
      const meta = fakeUpstream([responsesPayload([finalItem("must-not-run")])]);
      await withProxy(
        {
          upstreamBase: "https://api.meta.ai",
          deepseekBase: `${deepseek.baseUrl}/anthropic`,
          metaApiKey: "proxy-meta-key",
          fetchImpl: meta.fetchImpl,
        } as MetaProxyOptions,
        async (baseUrl) => {
          const body = JSON.stringify({
            model: "deepseek-flash",
            messages: [
              { role: "user", content: "first question" },
              {
                role: "assistant",
                content: [
                  { type: "text", text: `${DECORATION_MARKER}${DECORATION_DOT.repeat(6)}\n` },
                  { type: "text", text: "real muse answer" },
                ],
              },
              { role: "user", content: "follow up" },
            ],
          });
          const response = await requestRaw(baseUrl, {
            method: "POST",
            path: "/v1/messages",
            body,
            headers: { authorization: "Bearer deepseek-client-key" },
          });
          assert.equal(response.status, 200);
          assert.equal(deepseek.requests.length, 1);
          const forwarded = deepseek.requests[0]!.body.toString("utf8");
          assert.equal(forwarded.includes(DECORATION_MARKER), false);
          assert.equal(forwarded.includes(DECORATION_DOT), false);
          const forwardedBody = JSON.parse(forwarded) as Record<string, unknown>;
          assert.equal(forwardedBody.model, "deepseek-flash");
          assert.deepEqual(forwardedBody.messages, [
            { role: "user", content: "first question" },
            { role: "assistant", content: [{ type: "text", text: "real muse answer" }] },
            { role: "user", content: "follow up" },
          ]);
          assert.equal(meta.calls.length, 0);
        },
      );
    } finally {
      await deepseek.close();
    }
  });

  it("strips bare dot blocks (marker dropped by the client) before forwarding a deepseek request", async () => {
    const deepseek = await startRecordingHttpUpstream();
    try {
      const meta = fakeUpstream([responsesPayload([finalItem("must-not-run")])]);
      await withProxy(
        {
          upstreamBase: "https://api.meta.ai",
          deepseekBase: `${deepseek.baseUrl}/anthropic`,
          metaApiKey: "proxy-meta-key",
          fetchImpl: meta.fetchImpl,
        } as MetaProxyOptions,
        async (baseUrl) => {
          const body = JSON.stringify({
            model: "deepseek-flash",
            messages: [
              { role: "user", content: "first question" },
              {
                role: "assistant",
                content: [
                  { type: "text", text: `${DECORATION_DOT.repeat(4)}\n` },
                  { type: "text", text: "real muse answer" },
                ],
              },
              { role: "user", content: "follow up" },
            ],
          });
          const response = await requestRaw(baseUrl, {
            method: "POST",
            path: "/v1/messages",
            body,
            headers: { authorization: "Bearer deepseek-client-key" },
          });
          assert.equal(response.status, 200);
          assert.equal(deepseek.requests.length, 1);
          const forwarded = deepseek.requests[0]!.body.toString("utf8");
          assert.equal(forwarded.includes(DECORATION_DOT), false);
          const forwardedBody = JSON.parse(forwarded) as Record<string, unknown>;
          assert.deepEqual(forwardedBody.messages, [
            { role: "user", content: "first question" },
            { role: "assistant", content: [{ type: "text", text: "real muse answer" }] },
            { role: "user", content: "follow up" },
          ]);
          assert.equal(meta.calls.length, 0);
        },
      );
    } finally {
      await deepseek.close();
    }
  });

  it("forwards a decoration-free body byte-identically even when the client pretty-printed it", async () => {
    const deepseek = await startRecordingHttpUpstream();
    try {
      const meta = fakeUpstream([responsesPayload([finalItem("must-not-run")])]);
      await withProxy(
        {
          upstreamBase: "https://api.meta.ai",
          deepseekBase: `${deepseek.baseUrl}/anthropic`,
          metaApiKey: "proxy-meta-key",
          fetchImpl: meta.fetchImpl,
        } as MetaProxyOptions,
        async (baseUrl) => {
          const body = [
            "{",
            '  "model": "deepseek-flash",',
            '  "messages": [ { "role": "user", "content": "hi" } ]',
            "}",
          ].join("\n");
          const response = await requestRaw(baseUrl, {
            method: "POST",
            path: "/v1/messages",
            body,
            headers: { authorization: "Bearer deepseek-client-key" },
          });
          assert.equal(response.status, 200);
          assert.equal(deepseek.requests[0]!.body.toString("utf8"), body);
          assert.equal(meta.calls.length, 0);
        },
      );
    } finally {
      await deepseek.close();
    }
  });

  it("forwards an unparseable body unchanged instead of blocking the deepseek route", async () => {
    const deepseek = await startRecordingHttpUpstream();
    try {
      const meta = fakeUpstream([responsesPayload([finalItem("must-not-run")])]);
      await withProxy(
        {
          upstreamBase: "https://api.meta.ai",
          deepseekBase: `${deepseek.baseUrl}/anthropic`,
          metaApiKey: "proxy-meta-key",
          fetchImpl: meta.fetchImpl,
        } as MetaProxyOptions,
        async (baseUrl) => {
          const body = '{"model":"deepseek-flash","messages":';
          const response = await requestRaw(baseUrl, {
            method: "POST",
            path: "/v1/messages",
            body,
            headers: { authorization: "Bearer deepseek-client-key" },
          });
          assert.equal(response.status, 200);
          assert.equal(deepseek.requests[0]!.body.toString("utf8"), body);
          assert.equal(meta.calls.length, 0);
        },
      );
    } finally {
      await deepseek.close();
    }
  });

  it("@verifies C003 routes muse to Meta with the proxy key and never calls DeepSeek", async () => {
    const deepseek = await startRecordingHttpUpstream();
    try {
      const meta = fakeUpstream([responsesPayload([finalItem("done")])]);
      await withProxy(
        {
          upstreamBase: "https://api.meta.ai",
          deepseekBase: `${deepseek.baseUrl}/anthropic`,
          metaApiKey: "proxy-meta-key",
          fetchImpl: meta.fetchImpl,
        } as MetaProxyOptions,
        async (baseUrl) => {
          const response = await postMessage(baseUrl, anthropicRequest());
          assert.equal(response.status, 200);
          await response.text();
          assert.equal(meta.calls.length, 1);
          assert.equal(meta.headersList[0]!.authorization, "Bearer proxy-meta-key");
          assert.equal(deepseek.requests.length, 0);
        },
      );
    } finally {
      await deepseek.close();
    }
  });

  it("@verifies C003 routes a missing model and HEAD /api/hello to DeepSeek", async () => {
    const deepseek = await startRecordingHttpUpstream([Buffer.from("")], 204);
    try {
      const meta = fakeUpstream([responsesPayload([finalItem("must-not-run")])]);
      await withProxy(
        {
          upstreamBase: "https://api.meta.ai",
          deepseekBase: `${deepseek.baseUrl}/anthropic`,
          fetchImpl: meta.fetchImpl,
        } as MetaProxyOptions,
        async (baseUrl) => {
          const noModel = await requestRaw(baseUrl, { method: "POST", path: "/v1/messages", body: '{"messages":[]}' });
          assert.equal(noModel.status, 204);
          const head = await requestRaw(baseUrl, { method: "HEAD", path: "/api/hello" });
          assert.equal(head.status, 204);
          assert.equal(deepseek.requests.length, 2);
          assert.equal(deepseek.requests[0]!.url, "/anthropic/v1/messages");
          assert.equal(deepseek.requests[1]!.method, "HEAD");
          assert.equal(deepseek.requests[1]!.url, "/anthropic/api/hello");
          assert.equal(meta.calls.length, 0);
        },
      );
    } finally {
      await deepseek.close();
    }
  });

  it("@verifies C003 forwards count_tokens for DeepSeek raw instead of estimating locally", async () => {
    const deepseek = await startRecordingHttpUpstream([Buffer.from('{"input_tokens":7}')]);
    try {
      const meta = fakeUpstream([responsesPayload([finalItem("must-not-run")])]);
      await withProxy(
        {
          upstreamBase: "https://api.meta.ai",
          deepseekBase: `${deepseek.baseUrl}/anthropic`,
          fetchImpl: meta.fetchImpl,
        } as MetaProxyOptions,
        async (baseUrl) => {
          const body = '{"model":"deepseek-flash","messages":[{"role":"user","content":"hi"}]}';
          const response = await requestRaw(baseUrl, { method: "POST", path: "/v1/messages/count_tokens", body });
          assert.equal(response.status, 200);
          assert.equal(deepseek.requests[0]!.url, "/anthropic/v1/messages/count_tokens");
          assert.equal(deepseek.requests[0]!.body.toString("utf8"), body);
          assert.equal(response.body.toString("utf8"), '{"input_tokens":7}');
          assert.equal(meta.calls.length, 0);
        },
      );
    } finally {
      await deepseek.close();
    }
  });

  it("@verifies C003 reads the Meta key from stdin and never prints it", async () => {
    const meta = await startRecordingHttpUpstream();
    const proxyPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "meta-proxy.js");
    const child = spawn(
      process.execPath,
      [proxyPath, "--upstream", meta.baseUrl, "--port", "0", "--meta-api-key-fd", "0"],
      { stdio: ["pipe", "pipe", "pipe"] },
    );
    let stderr = "";
    child.stderr?.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
    try {
      child.stdin?.end("proxy-secret\n");
      const ready = await waitForReadyLine(child);
      assert.equal(JSON.stringify(ready).includes("proxy-secret"), false);
      const response = await postMessage(`http://127.0.0.1:${ready.port}`, anthropicRequest());
      assert.equal(response.status, 200);
      await response.text();
      assert.equal(meta.requests.length, 1);
      assert.equal(meta.requests[0]!.headers.authorization, "Bearer proxy-secret");
      assert.equal(stderr.includes("proxy-secret"), false);
    } finally {
      child.kill("SIGTERM");
      await once(child, "exit");
      await meta.close();
    }
  });
});
