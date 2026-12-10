# nodejsプロキシからの装飾ストリーミング文字列完全安全注入実装方法

## 0. 文書の目的と前提条件

本仕様書は、既存の Node.js 製 HTTP/HTTPS API プロキシ（Anthropic Messages API 互換エンドポイント `/v1/messages` を中継するプロキシ）に対し、「クライアント（Zed / ACP クライアント / Claude Code）側への一切の変更なし」**かつ**「上流プロバイダーへのノイズ漏洩 0%」を厳格に保証したうえで、プロキシ独自の装飾テキストを SSE（Server-Sent Events）ストリーミングとして注入するための完全な実装仕様である。

### 対象システム構成

```text
[Zed GUI / ACPクライアント]
       ▲ │  (純粋な ACP プロトコル：無改造)
       │ ▼
[Claude Code / Agent]
       ▲ │  (Anthropic Messages API：往路で除去 / 復路で装飾SSE注入)
       │ ▼
[既存 Node.js プロキシ]  ◀── 本仕様の実装対象（すべての制御をここで完結）
       ▲ │  (100% 無改変の純粋な API リクエスト：ノイズ漏洩 0%)
       │ ▼
[上流プロバイダー (Anthropic / Bedrock / Vertex / OpenAI互換変換先)]

```

---

## 1. 絶対遵守すべき設計原則（不変条件）

実装担当 AI は、以下の 4 つの不変条件（Invariant）をいかなる場合も破ってはならない。

1. **`thinking` ブロックの注入禁止:**
装飾には必ず `type: "text"` ブロックを使用すること。`type: "thinking"` を捏造・改変すると、Anthropic API の暗号学的署名（`signature`）検証エラーや `tool_use` 時の先頭ブロック必須ルール違反、あるいは OpenAI 互換モデルの推論崩壊を引き起こすため使用を禁止する。
2. **一意の不可視マーカーによる識別:**
プロキシが注入するすべての装飾テキストの先頭には、通常の会話・コード生成で出現しない一意の不可視プレフィックス（以下 `DECORATION_MARKER`）を付与すること。
3. **往路（Request）での無条件サニタイズ:**
プロキシが装飾を「注入したターン」か「注入しなかったターン」かにかかわらず、**上流プロバイダーへ転送するすべての `/v1/messages` リクエストの `messages` 配列から、`DECORATION_MARKER` を含む `text` ブロックを無条件に除去**すること。これにより、ツール実行の自動往復（Agent Loop）、次ターン会話、コンテキスト圧縮（`/compact`）のいずれにおいてもプロバイダーへノイズが届く経路を物理的に遮断する。
4. **SSE イベント整合性の維持:**
装飾ブロックを `index: 0` として注入したレスポンスに限り、上流から届く後続のすべてのコンテンツブロックイベントの `index` を `+1` すること。また、`message_start` イベントは 1 レスポンスにつき必ず 1 回のみ送信すること。

---

## 2. 定数およびデータ定義

```javascript
// 装飾ブロック識別用不可視マーカー（Zero-Width Space + Non-Joiner + Joiner + Word Joiner）
export const DECORATION_MARKER = '\u200B\u200C\u200D\u2060';

```

---

## 3. モジュール 1：往路リクエストの完全サニタイズ（Request Sanitizer）

Claude Code や ACP クライアントは、ツールコール（`tool_use`）の自動往復時および次ターン開始時に、直前の `assistant` 応答に含まれるすべてのコンテンツブロックを上流へ送り返す。

### 実装要件

1. `POST /v1/messages` のリクエストボディ（JSON）をパースする。
2. `body.messages` 配列内のすべての要素を走査し、`role === 'assistant'` かつ `Array.isArray(msg.content)` であるメッセージを対象とする。
3. `msg.content` 配列から、`block.type === 'text'` かつ `typeof block.text === 'string'` かつ `block.text.startsWith(DECORATION_MARKER)` を満たす要素をすべて除外する。
4. 除外後の `msg.content` が空配列 `[]` になった場合（通常は後続に本物の `text` や `tool_use` があるため発生しないが、万一発生した場合の防御策）は、空文字テキスト `[{ type: 'text', text: ' ' }]` を設定するか、そのターンが空応答であった場合の API 仕様に準拠させる。
5. **重要:** サニタイズ後のボディを用いて `Content-Length` ヘッダを再計算（または削除して `Transfer-Encoding: chunked` に委譲）したうえで上流プロバイダーへ転送すること。元の `Content-Length` をそのまま送るとバイト数不一致でハングまたは `400 Bad Request` になる。

