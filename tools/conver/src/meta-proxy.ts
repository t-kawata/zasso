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
// On the Meta branch the proxy uses the proxy-only Meta credential when the
// launcher supplies one (delivered on an inherited FD) and otherwise falls
// back to the client's bearer/x-api-key. The key stays in memory and is never
// logged. Non-muse models are forwarded to DeepSeek with the client
// credential untouched; the only body change is the removal of decoration
// blocks a muse turn left in the client history, so no provider ever receives
// display-only bytes (PX-499 invariant). The proxy binds loopback only and uses nothing
// beyond the Node standard library,
// so there is no dependency to install — a missing or too-old Node is the
// only environment failure, and the launcher reports it with the exact
// copy-paste remedy instead of failing silently.
import { spawn, type ChildProcess } from "node:child_process";
import { close as closeFd, existsSync, read as readFd } from "node:fs";
import http from "node:http";
import https from "node:https";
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
// [::TICKET::] PX-497, PX-498, PX-499, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498|PX-499|PX-500)' --for-spec --no-implementation-order`.
export type UpstreamFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<UpstreamResult>;

// [::TICKET::] PX-497, PX-498, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498|PX-500)' --for-spec --no-implementation-order`.
export interface MetaProxyOptions {
  /** Meta base URL, with or without a trailing /v1 (default https://api.meta.ai). */
  upstreamBase: string;
  /**
   * PX-500: DeepSeek Anthropic-compatible base for literal pass-through.
   * Empty disables routing and keeps the legacy Meta-only behavior.
   */
  deepseekBase?: string;
  /**
   * PX-500: Meta credential used only on the Meta branch. Empty falls back to
   * the client's own bearer/x-api-key (legacy single-key behavior).
   */
  metaApiKey?: string;
  fetchImpl?: UpstreamFetch;
  /** Bound for the reasoning-item LRU that makes history replay lossless (default 512). */
  reasoningLruCapacity?: number;
  /**
   * PX-498: fallback effort intent (from CLAUDE_CODE_EFFORT_LEVEL at the
   * process boundary) used only when the request itself carries no effort
   * source. Never invented when absent.
   */
  defaultEffort?: string;
}

/** Effort levels Meta's Responses API accepts verbatim (PX-498 R16/R18). */
export const VALID_EFFORTS: ReadonlySet<string> = new Set([
  "minimal", "low", "medium", "high", "xhigh", "max",
]);

/** Minimum output budget for deep effort so reasoning cannot starve the tool call JSON. */
const EFFORT_FLOOR_TOKENS = 32768;

/** muse-ember-1.1 maximum output tokens; client values above it cannot be honored upstream. */
const MODEL_MAX_OUTPUT_TOKENS = 524288;

/** Legacy Anthropic thinking budgets at/above these thresholds convert to deep effort. */
const THINKING_BUDGET_MAX = 32768;
const THINKING_BUDGET_XHIGH = 8192;
const THINKING_BUDGET_HIGH = 4096;
const THINKING_BUDGET_MEDIUM = 1024;

/**
 * PX-498 enumerated non-content top-level fields: directives with no
 * Responses equivalent and no content semantics (R21). Anything not in
 * KNOWN_TOP_LEVEL_FIELDS or this set fails fast instead of vanishing.
 */
const ENUMERATED_HINT_FIELDS: ReadonlySet<string> = new Set(["context_management"]);

/** Anthropic top-level fields this proxy knows how to map or convert explicitly. */
const KNOWN_TOP_LEVEL_FIELDS: ReadonlySet<string> = new Set([
  "model", "messages", "system", "tools", "tool_choice", "max_tokens", "stream",
  "temperature", "top_p", "metadata", "output_config", "thinking", "stop_sequences",
]);

/**
 * Loss that must be visible, never silent (PX-498 R8): downstream-origin
 * conversion failures are HTTP 400; upstream-originated ones are explicit
 * 502s. The message names the offending shape but never payload content.
 */
// [::TICKET::] PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-498 --for-spec --no-implementation-order`.
export class ProxyConversionError extends Error {
  readonly status: number;
// [::TICKET::] PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-498 --for-spec --no-implementation-order`.
  constructor(message: string, status = 400) {
    super(message);
    this.name = "ProxyConversionError";
    this.status = status;
  }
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

/** PX-500: DeepSeek's Anthropic-compatible base, the pass-through target. */
const DEFAULT_DEEPSEEK_UPSTREAM = "https://api.deepseek.com/anthropic";

/** PX-500: only model names containing this marker take the Meta Responses path. */
const MUSE_MODEL_MARKER = "muse";

/**
 * PX-500: muse-ember-1.1 always runs at max reasoning effort. The operator
 * requirement is model-level, so the proxy enforces it upstream even when the
 * client (or the inherited effort default) asks for a lower level. DeepSeek
 * traffic is never touched and keeps the client's own effort.
 */
const MUSE_EFFORT = "max";

/** Read buffer for the inherited credential FD; one page is ample for a key. */
const API_KEY_READ_BUFFER_BYTES = 4096;

/** Transport-owned headers that must never cross the raw pass-through hop. */
const HOP_BY_HOP_HEADERS: ReadonlySet<string> = new Set([
  "connection", "keep-alive", "proxy-connection", "transfer-encoding", "te", "trailer", "upgrade",
]);

// --- PX-499 decoration constants ----------------------------------------------
// Safety contract (docs/PROXY-DECORATION-STREAMING.md SS1-SS4): the decoration
// is a protocol-normal text block, never a fabricated thinking block, and its
// invisible marker prefix lets the request sanitizer strip it before any
// upstream send. Upstream bytes therefore stay identical whether or not a
// decoration was rendered downstream.

/** Invisible prefix (ZWSP + ZWNJ + ZWJ + word joiner) marking proxy-injected decoration text. */
export const DECORATION_MARKER = String.fromCharCode(0x200b, 0x200c, 0x200d, 0x2060);

/** One dot appended per tick while the upstream turn is thinking. */
export const DECORATION_DOT = String.fromCharCode(0x25cf);

/** Tick cadence for decoration dots. */
export const DECORATION_TICK_MS = 1000;

/** One trailing line break separating the dot row from the real answer. */
export const DECORATION_SEPARATOR = "\n";

/** Block index the decoration occupies; real blocks shift by one. */
const DECORATION_BLOCK_INDEX = 0;

// --- Anthropic -> Responses conversion -------------------------------------

// [::TICKET::] PX-497, PX-498, PX-499, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498|PX-499|PX-500)' --for-spec --no-implementation-order`.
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
 * PX-498: tool-result output with every part preserved. Text-only results
 * keep the plain-string shape; image parts ride along as input_image
 * entries instead of being warned-and-dropped. Unknown part types fail
 * fast (R8) rather than vanishing.
 */
// [::TICKET::] PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-498 --for-spec --no-implementation-order`.
function toolResultOutput(content: unknown): string | JsonRecord[] {
  if (typeof content === "string") return content;
  const parts: JsonRecord[] = [];
  for (const block of asArray(content)) {
    const record = asRecord(block);
    if (record.type === "text" && typeof record.text === "string") {
      parts.push({ type: "input_text", text: record.text });
    } else if (record.type === "image") {
      const source = asRecord(record.source);
      if (source.type === "base64" && typeof source.data === "string") {
        parts.push({
          type: "input_image",
          image_url: `data:${String(source.media_type ?? "image/png")};base64,${source.data}`,
        });
      } else {
        throw new ProxyConversionError("unsupported non-base64 image block in tool_result content");
      }
    } else {
      throw new ProxyConversionError(`unsupported block type ${String(record.type)} in tool_result content`);
    }
  }
  if (parts.every((part) => part.type === "input_text")) {
    return parts.map((part) => String(part.text ?? "")).filter((part) => part.length > 0).join("\n");
  }
  return parts;
}

/** Claude Code appends "[1m]" for the 1M window; the Responses API rejects that spelling. */
// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function stripContextTag(model: string): string {
  return model.replace(/\[1m\]$/i, "");
}

