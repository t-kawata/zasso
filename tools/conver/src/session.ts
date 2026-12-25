// session.ts — ACP セッション管理
// claude-agent-acp の起動から dispose までの全ライフサイクルを管理する。
//
// Permission handling is two-layered, both layers converge on bypass:
//   1) runSession requires bypassPermissions via session/set_mode before the
//      first prompt (auto mode is strictly prohibited; see PX-496)
//   2) onRequest(session/request_permission) auto-selects allow_always for the
//      bypass-immune safety-check asks that still reach the client
//
// dispose エラーは握りつぶす — セッション破棄の失敗がプロセス全体の停止を
// 引き起こしてはならない。
//
// 注: @agentclientprotocol/sdk ^2.5.0 の型名は以下に基づく。
// 旧バージョンでは acp.NdJsonStream / acp.MonadClient という型名が
// 使用されていたが、SDK 更新に伴い現在の型名（acp.Stream / acp.ClientApp）
// に変更された。RFC-001（RFC_ROOT.md）も本実装に追従している。

import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { Writable, Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import * as acp from "@agentclientprotocol/sdk";
import { CommandTimeoutError } from "./error.js";
import { MessageLineWriter } from "./line-writer.js";
import { waitForWindow } from "./step-timer.js";
import type { WatcherConfig } from "./watcher.js";
import { sanitizeTerminalText } from "./display/terminal-text.js";
import { composePrompt } from "./command-history.js";
import { GrantRegistry, loadGrants } from "./advisor/grant.js";
import type { Grant } from "./advisor/grant.js";
import { createCommandScope, decideToolCall, setCurrentCommand } from "./advisor/scope.js";
import type { CommandScope, ScopeDecision, ToolCallView } from "./advisor/scope.js";
import {
  MissingRuntimeDependencyError,
  buildAcpInstallCommands,
  resolveAcpBinaryForProcess,
} from "./runtime-dependencies.js";

// The installed tree is the resolution root. tsc output leaves DIRNAME at
// dist/, while the bundle leaves it beside the mirrored package.json; the
// resolver's parent walk covers both layouts.
const DIRNAME = path.dirname(fileURLToPath(import.meta.url));

// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
function defaultResolveAcpBinary(): string | null {
  return resolveAcpBinaryForProcess(DIRNAME);
}

// Grace period (ms) before a claude-agent-acp child that ignores SIGTERM is
// force-killed with SIGKILL during session teardown.
export const CHILD_GRACE_MS = 2000;

// Timeout (ms) for ACP session initialization (spawn + connect + buildSession).
const SESSION_INIT_TIMEOUT_MS = 30000;

// The only permission mode conver sessions may run in. Auto mode is strictly
// prohibited: its in-CLI classifier gates tool calls and stalls unattended
// runs whenever the classifier model is unavailable (PX-496).
const REQUIRED_PERMISSION_MODE = "bypassPermissions";

// ACP セッションの状態を保持するインターフェース
// [::TICKET::] PX-149 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-149 --for-spec --no-implementation-order`.
export interface AcpSession {
  proc: ChildProcess;
  stream: acp.Stream;
  sessionId: string;
  ctx: acp.ClientContext;
  session: acp.ActiveSession;
  /** connectWith 経由で開いた接続（手動 close 用。破棄は shutdownChildProcess が行う） */
  connection: { close: (error?: unknown) => void };
}

// runCommand のオプション
// [::TICKET::] PX-403, PX-404, PX-454, PX-466, P28-1, PX-493, PX-497, PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-454|PX-466|P28-1|PX-493|PX-497|PX-535)' --for-spec --no-implementation-order`.
export interface RunCommandOptions {
  timeoutMs: number;
  /**
   * Inactivity bound in milliseconds: the command fails when no session update
   * arrives within this span. 0 or undefined disables only the idle bound; the
   * total timeoutMs bound always applies (PX-493 C002).
   */
  idleTimeoutMs?: number;
  verbose: boolean;
  /**
   * Watcher window applied before this command is sent.
   * Undefined means a non-watcher run: waitForWindow returns immediately.
   */
  // [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
  watcherConfig?: WatcherConfig;
  /** Repetition escalation level appended to the prompt (0 = none). */
  escalationLevel?: number;
  /** Stage-specific override appended after the shared directive (undefined = none). */
  promptOverride?: string;
  /** Package-family reference appended before the stage override (undefined = none). */
  packageReference?: string;
  /** True when this send repeats a command that was already sent (undefined = first send). */
  isResume?: boolean;
  /** Send the command text verbatim without composePrompt directives. */
  rawPrompt?: boolean;
  /** Provider model id, carried for call-site parity; prompt composition is model-independent (see composePrompt). */
  model?: string;
  /** Receives every session/update notification before it is interpreted. */
  onUpdate?: (update: acp.SessionUpdate) => void;
  /** Called when the prompt turn ends, so a renderer can flush buffered text. */
  onFlush?: () => void;
}

let agentStderrSink: (text: string) => void = (text) => process.stderr.write(text);

/** Route child stderr through the display layer; tests can replace it. */
export function setAgentStderrSink(sink: (text: string) => void): void {
  agentStderrSink = sink;
}

// プロバイダー接続設定。claude-agent-acp（Claude Code）の ANTHROPIC_* env 契約に
// 委ね、baseUrl / model / apiKey を外部から注入可能にする（PX-151）。
// [::TICKET::] PX-151 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-151 --for-spec --no-implementation-order`.
export interface SessionConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
}