### 実装コード（Request Sanitizer）

```javascript
/**
 * 上流プロバイダーへ送信する直前のリクエストボディから、
 * プロキシが過去に注入した装飾ブロックを完全に除去する。
 *
 * @param {object} requestBody - パース済みの Anthropic Messages API リクエストボディ
 * @returns {object} サニタイズ済みのリクエストボディ
 */
export function sanitizeRequestForUpstream(requestBody) {
  if (!requestBody || !Array.isArray(requestBody.messages)) {
    return requestBody;
  }

  const sanitizedMessages = requestBody.messages.map((message) => {
    if (message.role !== 'assistant' || !Array.isArray(message.content)) {
      return message;
    }

    const filteredContent = message.content.filter((block) => {
      if (
        block &&
        block.type === 'text' &&
        typeof block.text === 'string' &&
        block.text.startsWith(DECORATION_MARKER)
      ) {
        return false; // 装飾ブロックを完全に破棄
      }
      return true;
    });

    // 万一 content が完全に空になった場合の安全フォールバック
    if (filteredContent.length === 0) {
      return {
        ...message,
        content: [{ type: 'text', text: ' ' }],
      };
    }

    return {
      ...message,
      content: filteredContent,
    };
  });

  return {
    ...requestBody,
    messages: sanitizedMessages,
  };
}

```

---

## 4. モジュール 2：復路 SSE ストリーム注入エンジン（SSE Decoration Injector）

### 注入判定ルール

* `requestBody.stream !== true`（非ストリーミングリクエスト、例：タイトル生成や内部要約）の場合は、**装飾注入をスキップし、上流レスポンスをそのままパススルー**すること。
* `requestBody.stream === true` の場合、プロキシ独自のビジネスロジック（ルーティング先モデル、フォールバック状態、キャッシュ判定、ツール往復回数など）に基づき、「今回装飾を注入するか（`shouldInject: boolean`）」と「注入する文字列（`decorationText: string`）」を決定する。
* `shouldInject === false` の場合は、SSE パーサーを通さず上流のストリームを無改変パススルー（`upstreamRes.pipe(clientRes)`）する。

### SSE プロトコル状態遷移（先行ストリーミング ＋ シームレス切り替え）

上流プロバイダーの最初のトークン到着（TTFT）を待たずに即座に装飾をストリーミング表示し、上流のストリームが到着した瞬間に `index` を `+1` して引き継ぐため、以下の状態マシンを実装する。

```text
[状態 1: INIT]
  └─▶ プロキシが先行して以下をクライアントへ送信（TTFT待ち中も即座に表示開始）:
        1. event: message_start (仮の message オブジェクト、または上流到着待ち)
        2. event: content_block_start (index: 0, type: "text", text: "")
        3. event: content_block_delta (index: 0, text: DECORATION_MARKER + 分割チャンク1)
        4. event: content_block_delta (index: 0, text: 分割チャンク2 ...)
  └─▶ [状態 2: STREAMING_DECORATION]

[状態 2: STREAMING_DECORATION]
  └─▶ 上流プロバイダーから最初の SSE データ（通常は event: message_start）が到着:
        1. 装飾タイマーが動いていれば即座に停止し、未送信の装飾テキスト残余を一括フラッシュ
        2. event: content_block_stop (index: 0) を送信して装飾ブロックを確定終了
        3. 上流の message_start は既に送信済みのため破棄（重複送信防止）
  └─▶ [状態 3: RELAYING_UPSTREAM]

[状態 3: RELAYING_UPSTREAM]
  └─▶ 上流からの全 SSE イベントを順次中継:
        - content_block_start / content_block_delta / content_block_stop:
            data.index = data.index + 1 に書き換えて送信
        - message_delta / message_stop / ping / error:
            そのまま送信

```

### 実装上の重要エッジケース対策

1. **HTTP ステータスコードの扱い:**
* 先行して `clientRes.writeHead(200, { 'Content-Type': 'text/event-stream', ... })` を送出した後に上流が `4xx` / `5xx` エラーを返した場合、HTTP ステータスコードは既に `200` で確定しているため、上流のエラー JSON を **Anthropic SSE エラーイベント形式（`event: error\ndata: {"type":"error","error":...}\n\n`）** に変換してストリーム内に流してから `clientRes.end()` すること。Claude Code / ACP クライアントは SSE 内の `event: error` を正規の API エラーとして正しく処理できる。


