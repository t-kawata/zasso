// meta-proxy.ts — a turn-coalescing Anthropic-to-Responses proxy for Meta.
//
// Why this exists: muse-ember-1.1 frequently emits a commentary text item
// and its tool call as separate Responses items. Meta's Anthropic-compatible
// endpoint flattens that shape and returns stop_reason "end_turn" whenever a
// response carries no tool_use block, so Claude Code ends the turn mid-work
// (measured end_turn with ~50 output tokens while the task was unfinished).
// This proxy speaks /v1/responses upstream instead: when a response is
// commentary-only, it appends that output to the input and asks again
// (bounded), then merges the pieces into one Anthropic response whose
// stop_reason is "tool_use". Genuine final answers pass through untouched.
//
// The proxy is key-transparent: it forwards the client's own credential
// (x-api-key or Authorization bearer) to Meta and never stores a secret.
// It binds loopback only and uses nothing beyond the Node standard library,
// so there is no dependency to install — a missing or too-old Node is the
// only environment failure, and the launcher reports it with the exact
// copy-paste remedy instead of failing silently.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** One upstream HTTP exchange against Meta's Responses endpoint. */
// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
export interface UpstreamResult {
  status: number;
  ok: boolean;
  text(): Promise<string>;
}

/** The slice of fetch the proxy depends on; tests inject a fake upstream. */
// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
export type UpstreamFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<UpstreamResult>;

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
export interface MetaProxyOptions {
  /** Meta base URL, with or without a trailing /v1 (default https://api.meta.ai). */
  upstreamBase: string;
  fetchImpl?: UpstreamFetch;
  /** Bound for the reasoning-item LRU that makes history replay lossless (default 512). */
  reasoningLruCapacity?: number;
}

/** Default capacity of the reasoning LRU; oldest entries evict with a warn-once line. */
const DEFAULT_REASONING_LRU_CAPACITY = 512;

/** Hard bound on upstream calls per client request: initial call plus one continuation. */
const MAX_UPSTREAM_CALLS = 2;

/** Anthropic request bodies from Claude Code carry full transcripts; 64 MiB is generous headroom. */
const MAX_BODY_BYTES = 64 * 1024 * 1024;

/** Fallback output bound when a client omits max_tokens (Anthropic requires it; be forgiving). */
const DEFAULT_MAX_OUTPUT_TOKENS = 8192;

const DEFAULT_MODEL = "muse-ember-1.1";