// 認証不要プロバイダー（Ollama 等）向けのトークン。Claude Code は値そのものを
// 検証しないため、keyless を示すプレースホルダで十分。
const KEYLESS_AUTH_TOKEN = "keyless";

// Claude Code selects a 1M window for a model carrying this context-size tag;
// it strips the tag before the API call, so provider model IDs stay unchanged.
const CONTEXT_TAG = "[1m]";

// Claude Code assumes 200000 tokens for an unrecognized model. Conver owns this
// value so every stage session sees the same 1M window regardless of the shell.
const ONE_MILLION_TOKENS = "1048576";

/** Append the context tag once; an existing tag in any case is preserved. */
// [::TICKET::] PX-473 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-473 --for-spec --no-implementation-order`.
function withContextTag(model: string): string {
  return model.toLowerCase().endsWith(CONTEXT_TAG)
    ? model
    : `${model}${CONTEXT_TAG}`;
}

// 子プロセスへ注入する env を構築する純関数。
// ...process.env を継承しつつ conver が制御する ANTHROPIC_* のみ上書きする。
// 他プロバイダー固有 env（ANTHROPIC_CUSTOM_HEADERS 等）は透過する。
export function buildSpawnEnv(config: SessionConfig): NodeJS.ProcessEnv {
  const inheritedEnv: NodeJS.ProcessEnv = { ...process.env };
  // A parent shell must not disable the force. The key is deleted rather than
  // emptied because any present value makes Claude Code reject 1M context.
  delete inheritedEnv.CLAUDE_CODE_DISABLE_1M_CONTEXT;
  return {
    ...inheritedEnv,
    ANTHROPIC_BASE_URL: config.baseUrl,
    ANTHROPIC_AUTH_TOKEN:
      config.apiKey === "" ? KEYLESS_AUTH_TOKEN : config.apiKey,
    ANTHROPIC_MODEL: withContextTag(config.model),
    // OPUS tier は env 上書きを優先、未設定なら model にフォールバックする。
    // プロバイダー固有モデル名をハードコードしない（PX-151 C004）。
    ANTHROPIC_DEFAULT_OPUS_MODEL: withContextTag(
      process.env.ANTHROPIC_DEFAULT_OPUS_MODEL ?? config.model,
    ),
    ANTHROPIC_DEFAULT_SONNET_MODEL: withContextTag(config.model),
    ANTHROPIC_DEFAULT_HAIKU_MODEL: withContextTag(config.model),
    CLAUDE_CODE_SUBAGENT_MODEL: withContextTag(config.model),
    CLAUDE_CODE_EFFORT_LEVEL: "high",
    CLAUDE_CODE_MAX_CONTEXT_TOKENS: ONE_MILLION_TOKENS,
    // OpenRouter 等のゲートウェイでは Anthropic 直認証へのフォールバックを防ぐため
    // 明示的に空文字にする（未設定のままでは古いログインが優先され得る）。
    ANTHROPIC_API_KEY: "",
  };
}