/**
 * PX-499 request sanitizer (docs/PROXY-DECORATION-STREAMING.md SS3).
 *
 * R21 enumerated exception, declared here and in ticket PX-499: assistant
 * text blocks whose text starts with DECORATION_MARKER are proxy-injected
 * decoration rendered downstream in an earlier turn. They are removed from
 * the cloned request body before conversion so the upstream provider
 * receives zero decoration bytes on every path (tool round-trips, next
 * turns, compaction). No other content is touched: non-marker blocks,
 * non-text blocks, and every top-level field pass through byte-identical.
 * An assistant turn emptied by removal is dropped, because an empty
 * assistant message is not a valid Responses input item.
 */
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
function isDecorationText(text: string): boolean {
  if (text.startsWith(DECORATION_MARKER)) return true;
  // Real clients drop the marker carried in content_block_start.text, so the
  // decoration block reaches history as bare dots. Clients may also persist
  // only part of the invisible marker, so marker characters are ignored
  // wherever they appear. A block of dots and whitespace (at least one dot)
  // is decoration; prose that merely mentions dots is preserved.
  let sawDot = false;
  for (const character of text) {
    if (DECORATION_MARKER.includes(character)) continue;
    if (character === DECORATION_DOT) {
      sawDot = true;
      continue;
    }
    if (!/\s/.test(character)) return false;
  }
  return sawDot;
}

export function sanitizeRequestForUpstream(body: JsonRecord): JsonRecord {
  const sanitized: JsonRecord = JSON.parse(JSON.stringify(body)) as JsonRecord;
  const messages = sanitized.messages;
  if (!Array.isArray(messages)) return sanitized;
  const keptMessages: unknown[] = [];
  for (const message of messages) {
    const record = asRecord(message);
    // Assistant content is normally a block array, but a client may serialize
    // the whole decoration as a plain string. Drop it rather than forwarding it.
    if (record.role === "assistant" && typeof record.content === "string" && isDecorationText(record.content)) {
      continue;
    }
    if (record.role !== "assistant" || !Array.isArray(record.content)) {
      keptMessages.push(message);
      continue;
    }
    const keptContent = (record.content as unknown[]).filter((block) => {
      const blockRecord = asRecord(block);
      return !(
        blockRecord.type === "text" &&
        typeof blockRecord.text === "string" &&
        isDecorationText(blockRecord.text)
      );
    });
    if (keptContent.length === 0) continue;
    keptMessages.push({ ...record, content: keptContent });
  }
  sanitized.messages = keptMessages;
  return sanitized;
}

/**
 * PX-499 decoration gate (C003): decoration exists only on the muse
 * streaming path. DeepSeek and every other model name, and every
 * non-streaming request, keep the pre-PX-499 code paths byte-for-byte.
 */
export function decideWhetherToDecorate(body: JsonRecord): boolean {
  if (body.stream !== true) return false;
  const model = typeof body.model === "string" ? stripContextTag(body.model) : "";
  return model.toLowerCase().includes("muse");
}

/**
 * PX-498 self-contained reasoning signature: the full upstream reasoning
 * item, base64url-encoded. The signature survives proxy restarts and LRU
 * eviction, so replay never depends on server-side memory (R8/R13). The
 * LRU remains only as a legacy fallback for pre-PX-498 transcripts.
 */
// [::TICKET::] PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-498 --for-spec --no-implementation-order`.
function encodeReasoningSignature(item: JsonRecord): string {
  return `px498.${Buffer.from(JSON.stringify(item), "utf8").toString("base64url")}`;
}

// [::TICKET::] PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-498 --for-spec --no-implementation-order`.
function decodeReasoningSignature(signature: string): JsonRecord | null {
  if (!signature.startsWith("px498.")) return null;
  try {
    const parsed = asRecord(JSON.parse(Buffer.from(signature.slice("px498.".length), "base64url").toString("utf8")) as unknown);
    return parsed.type === "reasoning" ? parsed : null;
  } catch {
    return null;
  }
}

/** Validate one resolved effort value; "none" and unknown values fail fast (R16). */
// [::TICKET::] PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-498 --for-spec --no-implementation-order`.
function validateEffort(value: unknown, source: string): string {
  if (value === "none") {
    throw new ProxyConversionError(`effort "none" from ${source} has no Responses equivalent; failing fast instead of dropping it`);
  }
  if (typeof value !== "string" || !VALID_EFFORTS.has(value)) {
    throw new ProxyConversionError(`unsupported effort ${JSON.stringify(value)} from ${source} (valid: minimal, low, medium, high, xhigh, max)`);
  }
  return value;
}

