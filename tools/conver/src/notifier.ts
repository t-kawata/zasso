// notifier.ts — Slack Incoming Webhook へのエラー通知モジュール
//
// 責務:
// - ErrorContext を受け取り、規定の Markdown フォーマットで Slack に通知する
// - ネットワークエラー時は最大3回の指数バックオフリトライを行う
// - リトライ全失敗時も throw せず console.error に出力する（メインループを停止させない）
//
// 参照: RFC_ROOT.md §5 (Slack 通知)
// 依存: P0-2 (CommandTimeoutError — classifyError で error.name を参照)
import http from "node:http";
import https from "node:https";
import { execSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { formatDiagnostic } from "./error.js";
import type { Diagnostic } from "./error.js";
import type { StageName } from "./stage-plan.js";

/** エラー通知に必要なコンテキスト情報 */
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
export interface ErrorContext {
  /** エラーが発生したチケットID（例: "P2-1"） */
  ticketId: string;
  /** エラーが発生した工程（例: "make-ticket"） */
  phase: string;
  /** 発生したエラーオブジェクト（name, message, stack を利用） */
  error: Error;
  /** Tickets.json のパス（絶対パス解決に使用） */
  ticketsPath: string;
  /** Workspace name, when the error belongs to a workspace run. */
  workspace?: string;
  /** Package name, when the error belongs to a package. */
  packageName?: string;
}

/**
 * whoami コマンドで実行ユーザー名を取得する。
 * execSync が失敗した場合（CI 環境など）は "unknown" を返す。
 * エラーを throw しない理由: Slack 通知がユーザー名の取得失敗で停止してはならない。
 */
function getUsername(): string {
  try {
    return execSync("whoami", { encoding: "utf-8" }).trim();
  } catch {
    return "unknown";
  }
}

/**
 * 相対パスを絶対パスに変換する。
 * realpathSync が失敗した場合（ファイル不在など）は引数をそのまま返す。
 * エラーを throw しない理由: パス解決の失敗で Slack 通知が停止してはならない。
 */
function getAbsolutePath(relativePath: string): string {
  try {
    return realpathSync(relativePath);
  } catch {
    return relativePath;
  }
}

/**
 * エラーオブジェクトを Slack 通知用の文字列に分類する。
 * 分類ルール（if-else 優先順）:
 * 1. error.name === 'CommandTimeoutError' → "CommandTimeout"
 * 2. error.message に "permission" を含む → "PermissionDenied"
 * 3. error.message に "ENOENT" を含む → "FileNotFound"
 * 4. 上記以外 → "Unknown"
 */
function classifyError(error: Error): string {
  if (error.name === "CommandTimeoutError") return "CommandTimeout";
  if (error.message?.includes("permission")) return "PermissionDenied";
  if (error.message?.includes("ENOENT")) return "FileNotFound";
  return "Unknown";
}

/**
 * ErrorContext から Slack Webhook に送信するペイロードを構築する。
 * Slack Incoming Webhook は 'text' フィールドの Markdown を解釈して表示する。
 * 戻り値の形式:
 *   { username: "conver", icon_emoji: ":x:", text: "■ conver エラー報告\n..." }
 */
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function buildSlackMessage(context: ErrorContext): object {
  const absolutePath = getAbsolutePath(context.ticketsPath);
  const username = getUsername();
  const errorType = classifyError(context.error);

  const location = [
    context.workspace ? `workspace ${context.workspace}` : null,
    context.packageName ? `package ${context.packageName}` : null,
  ].filter((part): part is string => part !== null);
  const text = [
    "■ conver エラー報告",
    ...(location.length === 0 ? [] : [`• 位置: ${location.join(" / ")}`]),
    `• Tickets.json: \`${absolutePath}\``,
    `• ユーザー: \`${username}\``,
    `• チケット: ${context.ticketId}`,
    `• 工程: ${context.phase}`,
    `• エラー種別: ${errorType}`,
    "• 説明:",
    `  > ${context.error.message || "詳細情報なし"}`,
  ].join("\n");

  return {
    username: "conver",
    icon_emoji: ":x:",
    text,
  };
}

/**
 * Slack Incoming Webhook に1回だけ通知を送信する。
 * Content-Type は application/x-www-form-urlencoded で、payload パラメータに JSON 文字列を格納する。
 * @param webhookUrl Slack Incoming Webhook URL
 * @param payload 送信するペイロードオブジェクト
 * @returns ステータスコード 2xx で resolve、それ以外またはネットワークエラーで reject
 */
function sendSlackOnce(
  webhookUrl: string,
  payload: object,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = new URL(webhookUrl);
    const body = new URLSearchParams();
    body.append("payload", JSON.stringify(payload));

    // webhook URL のプロトコルに応じて http/https を切り替える
    // 本番 Slack Webhook は HTTPS、テスト用モックサーバーは HTTP を使用する
    const isHttps = url.protocol === "https:";
    const requestFn = isHttps ? https.request : http.request;
    const defaultPort = isHttps ? 443 : 80;

    const req = requestFn(
      {
        hostname: url.hostname,
        port: url.port ? parseInt(url.port, 10) : defaultPort,
        path: url.pathname,
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          resolve();
        } else {
          reject(new Error(`Slack API returned ${res.statusCode}`));
        }
      },
    );

    req.on("error", (err) => reject(err));
    req.write(body.toString());
    req.end();
  });
}