// Anthropic 互換エンドポイント経由で claude-agent-acp 子プロセスを起動する
//
// env に注入する環境変数は buildSpawnEnv() が一元的に構築する。
// spawnFn はテスト時に child_process.spawn を差し替えるための注入シーム
// （デフォルトは実 spawn）。既定動作を変えずに env の検証を可能にする。
export function spawnAgent(
  config: SessionConfig,
  cwd: string = process.cwd(),
  spawnFn: typeof spawn = spawn,
  resolveBinary: () => string | null = defaultResolveAcpBinary,
): { proc: ChildProcess; stream: acp.Stream } {
  const acpBinary = resolveBinary();
  if (acpBinary === null) {
    const commands = buildAcpInstallCommands(DIRNAME, process.platform);
    throw new MissingRuntimeDependencyError(
      `claude-agent-acp was not found. Run:\n${commands
        .map((command) => `  ${command}`)
        .join("\n")}\nThen re-run conver.js.`,
      commands,
    );
  }

  const proc = spawnFn(acpBinary, [], {
    cwd,
    stdio: ["pipe", "pipe", "pipe"],
    // プロセスグループリーダー化する。teardown で claude-code 孫プロセスまで
    // process.kill(-pid, sig) で確実に終了できるようにするため（PX-150 C004）。
    detached: true,
    env: {
      ...buildSpawnEnv(config),
      // The agent's shell may cd to the workspace root, so pin the package
      // directory for commands that attribute history to the current package.
      CONVER_PACKAGE_DIR: path.resolve(cwd),
    },
  });

  // claude-agent-acp の起動失敗（ENOENT）のみ捕捉する。
  // 起動後のエラー（EPIPE など）は createSession / runUntil が適切に処理
  // するため、ここでは process.exit を呼ばない（セッション終了時のパイプ
  // 切断エラーでプロセス全体が強制終了するのを防ぐ）。
  proc.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "ENOENT") {
      const commands = buildAcpInstallCommands(DIRNAME, process.platform);
      console.error("");
      console.error("error: claude-agent-acp was not found.");
      console.error("Run:");
      for (const command of commands) console.error(`  ${command}`);
      console.error("");
      process.exit(1);
    }
    // 起動後のエラーは無視する（createSession / runUntil がハンドリングする）
  });

  // パイプのエラーをサイレントに抑止 — 子プロセス終了時の EPIPE などは
  // 上位のエラー処理で既にカバーされている。
  // 各パイプに対して2重にエラーハンドラを設定し、どのレベルでエラーが
  // 発生しても確実に捕捉する。
  proc.stdin?.on("error", () => {});
  proc.stdout?.on("error", () => {});
  proc.stderr?.on("error", () => {});
  proc.stderr?.on("data", (chunk: Buffer | string) => {
    agentStderrSink(chunk.toString());
  });

  // Node.js Stream → Web Stream 変換 → ACP ndjson Stream
  // Writable.toWeb / Readable.toWeb は Node.js 26 の型では any を返すため、
  // ndJsonStream が期待する型にキャストする
  const stream = acp.ndJsonStream(
    Writable.toWeb(proc.stdin!) as unknown as WritableStream<Uint8Array>,
    Readable.toWeb(proc.stdout!) as unknown as ReadableStream<Uint8Array>,
  );

  return { proc, stream };
}

/** One permission option offered by the agent on a permission ask. */
// [::TICKET::] PX-496, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-496|PX-509)' --for-spec --no-implementation-order`.
export interface PermissionOptionLike {
  optionId: string;
  kind: string;
}

/** One decision from the ACP permission handler, recorded for the command. */
// [::TICKET::] PX-509, PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-509|PX-512)' --for-spec --no-implementation-order`.
export interface ScopeDecisionEvent {
  readonly at: string;
  readonly tool: string | null;
  readonly path: string | null;
  readonly verdict: "allow" | "reject";
  readonly reason: string;
  readonly grantKind?: Grant["kind"];
  /** The conver command the decision belongs to, when the scope carries one. */
  readonly command?: string | null;
}

const scopeJournal: ScopeDecisionEvent[] = [];

/** Clear the decision journal before one command opens its session. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export function clearScopeJournal(): void {
  scopeJournal.length = 0;
}

/** Drain the decision journal after one command ends. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export function drainScopeJournal(): ScopeDecisionEvent[] {
  return scopeJournal.splice(0);
}

/** Select the option conver auto-approves: allow_always, then allow_once, then the first offered. */
export function selectAllowedPermissionOption(options: readonly PermissionOptionLike[]): string {
  const preferred =
    options.find((option) => option.kind === "allow_always") ??
    options.find((option) => option.kind === "allow_once");
  return preferred?.optionId ?? options[0]?.optionId ?? "";
}