/**
 * PX-498 effort resolution (R18): the request's own intent wins, then the
 * model-name suffix, then a legacy thinking budget conversion (R20), then
 * the operator-configured CLAUDE_CODE_EFFORT_LEVEL intent. Nothing is
 * invented: with no source, the field is omitted and the provider default
 * applies.
 */
// [::TICKET::] PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-498 --for-spec --no-implementation-order`.
function resolveEffort(body: JsonRecord, ctx: ConversionContext, suffixEffort: string | null): string | undefined {
  const outputConfig = asRecord(body.output_config);
  if (outputConfig.effort !== undefined) {
    return validateEffort(outputConfig.effort, "output_config.effort");
  }
  if (suffixEffort !== null) return suffixEffort;
  const thinking = asRecord(body.thinking);
  if (thinking.type === "enabled" && typeof thinking.budget_tokens === "number") {
    const budget = thinking.budget_tokens;
    if (budget >= THINKING_BUDGET_MAX) return "max";
    if (budget >= THINKING_BUDGET_XHIGH) return "xhigh";
    if (budget >= THINKING_BUDGET_HIGH) return "high";
    if (budget >= THINKING_BUDGET_MEDIUM) return "medium";
    return "low";
  }
  if (typeof ctx.defaultEffort === "string" && ctx.defaultEffort.length > 0) {
    return validateEffort(ctx.defaultEffort, "CLAUDE_CODE_EFFORT_LEVEL");
  }
  return undefined;
}

/** Raise-only output floor for deep effort, capped at the model maximum (R16). */
// [::TICKET::] PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-498 --for-spec --no-implementation-order`.
function floorMaxOutputTokens(clientMax: unknown, effort: string | undefined): number {
  const client = typeof clientMax === "number" && Number.isFinite(clientMax) ? clientMax : DEFAULT_MAX_OUTPUT_TOKENS;
  const raised = effort === "xhigh" || effort === "max" ? Math.max(client, EFFORT_FLOOR_TOKENS) : client;
  return Math.min(raised, MODEL_MAX_OUTPUT_TOKENS);
}

/** Fail fast on top-level fields outside the known + enumerated-hint sets (R8/R21). */
// [::TICKET::] PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-498 --for-spec --no-implementation-order`.
function assertKnownTopLevelFields(body: JsonRecord): void {
  for (const field of Object.keys(body)) {
    if (!KNOWN_TOP_LEVEL_FIELDS.has(field) && !ENUMERATED_HINT_FIELDS.has(field)) {
      throw new ProxyConversionError(`unsupported top-level request field "${field}"`);
    }
  }
}

// [::TICKET::] PX-497, PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498)' --for-spec --no-implementation-order`.
/**
 * PX-498 measured live: Meta's Responses endpoint supports only
 * tool_choice "auto" — "required", "none", and named function choices are
 * rejected with HTTP 400. Forcing/naming degrade to "auto" (the model may
 * still choose to call tools); "none" is handled by the caller omitting
 * tools entirely, which preserves its no-tools semantics.
 */
function convertToolChoice(_choice: unknown): unknown {
  return "auto";
}

// [::TICKET::] PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-498 --for-spec --no-implementation-order`.
function isToolChoiceNone(choice: unknown): boolean {
  if (typeof choice === "string") return choice === "none";
  return asRecord(choice).type === "none";
}

// [::TICKET::] PX-497, PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498)' --for-spec --no-implementation-order`.
interface ConversionContext {
  warnOnce(message: string): void;
  /** Store one upstream reasoning item and return the key later replayed as the thinking block's signature. */
  rememberReasoning(item: JsonRecord): string;
  /** Recover the stored reasoning item for a replayed thinking-block signature, or null on miss. */
  restoreReasoning(signature: string): JsonRecord | null;
  /** PX-498: operator-configured effort intent (CLAUDE_CODE_EFFORT_LEVEL) or undefined. */
  defaultEffort?: string;
  /** PX-498: remember which phase an assistant text was emitted with, for replay fidelity. */
  rememberMessagePhase?(text: string, phase: string): void;
  /** PX-498: recover the phase an assistant text was emitted with, or null. */
  restoreMessagePhase?(text: string): string | null;
}

// [::TICKET::] PX-497, PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498)' --for-spec --no-implementation-order`.
/**
 * Convert one user message into Responses input items. Tool results become
 * top-level function_call_output items (never nested in a user content
 * array — the upstream rejects that shape); surrounding text/image parts
 * keep their relative order in user items between them.
 */
function userInputItems(content: unknown, _ctx: ConversionContext): JsonRecord[] {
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
        output: toolResultOutput(record.content),
      });
    } else if (record.type === "image") {
      const source = asRecord(record.source);
      if (source.type === "base64" && typeof source.data === "string") {
        pendingParts.push({
          type: "input_image",
          image_url: `data:${String(source.media_type ?? "image/png")};base64,${source.data}`,
        });
      } else {
        throw new ProxyConversionError("unsupported non-base64 image block in user content");
      }
    } else {
      throw new ProxyConversionError(`unsupported user content block type ${String(record.type)}`);
    }
  }
  flushPending();
  return items;
}

