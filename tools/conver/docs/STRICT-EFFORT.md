**Claude Code と Meta Model API（`muse-ember-1.1` 等）の間に挟む Node.js プロキシで `effort` を 100% 確実に適用するには、単なるキーの転送ではなく「入り口（Ingress）での強制解決」「出口プロトコル（`/v1/messages` と `/v1/responses`）別の厳密なペイロード変換」「`max_tokens` の下限引き上げ」「ターン間の思考状態リプレイ」の 4 機能をプロキシ層に実装する必要があります。** 特に `/v1/messages` 経由では `output_config.effort` のパススルー対象が `low`〜`xhigh` に限定されており、`max` を適用するにはパラメータを**意図的に省略**してサーバー側デフォルトを発動させる必要がある一方、`/v1/responses` 経由では `reasoning.effort: "max"` の明示指定と `include: ["reasoning.encrypted_content"]` による暗号化思考リプレイの両立が可能です。

---

# Node.js プロキシ向け `effort` 完全適用・実装仕様書

* **対象対象モデル:** `muse-ember-1.1`（コンテキスト上限: `1,048,576` tokens / 最大出力上限: `524,288` tokens / サーバー既定出力上限: `16,384` tokens）、`muse-spark-1.3`、`muse-wonder-1.0`
* **対象プロバイダー:** Meta Model API（`[https://api.meta.ai](https://api.meta.ai)`）および同互換ゲートウェイ
* **検証基準日:** 2026年12月10日

---

## 1. 解決すべき 5 つの構造的ボトルネック

既存の Node.js プロキシに以下の 5 点の制御を追加することで、Claude Code 側のモデル判定やプロキシ変換による `effort` の欠落・劣化を完全に排除できます。

1. **Claude Code 側の `output_config.effort` 送信省略への対策（Ingress 強制補完）**
Claude Code は自身が effort 対応と認識しないカスタムモデル ID（`muse-ember-1.1` 等）に対し、`CLAUDE_CODE_ALWAYS_ENABLE_EFFORT=1` や `ANTHROPIC_CUSTOM_MODEL_OPTION_SUPPORTED_CAPABILITIES` が未設定だと `output_config.effort` 自体を送信しません。プロキシ入り口で未指定を検知し、モデル別・ルート別の既定値または強制値を注入する必要があります。
2. **`/v1/messages` における `max` パススルー仕様への適応**
Meta Model API の `/v1/messages` 仕様では、`output_config.effort` に渡された **`low` / `medium` / `high` / `xhigh` はそのままパススルー**される一方、**パラメータを省略した場合にのみサーバー側デフォルト（`muse-ember-1.1` と `muse-wonder-1.0` は `max`、`muse-spark-1.3` は `high`）が適用**されます。したがって、`/v1/messages` 経路で `muse-ember-1.1` を確実に `max` で動かす場合は、リクエストから `output_config.effort` を削除（省略）する制御が必要です。
3. **`/v1/responses` における `max` 明示指定と暗号化思考リプレイの実装**
Meta 公式がマルチターンエージェント向けに推奨する `/v1/responses` 経路では、`reasoning: { "effort": "max" }` を含む全 6 段階（`minimal` / `low` / `medium` / `high` / `xhigh` / `max`）を明示指定できます。ただし、`include: ["reasoning.encrypted_content"]` と `store: false` を付与し、返却された `reasoning` アイテムを次ターンへ厳密な順序でリプレイしないとターンごとに思考文脈がリセットされます。
4. **推論トークンによる出力切り詰め（Truncation）の防止**
`muse-ember-1.1` では推論トークン（`reasoning_tokens`）が `max_tokens` / `max_output_tokens` の予算を消費します。既定値の `16,384` や Claude Code が送る小さな `max_tokens` のまま `xhigh` / `max` を動かすと、内部推論だけで枠を使い切り、ツール呼び出し JSON が途中切断されます。プロキシ側で最低 `32,768`〜`65,536` tokens へ自動引き上げを行う必要があります。
5. **認証ヘッダおよび競合パラメータの正規化**
Meta Model API は `Authorization: Bearer <MODEL_API_KEY>` を要求します。Claude Code が `x-api-key` ヘッダで送信してきた場合は `Authorization` へ移し替え、旧来の `thinking: { type: "enabled", budget_tokens: ... }` は競合防止のため除去します。