2. **`message_start` の ID・モデル名整合性:**
* 先行送信する `message_start` にはダミー ID（`msg_proxy_${Date.now()}`）とリクエストされた `model` 名、初期 `usage: { input_tokens: 0, output_tokens: 0 }` を設定する。最終的なトークン使用量は上流の `message_delta` および `message_stop` に含まれるため、クライアント側の集計に支障はない。


3. **マルチバイト文字（日本語・絵文字）の分割安全性:**
* 装飾文字列をストリーミング風にチャンク分割する際は、サロゲートペア（絵文字等）を分断しないよう `Array.from(text)`（コードポイント単位の配列）で分割すること。



### 実装コード（SSE Decoration Injector）

```javascript
/**
 * SSE イベント1フレームをフォーマットしてレスポンスへ書き込む
 */
function writeSseEvent(res, eventName, dataObj) {
  if (res.writableEnded || res.destroyed) return;
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(dataObj)}\n\n`;
  res.write(payload);
}

/**
 * 文字列をサロゲートペアを壊さずに指定文字数ずつのチャンク配列に分割する
 */
function splitByCodePoints(str, chunkSize = 3) {
  const chars = Array.from(str);
  const chunks = [];
  for (let i = 0; i < chars.length; i += chunkSize) {
    chunks.push(chars.slice(i, i + chunkSize).join(''));
  }
  return chunks;
}

/**
 * 装飾テキストを先行ストリーミングしつつ、上流の Anthropic SSE ストリームを
 * index + 1 で安全に中継するコントローラを生成する。
 *
 * @param {http.ServerResponse} clientRes - クライアント（Claude Code）へのレスポンス
 * @param {string} requestedModel - リクエストで指定されたモデル名
 * @param {string} rawDecorationText - 注入する装飾テキスト（マーカー未付与の生文字列）
 * @param {object} options - { chunkSize?: number, intervalMs?: number }
 */