// --- Anthropic -> Responses conversion -------------------------------------

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
type JsonRecord = Record<string, unknown>;

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function asRecord(value: unknown): JsonRecord {
  return typeof value === "object" && value !== null ? (value as JsonRecord) : {};
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function textOfBlocks(content: unknown): string {
  if (typeof content === "string") return content;
  return asArray(content)
    .map((block) => {
      const record = asRecord(block);
      return record.type === "text" && typeof record.text === "string" ? record.text : "";
    })
    .filter((part) => part.length > 0)
    .join("\n");
}

/**
 * Tool-result output as text. Non-text parts (e.g. images inside a tool
 * result, which the Responses function_call_output shape cannot carry as
 * blocks) are warned once instead of being silently dropped.
 */
function textOfToolResult(content: unknown, ctx: ConversionContext): string {
  if (typeof content === "string") return content;
  const parts: string[] = [];
  for (const block of asArray(content)) {
    const record = asRecord(block);
    if (record.type === "text" && typeof record.text === "string") {
      parts.push(record.text);
    } else {
      ctx.warnOnce(`meta-proxy: dropping non-text block in tool_result content (type ${String(record.type)})`);
    }
  }
  return parts.filter((part) => part.length > 0).join("\n");
}

/** Claude Code appends "[1m]" for the 1M window; the Responses API rejects that spelling. */
// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function stripContextTag(model: string): string {
  return model.replace(/\[1m\]$/i, "");
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function convertToolChoice(choice: unknown): unknown {
  if (typeof choice === "string") {
    if (choice === "any") return "required";
    return choice;
  }
  const record = asRecord(choice);
  if (record.type === "tool" && typeof record.name === "string") {
    return { type: "function", name: record.name };
  }
  if (record.type === "auto" || record.type === "any" || record.type === "none") {
    return record.type === "any" ? "required" : record.type;
  }
  return "auto";
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
interface ConversionContext {
  warnOnce(message: string): void;
  /** Store one upstream reasoning item and return the key later replayed as the thinking block's signature. */
  rememberReasoning(item: JsonRecord): string;
  /** Recover the stored reasoning item for a replayed thinking-block signature, or null on miss. */
  restoreReasoning(signature: string): JsonRecord | null;
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
/**
 * Convert one user message into Responses input items. Tool results become
 * top-level function_call_output items (never nested in a user content
 * array — the upstream rejects that shape); surrounding text/image parts
 * keep their relative order in user items between them.
 */
function userInputItems(content: unknown, ctx: ConversionContext): JsonRecord[] {
  if (typeof content === "string") {
    return [{ role: "user", content: [{ type: "input_text", text: content }] }];
  }
  const items: JsonRecord[] = [];
  let pendingParts: JsonRecord[] = [];
  const flushPending = (): void => {
    if (pendingParts.length > 0) {
      items.push({ role: "user", content: pendingParts });
      pendingParts = [];
    }
  };
  for (const block of asArray(content)) {
    const record = asRecord(block);
    if (record.type === "text") {
      pendingParts.push({ type: "input_text", text: String(record.text ?? "") });
    } else if (record.type === "tool_result") {
      flushPending();
      items.push({
        type: "function_call_output",
        call_id: String(record.tool_use_id ?? ""),
        output: textOfToolResult(record.content, ctx),
      });
    } else if (record.type === "image") {
      const source = asRecord(record.source);
      if (source.type === "base64" && typeof source.data === "string") {
        pendingParts.push({
          type: "input_image",
          image_url: `data:${String(source.media_type ?? "image/png")};base64,${source.data}`,
        });
      } else {
        ctx.warnOnce("meta-proxy: dropping a non-base64 image block in user content");
      }
    } else {
      ctx.warnOnce(`meta-proxy: dropping unsupported user content block type ${String(record.type)}`);
    }
  }
  flushPending();
  return items;
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function assistantItems(content: unknown, ctx: ConversionContext): JsonRecord[] {
  if (typeof content === "string") {
    return content.length > 0
      ? [{ type: "message", role: "assistant", content: [{ type: "output_text", text: content }] }]
      : [];
  }
  // Items are emitted in block order so replayed history keeps the exact
  // sequence the upstream produced. Reasoning is restored from the LRU by
  // thinking-block signature instead of being dropped; a miss (evicted, or
  // a proxy restart) warns once and drops only that block.
  const items: JsonRecord[] = [];
  const appendText = (text: string): void => {
    const last = items[items.length - 1];
    if (last?.type === "message" && Array.isArray(last.content)) {
      (last.content as JsonRecord[]).push({ type: "output_text", text });
    } else {
      items.push({ type: "message", role: "assistant", content: [{ type: "output_text", text }] });
    }
  };
  for (const block of asArray(content)) {
    const record = asRecord(block);
    if (record.type === "text" && typeof record.text === "string") {
      appendText(record.text);
    } else if (record.type === "tool_use") {
      items.push({
        type: "function_call",
        call_id: String(record.id ?? ""),
        name: String(record.name ?? ""),
        arguments: JSON.stringify(record.input ?? {}),
      });
    } else if (record.type === "thinking") {
      const signature = typeof record.signature === "string" ? record.signature : "";
      const restored = signature.length > 0 ? ctx.restoreReasoning(signature) : null;
      if (restored !== null) {
        items.push(restored);
      } else {
        ctx.warnOnce(`meta-proxy: reasoning block signature ${signature} not in LRU (evicted or proxy restarted); dropping that block`);
      }
    } else if (record.type === "redacted_thinking") {
      ctx.warnOnce("meta-proxy: dropping redacted_thinking block not produced by this proxy");
    } else {
      ctx.warnOnce(`meta-proxy: dropping unsupported assistant content block type ${String(record.type)}`);
    }
  }
  return items;
}

/** Convert one Anthropic Messages request body into a Responses request body. */
export function anthropicToResponsesRequest(
  body: JsonRecord,
  ctx: ConversionContext,
): JsonRecord {
  const input: JsonRecord[] = [];
  // Claude Code may carry system text both as the top-level system field and
  // as role:"system" messages; both are instructions and neither may be
  // dropped (dropping the message form was measured live in the gaia E2E).
  const systemParts: string[] = [];
  const topLevelSystem = textOfBlocks(body.system);
  if (topLevelSystem.length > 0) systemParts.push(topLevelSystem);
  for (const message of asArray(body.messages)) {
    const record = asRecord(message);
    if (record.role === "user") {
      input.push(...userInputItems(record.content, ctx));
    } else if (record.role === "assistant") {
      input.push(...assistantItems(record.content, ctx));
    } else if (record.role === "system") {
      const text = textOfBlocks(record.content);
      if (text.length > 0) systemParts.push(text);
    } else {
      ctx.warnOnce(`meta-proxy: dropping message with unsupported role ${String(record.role)}`);
    }
  }
  const tools: JsonRecord[] = [];
  for (const tool of asArray(body.tools)) {
    const record = asRecord(tool);
    if (typeof record.name !== "string") {
      ctx.warnOnce("meta-proxy: dropping tool without a name");
      continue;
    }
    if (record.type !== undefined && record.type !== "custom") {
      ctx.warnOnce(`meta-proxy: dropping non-function tool ${String(record.name)} (${String(record.type)})`);
      continue;
    }
    tools.push({
      type: "function",
      name: record.name,
      description: typeof record.description === "string" ? record.description : "",
      parameters: asRecord(record.input_schema),
    });
  }
  const maxTokens = typeof body.max_tokens === "number" ? body.max_tokens : DEFAULT_MAX_OUTPUT_TOKENS;
  const request: JsonRecord = {
    model: stripContextTag(typeof body.model === "string" ? body.model : DEFAULT_MODEL),
    stream: false,
    max_output_tokens: maxTokens,
    input,
  };
  if (systemParts.length > 0) request.instructions = systemParts.join("\n");
  if (tools.length > 0) {
    request.tools = tools;
    request.tool_choice = convertToolChoice(body.tool_choice);
  }
  if (typeof body.temperature === "number") request.temperature = body.temperature;
  if (typeof body.top_p === "number") request.top_p = body.top_p;
  // Metadata is forwarded verbatim when string-valued (the Responses shape);
  // non-string values have no equivalent and warn once instead of vanishing.
  const metadata = asRecord(body.metadata);
  const metadataEntries = Object.entries(metadata).filter(([, value]) => typeof value === "string");
  if (metadataEntries.length > 0) {
    request.metadata = Object.fromEntries(metadataEntries);
  }
  if (metadataEntries.length < Object.keys(metadata).length) {
    ctx.warnOnce("meta-proxy: dropping non-string metadata entries");
  }
  return request;
}

// --- Responses -> Anthropic conversion --------------------------------------

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
interface CollectedResponse {
  /** Anthropic content blocks in exact upstream item order (thinking/text/tool_use). */
  blocks: JsonRecord[];
  hasCommentary: boolean;
  hasFunctionCall: boolean;
  output: unknown[];
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  hasCacheReadTokens: boolean;
  responseId: string;
  model: string;
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function collectResponsesItems(payload: JsonRecord, ctx: ConversionContext): CollectedResponse {
  const collected: CollectedResponse = {
    blocks: [],
    hasCommentary: false,
    hasFunctionCall: false,
    output: asArray(payload.output),
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    hasCacheReadTokens: false,
    responseId: typeof payload.id === "string" ? payload.id : "",
    model: typeof payload.model === "string" ? payload.model : DEFAULT_MODEL,
  };
  for (const item of collected.output) {
    const record = asRecord(item);
    if (record.type === "reasoning") {
      // Reasoning surfaces downstream as a thinking block whose signature is
      // the LRU key, so the client's replay can restore this exact item.
      const signature = ctx.rememberReasoning(record);
      const summaryText = asArray(record.summary)
        .map((part) => {
          const summary = asRecord(part);
          return typeof summary.text === "string" ? summary.text : "";
        })
        .filter((part) => part.length > 0)
        .join("\n");
      collected.blocks.push({ type: "thinking", thinking: summaryText, signature });
    } else if (record.type === "message") {
      const phase = typeof record.phase === "string" ? record.phase : "";
      if (phase === "commentary") collected.hasCommentary = true;
      for (const part of asArray(record.content)) {
        const content = asRecord(part);
        if (content.type === "output_text" && typeof content.text === "string") {
          collected.blocks.push({ type: "text", text: content.text });
        } else {
          ctx.warnOnce(`meta-proxy: dropping unknown message content type ${String(content.type)}`);
        }
      }
    } else if (record.type === "function_call") {
      collected.hasFunctionCall = true;
      collected.blocks.push({
        type: "tool_use",
        id: String(record.call_id ?? ""),
        name: String(record.name ?? ""),
        input: parseToolArguments(String(record.arguments ?? "{}"), ctx.warnOnce),
      });
    } else {
      ctx.warnOnce(`meta-proxy: dropping unknown upstream item type ${String(record.type)}`);
    }
  }
  const usage = asRecord(payload.usage);
  collected.inputTokens = numberOrZero(usage.input_tokens);
  collected.outputTokens = numberOrZero(usage.output_tokens);
  const cachedTokens = asRecord(usage.input_tokens_details).cached_tokens;
  collected.hasCacheReadTokens = typeof cachedTokens === "number";
  collected.cacheReadTokens = numberOrZero(cachedTokens);
  return collected;
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function numberOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
interface AnthropicMessage {
  id: string;
  type: "message";
  role: "assistant";
  model: string;
  content: JsonRecord[];
  stop_reason: "tool_use" | "end_turn";
  stop_sequence: null;
  usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number };
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function parseToolArguments(raw: string, warn: (message: string) => void): JsonRecord {
  try {
    const parsed: unknown = JSON.parse(raw);
    return asRecord(parsed);
  } catch {
    warn(`meta-proxy: unparseable tool arguments from upstream: ${raw.slice(0, 200)}`);
    return {};
  }
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function buildAnthropicMessage(parts: CollectedResponse[]): AnthropicMessage {
  // Blocks keep upstream order across every coalesced response; nothing is
  // regrouped, and usage carries only fields the upstream actually sent.
  const content: JsonRecord[] = parts.flatMap((part) => part.blocks);
  const last = parts[parts.length - 1]!;
  const messageIdSource = last.responseId.replace(/^resp_/, "msg_");
  const usage: AnthropicMessage["usage"] = {
    input_tokens: last.inputTokens,
    output_tokens: parts.reduce((sum, part) => sum + part.outputTokens, 0),
  };
  if (last.hasCacheReadTokens) usage.cache_read_input_tokens = last.cacheReadTokens;
  return {
    id: messageIdSource.length > 0 ? messageIdSource : "msg_meta_proxy",
    type: "message",
    role: "assistant",
    model: last.model,
    content,
    stop_reason: parts.some((part) => part.hasFunctionCall) ? "tool_use" : "end_turn",
    stop_sequence: null,
    usage,
  };
}

// --- SSE synthesis ------------------------------------------------------------

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function sseEvent(event: string, data: JsonRecord): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** Emit one complete AnthropicMessage as an SSE stream, block by block. */
export function writeAnthropicSse(message: AnthropicMessage, write: (chunk: string) => void): void {
  write(sseEvent("message_start", {
    type: "message_start",
    message: {
      id: message.id,
      type: "message",
      role: "assistant",
      model: message.model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: message.usage.input_tokens, output_tokens: 1 },
    },
  }));
  message.content.forEach((block, index) => {
    if (block.type === "text") {
      write(sseEvent("content_block_start", { type: "content_block_start", index, content_block: { type: "text", text: "" } }));
      write(sseEvent("content_block_delta", { type: "content_block_delta", index, delta: { type: "text_delta", text: String(block.text ?? "") } }));
    } else if (block.type === "thinking") {
      write(sseEvent("content_block_start", {
        type: "content_block_start",
        index,
        content_block: { type: "thinking", thinking: "", signature: String(block.signature ?? "") },
      }));
      write(sseEvent("content_block_delta", {
        type: "content_block_delta",
        index,
        delta: { type: "thinking_delta", thinking: String(block.thinking ?? "") },
      }));
    } else {
      write(sseEvent("content_block_start", {
        type: "content_block_start",
        index,
        content_block: { type: "tool_use", id: block.id, name: block.name, input: {} },
      }));
      write(sseEvent("content_block_delta", {
        type: "content_block_delta",
        index,
        delta: { type: "input_json_delta", partial_json: JSON.stringify(block.input ?? {}) },
      }));
    }
    write(sseEvent("content_block_stop", { type: "content_block_stop", index }));
  });
  write(sseEvent("message_delta", {
    type: "message_delta",
    delta: { stop_reason: message.stop_reason, stop_sequence: null },
    usage: { output_tokens: message.usage.output_tokens },
  }));
  write(sseEvent("message_stop", { type: "message_stop" }));
}

// --- HTTP server ---------------------------------------------------------------

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function upstreamUrl(upstreamBase: string): string {
  const trimmed = upstreamBase.replace(/\/+$/, "");
  return trimmed.endsWith("/v1") ? `${trimmed}/responses` : `${trimmed}/v1/responses`;
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function anthropicError(type: string, message: string): JsonRecord {
  return { type: "error", error: { type, message } };
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function errorTypeForStatus(status: number): string {
  if (status === 401 || status === 403) return "authentication_error";
  if (status === 404) return "not_found_error";
  if (status === 429) return "rate_limit_error";
  if (status >= 500) return "api_error";
  return "invalid_request_error";
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const defaultFetch: UpstreamFetch = async (url, init) => {
  const res = await fetch(url, { method: init.method, headers: init.headers, body: init.body });
  return { status: res.status, ok: res.ok, text: () => res.text() };
};

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function bearerFrom(headers: http.IncomingHttpHeaders): string {
  // Bearer wins over x-api-key: Claude Code sends the auth token as Bearer
  // (ANTHROPIC_AUTH_TOKEN setups) while x-api-key may carry a stale or
  // placeholder value — measured live, forwarding the placeholder yields
  // upstream 401 while the bearer token succeeds.
  const authorization = headers.authorization;
  if (typeof authorization === "string" && authorization.toLowerCase().startsWith("bearer ")) {
    const token = authorization.slice("bearer ".length).trim();
    if (token.length > 0) return token;
  }
  const apiKey = headers["x-api-key"];
  if (typeof apiKey === "string" && apiKey.length > 0) return apiKey;
  return "";
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function estimateTokens(body: JsonRecord): number {
  let chars = textOfBlocks(body.system).length;
  for (const message of asArray(body.messages)) {
    const record = asRecord(message);
    chars += textOfBlocks(record.content).length + JSON.stringify(record.content ?? "").length;
  }
  for (const tool of asArray(body.tools)) chars += JSON.stringify(tool).length;
  return Math.max(1, Math.ceil(chars / 4));
}

/** Run the upstream conversation, coalescing commentary-only responses into one turn. */
// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
async function runUpstreamTurn(
  initialRequest: JsonRecord,
  options: Required<MetaProxyOptions>,
  ctx: ConversionContext,
  apiKey: string,
): Promise<{ message: AnthropicMessage } | { errorStatus: number; errorBody: JsonRecord }> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (apiKey.length > 0) headers.authorization = `Bearer ${apiKey}`;
  const url = upstreamUrl(options.upstreamBase);
  const request: JsonRecord = { ...initialRequest };
  const parts: CollectedResponse[] = [];
  for (let call = 0; call < MAX_UPSTREAM_CALLS; call += 1) {
    let result: UpstreamResult;
    try {
      result = await options.fetchImpl(url, {
        method: "POST",
        headers,
        body: JSON.stringify(request),
      });
    } catch (error) {
      ctx.warnOnce(`meta-proxy: upstream request failed: ${error instanceof Error ? error.message : String(error)}`);
      return { errorStatus: 502, errorBody: anthropicError("api_error", "meta proxy could not reach the upstream endpoint") };
    }
    const raw = await result.text();
    let payload: JsonRecord;
    try {
      payload = asRecord(JSON.parse(raw) as unknown);
    } catch {
      return { errorStatus: 502, errorBody: anthropicError("api_error", "upstream returned a non-JSON response") };
    }
    // A completed Responses payload carries an explicit "error": null field;
    // only a non-null error object is a failure.
    if (!result.ok || (payload.error !== undefined && payload.error !== null)) {
      const upstreamError = asRecord(payload.error);
      const message = typeof upstreamError.message === "string"
        ? upstreamError.message
        : `upstream request failed with status ${result.status}`;
      return { errorStatus: result.status || 502, errorBody: anthropicError(errorTypeForStatus(result.status), message) };
    }
    const collected = collectResponsesItems(payload, ctx);
    parts.push(collected);
    const canContinue =
      call < MAX_UPSTREAM_CALLS - 1 &&
      !collected.hasFunctionCall &&
      collected.hasCommentary;
    if (!canContinue) break;
    // Continue the same generation: the commentary output becomes input, so
    // the model proceeds to its tool call instead of yielding the turn.
    request.input = [...asArray(request.input), ...collected.output];
  }
  return { message: buildAnthropicMessage(parts) };
}

export function createMetaProxyServer(options: MetaProxyOptions): http.Server {
  const resolved: Required<MetaProxyOptions> = {
    upstreamBase: options.upstreamBase,
    fetchImpl: options.fetchImpl ?? defaultFetch,
    reasoningLruCapacity: options.reasoningLruCapacity ?? DEFAULT_REASONING_LRU_CAPACITY,
  };
  const warned = new Set<string>();
  const warn = (message: string): void => {
    if (warned.has(message)) return;
    warned.add(message);
    process.stderr.write(`[meta-proxy] ${message}\n`);
  };
  // Reasoning items are kept verbatim so a later replay restores the exact
  // upstream item instead of dropping the model's reasoning (R6). The
  // thinking block handed downstream carries the LRU key as its signature;
  // bounded capacity keeps memory flat, evictions warn once per entry.
  const reasoningByKey = new Map<string, JsonRecord>();
  let generatedReasoningCounter = 0;
  const ctx: ConversionContext = {
    warnOnce: warn,
    rememberReasoning: (item) => {
      const key = typeof item.id === "string" && item.id.length > 0
        ? item.id
        : `rs_proxy_${generatedReasoningCounter++}`;
      reasoningByKey.delete(key);
      reasoningByKey.set(key, item);
      while (reasoningByKey.size > resolved.reasoningLruCapacity) {
        const oldest = reasoningByKey.keys().next().value;
        if (oldest === undefined) break;
        reasoningByKey.delete(oldest);
        warn(`meta-proxy: reasoning LRU evicted entry ${oldest} at capacity ${resolved.reasoningLruCapacity}`);
      }
      return key;
    },
    restoreReasoning: (signature) => reasoningByKey.get(signature) ?? null,
  };

  const server = http.createServer((req, res) => {
    void handleRequest(req, res).catch((error: unknown) => {
      warn(`meta-proxy: unhandled request error: ${error instanceof Error ? error.message : String(error)}`);
      if (!res.headersSent) {
        res.writeHead(500, { "content-type": "application/json" });
        res.end(JSON.stringify(anthropicError("api_error", "meta proxy internal error")));
      } else {
        res.destroy();
      }
    });
  });

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
  async function handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const pathname = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
    if (req.method === "GET" && pathname === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (req.method !== "POST" || (pathname !== "/v1/messages" && pathname !== "/v1/messages/count_tokens")) {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify(anthropicError("not_found_error", `no route for ${req.method ?? ""} ${pathname}`)));
      return;
    }
    let parsed: JsonRecord;
    try {
      parsed = asRecord(JSON.parse(await readBody(req)) as unknown);
    } catch {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify(anthropicError("invalid_request_error", "request body is not valid JSON")));
      return;
    }
    if (pathname === "/v1/messages/count_tokens") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ input_tokens: estimateTokens(parsed) }));
      return;
    }
    const upstreamRequest = anthropicToResponsesRequest(parsed, ctx);
    const outcome = await runUpstreamTurn(upstreamRequest, resolved, ctx, bearerFrom(req.headers));
    if ("errorBody" in outcome) {
      res.writeHead(outcome.errorStatus, { "content-type": "application/json" });
      res.end(JSON.stringify(outcome.errorBody));
      return;
    }
    if (parsed.stream === true) {
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      writeAnthropicSse(outcome.message, (chunk) => res.write(chunk));
      res.end();
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(outcome.message));
  }

  return server;
}

// --- Standalone entry point -----------------------------------------------------

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
interface ProxyCliOptions {
  port: number;
  upstream: string;
  host: string;
  watchParent: number | null;
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function parseProxyCli(argv: string[]): ProxyCliOptions {
  const options: ProxyCliOptions = { port: 0, upstream: "https://api.meta.ai", host: "127.0.0.1", watchParent: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    const next = (): string => {
      const value = argv[i + 1];
      if (value === undefined) throw new Error(`${arg} requires a value`);
      i += 1;
      return value;
    };
    if (arg === "--port") options.port = Number.parseInt(next(), 10);
    else if (arg === "--upstream") options.upstream = next();
    else if (arg === "--host") options.host = next();
    else if (arg === "--watch-parent") options.watchParent = Number.parseInt(next(), 10);
    else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
async function runProxyMain(argv: string[]): Promise<void> {
  const options = parseProxyCli(argv);
  const server = createMetaProxyServer({ upstreamBase: options.upstream });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, options.host, () => resolve());
  });
  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : options.port;

  let stopped = false;
  const shutdown = (): void => {
    if (stopped) return;
    stopped = true;
    server.close(() => process.exit(0));
    // A stuck keep-alive socket must not hold the proxy (or its parent) open.
    setTimeout(() => process.exit(0), 1500).unref();
  };
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) {
    process.on(signal, shutdown);
  }
  if (options.watchParent !== null) {
    // The launcher owns this process: if it dies (even by SIGKILL, which no
    // trap can catch), the proxy follows instead of lingering as a zombie.
    const watcher = setInterval(() => {
      if (process.ppid !== options.watchParent) shutdown();
    }, 1000);
    watcher.unref();
  }
  process.stdout.write(`${JSON.stringify({ ready: true, port, pid: process.pid })}\n`);
}

// --- Parent-side launcher (used by conver) ---------------------------------------

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
export interface StartedMetaProxy {
  port: number;
  child: ChildProcess;
  stop(): void;
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
export interface StartMetaProxyOptions {
  upstream: string;
  /** Standalone proxy bundle; defaults to meta-proxy.js beside this module. */
  proxyPath?: string;
  timeoutMs?: number;
}

/** Exact copy-paste commands that put a working proxy bundle beside conver.js. */
export function metaProxyRemedyCommands(proxyPath: string): string {
  let cursor = path.dirname(path.resolve(proxyPath));
  let repoRoot: string | null = null;
  for (let depth = 0; depth < 8; depth += 1) {
    if (existsSync(path.join(cursor, "scripts", "build-conver.mjs"))) {
      repoRoot = cursor;
      break;
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  const lines = [
    "meta-proxy.js is missing next to conver.js, so the muse-mode proxy cannot start.",
    "Run these commands (complete, copy-paste ready), then re-run:",
    "",
    "  node --version    # Node >= 22 required",
  ];
  if (repoRoot !== null) {
    lines.push(
      `  cd ${JSON.stringify(repoRoot)} && node scripts/build-conver.mjs --outfile=dist/conver.js && cp dist/conver.js dist/meta-proxy.js .claude/scripts/conver/`,
    );
  } else {
    lines.push(
      `  # rebuild conver from its source repository, then copy both bundles beside this conver.js:`,
      `  cp dist/conver.js dist/meta-proxy.js ${JSON.stringify(path.dirname(path.resolve(proxyPath)))}/`,
    );
  }
  return lines.join("\n");
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function defaultProxyPath(): string {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), "meta-proxy.js");
}

/**
 * Start the standalone proxy as a child process and wait for its ready line.
 * The child also watches this process and exits on its own if the parent
 * dies without a chance to stop it, so no zombie can outlive conver.
 */
export async function startMetaProxy(options: StartMetaProxyOptions): Promise<StartedMetaProxy> {
  const proxyPath = options.proxyPath ?? defaultProxyPath();
  if (!existsSync(proxyPath)) {
    throw new Error(metaProxyRemedyCommands(proxyPath));
  }
  const timeoutMs = options.timeoutMs ?? 15000;
  const child = spawn(
    process.execPath,
    [proxyPath, "--upstream", options.upstream, "--watch-parent", String(process.pid)],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let stderrTail = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    stderrTail = (stderrTail + chunk.toString()).slice(-2000);
    process.stderr.write(chunk);
  });
  const port = await new Promise<number>((resolve, reject) => {
    let buffer = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`meta proxy did not become ready within ${timeoutMs}ms.\n${metaProxyRemedyCommands(proxyPath)}`));
    }, timeoutMs);
    timer.unref();
    child.stdout?.on("data", (chunk: Buffer) => {
      buffer += chunk.toString();
      const newline = buffer.indexOf("\n");
      if (newline < 0) return;
      try {
        const parsed = JSON.parse(buffer.slice(0, newline)) as JsonRecord;
        if (parsed.ready === true && typeof parsed.port === "number") {
          clearTimeout(timer);
          resolve(parsed.port);
        }
      } catch {
        // Keep buffering; only the JSON ready line counts.
      }
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(
        `meta proxy exited before becoming ready (code=${String(code)}).\n${stderrTail}\n${metaProxyRemedyCommands(proxyPath)}`,
      ));
    });
  });
  let killTimer: ReturnType<typeof setTimeout> | null = null;
  const stop = (): void => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill("SIGTERM");
    if (killTimer !== null) clearTimeout(killTimer);
    killTimer = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }, 1500);
    killTimer.unref();
  };
  return { port, child, stop };
}

// Standalone entry only when this file itself is the invoked script. The
// basename check matters in the conver bundle: esbuild inlines this module
// into conver.js, where import.meta.url equals argv[1] (conver.js) and a
// URL-only guard would wrongly start the proxy main inside conver.
const invokedDirectly =
  process.argv[1] !== undefined &&
  path.basename(process.argv[1]).startsWith("meta-proxy") &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (invokedDirectly) {
  runProxyMain(process.argv.slice(2)).catch((error: unknown) => {
    process.stderr.write(`[meta-proxy] fatal: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
}