---

## 2. プロトコル別・完全仕様マトリクス

プロキシの転送先（Egress）が `/v1/messages` か `/v1/responses` かによって、実装すべき変換ルールが明確に分かれます。

| 制御項目 | 転送先 A: `/v1/messages` 経路 | 転送先 B: `/v1/responses` 経路（最推奨） |
| --- | --- | --- |
| **エンドポイント** | `POST /v1/messages` | `POST /v1/responses` |
| **`minimal`〜`xhigh` の指定** | `output_config: { "effort": "<level>" }` を送信 | `reasoning: { "effort": "<level>" }` を送信（`output_config` 削除） |
| **`max` の確実な適用方法** | **`muse-ember-1.1` / `muse-wonder-1.0`:** `output_config.effort` を削除（省略）してサーバー既定の `max` を発動<br>

<br>`muse-spark-1.3`: 省略時は `high` になるため `xhigh` を送信するか `/v1/responses` を使用 | `reasoning: { "effort": "max" }` を明示送信（全対応モデルで `max` が確定） |
| **禁止される値** | `"none"`（非対応・HTTP 400） | `"none"`（非対応・HTTP 400） |
| **旧 `thinking` フィールド** | 削除（`budget_tokens` は無視される） | 削除 |
| **出力上限キーと下限保証** | `max_tokens`（`xhigh` / `max` 時は `32768` 以上、上限 `524288`） | `max_output_tokens`（`xhigh` / `max` 時は `32768` 以上、上限 `524288`） |
| **ステートレス思考維持** | プロトコル仕様上非保持（各ターン独立推論） | `store: false` ＋ `include: ["reasoning.encrypted_content"]`（`previous_response_id` との併用は HTTP 400 のため禁止） |
| **思考アイテムの次ターン復元** | 不要（`assistant` 内の `thinking` ブロックはそのまま通過） | 必須：`{ type: "reasoning", id, encrypted_content, summary: [] }` を復元し、直後に `assistant` または `function_call` を配置（順序違反は HTTP 400） |

---

## 3. Node.js プロキシ組み込み用・完全リファレンス実装

既存の Node.js プロキシ（Express / Fastify / Hono / ネイティブ `http` 等）のアップストリーム転送直前に組み込むモジュール群です。外部ライブラリに依存せず Node.js 標準 API のみで動作します。

### 3.1 リクエスト変換・`effort` 強制適用モジュール（`muse-effort-adapter.mjs`）