/**
 * Require bypassPermissions on a freshly started session. A rejection
 * propagates so session initialization fails instead of continuing in
 * whatever mode the agent defaulted to (PX-496 C001/C002).
 */
// [::TICKET::] PX-496 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-496 --for-spec --no-implementation-order`.
async function requestBypassPermissionMode(ctx: acp.ClientContext, sessionId: string): Promise<void> {
  await ctx.request(acp.methods.agent.session.setMode, {
    sessionId,
    modeId: REQUIRED_PERMISSION_MODE,
  });
}

/** Select a reject option, or null when the agent offered none. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export function selectRejectOption(options: readonly PermissionOptionLike[]): string | null {
  const preferred =
    options.find((option) => option.kind === "reject_once") ??
    options.find((option) => option.kind === "reject_always") ??
    options.find((option) => option.kind.startsWith("reject_"));
  return preferred?.optionId ?? null;
}

/** Map the ACP tool-call update to the adviser's small view. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export function toToolCallView(toolCall: {
  name?: string | null;
  kind?: string | null;
  locations?: Array<{ path: string }> | null;
  rawInput?: unknown;
}): ToolCallView {
  return {
    name: toolCall.name ?? null,
    kind: toolCall.kind ?? null,
    locations: (toolCall.locations ?? []).map((location) => location.path),
    rawInput: toolCall.rawInput,
  };
}

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export type PermissionOutcome =
  | { readonly outcome: "selected"; readonly optionId: string }
  | { readonly outcome: "cancelled" };

/**
 * Decide one permission request.
 *
 * A missing scope keeps the historical allow behavior for tests and callers
 * that have not adopted the scope. A protected or out-of-scope call selects a
 * reject option; when the agent offers none, the request is cancelled rather
 * than silently allowed.
 */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export function decidePermissionResponse(
  scope: CommandScope | undefined,
  grants: GrantRegistry,
  params: { toolCall: ToolCallView; options: readonly PermissionOptionLike[] },
): PermissionOutcome {
  if (scope === undefined) {
    return { outcome: "selected", optionId: selectAllowedPermissionOption(params.options) };
  }
  const decision = decideToolCall(scope, params.toolCall, grants);
  if (decision.verdict === "reject") {
    const reject = selectRejectOption(params.options);
    return reject === null ? { outcome: "cancelled" } : { outcome: "selected", optionId: reject };
  }
  return { outcome: "selected", optionId: selectAllowedPermissionOption(params.options) };
}

// ClientApp を構築し、permission ハンドラを設定する。
//
// ACP の session/request_permission を scope 判定に通す。scope が無い場合は
// 従来どおり allow_always を選び、PX-496 の bypassPermissions と後方互換を保つ。
// bypassPermissions の下でもクライアントまで届く安全確認がこの層の対象である。
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export function buildClientApp(
  scope?: CommandScope,
  grants: GrantRegistry = new GrantRegistry(),
): acp.ClientApp {
  return acp
    .client({ name: "conver" })
    .onRequest(acp.methods.client.session.requestPermission, ({ params }) => {
      const toolCall = toToolCallView(params.toolCall);
      let decision: ScopeDecision;
      if (scope === undefined) {
        decision = { verdict: "allow", reason: "no scope" };
      } else {
        // The agent writes a request file during the session; refresh before
        // every decision so a grant declared moments ago is visible.
        grants.refresh(scope.workspaceRoot ?? scope.packageDirectory);
        decision = decideToolCall(scope, toolCall, grants);
      }
      scopeJournal.push({
        at: new Date().toISOString(),
        tool: toolCall.name,
        path: decision.path ?? null,
        verdict: decision.verdict,
        reason: decision.reason,
        command: scope?.command?.currentCommand ?? null,
        ...(decision.grantKind === undefined ? {} : { grantKind: decision.grantKind }),
      });
      if (decision.verdict === "reject") {
        const reject = selectRejectOption(params.options);
        return reject === null
          ? { outcome: { outcome: "cancelled" as const } }
          : { outcome: { outcome: "selected" as const, optionId: reject } };
      }
      return {
        outcome: {
          outcome: "selected" as const,
          optionId: selectAllowedPermissionOption(params.options),
        },
      };
    })
    .onNotification(acp.methods.client.session.update, () => {});
}