// [::TICKET::] PX-497, PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498)' --for-spec --no-implementation-order`.
function assistantItems(content: unknown, ctx: ConversionContext): JsonRecord[] {
  if (typeof content === "string") {
    return content.length > 0
      ? [{ type: "message", role: "assistant", content: [{ type: "output_text", text: content }] }]
      : [];
  }
  // Items are emitted in block order so replayed history keeps the exact
  // sequence the upstream produced. Reasoning is restored from the
  // self-contained signature (PX-498), falling back to the legacy LRU and
  // finally to a summary synthesized from the surviving thinking text;
  // only a block with neither signature nor text fails fast (R8/R17).
  const items: JsonRecord[] = [];
  const appendText = (text: string): void => {
    const last = items[items.length - 1];
    if (last?.type === "message" && Array.isArray(last.content)) {
      (last.content as JsonRecord[]).push({ type: "output_text", text });
    } else {
      const item: JsonRecord = { type: "message", role: "assistant", content: [{ type: "output_text", text }] };
      const phase = ctx.restoreMessagePhase?.(text) ?? null;
      if (phase !== null) item.phase = phase;
      items.push(item);
    }
  };
  for (const block of asArray(content)) {
    const record = asRecord(block);
    if (record.type === "text" && typeof record.text === "string") {
      appendText(record.text);
    } else if (record.type === "tool_use") {
      if (typeof record.name !== "string" || record.name.length === 0) {
        throw new ProxyConversionError("assistant tool_use block without a name");
      }
      items.push({
        type: "function_call",
        call_id: String(record.id ?? ""),
        name: record.name,
        arguments: JSON.stringify(record.input ?? {}),
      });
    } else if (record.type === "thinking") {
      const signature = typeof record.signature === "string" ? record.signature : "";
      const thinkingText = typeof record.thinking === "string" ? record.thinking : "";
      const restored = decodeReasoningSignature(signature) ?? (signature.length > 0 ? ctx.restoreReasoning(signature) : null);
      if (restored !== null) {
        const copy: JsonRecord = { ...restored };
        if (!Array.isArray(copy.summary)) {
          copy.summary = thinkingText.length > 0 ? [{ type: "summary_text", text: thinkingText }] : [];
        }
        items.push(copy);
      } else if (thinkingText.length > 0) {
        items.push({ type: "reasoning", summary: [{ type: "summary_text", text: thinkingText }] });
      } else {
        // PX-498 measured live: Claude Code strips both signature and text
        // for empty-summary reasoning, so the replayed block is empty. An
        // empty-summary reasoning item carries zero content, so emitting
        // {summary: []} at the same position loses nothing and keeps the
        // upstream order valid (fail-fast here broke real sessions).
        items.push({ type: "reasoning", summary: [] });
      }
    } else if (record.type === "redacted_thinking") {
      if (typeof record.data !== "string" || record.data.length === 0) {
        throw new ProxyConversionError("redacted_thinking block without encrypted data");
      }
      items.push({ type: "reasoning", encrypted_content: record.data, summary: [] });
    } else {
      throw new ProxyConversionError(`unsupported assistant content block type ${String(record.type)}`);
    }
  }
  return items;
}

/** Convert one Anthropic Messages request body into a Responses request body. */
export function anthropicToResponsesRequest(
  rawBody: JsonRecord,
  ctx: ConversionContext,
): JsonRecord {
  assertKnownTopLevelFields(rawBody);
  // PX-499: strip proxy-injected decoration blocks first so they never
  // enter input items or reach the provider on any path (C001).
  const body = sanitizeRequestForUpstream(rawBody);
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
      throw new ProxyConversionError(`unsupported message role ${String(record.role)}`);
    }
  }
  const tools: JsonRecord[] = [];
  for (const tool of asArray(body.tools)) {
    const record = asRecord(tool);
    if (typeof record.name !== "string" || record.name.length === 0) {
      throw new ProxyConversionError("tool definition without a name cannot be converted");
    }
    if (record.type !== undefined && record.type !== "custom") {
      throw new ProxyConversionError(`unsupported non-function tool ${record.name} (type ${String(record.type)})`);
    }
    tools.push({
      type: "function",
      name: record.name,
      description: typeof record.description === "string" ? record.description : "",
      parameters: asRecord(record.input_schema),
    });
  }
  if (Array.isArray(body.stop_sequences) && body.stop_sequences.length > 0) {
    throw new ProxyConversionError("stop_sequences has no Responses equivalent and is not silently dropped");
  }
  // PX-498 clone-and-patch (R9 fallback): start from a deep copy of the
  // client body so unmodeled-but-known fields survive by default, then
  // patch only the mapped keys and delete the Anthropic-only ones.
  // Whitelist-rebuild (PX-497) is what silently dropped output_config.
  const request: JsonRecord = JSON.parse(JSON.stringify(body)) as JsonRecord;
  for (const key of ["messages", "system", "tools", "tool_choice", "max_tokens", "stream", "output_config", "thinking", "stop_sequences", "metadata", ...ENUMERATED_HINT_FIELDS]) {
    delete request[key];
  }
  const rawModel = typeof body.model === "string" ? body.model : DEFAULT_MODEL;
  let suffixEffort: string | null = null;
  let baseModel = stripContextTag(rawModel);
  const colon = baseModel.lastIndexOf(":");
  if (colon > 0) {
    const tail = baseModel.slice(colon + 1);
    if (VALID_EFFORTS.has(tail)) {
      suffixEffort = tail;
      baseModel = stripContextTag(baseModel.slice(0, colon));
    }
  }
  // PX-500: validate the client intent first (an invalid value still fails
  // fast), then force max for muse. The DeepSeek path never reaches this
  // conversion and therefore keeps its own effort untouched.
  const requestedEffort = resolveEffort(body, ctx, suffixEffort);
  const resolvedEffort = isMuseModel(baseModel) ? MUSE_EFFORT : requestedEffort;
  request.model = baseModel;
  request.stream = false;
  request.max_output_tokens = floorMaxOutputTokens(body.max_tokens, resolvedEffort);
  request.input = input;
  if (resolvedEffort !== undefined) request.reasoning = { effort: resolvedEffort };
  // PX-498 (live-probed): Meta returns reasoning.encrypted_content when
  // asked, and accepts the verbatim item on replay. store:false keeps the
  // exchange stateless (previous_response_id is therefore never sent).
  request.include = ["reasoning.encrypted_content"];
  request.store = false;
  if (systemParts.length > 0) request.instructions = systemParts.join("\n");
  const toolChoicesNone = isToolChoiceNone(body.tool_choice);
  if (tools.length > 0 && !toolChoicesNone) {
    request.tools = tools;
    request.tool_choice = convertToolChoice(body.tool_choice);
  }
  const toolChoiceRecord = asRecord(body.tool_choice);
  if (tools.length > 0 && !toolChoicesNone && typeof toolChoiceRecord.disable_parallel_tool_use === "boolean") {
    request.parallel_tool_calls = !toolChoiceRecord.disable_parallel_tool_use;
  }
  // Metadata is forwarded; non-string values have no Responses equivalent
  // as typed values, so they ride as JSON strings instead of vanishing.
  const metadata = asRecord(body.metadata);
  const metadataEntries = Object.entries(metadata).map(([key, value]) => [
    key,
    typeof value === "string" ? value : JSON.stringify(value) ?? "null",
  ]);
  if (metadataEntries.length > 0) {
    request.metadata = Object.fromEntries(metadataEntries);
  }
  return request;
}

// --- Responses -> Anthropic conversion --------------------------------------

