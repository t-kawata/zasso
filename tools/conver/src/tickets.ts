
// tickets.ts — Tickets.json 読み込み・状態確認（ファイルI/Oモジュール）
//
// 責務: node:fs.readFileSync で Tickets.json を読み込み、以下の操作を提供する
// - loadPendingTickets: 未処理（status ≠ "reviewed"）チケットの抽出
// - checkAllReviewed:   全チケットが reviewed 状態か判定
//
// 読み取りが主務。書き戻しは clearForNextRound と resetFindAddedTerminalTickets のみ
// （PX-145, PX-517）。
// [::TICKET::] PX-439 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-439 --for-spec --no-implementation-order`.
import { readFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { writeFileAtomically } from "./atomic-write.js";
import { isTerminalStatus, ticketKeyOf } from "./ticket-status.js";

/** 単一チケットの情報 */
// [::TICKET::] PX-145, PX-146, PX-211, PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-145|PX-146|PX-211|PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface Ticket {
  id: number;
  phaseId: number;
  status: string;
  title: string;
  /** ラウンド途中で追加されたチケット。次ラウンドまで処理対象外（PX-143/PX-144）。 */
  forNextRound?: boolean;
  referenceSection?: string;
  background?: string;
  scope?: string[];
  /** 合格条件。supervisor が「情報は既に存在する」根拠として読む（PX-211） */
  acceptanceCriteria?: string[];
  testUnit?: string[];
  testIntegration?: string[];
  testExceptions?: string[];
  /** Contracts carried by the ticket; gate M and the adviser read them. */
  contracts?: Array<{
    id: string;
    sourceEdge?: string;
    precondition: string;
    postcondition: string;
    invariant: string;
  }>;
  instrumentation?: string;
  notes?: string;
  relatedTicketIds?: string;
  startedAt?: string;
  completedAt?: string;
}

/** フェーズ — チケットをグループ化する単位 */
export interface Phase {
  id: number;
  name: string;
  externalDependencies?: string;
  tickets: Ticket[];
}

/** Tickets.json のルート構造 */
// [::TICKET::] PX-114, PX-116 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-114|PX-116) --for-spec --no-implementation-order`.
export interface TicketsJson {
  title?: string;
  /** 処理ラウンド番号（新規作成時は 1、サイクル完了ごとにインクリメント） */
  round: number;
  metadata?: {
    source: string;
    generatedAt: string;
    analyzedSections?: string;
    /** graphify/boundify が解決した成果物のパス（~/ 前置き可） */
    resolvedPaths?: {
      rfcPath?: string;
      graphPath?: string;
      dirsTreePath?: string;
    };
  };
  phases: Phase[];
}

/** Bounded retry policy for a transient empty or malformed Tickets.json read. */
export const TICKETS_READ_RETRY_ATTEMPTS = 3;
export const TICKETS_READ_RETRY_DELAY_MS = 20;

// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
export interface TicketsReadOptions {
  readonly attempts?: number;
  readonly delayMs?: number;
  readonly sleep?: (durationMs: number) => void;
  readonly readFile?: (ticketsPath: string) => string;
  readonly onRetry?: (attempt: number, attempts: number, ticketsPath: string) => void;
}

// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
function sleepSynchronously(durationMs: number): void {
  if (durationMs <= 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, durationMs);
}

// [::TICKET::] PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-518 --for-spec --no-implementation-order`.
function parseTicketsText(ticketsText: string): TicketsJson {
  if (ticketsText.trim().length === 0) {
    throw new SyntaxError("Unexpected end of JSON input");
  }
  return JSON.parse(ticketsText) as TicketsJson;
}

/**
 * Read valid Tickets.json text, retrying only a transient empty or malformed read.
 *
 * A missing or unreadable path is a fact, not a torn write, so non-SyntaxError
 * read failures propagate immediately. Persistent corruption still throws after
 * the bounded attempts instead of being masked.
 */
export function readTicketsTextWithRetry(
  ticketsPath: string,
  options: TicketsReadOptions = {},
): string {
  const attempts = Math.max(1, Math.trunc(options.attempts ?? TICKETS_READ_RETRY_ATTEMPTS));
  const delayMs = Math.max(0, options.delayMs ?? TICKETS_READ_RETRY_DELAY_MS);
  const sleep = options.sleep ?? sleepSynchronously;
  const readFile = options.readFile ?? ((filePath: string) => readFileSync(filePath, "utf-8"));
  const onRetry = options.onRetry ?? ((attempt: number, total: number) => {
    process.stderr.write(
      `[tickets-io] transient unreadable ${ticketsPath}; retrying (attempt ${attempt}/${total})\n`,
    );
  });

  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const ticketsText = readFile(ticketsPath);
      parseTicketsText(ticketsText);
      return ticketsText;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      lastError = error;
      if (attempt < attempts) {
        onRetry(attempt, attempts, ticketsPath);
        sleep(delayMs);
      }
    }
  }
  throw lastError;
}