// withSession — ACP セッションのライフサイクルを管理する
//
// 1. spawnAgent() で claude-agent-acp 子プロセス + ndjson stream 起動
// 2. connectWith() で接続を開き、initialize → buildSession を実行
// 3. callback(session) を connectWith のコールバック内部で実行（接続が閉じる前）
// 4. finally でセッションと子プロセスをクリーンアップ
//
// 注意: connectWith の runUntil はコールバック完了後に接続を閉じるため、
// コールバックは必ず接続コールバックの内部で実行しなければならない。
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export interface SessionGuardOptions {
  /** The conver command this session runs; attributed to every permission decision. */
  readonly command?: string;
  /** The scope the caller already snapshotted, so both layers share one object. */
  readonly scope?: CommandScope;
}

export async function withSession<T>(
  cwd: string,
  config: SessionConfig,
  fn: (session: AcpSession) => Promise<T>,
  options: SessionGuardOptions = {},
): Promise<T> {
  const scope = options.scope ?? createCommandScope(cwd, options.command);
  setCurrentCommand(scope, options.command ?? null);
  const grants = loadGrants(scope.workspaceRoot ?? cwd);
  clearScopeJournal();
  const { proc, stream } = spawnAgent(config, cwd);
  const app = buildClientApp(scope, grants);
  return runSession(app, stream, proc, cwd, fn);
}

/**
 * Establish an ACP session via connectWith and run `fn` inside the callback.
 *
 * Guard: a connectWith/runUntil rejection — the SDK rejects with 'ACP
 * connection closed' when the connection dies before the callback settles
 * (jsonrpc.js runUntil) — must never escape as an unhandledRejection. The
 * outer-promise settle is idempotent, so a redundant reject here is a no-op;
 * clearTimeout also covers the case where connectWith rejects before the
 * callback ever runs (no other code clears the init timer then).
 */