// [::TICKET::] PX-497, PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498)' --for-spec --no-implementation-order`.
interface CollectedResponse {
  /** Anthropic content blocks in exact upstream item order (thinking/text/tool_use). */
  blocks: JsonRecord[];
  hasCommentary: boolean;
  hasFunctionCall: boolean;
  /** PX-498: true when the upstream payload status is "incomplete" (never disguised as success). */
  isIncomplete: boolean;
  output: unknown[];
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  hasCacheReadTokens: boolean;
  responseId: string;
  model: string;
}

// [::TICKET::] PX-497, PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498)' --for-spec --no-implementation-order`.
function collectResponsesItems(payload: JsonRecord, ctx: ConversionContext): CollectedResponse {
  const collected: CollectedResponse = {
    blocks: [],
    hasCommentary: false,
    hasFunctionCall: false,
    isIncomplete: payload.status === "incomplete",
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
      // PX-498: the thinking block's signature carries the full reasoning
      // item (self-contained), so replay survives restarts/eviction. The
      // LRU copy remains as the legacy fallback path.
      ctx.rememberReasoning(record);
      const signature = encodeReasoningSignature(record);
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
          if (phase.length > 0) ctx.rememberMessagePhase?.(content.text, phase);
          collected.blocks.push({ type: "text", text: content.text });
        } else if (content.type === "refusal" && typeof content.refusal === "string") {
          if (phase.length > 0) ctx.rememberMessagePhase?.(content.refusal, phase);
          collected.blocks.push({ type: "text", text: content.refusal });
        } else {
          throw new ProxyConversionError(`unsupported upstream message content type ${String(content.type)}`, 502);
        }
      }
    } else if (record.type === "function_call") {
      collected.hasFunctionCall = true;
      collected.blocks.push({
        type: "tool_use",
        id: String(record.call_id ?? ""),
        name: String(record.name ?? ""),
        input: parseToolArguments(String(record.arguments ?? "{}")),
      });
    } else {
      throw new ProxyConversionError(`unsupported upstream output item type ${String(record.type)}`, 502);
    }
  }
  const usage = asRecord(payload.usage);
  const cachedTokens = asRecord(usage.input_tokens_details).cached_tokens;
  collected.hasCacheReadTokens = typeof cachedTokens === "number";
  collected.cacheReadTokens = numberOrZero(cachedTokens);
  // Responses input_tokens counts every prompt token including the cached
  // subset, while Anthropic input_tokens excludes cache reads. Convert at
  // the boundary so downstream accounting never double-counts cached tokens.
  collected.inputTokens = Math.max(0, numberOrZero(usage.input_tokens) - collected.cacheReadTokens);
  collected.outputTokens = numberOrZero(usage.output_tokens);
  return collected;
}

// [::TICKET::] PX-497 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-497 --for-spec --no-implementation-order`.
function numberOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

// [::TICKET::] PX-497, PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498)' --for-spec --no-implementation-order`.
interface AnthropicMessage {
  id: string;
  type: "message";
  role: "assistant";
  model: string;
  content: JsonRecord[];
  stop_reason: "tool_use" | "end_turn" | "max_tokens";
  stop_sequence: null;
  usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number };
}

// [::TICKET::] PX-497, PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498)' --for-spec --no-implementation-order`.
/**
 * PX-498: unparseable or non-object tool arguments are preserved verbatim
 * under `_raw` instead of being replaced by {} — the client's tool input
 * still carries the exact upstream bytes (recoverable, never fabricated).
 */
function parseToolArguments(raw: string): JsonRecord {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as JsonRecord;
    }
    return { _raw: raw };
  } catch {
    return { _raw: raw };
  }
}