```javascript
// muse-effort-adapter.mjs
const VALID_EFFORTS = new Set(["minimal", "low", "medium", "high", "xhigh", "max"]);

// サーバー側で「パラメータ省略時にデフォルト max になる」モデル群
const DEFAULT_MAX_MODELS = new Set([
  "muse-ember-1.1",
  "muse-ember-1.0",
  "muse-wonder-1.0",
]);

/**
 * 1. Ingress: 意図された effort レベルを優先順位付きで確定する
 * 優先順位: プロキシ強制設定 > リクエスト内 output_config.effort > x-effort ヘッダ > モデル名サフィックス(:max等) > 既定値
 */
export function resolveTargetEffort(body, headers = {}, routeConfig = {}) {
  if (routeConfig.forceEffort && VALID_EFFORTS.has(routeConfig.forceEffort)) {
    return routeConfig.forceEffort;
  }

  const fromBody = body?.output_config?.effort;
  if (typeof fromBody === "string" && VALID_EFFORTS.has(fromBody)) {
    return fromBody;
  }

  const headerEffort = headers["x-effort"] || headers["X-Effort"];
  if (typeof headerEffort === "string" && VALID_EFFORTS.has(headerEffort)) {
    return headerEffort;
  }

  if (typeof body?.model === "string" && body.model.includes(":")) {
    const [rawModel, suffix] = body.model.split(":");
    if (VALID_EFFORTS.has(suffix)) {
      body.model = rawModel;
      return suffix;
    }
  }

  return routeConfig.defaultEffort ?? "max";
}

/**
 * 2. 認証ヘッダの正規化 (Claude Code の x-api-key を Meta Model API の Bearer へ統一)
 */
export function buildUpstreamHeaders(incomingHeaders, metaApiKey) {
  const token =
    metaApiKey ||
    incomingHeaders["authorization"]?.replace(/^Bearer\s+/i, "") ||
    incomingHeaders["x-api-key"];

  return {
    "content-type": "application/json",
    authorization: `Bearer ${token}`,
  };
}

/**
 * 3. Egress 変換メイン関数
 * @param {object} incomingBody Claude Code からの /v1/messages リクエストボディ
 * @param {object} incomingHeaders リクエストヘッダ
 * @param {object} routeConfig { protocol: "messages" | "responses", forceEffort?, defaultEffort?, minDeepTokens? }
 */
export function transformClaudeRequestForMeta(incomingBody, incomingHeaders = {}, routeConfig = {}) {
  const src = structuredClone(incomingBody);
  const targetProtocol = routeConfig.protocol ?? "responses";
  const effort = resolveTargetEffort(src, incomingHeaders, routeConfig);

  // xhigh / max 時は推論トークンによる出力切り詰めを防ぐため出力上限を引き上げ
  const isDeepEffort = effort === "xhigh" || effort === "max";
  const minTokens = routeConfig.minDeepTokens ?? 32768;
  const maxAllowed = 524288;
  const baseMaxTokens = Number(src.max_tokens ?? 16384);
  const resolvedOutputTokens = Math.min(
    maxAllowed,
    isDeepEffort ? Math.max(baseMaxTokens, minTokens) : baseMaxTokens
  );

  // =========================================================================
  // ルート A: プロバイダー側が /v1/messages の場合
  // =========================================================================
  if (targetProtocol === "messages") {
    // 旧来の手動 thinking budget 指定は競合・無視されるため除去
    delete src.thinking;
    src.max_tokens = resolvedOutputTokens;

    if (effort === "max") {
      if (DEFAULT_MAX_MODELS.has(src.model)) {
        // Meta /v1/messages 仕様: low~xhigh はパススルー、省略時は muse-ember-1.1 / muse-wonder-1.0 で max が発動
        if (src.output_config) {
          delete src.output_config.effort;
          if (Object.keys(src.output_config).length === 0) {
            delete src.output_config;
          }
        }
      } else {
        // muse-spark-1.3 等（省略時 high のモデル）は /v1/messages 上で指定可能な上限 xhigh を明示
        src.output_config = { ...(src.output_config ?? {}), effort: "xhigh" };
      }
    } else {
      // minimal / low / medium / high / xhigh は明示セット
      src.output_config = { ...(src.output_config ?? {}), effort };
    }

    return {
      endpointPath: "/v1/messages",
      effortApplied: effort,
      body: src,
    };
  }

  // =========================================================================
  // ルート B: プロバイダー側が /v1/responses の場合（思考維持・max完全対応）
  // =========================================================================
  const inputItems = convertAnthropicMessagesToResponsesInput(src.messages ?? []);
  const instructions = extractSystemInstructions(src.system);
  const tools = convertAnthropicToolsToResponsesTools(src.tools ?? []);

  const responsesBody = {
    model: src.model,
    ...(instructions ? { instructions } : {}),
    input: inputItems,
    ...(tools.length > 0 ? { tools } : {}),
    reasoning: {
      effort, // "minimal" | "low" | "medium" | "high" | "xhigh" | "max"
    },
    // ステートレス暗号化リプレイ有効化（previous_response_id とは絶対に併用しないこと）
    store: false,
    include: ["reasoning.encrypted_content"],
    max_output_tokens: resolvedOutputTokens,
    stream: Boolean(src.stream),
  };

  if (typeof src.temperature === "number") {
    responsesBody.temperature = src.temperature;
  }

  return {
    endpointPath: "/v1/responses",
    effortApplied: effort,
    body: responsesBody,
  };
}

function extractSystemInstructions(systemField) {
  if (!systemField) return undefined;
  if (typeof systemField === "string") return systemField;
  if (Array.isArray(systemField)) {
    return systemField
      .map((block) => (typeof block === "string" ? block : block?.text ?? ""))
      .filter(Boolean)
      .join("\n\n");
  }
  return undefined;
}

function convertAnthropicToolsToResponsesTools(tools) {
  return tools.map((t) => ({
    type: "function",
    name: t.name,
    description: t.description ?? "",
    parameters: t.input_schema ?? { type: "object", properties: {} },
  }));
}

/**
 * Anthropic messages 配列を Meta /v1/responses の input アイテム配列へ変換
 * 【重要制約】
 * 1. reasoning アイテムには summary: [] が必須
 * 2. reasoning アイテムの直後には必ず assistant メッセージまたは function_call を配置する
 */
function convertAnthropicMessagesToResponsesInput(messages) {
  const input = [];

  for (const msg of messages) {
    const blocks = Array.isArray(msg.content)
      ? msg.content
      : [{ type: "text", text: String(msg.content ?? "") }];

    if (msg.role === "assistant") {
      const pendingReasoning = [];
      const assistantTextParts = [];
      const functionCalls = [];

      for (const block of blocks) {
        if (block.type === "thinking" && block.signature) {
          const restored = decodeReasoningSignature(block.signature);
          if (restored) {
            pendingReasoning.push(restored);
          }
        } else if (block.type === "text" && block.text) {
          assistantTextParts.push({ type: "output_text", text: block.text });
        } else if (block.type === "tool_use") {
          functionCalls.push({
            type: "function_call",
            call_id: block.id,
            name: block.name,
            arguments: JSON.stringify(block.input ?? {}),
          });
        }
      }

      // 順序制約の厳守: reasoning -> assistant text / function_call の順で出力
      // 直後に assistant 要素が存在する場合のみ reasoning を付与（孤立させない）
      if (pendingReasoning.length > 0 && (assistantTextParts.length > 0 || functionCalls.length > 0)) {
        input.push(...pendingReasoning);
      }
      if (assistantTextParts.length > 0) {
        input.push({ role: "assistant", content: assistantTextParts });
      }
      if (functionCalls.length > 0) {
        input.push(...functionCalls);
      }
    } else if (msg.role === "user") {
      const userContentParts = [];

      for (const block of blocks) {
        if (block.type === "tool_result") {
          // 溜まっている user テキストがあれば先にフラッシュ
          if (userContentParts.length > 0) {
            input.push({ role: "user", content: userContentParts.splice(0) });
          }
          input.push({
            type: "function_call_output",
            call_id: block.tool_use_id,
            output:
              typeof block.content === "string"
                ? block.content
                : JSON.stringify(block.content ?? ""),
          });
        } else if (block.type === "text" && block.text) {
          userContentParts.push({ type: "input_text", text: block.text });
        } else if (block.type === "image" && block.source?.type === "base64") {
          userContentParts.push({
            type: "input_image",
            image_url: `data:${block.source.media_type};base64,${block.source.data}`,
          });
        }
      }

      if (userContentParts.length > 0) {
        input.push({ role: "user", content: userContentParts });
      }
    }
  }

  return input;
}

function decodeReasoningSignature(signature) {
  try {
    const parsed = JSON.parse(Buffer.from(signature, "base64").toString("utf8"));
    if (parsed && typeof parsed.encrypted_content === "string" && parsed.encrypted_content.length > 0) {
      return {
        type: "reasoning",
        ...(parsed.id ? { id: parsed.id } : {}),
        encrypted_content: parsed.encrypted_content,
        // Meta Responses API 仕様: summary フィールドは必須（要約がない場合は空配列）
        summary: Array.isArray(parsed.summary) ? parsed.summary : [],
      };
    }
  } catch {
    return null;
  }
  return null;
}

```