export async function runSession<T>(
  app: acp.ClientApp,
  stream: acp.Stream,
  proc: ChildProcess,
  cwd: string,
  fn: (session: AcpSession) => Promise<T>,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => {
      void shutdownChildProcess(proc, CHILD_GRACE_MS);
      reject(new Error("ACPセッション初期化タイムアウト"));
    }, SESSION_INIT_TIMEOUT_MS);

    // ★ acp-test.mjs と同じ connectWith パターン
    //    callback をコールバック内部で実行し、接続が閉じられる前に完了させる
    const connectPromise = app.connectWith(stream, async (ctx) => {
      let activeSession: acp.ActiveSession | null = null;
      try {
        await ctx.request(acp.methods.agent.initialize, {
          protocolVersion: acp.PROTOCOL_VERSION,
          clientCapabilities: {} as never,
        });

        const startedSession = await ctx.buildSession(cwd).start();
        activeSession = startedSession;

        // Auto mode is strictly prohibited: confirm bypassPermissions before
        // the callback (and therefore any prompt) can run (PX-496 C001/C002).
        // The init timer stays armed across this request so a hung set_mode
        // fails initialization instead of hanging the session start forever.
        await requestBypassPermissionMode(ctx, startedSession.sessionId);
        clearTimeout(timeout);

        const acpSession: AcpSession = {
          proc,
          stream,
          sessionId: startedSession.sessionId,
          ctx,
          session: startedSession,
          connection: { close: () => { proc.stdin?.end(); proc.kill(); } },
        };

        resolve(await fn(acpSession));
      } catch (err) {
        reject(err);
      } finally {
        try { activeSession?.dispose(); } catch { /* ignore */ }
        // Ensure the child is dead before the SDK teardown closes its stdout
        // pipe; otherwise an in-flight write crashes the child with EPIPE.
        await shutdownChildProcess(proc, CHILD_GRACE_MS);
      }
    });

    // Guard (PX-150 C001): connectWith/runUntil rejections must never escape as
    // process-level unhandledRejection events.
    void connectPromise.catch((err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

/** Text payload of a content block, or an empty string for non-text blocks. */
// [::TICKET::] PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-404 --for-spec --no-implementation-order`.
function textOfContent(content: unknown): string {
  if (content !== null && typeof content === "object" && "text" in content) {
    const value = (content as { text?: unknown }).text;
    return typeof value === "string" ? value : "";
  }
  return "";
}

// ACP セッションでコマンドを実行する
//
// prompt でコマンドを送信後、nextUpdate でストリーミング更新を読み取る。
// verbose モード時は agent_message_chunk を MessageLineWriter 経由で stdout に
// 書き出し、メッセージが横に連結しないよう行単位で改行する。
// timeoutMs 超過時は CommandTimeoutError を throw する。
export async function runCommand(
  acpSession: AcpSession,
  command: string,
  options: RunCommandOptions,
): Promise<string> {
  // Fail fast if the claude-agent-acp child already died before this command.
  if (acpSession.proc.exitCode != null || acpSession.proc.signalCode != null) {
    throw new Error(
      `claude-agent-acp 子プロセスはすでに終了しています (command=${command}, exit code=${acpSession.proc.exitCode}, signal=${acpSession.proc.signalCode ?? "none"})`,
    );
  }

  // Every command path funnels through this function, so this is the one gate
  // that keeps a stage-engine command, pickup, retry, or shared-session command
  // from starting outside the watcher window. A command that already started is
  // never interrupted: the gate only prevents the next prompt.
  // [::TICKET::] P28-1 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P28-1 --for-spec --no-implementation-order`.
  await waitForWindow(options.watcherConfig);

  // Race nextUpdate() against the child's 'exit' so a mid-command child crash
  // never hangs until timeoutMs and surfaces a clear, phase-attributable error.
  let rejectOnChildExit: (err: Error) => void = () => {};
  const childExited = new Promise<never>((_, reject) => {
    rejectOnChildExit = reject;
  });
  const onChildExit = (code: number | null, signal: NodeJS.Signals | null) => {
    rejectOnChildExit(
      new Error(
        `claude-agent-acp 子プロセスがコマンド完了前に終了しました (command=${command}, exit code=${code}, signal=${signal ?? "none"})`,
      ),
    );
  };
  acpSession.proc.once("exit", onChildExit);

  // verbose 出力の行組み立て。finally の flush で端数を必ず改行して閉じる。
  const messageWriter = new MessageLineWriter((line) => process.stdout.write(sanitizeTerminalText(line)));
  let rendererFlushed = false;
  const flushRendererOnce = (): void => {
    if (rendererFlushed) return;
    rendererFlushed = true;
    options.onFlush?.();
  };

  try {
    // prompt() は非同期で開始し、nextUpdate() でストリーミング更新を
    // 読み取るために await しない（意図的）。SDK は同一の失敗を
    // updates.reject() 経由で nextUpdate() にも配送するため、ここでは
    // 未処理 rejection の発生だけを防ぐ（PX-150 C001）。
    // Promise.resolve で包むのは、テストのモック prompt が非 Promise を
    // 返す場合にも .catch を安全に呼べるようにするため。
    const promptText = options.rawPrompt === true
      ? command
      : composePrompt(
          command,
          options.escalationLevel ?? 0,
          options.promptOverride,
          options.packageReference,
          options.isResume ?? false,
        );
    void Promise.resolve(
      acpSession.session.prompt(promptText),
    ).catch(() => {
      // エラーは nextUpdate() 経由で拾われるためここでは握りつぶさない。
    });

    const startTime = Date.now();
    let lastActivityAt = startTime;
    const idleTimeoutMs = options.idleTimeoutMs ?? 0;
    let responseText = "";

    // Race each wait against the nearer of the total deadline and the idle
    // deadline, so timeoutMs bounds silent waits as well as gaps between
    // messages (PX-493 C001/C002). The timer is cleared on every settle.
    const createDeadlineError = (idleExpired: boolean): CommandTimeoutError => {
      process.stderr.write(
        `[command-timeout] command=${command} timeoutMs=${options.timeoutMs} idleTimeoutMs=${idleTimeoutMs}\n`,
      );
      return idleExpired
        ? new CommandTimeoutError(
            `コマンドが無応答タイムアウトしました: ${command} (idle ${idleTimeoutMs}ms)`,
          )
        : new CommandTimeoutError(
            `コマンドがタイムアウトしました: ${command} (${options.timeoutMs}ms)`,
          );
    };

    for (;;) {
      const now = Date.now();
      const elapsedMs = now - startTime;
      if (elapsedMs >= options.timeoutMs) {
        throw createDeadlineError(false);
      }
      const idleRemainingMs = idleTimeoutMs > 0
        ? idleTimeoutMs - (now - lastActivityAt)
        : Number.POSITIVE_INFINITY;
      if (idleRemainingMs <= 0) {
        throw createDeadlineError(true);
      }
      const totalRemainingMs = options.timeoutMs - elapsedMs;
      const idleExpiresFirst = idleRemainingMs <= totalRemainingMs;
      const waitMs = Math.min(totalRemainingMs, idleRemainingMs);
      let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        deadlineTimer = setTimeout(
          () => reject(createDeadlineError(idleExpiresFirst)),
          waitMs,
        );
      });
      let msg;
      try {
        msg = await Promise.race([
          acpSession.session.nextUpdate(),
          childExited,
          deadline,
        ]);
      } finally {
        clearTimeout(deadlineTimer);
      }
      lastActivityAt = Date.now();
      // msg が空（初期化未完など）の場合はスキップする
      if (!msg) {
        continue;
      }

      if (msg.kind === "stop") {
        flushRendererOnce();
        messageWriter.flush();
        break;
      }

      if (msg.kind === "session_update") {
        options.onUpdate?.(msg.update);
        if (msg.update.sessionUpdate === "agent_message_chunk") {
          responseText += textOfContent(msg.update.content);
          // The legacy verbose path remains for callers without a renderer.
          if (options.onUpdate === undefined && options.verbose) {
            messageWriter.push(textOfContent(msg.update.content));
          }
        }
      }
    }

    return responseText;
  } finally {
    // タイムアウトや子プロセス終了で抜けた場合も、保留中の行を改行して閉じる。
    flushRendererOnce();
    messageWriter.flush();
    // Always remove the exit listener so a teardown-time exit cannot reject an
    // already-settled promise or leak listeners across runCommand calls.
    acpSession.proc.off("exit", onChildExit);
  }
}