// [::TICKET::] PX-497, PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498)' --for-spec --no-implementation-order`.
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
    // PX-498 R17: an incomplete upstream generation is never disguised as
    // a successful end_turn; it surfaces as max_tokens (tool_use wins when
    // a call was actually produced).
    stop_reason: parts.some((part) => part.hasFunctionCall)
      ? "tool_use"
      : parts.some((part) => part.isIncomplete)
        ? "max_tokens"
        : "end_turn",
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
export function writeAnthropicSse(
  message: AnthropicMessage,
  write: (chunk: string) => void,
  options?: { indexOffset?: number; emitMessageStart?: boolean },
): void {
  const indexOffset = options?.indexOffset ?? 0;
  if (options?.emitMessageStart !== false) {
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
  }
  message.content.forEach((block, position) => {
    const index = position + indexOffset;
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
  // Anthropic clients treat message_delta usage as cumulative: input_tokens and
  // cache fields omitted here fall back to message_start, which the decoration
  // path synthesizes with zeros. Carrying the full usage keeps the client's
  // context meter (ACP usage_update) equal to the upstream's real numbers.
  const deltaUsage: JsonRecord = {
    input_tokens: message.usage.input_tokens,
    output_tokens: message.usage.output_tokens,
  };
  if (message.usage.cache_read_input_tokens !== undefined) {
    deltaUsage.cache_read_input_tokens = message.usage.cache_read_input_tokens;
  }
  write(sseEvent("message_delta", {
    type: "message_delta",
    delta: { stop_reason: message.stop_reason, stop_sequence: null },
    usage: deltaUsage,
  }));
  write(sseEvent("message_stop", { type: "message_stop" }));
}

/**
 * PX-499 decoration stream: owns the SSE headers, the single message_start,
 * and decoration block index 0 while the upstream turn is in flight.
 *
 * Safety invariants (C002/C004):
 * - decoration is a `text` block only; a `thinking` block is never fabricated;
 * - exactly one dot per DECORATION_TICK_MS tick, and nothing after finalize;
 * - the interval is cleared on finalize, abort, and client close;
 * - provisional ids come from the caller-supplied counter (deterministic,
 *   no wall clock) so serialization stays reproducible (R11).
 */
// [::TICKET::] PX-499 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-499 --for-spec --no-implementation-order`.
export interface SseDecorationStreamOptions {
  /** Interval scheduler seam for tests; defaults to the global timers. */
  setInterval?: (callback: () => void, ms: number) => unknown;
  clearInterval?: (handle: unknown) => void;
  /** Deterministic provisional-id source, e.g. `msg_proxy_<n>`. */
  nextProvisionalId?: () => number;
  tickMs?: number;
}

// [::TICKET::] PX-499 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-499 --for-spec --no-implementation-order`.
export interface SseDecorationStream {
  finalizeDecorationBlock(): void;
  abortWithUpstreamError(statusCode: number, rawErrorBody: string): void;
}

// [::TICKET::] PX-499 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-499 --for-spec --no-implementation-order`.
export function createSseDecorationStream(
  res: http.ServerResponse,
  requestedModel: string,
  options?: SseDecorationStreamOptions,
): SseDecorationStream {
  const setTimer = options?.setInterval ?? ((callback: () => void, ms: number) => setInterval(callback, ms));
  const clearTimer = options?.clearInterval ?? ((handle: unknown) => clearInterval(handle as ReturnType<typeof setInterval>));
  const nextId = options?.nextProvisionalId ?? (() => 0);
  const tickMs = options?.tickMs ?? DECORATION_TICK_MS;
  let decorationTimer: unknown = null;
  let decorationClosed = false;
  let emittedDotCount = 0;

  const writeEvent = (eventName: string, data: JsonRecord): void => {
    if (decorationClosed && eventName !== "error") return;
    if (res.writableEnded || res.destroyed) return;
    res.write(sseEvent(eventName, data));
  };

  const stopTimer = (): void => {
    if (decorationTimer !== null) {
      clearTimer(decorationTimer);
      decorationTimer = null;
    }
  };

  if (!res.headersSent) {
    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
    });
  }
  writeEvent("message_start", {
    type: "message_start",
    message: {
      id: `msg_proxy_${nextId()}`,
      type: "message",
      role: "assistant",
      content: [],
      model: requestedModel,
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 0, output_tokens: 0 },
    },
  });
  writeEvent("content_block_start", {
    type: "content_block_start",
    index: DECORATION_BLOCK_INDEX,
    content_block: { type: "text", text: DECORATION_MARKER },
  });
  decorationTimer = setTimer(() => {
    if (decorationClosed) return;
    emittedDotCount += 1;
    writeEvent("content_block_delta", {
      type: "content_block_delta",
      index: DECORATION_BLOCK_INDEX,
      delta: { type: "text_delta", text: DECORATION_DOT },
    });
  }, tickMs);
  res.on("close", stopTimer);

  const stream: SseDecorationStream = {
    finalizeDecorationBlock(): void {
      if (decorationClosed) return;
      stopTimer();
      // A single trailing line break keeps the dot row separate from the
      // real answer. It is emitted once, here, never between dots, and its
      // whitespace-only addition remains fully removable by the sanitizer.
      if (emittedDotCount > 0 && !res.writableEnded && !res.destroyed) {
        res.write(sseEvent("content_block_delta", {
          type: "content_block_delta",
          index: DECORATION_BLOCK_INDEX,
          delta: { type: "text_delta", text: DECORATION_SEPARATOR },
        }));
      }
      decorationClosed = true;
      if (!res.writableEnded && !res.destroyed) {
        res.write(sseEvent("content_block_stop", { type: "content_block_stop", index: DECORATION_BLOCK_INDEX }));
      }
    },
    abortWithUpstreamError(statusCode: number, rawErrorBody: string): void {
      stream.finalizeDecorationBlock();
      let errorPayload: JsonRecord = { type: "api_error", message: `upstream returned HTTP ${statusCode}` };
      try {
        const parsed = asRecord(JSON.parse(rawErrorBody) as unknown);
        const upstreamError = asRecord(parsed.error);
        if (typeof upstreamError.message === "string") {
          errorPayload = { type: typeof upstreamError.type === "string" ? upstreamError.type : "api_error", message: upstreamError.message };
        }
      } catch {
        if (rawErrorBody.length > 0) errorPayload = { type: "api_error", message: rawErrorBody };
      }
      if (!res.writableEnded && !res.destroyed) {
        res.write(sseEvent("error", { type: "error", error: errorPayload }));
        res.end();
      }
    },
  };
  return stream;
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

// [::TICKET::] PX-497, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-500)' --for-spec --no-implementation-order`.
function readBodyBuffer(req: http.IncomingMessage): Promise<Buffer> {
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
    req.on("end", () => resolve(Buffer.concat(chunks)));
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

/**
 * Parse the body once for routing. The parsed body is reused by the raw
 * forwarder so a deepseek request is not parsed twice; an unparseable body
 * yields a null body and routes by the missing model (PX-500).
 */
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
function parseRouteBody(rawBody: Buffer): { body: JsonRecord | null; model: string | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return { body: null, model: null };
  }
  const body = asRecord(parsed);
  return { body, model: typeof body.model === "string" ? stripContextTag(body.model) : null };
}

/** PX-500: only muse model names take the Meta conversion path. */
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js` --ticket-key=PX-500 --for-spec --no-implementation-order`.
function isMuseModel(model: string | null): boolean {
  return model !== null && model.toLowerCase().includes(MUSE_MODEL_MARKER);
}

/** Join a configured upstream base with the client's exact path and query. */
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js` --ticket-key=PX-500 --for-spec --no-implementation-order`.
function rawTargetUrl(base: string, requestUrl: string): URL {
  const trimmed = base.replace(/\/+$/, "");
  const suffix = requestUrl.startsWith("/") ? requestUrl : `/${requestUrl}`;
  return new URL(`${trimmed}${suffix}`);
}

/** Copy client headers, replacing only the transport-owned ones. */
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js` --ticket-key=PX-500 --for-spec --no-implementation-order`.
function forwardedRequestHeaders(req: http.IncomingMessage, target: URL): http.OutgoingHttpHeaders {
  const headers: http.OutgoingHttpHeaders = {};
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    const lower = name.toLowerCase();
    if (lower === "host" || HOP_BY_HOP_HEADERS.has(lower)) continue;
    headers[name] = value;
  }
  headers.host = target.host;
  return headers;
}

/** Copy upstream response headers, dropping only transport-owned ones. */
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js` --ticket-key=PX-500 --for-spec --no-implementation-order`.
function forwardedResponseHeaders(headers: http.IncomingHttpHeaders): http.OutgoingHttpHeaders {
  const forwarded: http.OutgoingHttpHeaders = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    if (HOP_BY_HOP_HEADERS.has(name.toLowerCase())) continue;
    forwarded[name] = value;
  }
  return forwarded;
}

/**
 * Remove proxy-injected decoration blocks from a raw request body before it
 * leaves for a non-Meta upstream. A muse session leaves such blocks in the
 * client-side history; forwarding them verbatim would leak display-only
 * bytes to a provider that never rendered them. Unparseable bodies are
 * returned unchanged: this path never blocks a request it cannot understand,
 * and the route was already chosen from the model field alone (PX-500).
 * When nothing is stripped the original bytes are returned untouched, so
 * the byte-identical pass-through guarantee holds for decoration-free
 * traffic.
 */