---

### 3.2 `/v1/responses` 応答（非ストリーミング＆SSE）の Claude Code 形式への逆変換モジュール（`muse-responses-reverse.mjs`）

`/v1/responses` 経路を使う場合、プロバイダーから返ってきた `reasoning.encrypted_content` を Claude Code の `thinking` ブロックの `signature` に封入して返却する必要があります。これにより、次のターンで Claude Code が `messages` 履歴を送り返した際に `decodeReasoningSignature()` で暗号化思考状態を無損失復元できます。

```javascript
// muse-responses-reverse.mjs

function encodeReasoningSignature(reasoningItem) {
  const payload = {
    id: reasoningItem.id ?? null,
    encrypted_content: reasoningItem.encrypted_content,
    summary: Array.isArray(reasoningItem.summary) ? reasoningItem.summary : [],
  };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
}

function mapStopReason(responseObj) {
  const hasToolCall = (responseObj.output ?? []).some((item) => item.type === "function_call");
  if (hasToolCall) return "tool_use";
  if (responseObj.status === "incomplete") return "max_tokens";
  return "end_turn";
}

/**
 * 非ストリーミング応答 (/v1/responses JSON) -> Anthropic /v1/messages JSON 変換
 */
export function convertResponsesJsonToAnthropicMessage(respJson) {
  const content = [];

  for (const item of respJson.output ?? []) {
    if (item.type === "reasoning" && item.encrypted_content) {
      const summaryText = (item.summary ?? [])
        .map((s) => s.text ?? "")
        .filter(Boolean)
        .join("\n");
      content.push({
        type: "thinking",
        thinking: summaryText || "[encrypted reasoning state]",
        signature: encodeReasoningSignature(item),
      });
    } else if (item.type === "message") {
      for (const part of item.content ?? []) {
        if (part.type === "output_text" && part.text) {
          content.push({ type: "text", text: part.text });
        }
      }
    } else if (item.type === "function_call") {
      let parsedArgs = {};
      try {
        parsedArgs = JSON.parse(item.arguments || "{}");
      } catch {
        parsedArgs = { _raw: item.arguments };
      }
      content.push({
        type: "tool_use",
        id: item.call_id,
        name: item.name,
        input: parsedArgs,
      });
    }
  }

  return {
    id: respJson.id ?? `msg_${Date.now()}`,
    type: "message",
    role: "assistant",
    model: respJson.model,
    content,
    stop_reason: mapStopReason(respJson),
    stop_sequence: null,
    usage: {
      input_tokens: respJson.usage?.input_tokens ?? 0,
      output_tokens: respJson.usage?.output_tokens ?? 0,
    },
  };
}

/**
 * ストリーミング応答 (/v1/responses SSE) -> Anthropic /v1/messages SSE 変換ジェネレータ
 * Claude Code はデフォルトで stream: true で接続するため必須
 */
export async function* streamResponsesSseToAnthropicSse(upstreamResponse, fallbackModel) {
  const reader = upstreamResponse.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let blockIndex = 0;
  let messageStarted = false;
  let sawToolUse = false;

  const formatSse = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

  const ensureMessageStart = (model, usage = {}) => {
    if (messageStarted) return "";
    messageStarted = true;
    return formatSse("message_start", {
      type: "message_start",
      message: {
        id: `msg_${Date.now()}`,
        type: "message",
        role: "assistant",
        model: model || fallbackModel,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: usage.input_tokens ?? 0, output_tokens: 0 },
      },
    });
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payloadStr = line.slice(5).trim();
      if (!payloadStr || payloadStr === "[DONE]") continue;

      let evt;
      try {
        evt = JSON.parse(payloadStr);
      } catch {
        continue;
      }

      if (evt.type === "response.created") {
        yield ensureMessageStart(evt.response?.model, evt.response?.usage);
      } else if (evt.type === "response.output_item.added") {
        yield ensureMessageStart(fallbackModel);
        const item = evt.item;
        if (item?.type === "reasoning") {
          yield formatSse("content_block_start", {
            type: "content_block_start",
            index: blockIndex,
            content_block: { type: "thinking", thinking: "" },
          });
        } else if (item?.type === "message") {
          yield formatSse("content_block_start", {
            type: "content_block_start",
            index: blockIndex,
            content_block: { type: "text", text: "" },
          });
        } else if (item?.type === "function_call") {
          sawToolUse = true;
          yield formatSse("content_block_start", {
            type: "content_block_start",
            index: blockIndex,
            content_block: { type: "tool_use", id: item.call_id, name: item.name, input: {} },
          });
        }
      } else if (evt.type === "response.reasoning_summary_text.delta") {
        yield formatSse("content_block_delta", {
          type: "content_block_delta",
          index: blockIndex,
          delta: { type: "thinking_delta", thinking: evt.delta ?? "" },
        });
      } else if (evt.type === "response.output_text.delta") {
        yield formatSse("content_block_delta", {
          type: "content_block_delta",
          index: blockIndex,
          delta: { type: "text_delta", text: evt.delta ?? "" },
        });
      } else if (evt.type === "response.function_call_arguments.delta") {
        yield formatSse("content_block_delta", {
          type: "content_block_delta",
          index: blockIndex,
          delta: { type: "input_json_delta", partial_json: evt.delta ?? "" },
        });
      } else if (evt.type === "response.output_item.done") {
        const item = evt.item;
        // 完了した reasoning アイテムから encrypted_content を抽出し signature_delta として送信
        if (item?.type === "reasoning" && item.encrypted_content) {
          yield formatSse("content_block_delta", {
            type: "content_block_delta",
            index: blockIndex,
            delta: {
              type: "signature_delta",
              signature: encodeReasoningSignature(item),
            },
          });
        }
        yield formatSse("content_block_stop", {
          type: "content_block_stop",
          index: blockIndex,
        });
        blockIndex += 1;
      } else if (evt.type === "response.completed") {
        const usage = evt.response?.usage ?? {};
        yield formatSse("message_delta", {
          type: "message_delta",
          delta: {
            stop_reason: sawToolUse ? "tool_use" : "end_turn",
            stop_sequence: null,
          },
          usage: {
            output_tokens: usage.output_tokens ?? 0,
          },
        });
        yield formatSse("message_stop", { type: "message_stop" });
      }
    }
  }
}

```