export function createSseDecorationStream(
  clientRes,
  requestedModel,
  rawDecorationText,
  options = {}
) {
  const { chunkSize = 4, intervalMs = 15 } = options;

  // 先頭に必ず不可視マーカーを付与し、末尾に視覚的区切り（改行2つ）を保証
  const formattedText = rawDecorationText.endsWith('\n\n')
    ? `${DECORATION_MARKER}${rawDecorationText}`
    : `${DECORATION_MARKER}${rawDecorationText.replace(/\n*$/, '')}\n\n`;

  const chunks = splitByCodePoints(formattedText, chunkSize);
  let chunkIndex = 0;
  let decorationClosed = false;
  let messageStarted = false;
  let timer = null;

  // SSE レスポンスヘッダを即座に送出
  if (!clientRes.headersSent) {
    clientRes.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
  }

  // 1. 先行 message_start と index: 0 の開始を送出
  writeSseEvent(clientRes, 'message_start', {
    type: 'message_start',
    message: {
      id: `msg_proxy_${Date.now()}`,
      type: 'message',
      role: 'assistant',
      content: [],
      model: requestedModel || 'claude-sonnet-4-6',
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 0, output_tokens: 0 },
    },
  });
  messageStarted = true;

  writeSseEvent(clientRes, 'content_block_start', {
    type: 'content_block_start',
    index: 0,
    content_block: { type: 'text', text: '' },
  });

  // 2. 装飾チャンクをタイマーで滑らかにストリーミング送出
  const sendNextChunk = () => {
    if (decorationClosed || clientRes.writableEnded) return;
    if (chunkIndex < chunks.length) {
      writeSseEvent(clientRes, 'content_block_delta', {
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'text_delta', text: chunks[chunkIndex++] },
      });
    } else {
      clearInterval(timer);
      timer = null;
    }
  };

  // 最初のチャンクは即時送出し、残りをインターバル送出
  sendNextChunk();
  if (chunkIndex < chunks.length) {
    timer = setInterval(sendNextChunk, intervalMs);
  }

  /**
   * 上流プロバイダーの応答到着時に呼び出し、残余装飾を即時フラッシュして index: 0 を閉じる
   */
  const finalizeDecorationBlock = () => {
    if (decorationClosed) return;
    decorationClosed = true;

    if (timer) {
      clearInterval(timer);
      timer = null;
    }

    // 未送信の装飾チャンクが残っていれば一括送出（上流ストリームを待たせない）
    if (chunkIndex < chunks.length) {
      const remaining = chunks.slice(chunkIndex).join('');
      chunkIndex = chunks.length;
      writeSseEvent(clientRes, 'content_block_delta', {
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'text_delta', text: remaining },
      });
    }

    writeSseEvent(clientRes, 'content_block_stop', {
      type: 'content_block_stop',
      index: 0,
    });
  };

  // SSE ラインバッファ（チャンク分断対策）
  let sseBuffer = '';

  return {
    /**
     * 上流プロバイダーから受信した生データチャンク（Buffer/string）を処理して中継する
     */
    pushUpstreamChunk(rawChunk) {
      finalizeDecorationBlock();

      sseBuffer += rawChunk.toString('utf8');
      const frames = sseBuffer.split('\n\n');
      // 末尾の不完全なフレームは次回チャンク結合用にバッファへ残す
      sseBuffer = frames.pop() ?? '';

      for (const frame of frames) {
        if (!frame.trim()) continue;

        let eventType = null;
        let dataLine = null;

        for (const line of frame.split('\n')) {
          if (line.startsWith('event:')) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLine = line.slice(5).trim();
          }
        }

        if (!dataLine) continue;

        // 上流からの [DONE] 終端マーカー等があればそのまま転送
        if (dataLine === '[DONE]') {
          clientRes.write(`data: [DONE]\n\n`);
          continue;
        }

        let parsed;
        try {
          parsed = JSON.parse(dataLine);
        } catch {
          // JSON パース不能なコメント行等はそのまま転送
          clientRes.write(`${frame}\n\n`);
          continue;
        }

        const resolvedEvent = eventType || parsed.type;

        // message_start は既に先行送出済みのためスキップ
        if (resolvedEvent === 'message_start' && messageStarted) {
          continue;
        }

        // コンテンツブロック系イベントは index を +1 してずらす
        if (
          (resolvedEvent === 'content_block_start' ||
            resolvedEvent === 'content_block_delta' ||
            resolvedEvent === 'content_block_stop') &&
          typeof parsed.index === 'number'
        ) {
          parsed.index += 1;
        }

        writeSseEvent(clientRes, resolvedEvent, parsed);
      }
    },

    /**
     * 上流プロバイダーが HTTP エラー（4xx/5xx）を返した場合に SSE error イベントとして安全に終了する
     */
    abortWithUpstreamError(statusCode, rawErrorBody) {
      finalizeDecorationBlock();

      let errorPayload = {
        type: 'api_error',
        message: `Upstream returned HTTP ${statusCode}`,
      };
      try {
        const parsedErr = JSON.parse(rawErrorBody);
        if (parsedErr.error) errorPayload = parsedErr.error;
      } catch {
        if (rawErrorBody) errorPayload.message = rawErrorBody;
      }

      writeSseEvent(clientRes, 'error', {
        type: 'error',
        error: errorPayload,
      });
      clientRes.end();
    },

    /**
     * 上流ストリーム正常終了時のクリーンアップ
     */
    end() {
      finalizeDecorationBlock();
      if (!clientRes.writableEnded) {
        clientRes.end();
      }
    },
  };
}

```

---

## 5. モジュール 3：既存プロキシへの統合フロー（Integration Handler）

既存の Node.js プロキシの `/v1/messages` ハンドラに、モジュール 1 とモジュール 2 を以下の手順で組み込む。

```javascript
import http from 'node:http';
import https from 'node:https';
import {
  sanitizeRequestForUpstream,
  createSseDecorationStream,
} from './decoration-injector.js';

/**
 * 既存の /v1/messages ハンドラ統合例
 */