/** Parse Tickets.json with bounded retry for a transient torn read. */
export function readTicketsJsonWithRetry(
  ticketsPath: string,
  options: TicketsReadOptions = {},
): TicketsJson {
  return parseTicketsText(readTicketsTextWithRetry(ticketsPath, options));
}

/**
 * Tickets.json を読み込み、未処理（status ≠ "reviewed"）のチケット一覧を
 * 全 phase からフラットに抽出する。
 * 各チケットには所属フェーズの phaseId を付与する（JSON の phaseId 値は上書き）。
 * @param ticketsPath Tickets.json のファイルパス
 * @returns 未処理チケットの配列（空の場合は空配列）
 */
export function loadPendingTickets(ticketsPath: string): Ticket[] {
  const ticketsData = readTicketsJsonWithRetry(ticketsPath);
  return pendingTicketsOf(ticketsData);
}

/**
 * Pending tickets in Tickets.json array order: phase order first, then ticket
 * order. The strict loop must not sort by id; the array order is the declared
 * implementation order.
 */
export function pendingTicketsOf(ticketsData: TicketsJson): Ticket[] {
  return ticketsData.phases
    .flatMap((phase) =>
      phase.tickets.map((ticket) => ({ ...ticket, phaseId: phase.id })),
    )
    .filter(
      (ticket) =>
        !isTerminalStatus(ticket.status) && ticket.forNextRound !== true,
    );
}

/**
 * 全チケットの status が "reviewed" または round-aware ("R<round>") か判定する。
 * チケットが1件も存在しない場合は true を返す（空の状態を「全件 review 完了」とみなす）。
 * @param ticketsPath Tickets.json のファイルパス
 * @returns 全チケットが reviewed / R<round> なら true
 */
export function checkAllReviewed(ticketsPath: string): boolean {
  const ticketsData = readTicketsJsonWithRetry(ticketsPath);

  for (const phase of ticketsData.phases) {
    for (const ticket of phase.tickets) {
      // forNextRound チケットは次ラウンドの作業なので「今ラウンドの完了判定」をブロックしない（PX-145）。
      if (!isTerminalStatus(ticket.status) && ticket.forNextRound !== true) {
        return false;
      }
    }
  }

  return true;
}

/** Progress of one phase, used by the phase-level Slack message. */
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
export interface PhaseProgress {
  phaseId: number;
  total: number;
  reviewed: number;
  lastTicketKey: string;
  complete: boolean;
}

/** Progress of one package, used to decide the package boundary. */
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
export interface PackageProgressSummary {
  total: number;
  reviewed: number;
  allTerminal: boolean;
}

export function phaseProgress(ticketsData: TicketsJson, phaseId: number): PhaseProgress {
  const phase = ticketsData.phases.find((candidate) => candidate.id === phaseId);
  if (phase === undefined) {
    return { phaseId, total: 0, reviewed: 0, lastTicketKey: "", complete: false };
  }
  const reviewed = phase.tickets.filter((ticket) => isTerminalStatus(ticket.status)).length;
  const lastTicket = phase.tickets[phase.tickets.length - 1];
  return {
    phaseId,
    total: phase.tickets.length,
    reviewed,
    lastTicketKey:
      lastTicket === undefined ? "" : ticketKeyOf(phase.id, lastTicket.id),
    complete: phase.tickets.length > 0 && reviewed === phase.tickets.length,
  };
}

export function packageProgress(ticketsData: TicketsJson): PackageProgressSummary {
  let total = 0;
  let reviewed = 0;
  for (const phase of ticketsData.phases) {
    total += phase.tickets.length;
    reviewed += phase.tickets.filter((ticket) => isTerminalStatus(ticket.status)).length;
  }
  return { total, reviewed, allTerminal: total === reviewed };
}

/**
 * 全チケットの forNextRound フラグを削除して Tickets.json に書き戻す。
 * runLoop 起動時の安全網（PX-145）: 中断されたラウンドで残ったフラグを解除し、
 * チケットが次ラウンドで処理可能になる。冪等 — 何度呼んでも結果は同一。
 * @param ticketsPath Tickets.json のファイルパス
 */
export function clearForNextRound(ticketsPath: string): void {
  const ticketsData = readTicketsJsonWithRetry(ticketsPath);
  for (const phase of ticketsData.phases) {
    for (const ticket of phase.tickets) {
      delete ticket.forNextRound;
    }
  }
  // The file is committed, so every home path in it is stored in the portable form.
  writeFileAtomically(ticketsPath, JSON.stringify(toHomeRelativeDeep(ticketsData), null, 2) + "\n");
}