/**
 * Slack 通知を最大 maxRetries 回リトライする。
 * リトライ間隔は 1秒 → 2秒 → 3秒 と指数バックオフする（delay = 1000 * attempt）。
 * 全試行失敗時は console.error にエラーを出力し、throw はしない。
 * throw しない理由: Slack 通知の失敗がメインループを停止させてはならない。
 * @param webhookUrl Slack Incoming Webhook URL
 * @param payload 送信するペイロードオブジェクト
 * @param maxRetries 最大リトライ回数（デフォルト 3）
 */
async function sendSlackWithRetry(
  webhookUrl: string,
  payload: object,
  maxRetries: number = 3,
): Promise<void> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await sendSlackOnce(webhookUrl, payload);
      return;
    } catch (err) {
      if (attempt < maxRetries) {
        const delay = 1000 * attempt; // 1s, 2s, 3s
        await new Promise((r) => setTimeout(r, delay));
      } else {
        console.error(
          `[conver] Slack通知送信に失敗しました（${maxRetries}回試行）: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }
}

/**
 * ErrorContext を受け取り、Slack Webhook にエラー通知を送信する。
 * 外部向け公開 API。内部で buildSlackMessage → sendSlackWithRetry を連鎖実行する。
 * @param webhookUrl Slack Incoming Webhook URL
 * @param context エラー通知コンテキスト
 */
export async function sendSlackError(
  webhookUrl: string,
  context: ErrorContext,
): Promise<void> {
  const payload = buildSlackMessage(context);
  await sendSlackWithRetry(webhookUrl, payload);
}

/** Phase-completion notification context. */
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
export interface PhaseCompleteContext {
  workspace: string;
  packageName: string;
  phaseId: number;
  reviewed: number;
  total: number;
  lastTicketKey: string;
  packageComplete: boolean;
}

/** The durable detail of one stop, shared by the console, ledger and Slack. */
// [::TICKET::] PX-478, PX-528 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-478|PX-528)' --for-spec --no-implementation-order`.
export interface StopDetail {
  code: string;
  stage: StageName | null;
  packageId: string | null;
  packageName: string | null;
  ticketKey: string | null;
  command: string | null;
  round: number | null;
  reason: string;
  remedy: string | null;
  lastCommandResponse?: string;
  /** Full diagnostic when the stop must guide a bounded repair attempt. */
  diagnostic?: Diagnostic;
}

/** Fail-stop notification context, including the reason conver stopped. */
// [::TICKET::] PX-403, PX-404, PX-478, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404|PX-478|PX-484) --for-spec --no-implementation-order`.
export interface StopContext {
  workspace: string;
  packageName: string;
  phaseId: number | null;
  ticketKey: string | null;
  command: string | null;
  reason: string;
  /** The stage that was running, when the stop happened at a stage boundary. */
  // [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
  stage?: StageName | null;
  round?: number | null;
  code?: string | null;
  remedy?: string | null;
  /** The full diagnostic when the stop is not a bare invocation error. */
  diagnostic?: Diagnostic;
}

/** The location fields every stop surface renders, in one order. */
// [::TICKET::] PX-478 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-478 --for-spec --no-implementation-order`.
export function formatStopContext(context: StopContext): string {
  const location = [
    context.packageName,
    context.phaseId === null ? null : context.phaseId === -1 ? "PX" : `P${context.phaseId}`,
    context.ticketKey,
    context.command,
    context.stage === undefined || context.stage === null ? null : `stage=${context.stage}`,
    context.round === undefined || context.round === null ? null : `round=${context.round}`,
  ].filter((part): part is string => part !== null && part !== "");
  const code = context.code === undefined || context.code === null || context.code === ""
    ? ""
    : ` [${context.code}]`;
  const remedy = context.remedy === undefined || context.remedy === null || context.remedy === ""
    ? ""
    : `; remedy: ${context.remedy}`;
  const diagnostic = context.diagnostic === undefined
    ? ""
    : `\n${formatDiagnostic(context.diagnostic)}`;
  return (
    `[${context.workspace}] stopped${code}: ${context.reason}` +
    (location.length === 0 ? "" : ` (${location.join(" ")})`) +
    remedy +
    diagnostic
  );
}

/**
 * Notify Slack that one phase reached reviewed for every ticket in it.
 * This is the only success notification; progress lists and find details are
 * deliberately absent so the message stays one line.
 */
export async function sendSlackPhaseComplete(
  webhookUrl: string,
  context: PhaseCompleteContext,
): Promise<void> {
  const label = context.phaseId === -1 ? "PX" : `P${context.phaseId}`;
  const suffix = context.packageComplete ? " — package complete" : "";
  const text =
    `[${context.workspace}] ${context.packageName} ${label} ` +
    `${context.reviewed}/${context.total} reviewed (last: ${context.lastTicketKey})${suffix}`;
  await sendSlackWithRetry(webhookUrl, {
    username: "conver",
    icon_emoji: ":white_check_mark:",
    text,
  });
}

/** Boundary completion context: both command finish times, last ticket and added count. */
// [::TICKET::] PX-413 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-413 --for-spec --no-implementation-order`.
export interface BoundaryCompleteContext {
  workspace: string;
  packageName: string;
  lastReviewedTicketKey: string;
  consolidateFinishedAt: string;
  /** null when -n/--no-find suppressed the find command. */
  findFinishedAt: string | null;
  addedTicketCount: number;
  timezone: string;
}

/** Render an ISO instant as HH:mm in the requested timezone, or "unknown". */
export function formatClockTime(iso: string, timezone: string): string {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return "unknown";
  const format = (zone: string): string =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(instant);
  try {
    return format(timezone);
  } catch {
    return format("UTC");
  }
}

/** The short zone label for the requested timezone, with the IANA name as fallback. */
export function formatTimeZoneLabel(timezone: string, iso: string): string {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return timezone;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      timeZoneName: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(instant);
    return (
      parts.find((part) => part.type === "timeZoneName")?.value ?? timezone
    );
  } catch {
    return timezone;
  }
}

/** Build the one-line boundary message; consolidate and find stay in one message. */
export function buildBoundaryMessage(context: BoundaryCompleteContext): string {
  const consolidate = formatClockTime(
    context.consolidateFinishedAt,
    context.timezone,
  );
  const zone = formatTimeZoneLabel(
    context.timezone,
    context.consolidateFinishedAt,
  );
  const findPart =
    context.findFinishedAt === null
      ? "find skipped"
      : `find ${formatClockTime(context.findFinishedAt, context.timezone)} ${zone}`;
  return (
    `[${context.workspace}] ${context.packageName} consolidate ${consolidate} ${zone} / ` +
    `${findPart} (last: ${context.lastReviewedTicketKey}) — added ${context.addedTicketCount}`
  );
}

/** Notify Slack that one package completed consolidate and find (or skipped find). */
export async function sendSlackBoundaryComplete(
  webhookUrl: string,
  context: BoundaryCompleteContext,
): Promise<void> {
  await sendSlackWithRetry(webhookUrl, {
    username: "conver",
    icon_emoji: ":white_check_mark:",
    text: buildBoundaryMessage(context),
  });
}

/** Notify Slack that conver is stopping, with the location and reason. */
export async function sendSlackStop(
  webhookUrl: string,
  context: StopContext,
): Promise<void> {
  await sendSlackWithRetry(webhookUrl, {
    username: "conver",
    icon_emoji: ":octagonal_sign:",
    text: formatStopContext(context),
  });
}

/** Context for a watcher degraded/recovered notice (PX-493 C005). */
// [::TICKET::] PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-493 --for-spec --no-implementation-order`.
export interface WatcherDegradedContext {
  workspace: string;
  consecutiveFailures: number;
  lastError: string;
  nextRetryAtIso: string;
  remedy: string;
}

export function buildSlackWatcherDegradedMessage(context: WatcherDegradedContext): string {
  return [
    `[${context.workspace}] watcher degraded: ${context.consecutiveFailures} consecutive tick failures`,
    `last error: ${context.lastError}`,
    `next retry: ${context.nextRetryAtIso}`,
    `remedy: ${context.remedy}`,
  ].join("\n");
}

export function buildSlackWatcherRecoveredMessage(
  context: Pick<WatcherDegradedContext, "workspace" | "consecutiveFailures">,
): string {
  return `[${context.workspace}] watcher recovered after ${context.consecutiveFailures} consecutive tick failures`;
}

/** Post a degraded notice; webhook failures are logged by the sender, never thrown. */
export async function sendSlackWatcherDegraded(
  webhookUrl: string,
  context: WatcherDegradedContext,
): Promise<void> {
  await sendSlackWithRetry(webhookUrl, {
    username: "conver",
    icon_emoji: ":warning:",
    text: buildSlackWatcherDegradedMessage(context),
  });
}

export async function sendSlackWatcherRecovered(
  webhookUrl: string,
  context: Pick<WatcherDegradedContext, "workspace" | "consecutiveFailures">,
): Promise<void> {
  await sendSlackWithRetry(webhookUrl, {
    username: "conver",
    icon_emoji: ":white_check_mark:",
    text: buildSlackWatcherRecoveredMessage(context),
  });
}

/** A package whose previous find stopped before completion. */
// [::TICKET::] P27-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P27-2 --for-spec --no-implementation-order`.
export interface FindUnfinishedContext {
  workspace: string;
  packageName: string;
  /** The remanded ticket that triggered the recovery, when one is known. */
  ticketKey: string | null;
}

/**
 * Build the separate notice that a package's find is being resumed.
 * It is deliberately a second message: the stop-format notice records what the
 * loop saw, and this one records what it will do about it.
 */
// [::TICKET::] P27-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P27-2 --for-spec --no-implementation-order`.
export function buildFindUnfinishedMessage(
  context: FindUnfinishedContext,
): string {
  const ticketPart = context.ticketKey === null ? "" : ` (${context.ticketKey})`;
  return (
    `[${context.workspace}] ${context.packageName} — unfinished /find-omissions ` +
    `detected; re-running before continuing${ticketPart}`
  );
}

/** Notify Slack that an unfinished find is about to be resumed. */
// [::TICKET::] P27-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P27-2 --for-spec --no-implementation-order`.
export async function sendSlackFindUnfinished(
  webhookUrl: string,
  context: FindUnfinishedContext,
): Promise<void> {
  await sendSlackWithRetry(webhookUrl, {
    username: "conver",
    icon_emoji: ":repeat:",
    text: buildFindUnfinishedMessage(context),
  });
}

/** One upstream stage round that completed, with its side-effect summary. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface StageRoundCompleteContext {
  workspace: string;
  stage: string;
  round: number;
  totalRounds: number;
  targets: number;
  ran: number;
  skipped: number;
  sessionId: string;
  pushed: boolean;
}

/** Notify Slack that one upstream stage round completed. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export async function sendSlackStageRoundComplete(
  webhookUrl: string,
  context: StageRoundCompleteContext,
): Promise<void> {
  const push = context.pushed ? " — pushed" : "";
  const text =
    `[${context.workspace}] ${context.stage} round ${context.round}/${context.totalRounds} complete: ` +
    `${context.targets} packages (ran=${context.ran}, skipped=${context.skipped})` +
    ` — session ${context.sessionId}${push}`;
  await sendSlackWithRetry(webhookUrl, {
    username: "conver",
    icon_emoji: ":package:",
    text,
  });
}

/** One checkpoint push that was refused or failed. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export interface CheckpointFailureContext {
  workspace: string;
  stage: string;
  round: number;
  sessionId: string;
  code: string;
  detail: string;
}

/** Notify Slack that a checkpoint push was refused or failed. */
// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
export async function sendSlackCheckpointFailure(
  webhookUrl: string,
  context: CheckpointFailureContext,
): Promise<void> {
  const text =
    `[${context.workspace}] checkpoint push ${context.code} at ${context.stage} round ${context.round} ` +
    `(session ${context.sessionId}): ${context.detail}`;
  await sendSlackWithRetry(webhookUrl, {
    username: "conver",
    icon_emoji: ":warning:",
    text,
  });
}

/** One list entry terminal outcome for Slack reporting. */
// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListEntrySlackContext {
  listPath: string;
  sessionId: string;
  entryIndex: number;
  entryId: string;
  totalEntries: number;
  cwd: string;
  command: string;
  outcome: "completed" | "failed" | "stopped";
  elapsedMs: number;
  code?: string;
  reason?: string;
  remedy?: string;
}

/** Build the single-line list entry message; failure detail stays on continuation lines. */
export function buildListEntryMessage(context: ListEntrySlackContext): string {
  const lines = [
    `[list ${context.sessionId}] entry ${context.entryIndex + 1}/${context.totalEntries} ` +
      `${context.entryId} ${context.outcome}: ${context.cwd} — ${context.command} (${context.elapsedMs}ms)`,
    `list: ${context.listPath}`,
  ];
  if (context.code !== undefined && context.code !== "") lines.push(`code: ${context.code}`);
  if (context.reason !== undefined && context.reason !== "") lines.push(`reason: ${context.reason}`);
  if (context.remedy !== undefined && context.remedy !== "") lines.push(`remedy: ${context.remedy}`);
  return lines.join("\n");
}

/** Send one terminal notification per list entry using the shared retrying transport. */
export async function sendSlackListEntry(
  webhookUrl: string,
  context: ListEntrySlackContext,
): Promise<void> {
  const icon = context.outcome === "completed" ? ":white_check_mark:" : ":octagonal_sign:";
  await sendSlackWithRetry(webhookUrl, {
    username: "conver",
    icon_emoji: icon,
    text: buildListEntryMessage(context),
  });
}