---

## 4. 既存 Node.js プロキシへの組み込みと検証チェックリスト

### 4.1 ルーティング組み込み例（Express / Fastify 等共通）

```javascript
import {
  buildUpstreamHeaders,
  transformClaudeRequestForMeta,
} from "./muse-effort-adapter.mjs";
import {
  convertResponsesJsonToAnthropicMessage,
  streamResponsesSseToAnthropicSse,
} from "./muse-responses-reverse.mjs";

// POST /v1/messages ハンドラ内
async function handleAnthropicMessages(req, res) {
  const { endpointPath, effortApplied, body } = transformClaudeRequestForMeta(
    req.body,
    req.headers,
    {
      // "responses" を推奨（max明示＋思考引き継ぎ）。既存パイプライン維持なら "messages"
      protocol: process.env.META_UPSTREAM_PROTOCOL || "responses",
      forceEffort: process.env.MUSE_FORCE_EFFORT || undefined, // 例: "max" または "xhigh"
      defaultEffort: "max",
      minDeepTokens: 32768,
    }
  );

  // 検証用構造化ログ（運用開始時に必ず確認）
  console.log(
    JSON.stringify({
      tag: "meta-proxy-egress",
      model: body.model,
      endpointPath,
      effortApplied,
      reasoningField: body.reasoning ?? body.output_config ?? "(omitted -> server default max)",
      maxTokens: body.max_output_tokens ?? body.max_tokens,
      replayedReasoningCount: Array.isArray(body.input)
        ? body.input.filter((i) => i.type === "reasoning").length
        : "n/a",
    })
  );

  const upstream = await fetch(`https://api.meta.ai${endpointPath}`, {
    method: "POST",
    headers: buildUpstreamHeaders(req.headers, process.env.META_API_KEY),
    body: JSON.stringify(body),
  });

  if (!upstream.ok) {
    const errText = await upstream.text();
    return res.status(upstream.status).send(errText);
  }

  // /v1/messages 直通の場合はそのままパススルー
  if (endpointPath === "/v1/messages") {
    res.status(upstream.status);
    res.setHeader("content-type", upstream.headers.get("content-type") || "application/json");
    if (body.stream) {
      for await (const chunk of upstream.body) res.write(chunk);
      return res.end();
    }
    return res.send(await upstream.text());
  }

  // /v1/responses の場合は Anthropic /v1/messages 形式へ逆変換
  if (body.stream) {
    res.setHeader("content-type", "text/event-stream; charset=utf-8");
    res.setHeader("cache-control", "no-cache");
    for await (const sseChunk of streamResponsesSseToAnthropicSse(upstream, body.model)) {
      res.write(sseChunk);
    }
    return res.end();
  }

  const respJson = await upstream.json();
  return res.json(convertResponsesJsonToAnthropicMessage(respJson));
}