/** Workflow timestamps cleared when a find-added ticket is returned to todo. */
const FINAL_WORKFLOW_TIMESTAMP_FIELDS = [
  "made_at",
  "planned_at",
  "done_at",
  "reviewed_at",
  "completedAt",
] as const;

// [::TICKET::] PX-517 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-517 --for-spec --no-implementation-order`.
type WorkflowTimestampField = (typeof FINAL_WORKFLOW_TIMESTAMP_FIELDS)[number];

// [::TICKET::] PX-517 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-517 --for-spec --no-implementation-order`.
type TicketWithWorkflowTimestamps = Ticket &
  Partial<Record<WorkflowTimestampField, string>>;

/** Result of returning terminal find-added tickets to todo. */
// [::TICKET::] PX-517 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-517 --for-spec --no-implementation-order`.
export interface NormalizeFindAddedTicketsResult {
  data: TicketsJson;
  resetKeys: string[];
}

/**
 * Return terminal tickets added by /find-omissions to todo.
 *
 * A find session may mark a newly created ticket terminal before the boundary
 * completes. The ticket still carries unfinished work, so its status and workflow
 * timestamps are reset while every content field and non-target ticket is kept.
 * The input document is not mutated; a second call returns no further reset keys.
 */
export function normalizeFindAddedTerminalTickets(
  ticketsData: TicketsJson,
  addedTicketKeys: readonly string[],
): NormalizeFindAddedTicketsResult {
  const addedKeySet = new Set(addedTicketKeys);
  const resetKeys: string[] = [];
  const phases = ticketsData.phases.map((phase) => ({
    ...phase,
    tickets: phase.tickets.map((ticket) => {
      const key = ticketKeyOf(phase.id, ticket.id);
      if (!addedKeySet.has(key) || !isTerminalStatus(ticket.status)) {
        return { ...ticket };
      }
      resetKeys.push(key);
      const normalizedTicket: TicketWithWorkflowTimestamps = {
        ...ticket,
        status: "todo",
      };
      for (const field of FINAL_WORKFLOW_TIMESTAMP_FIELDS) {
        delete normalizedTicket[field];
      }
      return normalizedTicket;
    }),
  }));
  return { data: { ...ticketsData, phases }, resetKeys };
}

/**
 * Apply the find-added terminal-ticket normalization to Tickets.json.
 *
 * The file is written only when at least one added ticket was terminal. The
 * home-relative serializer matches clearForNextRound so committed paths stay portable.
 */
export function resetFindAddedTerminalTickets(
  ticketsPath: string,
  addedTicketKeys: readonly string[],
): string[] {
  const ticketsData = readTicketsJsonWithRetry(ticketsPath);
  const normalized = normalizeFindAddedTerminalTickets(ticketsData, addedTicketKeys);
  if (normalized.resetKeys.length === 0) return [];
  writeFileAtomically(ticketsPath, JSON.stringify(toHomeRelativeDeep(normalized.data), null, 2) + "\n");
  return normalized.resetKeys;
}

/**
 * 文字列中の $HOME 配下の絶対パスを ~/ に置き換える。
 *
 * `.claude/scripts/lib/path-utils.js` の toHomeRelativeText と同じ規則を、
 * バンドルされる TypeScript 側でも適用する。区切り文字を要求するため、
 * `~/alice2` のような兄弟ディレクトリはホームと誤認しない。
 * @param text 絶対パスを含みうる文字列
 * @returns $HOME 前置部を ~ にした文字列
 */
function toHomeRelativeText(text: string): string {
  const home = os.homedir();
  if (!home || home === path.parse(home).root) return text;
  const escaped = home.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`${escaped}[/\\\\]`, "g"), "~/");
}

/**
 * JSON 形状の値の全文字列に toHomeRelativeText を適用する。
 * @param value JSON 形状の値
 * @returns 文字列だけを変換した新しい値
 */
function toHomeRelativeDeep<T>(value: T): T {
  if (typeof value === "string") return toHomeRelativeText(value) as unknown as T;
  if (Array.isArray(value)) {
    return value.map((entry) => toHomeRelativeDeep(entry)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const converted: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      converted[key] = toHomeRelativeDeep(entry);
    }
    return converted as T;
  }
  return value;
}

/**
 * Tickets.json のフェーズ数とチケット数を返す。
 * find 後の統合成否判定（フェーズ/チケット数の前後比較）に使う。
 * 読み取り専用で副作用を持たない。
 * @param ticketsPath Tickets.json のファイルパス
 * @returns フェーズ数とチケット数
 */
export function countPhasesAndTickets(
  ticketsPath: string,
): { phaseCount: number; ticketCount: number } {
  const ticketsData = readTicketsJsonWithRetry(ticketsPath);
  return {
    phaseCount: ticketsData.phases.length,
    ticketCount: ticketsData.phases.reduce(
      (total, phase) => total + (phase.tickets?.length ?? 0),
      0,
    ),
  };
}