export async function handleMessagesProxy(clientReq, clientRes, rawBodyBuffer) {
  let parsedBody;
  try {
    parsedBody = JSON.parse(rawBodyBuffer.toString('utf8'));
  } catch {
    clientRes.writeHead(400, { 'Content-Type': 'application/json' });
    clientRes.end(JSON.stringify({ error: { message: 'Invalid JSON body' } }));
    return;
  }

  // 【STEP 1】往路サニタイズ（全リクエストに対して無条件で実行）
  // これにより過去の装飾ブロックが上流プロバイダーへ漏洩する可能性を 0% にする
  const cleanBody = sanitizeRequestForUpstream(parsedBody);
  const upstreamPayload = Buffer.from(JSON.stringify(cleanBody), 'utf8');

  // 【STEP 2】プロキシ独自の注入判定（任意の条件を記述可能）
  const isStreaming = cleanBody.stream === true;
  const shouldInjectDecoration = isStreaming && decideWhetherToDecorate(cleanBody, clientReq);
  const decorationMessage = shouldInjectDecoration
    ? buildDecorationText(cleanBody, clientReq) // 例: "> ⚡ **Route:** `gemini-2.5-pro` | **Cache:** `HIT`"
    : null;

  // 【STEP 3】装飾コントローラの起動（上流の応答待ち中に先行ストリーミング開始）
  const sseController = shouldInjectDecoration
    ? createSseDecorationStream(clientRes, cleanBody.model, decorationMessage, {
        chunkSize: 3,
        intervalMs: 12,
      })
    : null;

  // 【STEP 4】上流プロバイダーへの転送ヘッダ構築（Content-Length の再設定を忘れないこと）
  const upstreamHeaders = { ...clientReq.headers };
  delete upstreamHeaders['host'];
  upstreamHeaders['content-length'] = String(upstreamPayload.length);
  if (isStreaming) {
    upstreamHeaders['accept-encoding'] = 'identity'; // gzip圧縮によるSSEチャンク分断・パース不能を防止
  }

  const upstreamReq = https.request(
    {
      hostname: 'api.anthropic.com', // 既存プロキシの上流ホスト
      port: 443,
      path: clientReq.url,
      method: 'POST',
      headers: upstreamHeaders,
    },
    (upstreamRes) => {
      // 装飾注入なしの場合は完全パススルー
      if (!sseController) {
        clientRes.writeHead(upstreamRes.statusCode || 200, upstreamRes.headers);
        upstreamRes.pipe(clientRes);
        return;
      }

      // 装飾注入ありで上流がエラーを返した場合
      if ((upstreamRes.statusCode || 200) >= 400) {
        let errBuf = '';
        upstreamRes.on('data', (chunk) => (errBuf += chunk.toString('utf8')));
        upstreamRes.on('end', () => {
          sseController.abortWithUpstreamError(upstreamRes.statusCode, errBuf);
        });
        return;
      }

      // 装飾注入ありで上流が正常 SSE を返した場合
      upstreamRes.on('data', (chunk) => {
        sseController.pushUpstreamChunk(chunk);
      });
      upstreamRes.on('end', () => {
        sseController.end();
      });
      upstreamRes.on('error', (err) => {
        sseController.abortWithUpstreamError(502, err.message);
      });
    }
  );

  upstreamReq.on('error', (err) => {
    if (sseController) {
      sseController.abortWithUpstreamError(502, err.message);
    } else if (!clientRes.headersSent) {
      clientRes.writeHead(502, { 'Content-Type': 'application/json' });
      clientRes.end(JSON.stringify({ error: { message: err.message } }));
    }
  });

  // クライアント切断時のリソースリーク防止
  clientRes.on('close', () => {
    if (!upstreamReq.destroyed) upstreamReq.destroy();
  });

  upstreamReq.write(upstreamPayload);
  upstreamReq.end();
}

```

---

## 6. 実装チェックリスト（AI 実装者向け自己検証項目）

コードの統合完了後、以下の全項目が満たされていることを確認すること。

* [ ] **圧縮無効化 (`accept-encoding: identity`):** 上流プロバイダーが SSE レスポンスを `gzip` や `br` で圧縮して返すと、`pushUpstreamChunk` のテキストパースが壊れる。上流リクエストヘッダに `accept-encoding: identity` を指定しているか（または既存プロキシに解凍レイヤーがある場合は解凍後のストリームを `pushUpstreamChunk` に渡しているか）。
* [ ] **`Content-Length` 更新:** `sanitizeRequestForUpstream` によってリクエストボディのバイト長が減少した際、`content-length` ヘッダを新しい `Buffer.byteLength` に更新しているか。
* [ ] **OpenAI 互換バックエンド変換との実行順序:** 既存プロキシが内部で Anthropic 形式から OpenAI 形式（DeepSeek / GLM / Qwen 等）へ変換する機能を持つ場合、**必ず「1. `sanitizeRequestForUpstream` 実行 → 2. OpenAI 形式へ変換」の順序**で処理しているか（逆順だと変換ロジックに装飾テキストが混入する）。
* [ ] **ツール往復ループ検証:** 1 ターン内で Claude Code が 3 回連続でツールを呼び出すシナリオにおいて、2 回目・3 回目の上流リクエストペイロードをログ出力（デバッグ時）した際、`DECORATION_MARKER` および装飾文言が**1 文字も含まれていない**ことを確認したか。