```

### 4.2 本番適用前の必須点検項目（HTTP 400 / 劣化防止）

| 点検項目 | 合格基準 | 不備がある場合の症状 |
| --- | --- | --- |
| **1. `effort` の出力形** | `/v1/responses` なら `reasoning.effort: "max"`、`/v1/messages`（`muse-ember-1.1`）なら `output_config.effort` が省略（または `xhigh` 明示）になっていること。 | `medium` や `high` にフォールバックし、深く推論せず浅い回答になる。 |
| **2. 出力トークン予算** | `max_output_tokens` または `max_tokens` が `32768` 以上であること。 | 推論トークンで上限を使い切り、ツール呼び出し JSON が途中切断される。 |
| **3. `reasoning` アイテムの `summary**` | `/v1/responses` の `input` 配列に復元する全 `reasoning` オブジェクトに `summary: []` が含まれていること。 | Meta Model API から HTTP 400（必須フィールド欠落）が返る。 |
| **4. `reasoning` アイテムの配置順序** | `input` 配列内で `type: "reasoning"` の直後に必ず `role: "assistant"` または `type: "function_call"` が続いていること（直後に `user` や `function_call_output` のみが来ないこと）。 | Meta Model API から HTTP 400（`param: "input"` 順序違反）が返る。 |
| **5. `store: false` との整合** | `include: ["reasoning.encrypted_content"]` 使用時に `previous_response_id` を絶対に送信しないこと。 | Meta Model API から HTTP 400（`param: "include"` 排他違反）が返る。 |

---

**結論として、既存の Node.js プロキシに対して「① Ingress での `effort` 強制補完と `max_tokens >= 32768` 引き上げ」「② `/v1/messages` 経路での `max` 指定時のパラメータ省略制御（または `/v1/responses` 経路での `reasoning.effort: "max"` 明示変換）」「③ `/v1/responses` 経路での `reasoning.encrypted_content` 暗号化思考アイテムの `signature` 経由双方向リプレイ」を組み込むことで、Claude Code 側のモデル判定に一切左右されずに `Muse Ember 1.1` の最大推論能力を 100% 引き出すことができます。** まずは既存の Node.js プロキシに上記 2 モジュール（`muse-effort-adapter.mjs` と `muse-responses-reverse.mjs`）を組み込み、`META_UPSTREAM_PROTOCOL=responses` モードで `replayedReasoningCount` が 2 ターン目以降に `1` 以上で計上されることをログで確認してください。