// [::TICKET::] PX-499 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-499 --for-spec --no-implementation-order`.
function stripDecorationFromRawBody(rawBody: Buffer, parsedBody: JsonRecord | null): Buffer {
  if (parsedBody === null) return rawBody;
  const sanitized = sanitizeRequestForUpstream(parsedBody);
  const serialized = JSON.stringify(sanitized);
  if (serialized === JSON.stringify(parsedBody)) return rawBody;
  return Buffer.from(serialized, "utf8");
}

/**
 * PX-500: forward the request body to DeepSeek and pipe the response back
 * unchanged. The body was read once to choose the route; decoration blocks
 * left in the client history by an earlier muse turn are stripped first
 * (PX-499 invariant: decoration is display-only and never reaches any
 * upstream), and every other byte passes through identical. This path
 * never decorates, coalesces or rewrites usage.
 */
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
function forwardRawRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  rawBody: Buffer,
  parsedBody: JsonRecord | null,
  deepseekBase: string,
): Promise<void> {
  const outboundBody = stripDecorationFromRawBody(rawBody, parsedBody);
  return new Promise((resolve) => {
    const target = rawTargetUrl(deepseekBase, req.url ?? "/");
    const transport = target.protocol === "https:" ? https : http;
    const headers = forwardedRequestHeaders(req, target);
    // The stripped body is shorter than the client's; forwarding the
    // original content-length would hang or 400 the upstream (SS5).
    if (outboundBody.length !== rawBody.length) {
      headers["content-length"] = String(outboundBody.length);
    }
    const upstream = transport.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port === "" ? undefined : target.port,
        method: req.method,
        path: `${target.pathname}${target.search}`,
        headers,
      },
      (upstreamResponse) => {
        res.writeHead(
          upstreamResponse.statusCode ?? 502,
          upstreamResponse.statusMessage,
          forwardedResponseHeaders(upstreamResponse.headers),
        );
        upstreamResponse.pipe(res);
        upstreamResponse.once("end", () => resolve());
        upstreamResponse.once("error", () => {
          res.destroy();
          resolve();
        });
      },
    );
    upstream.once("error", () => {
      if (!res.headersSent) {
        res.writeHead(502, { "content-type": "application/json" });
        res.end(JSON.stringify(anthropicError("api_error", "deepseek upstream unreachable")));
      } else {
        res.destroy();
      }
      resolve();
    });
    upstream.end(outboundBody);
  });
}

/**
 * PX-500: read a secret from an inherited file descriptor. The key is never
 * accepted as an argument or environment variable, so it cannot appear in ps.
 */
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js` --ticket-key=PX-500 --for-spec --no-implementation-order`.
export function readApiKeyFromFd(fd: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const buffer = Buffer.alloc(API_KEY_READ_BUFFER_BYTES);
    const readNext = (): void => {
      readFd(fd, buffer, 0, buffer.length, null, (error, bytes) => {
        if (error !== null) {
          reject(error);
          return;
        }
        if (bytes === 0) {
          closeFd(fd, () => resolve(Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "")));
          return;
        }
        chunks.push(Buffer.from(buffer.subarray(0, bytes)));
        readNext();
      });
    };
    readNext();
  });
}