/**
 * Ensure the claude-agent-acp child is dead before the SDK tears down the
 * stdio pipe. Sends stdin EOF, then SIGTERM, waits up to graceMs for the child
 * to exit, and force-kills with SIGKILL if it ignores SIGTERM.
 *
 * Never throws: stdin.end / kill errors are swallowed because teardown must
 * not fail the outer session promise. A child that is already dead is a no-op.
 */
export async function shutdownChildProcess(
  proc: ChildProcess,
  graceMs: number,
): Promise<void> {
  if (proc.exitCode != null) return;
  try {
    proc.stdin?.end();
  } catch {
    // ignore — EOF failure must not block termination
  }
  signalChildProcess(proc, "SIGTERM");
  if (proc.exitCode != null) return;
  await new Promise<void>((resolve) => {
    let timer: NodeJS.Timeout;
    const onExit = () => {
      clearTimeout(timer);
      resolve();
    };
    timer = setTimeout(() => {
      proc.off("exit", onExit);
      signalChildProcess(proc, "SIGKILL");
      resolve();
    }, graceMs);
    proc.once("exit", onExit);
  });
}

/**
 * Signal the claude-agent-acp child and, when it leads a process group
 * (spawned with detached:true), its claude-code grandchild too (PX-150 C004).
 * A negative pid targets the whole group, so the grandchild cannot survive
 * teardown and hold the working-directory session for the next spawn. Falls
 * back to the single process when the child is not a group leader or is gone.
 */
// [::TICKET::] PX-150 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-150 --for-spec --no-implementation-order`.
function signalChildProcess(proc: ChildProcess, signal: NodeJS.Signals): void {
  const pid = proc.pid;
  if (pid != null) {
    try {
      process.kill(-pid, signal);
      return;
    } catch {
      // fall through to single-process kill
    }
  }
  try {
    proc.kill(signal);
  } catch {
    // ignore — already dead
  }
}

// ACP セッションを破棄する
//
// session.dispose() — ActiveSession の更新ルーティングを停止
// shutdownChildProcess() — 子プロセスを EOF → SIGTERM → grace → SIGKILL で終了
//
// dispose() のエラーは握りつぶす — セッション破棄失敗が原因で
// 後続の処理（子プロセス終了等）が阻害されてはならない。
export function disposeSession(acpSession: AcpSession): void {
  try {
    acpSession.session.dispose();
  } catch {
    // dispose エラーは無視する
  }
  // Terminate the child with the shared helper so teardown never races the SDK
  // stream close (EPIPE prevention). Fire-and-forget: the public API is sync.
  void shutdownChildProcess(acpSession.proc, CHILD_GRACE_MS);
}