/** Run the upstream conversation, coalescing commentary-only responses into one turn. */
// [::TICKET::] PX-497, PX-498 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498)' --for-spec --no-implementation-order`.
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
    let collected: CollectedResponse;
    try {
      collected = collectResponsesItems(payload, ctx);
    } catch (error) {
      if (error instanceof ProxyConversionError) {
        return { errorStatus: error.status, errorBody: anthropicError(error.status === 400 ? "invalid_request_error" : "api_error", error.message) };
      }
      throw error;
    }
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
    deepseekBase: options.deepseekBase ?? "",
    metaApiKey: options.metaApiKey ?? "",
    fetchImpl: options.fetchImpl ?? defaultFetch,
    reasoningLruCapacity: options.reasoningLruCapacity ?? DEFAULT_REASONING_LRU_CAPACITY,
    defaultEffort: options.defaultEffort ?? "",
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
  // PX-499: deterministic provisional message ids for decoration streams.
  // Counter-only (no wall clock, no randomness) so serialization is
  // reproducible; uniqueness within the process is all the client needs.
  let nextProvisionalMessageId = 0;
  // PX-498: assistant text -> upstream phase, bounded like the reasoning
  // LRU. Losing an entry degrades only the phase attribute on replay; the
  // text itself is always preserved.
  const phaseByText = new Map<string, string>();
  const ctx: ConversionContext = {
    warnOnce: warn,
    defaultEffort: resolved.defaultEffort.length > 0 ? resolved.defaultEffort : undefined,
    rememberMessagePhase: (text, phase) => {
      phaseByText.delete(text);
      phaseByText.set(text, phase);
      while (phaseByText.size > resolved.reasoningLruCapacity) {
        const oldest = phaseByText.keys().next().value;
        if (oldest === undefined) break;
        phaseByText.delete(oldest);
      }
    },
    restoreMessagePhase: (text) => phaseByText.get(text) ?? null,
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
    restoreReasoning: (signature) => decodeReasoningSignature(signature) ?? reasoningByKey.get(signature) ?? null,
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

// [::TICKET::] PX-497, PX-498, PX-499, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498|PX-499|PX-500)' --for-spec --no-implementation-order`.
  async function handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const pathname = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
    if (req.method === "GET" && pathname === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    let rawBody: Buffer;
    try {
      rawBody = await readBodyBuffer(req);
    } catch {
      res.writeHead(413, { "content-type": "application/json" });
      res.end(JSON.stringify(anthropicError("invalid_request_error", "request body too large")));
      return;
    }
    // PX-500: the route is chosen from one parse of the body. Non-muse
    // models leave here with only decoration stripped (PX-499); every other
    // byte reaches DeepSeek unchanged.
    const route = parseRouteBody(rawBody);
    if (resolved.deepseekBase.length > 0 && !isMuseModel(route.model)) {
      await forwardRawRequest(req, res, rawBody, route.body, resolved.deepseekBase);
      return;
    }
    if (req.method !== "POST" || (pathname !== "/v1/messages" && pathname !== "/v1/messages/count_tokens")) {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify(anthropicError("not_found_error", `no route for ${req.method ?? ""} ${pathname}`)));
      return;
    }
    let parsed: JsonRecord;
    try {
      parsed = asRecord(JSON.parse(rawBody.toString("utf8")) as unknown);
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
    let upstreamRequest: JsonRecord;
    try {
      upstreamRequest = anthropicToResponsesRequest(parsed, ctx);
    } catch (error) {
      if (error instanceof ProxyConversionError) {
        res.writeHead(error.status, { "content-type": "application/json" });
        res.end(JSON.stringify(anthropicError("invalid_request_error", error.message)));
        return;
      }
      throw error;
    }
    // PX-499: start decoration BEFORE awaiting the buffered upstream turn so
    // thinking-interval dots flow while the provider is still working. The
    // gate is conjunctive (muse model AND streaming); every other request
    // takes the pre-PX-499 path byte-for-byte (C003).
    const decoration = decideWhetherToDecorate(parsed)
      ? createSseDecorationStream(res, typeof parsed.model === "string" ? parsed.model : DEFAULT_MODEL, {
          nextProvisionalId: () => nextProvisionalMessageId++,
        })
      : null;
    // PX-500: the Meta credential is proxy-only; the client bearer is the
    // legacy fallback when no Meta key was configured.
    const metaCredential = resolved.metaApiKey.length > 0 ? resolved.metaApiKey : bearerFrom(req.headers);
    const outcome = await runUpstreamTurn(upstreamRequest, resolved, ctx, metaCredential);
    if ("errorBody" in outcome) {
      if (decoration !== null) {
        // Headers already went out as SSE; surface the failure in-band (C004).
        decoration.abortWithUpstreamError(outcome.errorStatus, JSON.stringify(outcome.errorBody));
        return;
      }
      res.writeHead(outcome.errorStatus, { "content-type": "application/json" });
      res.end(JSON.stringify(outcome.errorBody));
      return;
    }
    if (parsed.stream === true) {
      if (decoration !== null) {
        decoration.finalizeDecorationBlock();
        writeAnthropicSse(outcome.message, (chunk) => res.write(chunk), { indexOffset: 1, emitMessageStart: false });
        res.end();
        return;
      }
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

// [::TICKET::] PX-497, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-500)' --for-spec --no-implementation-order`.
interface ProxyCliOptions {
  port: number;
  upstream: string;
  deepseekUpstream: string;
  metaApiKeyFd: number | null;
  host: string;
  watchParent: number | null;
}

// [::TICKET::] PX-497, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-500)' --for-spec --no-implementation-order`.
function parseProxyCli(argv: string[]): ProxyCliOptions {
  const options: ProxyCliOptions = {
    port: 0,
    upstream: "https://api.meta.ai",
    deepseekUpstream: "",
    metaApiKeyFd: null,
    host: "127.0.0.1",
    watchParent: null,
  };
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
    else if (arg === "--deepseek-upstream") options.deepseekUpstream = next();
    else if (arg === "--meta-api-key-fd") options.metaApiKeyFd = Number.parseInt(next(), 10);
    else if (arg === "--host") options.host = next();
    else if (arg === "--watch-parent") options.watchParent = Number.parseInt(next(), 10);
    else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

// [::TICKET::] PX-497, PX-498, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498|PX-500)' --for-spec --no-implementation-order`.
async function runProxyMain(argv: string[]): Promise<void> {
  const options = parseProxyCli(argv);
  // PX-498 R18: the operator intent arrives via CLAUDE_CODE_EFFORT_LEVEL
  // (exported by both entry points before spawn). Validate at startup so a
  // typo fails loudly here instead of silently degrading every request.
  const envEffort = process.env.CLAUDE_CODE_EFFORT_LEVEL ?? "";
  if (envEffort.length > 0 && !VALID_EFFORTS.has(envEffort)) {
    throw new Error(
      `invalid CLAUDE_CODE_EFFORT_LEVEL ${JSON.stringify(envEffort)} (valid: minimal, low, medium, high, xhigh, max)`,
    );
  }
  const metaApiKey = options.metaApiKeyFd === null ? "" : await readApiKeyFromFd(options.metaApiKeyFd);
  const server = createMetaProxyServer({
    upstreamBase: options.upstream,
    deepseekBase: options.deepseekUpstream,
    metaApiKey,
    defaultEffort: envEffort,
  });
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

// [::TICKET::] PX-497, PX-498, PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-497|PX-498|PX-500)' --for-spec --no-implementation-order`.
export interface StartMetaProxyOptions {
  upstream: string;
  /**
   * PX-500: DeepSeek base for literal pass-through. Absent keeps the legacy
   * Meta-only proxy behavior.
   */
  deepseekUpstream?: string;
  /**
   * PX-500: Meta credential delivered to the proxy on stdin. It is never
   * placed in argv or the child environment.
   */
  metaApiKey?: string;
  /** Standalone proxy bundle; defaults to meta-proxy.js beside this module. */
  proxyPath?: string;
  timeoutMs?: number;
  /**
   * PX-498: effort intent handed to the proxy process. Defaults to the
   * inherited CLAUDE_CODE_EFFORT_LEVEL, else "high" (the same intent both
   * entry points configure for Claude Code children).
   */
  effortLevel?: string;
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
  const args = [proxyPath, "--upstream", options.upstream, "--watch-parent", String(process.pid)];
  if (options.deepseekUpstream !== undefined && options.deepseekUpstream !== "") {
    args.push("--deepseek-upstream", options.deepseekUpstream);
  }
  const metaApiKey = options.metaApiKey ?? "";
  const forwardsMetaKey = metaApiKey.length > 0;
  if (forwardsMetaKey) args.push("--meta-api-key-fd", "0");
  const stdinMode = forwardsMetaKey ? "pipe" : "ignore";
  const child = spawn(process.execPath, args, {
    stdio: [stdinMode, "pipe", "pipe"] as ["pipe" | "ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      CLAUDE_CODE_EFFORT_LEVEL: options.effortLevel ?? process.env.CLAUDE_CODE_EFFORT_LEVEL ?? "high",
    },
  });
  if (forwardsMetaKey) {
    // PX-500: the key travels on the anonymous stdin pipe, never argv or env.
    // A child that dies before reading surfaces through the ready-line
    // rejection; the stream error must not become an unhandled crash.
    child.stdin?.on("error", () => {});
    child.stdin?.end(metaApiKey);
  }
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
