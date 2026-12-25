// cli.ts — CLI引数パース（副作用ゼロの純粋関数 + 必須検証を伴うエントリ関数）
import { parseArgs } from "node:util";
import { VERSION } from "./settings.js";
import { MAX_FIND_ROUNDS } from "./find-policy.js";
import {
  COMPACT_STAGE_NAMES,
  DEFAULT_STAGE_PLAN_RAW,
  UPSTREAM_STAGE_NAMES,
} from "./stage-plan.js";
import type {
  CompactStageName,
  CompactStageSelection,
  StageHookSelection,
  StageName,
} from "./stage-plan.js";
import { SessionLedgerError, canonicalizeSessionId } from "./session-ledger.js";

// Provider presets (PX-151, PX-494): -M/--mode selects the default model/baseUrl
// pair; explicit -m/--model and -u/--url override the preset per field.
// DeepSeek is the default; muse remains selectable with -M muse.
export const MUSE_BASE_URL = "https://api.meta.ai";
export const MUSE_MODEL = "muse-ember-1.1";
export const DEEPSEEK_BASE_URL = "https://api.deepseek.com/anthropic";
export const DEEPSEEK_MODEL = "deepseek-flash";
export const DEFAULT_BASE_URL = DEEPSEEK_BASE_URL;

// [::TICKET::] PX-494 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-494 --for-spec --no-implementation-order`.
export type ProviderMode = "muse" | "deepseek";

// [::TICKET::] PX-494 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-494 --for-spec --no-implementation-order`.
export interface ProviderPreset {
  mode: ProviderMode;
  model: string;
  baseUrl: string;
}

const PROVIDER_PRESETS: Record<ProviderMode, ProviderPreset> = {
  muse: { mode: "muse", model: MUSE_MODEL, baseUrl: MUSE_BASE_URL },
  deepseek: { mode: "deepseek", model: DEEPSEEK_MODEL, baseUrl: DEEPSEEK_BASE_URL },
};

/** Raised when -M/--mode names no known preset; never falls back silently. */
// [::TICKET::] PX-494 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-494 --for-spec --no-implementation-order`.
export class ProviderModeError extends Error {
// [::TICKET::] PX-494 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-494 --for-spec --no-implementation-order`.
  constructor(readonly rejectedMode: string) {
    super(`unsupported provider mode: ${rejectedMode} (expected muse or deepseek)`);
    this.name = "ProviderModeError";
  }
}

/** Raised when -k/--api-key and --deepseek-api-key carry different values. */
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
export class ProviderKeyConflictError extends Error {
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
  constructor() {
    super("-k/--api-key and --deepseek-api-key disagree; supply one value or the same value for both");
    this.name = "ProviderKeyConflictError";
  }
}

/**
 * Resolve the single client credential from its two spellings.
 * PX-500: --deepseek-api-key is an explicit alias of -k, never a second
 * credential. A disagreement is an operator error, not a last-wins choice.
 */
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
export function resolveCredentialKeys(apiKey: string | undefined, deepseekApiKey: string | undefined): string {
  const primary = apiKey ?? "";
  const alias = deepseekApiKey ?? "";
  if (primary.length > 0 && alias.length > 0 && primary !== alias) {
    throw new ProviderKeyConflictError();
  }
  return alias.length > 0 ? alias : primary;
}

/** Resolve the -M/--mode preset; absent mode means the deepseek default. */
export function resolveProviderPreset(rawMode: string | undefined): ProviderPreset {
  if (rawMode === undefined) return PROVIDER_PRESETS.deepseek;
  const normalizedMode = rawMode.trim().toLowerCase();
  if (normalizedMode === "muse" || normalizedMode === "deepseek") {
    return PROVIDER_PRESETS[normalizedMode];
  }
  throw new ProviderModeError(rawMode);
}

// Wall-clock budget for one slash command, from prompt dispatch to the stop
// message. Long resolve/build phases exceed 30 minutes, so the default is 90.
const DEFAULT_COMMAND_TIMEOUT_SECONDS = 5400;

/**
 * baseUrl を正規化する。
 * - 空文字・空白のみは fallbackBaseUrl（選択中プリセットのURL）へフォールバック
 * - 末尾スラッシュは除去（OpenRouter は末尾スラッシュを拒否する）
 * - スキーマなし（localhost:11434 等）はそのまま透過（プロバイダー検出マジックは行わない）
 */
export function normalizeBaseUrl(rawUrl: string, fallbackBaseUrl: string = DEFAULT_BASE_URL): string {
  const trimmed = rawUrl.trim();
  return trimmed === "" ? fallbackBaseUrl : trimmed.replace(/\/+$/, "");
}

// [::TICKET::] PX-145, PX-146, PX-151, PX-403, PX-404, PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-145|PX-146|PX-151|PX-403|PX-404|PX-454) --for-spec --no-implementation-order`.
// [::TICKET::] PX-454, PX-474, PX-493, PX-494, PX-500, PX-531, PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-454|PX-474|PX-493|PX-494|PX-500|PX-531|PX-535)' --for-spec --no-implementation-order`.
export interface CliOptions {
  apiKey: string;
  /** PX-500: Meta credential used only by the muse proxy, never by the client. */
  metaApiKey: string;
  /** Selected provider preset; explicit -m/-u may still override its fields. */
  mode: ProviderMode;
  model: string;
  baseUrl: string;
  /** Partial package names; empty means every package. */
  packages: string[];
  /** True when -P/--package or config.packages supplied a selection. */
  packageSelectionGiven: boolean;
  /** Raw -P values before comma splitting, so empty tokens stay visible. */
  packageSelectionRaw: string[];
  /** Allow workspace-scoped stages to run once despite a -P selection. */
  allowWorkspaceScope: boolean;
  maxCount: number;
  resolveEvery: number;
  pushEnabled: boolean;
  slackWebhookUrl: string;
  verbose: boolean;
  timeoutMs: number;
  /** Per-command inactivity bound in ms; 0 disables the idle bound. */
  idleTimeoutMs: number;
  bindReviewInOneSession: boolean;
  noFind: boolean;
  /** Find executions allowed per package before the run stops. */
  maxFindRounds: number;
  /** Disable the fixed progress header. */
  noDashboard: boolean;
  /** Header poll interval in seconds (5-10 recommended). */
  dashboardIntervalSeconds: number;
  /** Watcher 設定ファイルへのパス。指定がない場合は未定義（通常モード） */
  watcherConfig?: string;
  /** Raw -T stage list. Undefined means the default implementation plan. */
  tasks?: string;
  /** Explicit session identity; required with -w and rejected without it. */
  sessionId?: string;
  /** -l/--list JSON path for sequential list execution; requires -w. */
  listPath?: string;
  /** Upstream stage rounds that send a Slack notification. Default off. */
  notifyStages: StageHookSelection;
  /** Upstream stage rounds that commit and push a checkpoint. Default off. */
  pushStages: StageHookSelection;
  /** Ticket stages preceded by an explicit /compact prompt. Default plan and review. */
  compactAt: CompactStageSelection;
  /** Permit a checkpoint push on a protected branch. Default false. */
  allowProtectedBranch: boolean;
}

// [::TICKET::] PX-145, PX-146, PX-151, PX-403, PX-404, PX-413, PX-454, PX-455 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-145|PX-146|PX-151|PX-403|PX-404|PX-413|PX-454|PX-455) --for-spec --no-implementation-order`.
// [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
// [::TICKET::] PX-470 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-470 --for-spec --no-implementation-order`.
export function usageText(): string {
// [::TICKET::] PX-519 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-519 --for-spec --no-implementation-order`.
  return `conver.js ${VERSION} — ACP-based ticket processing pipeline (provider-agnostic)

Usage:
  node dist/conver.js -k <api_key> -s <webhook_url> [options]

Options:
  -k, --api-key <key>        Client credential sent to the selected provider
                             (default deepseek mode: the DeepSeek API key)
  --deepseek-api-key <key>   Explicit alias of -k/--api-key; when both are supplied
                             they must carry the same value
  --meta-api-key <key>       Meta credential used only by the muse proxy. Never sent
                             to the agent or the DeepSeek endpoint. In -M muse it
                             defaults to -k when omitted (legacy fallback)
                             Routing: deepseek-* passes through to
                             https://api.deepseek.com/anthropic unchanged; muse-*
                             uses the local Meta proxy with conversion and decoration
                             Effort: muse-ember-1.1 is forced to max on the Meta
                             proxy; deepseek-* keeps the operator effort
                             (CLAUDE_CODE_EFFORT_LEVEL, default high)
  -P, --package <name>       Package name (repeatable or comma-separated; default: all)
                             Applies to every package-scoped stage; workspace-scoped
                             stages need --allow-workspace-scope
                             With -w, the watcher exits 0 when every selected package is endpoint
  -c, --count <number>       Max tickets to process in this workspace (default: 999999)
  -r, --resolve-every <num>  Resolve interval per package (default: 3)
  -p, --push <0|1>           Auto epush-branch after resolve (default: 1)
  -M, --mode <muse|deepseek> Provider preset (default: deepseek)
  -m, --model <name>         AI model (default: deepseek-flash; muse-ember-1.1 with -M muse)
  -u, --url <url>            Anthropic-compatible base URL (default: https://api.deepseek.com/anthropic; https://api.meta.ai with -M muse)
  -s, --slack-url <url>      Slack Incoming Webhook URL (required)
  -v, --verbose <0|1>        Verbose output (default: 1)
  --timeout <seconds>        Command timeout in seconds (default: ${DEFAULT_COMMAND_TIMEOUT_SECONDS})
  --idle-timeout <seconds>   Per-command inactivity timeout in seconds; 0 disables (default: 0)
  -b, --bind-review-in-one-session <0|1>
                             Bind review in same session (default: 1)
  -C, --compact-at <sel>     Run /compact before selected ticket stages in the same
                             session: pr (default: plan and review), none, off, all,
                             or a comma list of plan,start,review (short forms p/s/r;
                             case-insensitive)
  -w, --watcher <path>       Watcher config JSON path. runMode "recurring" (default)
                             ticks until the plan settles; "once" waits for the window,
                             runs the plan once and exits
  -l, --list <path>          List JSON path for sequential ACP list execution; requires
                             -w and -S. Entries run in JSON order with cwd, prompt and
                             optional messages (joined by newline)
  -S, --session <id>         Explicit session identity. Required with -w, rejected
                             without it. Half-width alphanumerics, - and _, 1..64.
                             The same id resumes an in-progress batch; a completed
                             id is refused. Half-width ids are lowercased.
  --notify-stages <sel>      Slack a completed upstream stage round: all (default),
                             off, or a comma list (workspacify,educe,explain,grill,
                             smooth,graphify,boundify,split)
  --push-stages <sel>        Commit and push a checkpoint after an upstream stage
                             round: off (default), all, or a comma list
  --allow-protected-branch <0|1>
                             Permit a checkpoint push on main/master/release/*
                             (default: 0)
  -n, --no-find <0|1>        Skip find after all done; consolidate still runs (default: 0)
  -T, --tasks <stages>       Contiguous stage slice to run (default: ${DEFAULT_STAGE_PLAN_RAW})
                             Stages: workspacify,educe,explain,grill,smooth,graphify,boundify,split,make,plan,
                             start,review,resolve,consolidate,find,crystalize,drill; repeatable stages accept :N
                             (absolute target); the eight upstream stages accept +M (M additional runs, 1..99);
                             consolidate, find, crystalize, drill accept +M forced rounds across all packages
                             (drill+1 alone needs no crystalize);
                             +M with --watcher requires -S; recurring resumes the durable session record
  --max-find-rounds <num>    Find executions allowed per package before stopping (default: 5)
  --allow-workspace-scope <0|1>
                             With -P, let workspace-scoped stages run once for the
                             whole workspace (default: 0; they are not limited by -P)
  --no-dashboard             Disable the fixed progress header
  --dashboard-interval <sec> Header poll interval in seconds (default: 5)
  -h, --help                 Show this message
  --version                  Show version number\n`;
}

// [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
function showUsage(): void {
  process.stdout.write(usageText());
}

// [::TICKET::] PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-404 --for-spec --no-implementation-order`.
function clampDashboardInterval(raw: string): number {
  const parsed = parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return 5;
  return Math.max(1, Math.min(60, parsed));
}

/** A limit below one would stop every package before it ever reaches find. */
function parseMaxFindRounds(raw: string): number {
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : MAX_FIND_ROUNDS;
}

export function parseCliOptions(argv: string[]): CliOptions {
  const parsed = parseArgs({
    args: argv.slice(2),
    options: {
      "api-key": { type: "string", short: "k" },
      "deepseek-api-key": { type: "string" },
      "meta-api-key": { type: "string" },
      mode: { type: "string", short: "M" },
      model: { type: "string", short: "m" },
      url: { type: "string", short: "u" },
      package: { type: "string", short: "P", multiple: true },
      "allow-workspace-scope": { type: "string", default: "0" },
      count: { type: "string", short: "c", default: "999999" },
      "resolve-every": { type: "string", short: "r", default: "3" },
      push: { type: "string", short: "p", default: "1" },
      "slack-url": { type: "string", short: "s" },
      verbose: { type: "string", short: "v", default: "1" },
      timeout: { type: "string", default: String(DEFAULT_COMMAND_TIMEOUT_SECONDS) },
      "idle-timeout": { type: "string", default: "0" },
      "bind-review-in-one-session": { type: "string", short: "b", default: "1" },
      "compact-at": { type: "string", short: "C" },
      "no-find": { type: "string", short: "n", default: "0" },
      tasks: { type: "string", short: "T" },
      "max-find-rounds": { type: "string", default: String(MAX_FIND_ROUNDS) },
      "no-dashboard": { type: "boolean", default: false },
      "dashboard-interval": { type: "string", default: "5" },
      watcher: { type: "string", short: "w" },
      list: { type: "string", short: "l" },
      session: { type: "string", short: "S" },
      "notify-stages": { type: "string" },
      "push-stages": { type: "string" },
      "allow-protected-branch": { type: "string", default: "0" },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", default: false },
    },
    allowPositionals: false,
  });

  if (parsed.values.version) {
    process.stdout.write(`conver.js ${VERSION}\n`);
    process.exit(0);
  }

  if (parsed.values.help) {
    showUsage();
    process.exit(0);
  }

  // -k/--api-key は任意（keyless プロバイダー対応のため必須チェックを廃止）
  if (!parsed.values["slack-url"]) {
    console.error("エラー: -s / --slack-url は必須です。");
    showUsage();
    process.exit(1);
  }

  let selectedPreset: ProviderPreset;
  try {
    selectedPreset = resolveProviderPreset(parsed.values.mode);
  } catch (error) {
    if (!(error instanceof ProviderModeError)) throw error;
    console.error(`エラー: ${error.message}`);
    showUsage();
    process.exit(1);
  }

  let apiKey: string;
  try {
    apiKey = resolveCredentialKeys(parsed.values["api-key"], parsed.values["deepseek-api-key"]);
  } catch (error) {
    if (!(error instanceof ProviderKeyConflictError)) throw error;
    console.error(`エラー: ${error.message}`);
    showUsage();
    process.exit(1);
  }

  return {
    apiKey,
    metaApiKey: parsed.values["meta-api-key"] ?? "",
    mode: selectedPreset.mode,
    model: parsed.values.model ?? selectedPreset.model,
    baseUrl: normalizeBaseUrl(parsed.values.url ?? "", selectedPreset.baseUrl),
    packages: (parsed.values.package ?? [])
      .flatMap((value) => value.split(","))
      .map((value) => value.trim())
      .filter((value) => value.length > 0),
    packageSelectionGiven: (parsed.values.package ?? []).length > 0,
    packageSelectionRaw: [...(parsed.values.package ?? [])],
    allowWorkspaceScope: parsed.values["allow-workspace-scope"] === "1",
    maxCount: parseInt(parsed.values.count, 10),
    resolveEvery: parseInt(parsed.values["resolve-every"], 10),
    pushEnabled: parsed.values.push === "1",
    slackWebhookUrl: parsed.values["slack-url"],
    verbose: parsed.values.verbose === "1",
    timeoutMs: parseInt(parsed.values.timeout, 10) * 1000,
    idleTimeoutMs: Math.max(0, parseInt(parsed.values["idle-timeout"] ?? "0", 10) || 0) * 1000,
    bindReviewInOneSession: parsed.values["bind-review-in-one-session"] === "1",
    noFind: parsed.values["no-find"] === "1",
    maxFindRounds: parseMaxFindRounds(parsed.values["max-find-rounds"]),
    noDashboard: parsed.values["no-dashboard"],
    dashboardIntervalSeconds: clampDashboardInterval(parsed.values["dashboard-interval"]),
    watcherConfig: parsed.values.watcher,
    tasks: parsed.values.tasks,
    ...(parsed.values.list === undefined ? {} : { listPath: parsed.values.list }),
    ...(parsed.values.session === undefined ? {} : { sessionId: parsed.values.session }),
    notifyStages: parseStageHookSelection(parsed.values["notify-stages"] ?? "all"),
    pushStages: parseStageHookSelection(parsed.values["push-stages"]),
    compactAt: parseCompactSelection(parsed.values["compact-at"] ?? "pr"),
    allowProtectedBranch: parsed.values["allow-protected-branch"] === "1",
  };
}

/** A CLI-level session or stage-hook mistake, reported before any stage command. */
// [::TICKET::] PX-474, PX-531, PX-532, PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-474|PX-531|PX-532|PX-535)' --for-spec --no-implementation-order`.
export class SessionCliError extends Error {
  constructor(
    readonly code:
      | "SESSION_REQUIRED"
      | "SESSION_UNEXPECTED"
      | "INVALID_SESSION_ID"
      | "INVALID_STAGE_HOOK"
      | "INVALID_COMPACT_SELECTION"
      | "LIST_WATCHER_REQUIRED"
      | "LIST_FLAG_CONFLICT"
      | "LIST_MUSE_UNSUPPORTED",
    message: string,
  ) {
    super(message);
    this.name = "SessionCliError";
  }
}

/** Parse `all`, `off` or a comma list of upstream stages. */
export function parseStageHookSelection(raw: string | undefined): StageHookSelection {
  if (raw === undefined) return "off";
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "off") return "off";
  if (trimmed === "all") return "all";
  const names: StageName[] = [];
  for (const token of trimmed.split(",")) {
    const name = token.trim();
    if (name === "") continue;
    if (!UPSTREAM_STAGE_NAMES.includes(name as StageName)) {
      throw new SessionCliError(
        "INVALID_STAGE_HOOK",
        `stage is not an upstream stage: ${name}`,
      );
    }
    if (!names.includes(name as StageName)) names.push(name as StageName);
  }
  if (names.length === 0) return "off";
  return names;
}

const COMPACT_SHORT_STAGE_BY_CHAR: Readonly<Record<string, CompactStageName>> = Object.freeze({
  p: "plan",
  s: "start",
  r: "review",
});

/** Expand one lowercase compact token into the compactable stages it names. */
// [::TICKET::] PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-535 --for-spec --no-implementation-order`.
function expandCompactToken(token: string, raw: string): CompactStageName[] {
  if (token.length === 0) {
    throw new SessionCliError(
      "INVALID_COMPACT_SELECTION",
      `compact selection has an empty entry: ${raw}`,
    );
  }
  if (COMPACT_STAGE_NAMES.includes(token as CompactStageName)) {
    return [token as CompactStageName];
  }
  const stages: CompactStageName[] = [];
  for (const character of token) {
    const stage = COMPACT_SHORT_STAGE_BY_CHAR[character];
    if (stage === undefined) {
      throw new SessionCliError(
        "INVALID_COMPACT_SELECTION",
        `compact stage is not plan, start or review: ${token}`,
      );
    }
    stages.push(stage);
  }
  return stages;
}

const DEFAULT_COMPACT_STAGES: readonly CompactStageName[] = Object.freeze(["plan", "review"]);

/** Parse `none`, `off`, `all`, p/s/r short forms or a comma list of ticket stages. */
export function parseCompactSelection(raw: string | undefined): CompactStageSelection {
  if (raw === undefined) return [...DEFAULT_COMPACT_STAGES];
  const normalized = raw.trim().toLowerCase();
  if (normalized === "none" || normalized === "off") return "off";
  if (normalized === "all") return [...COMPACT_STAGE_NAMES];
  if (normalized === "") {
    throw new SessionCliError("INVALID_COMPACT_SELECTION", "compact selection must not be empty");
  }
  const selected = new Set<CompactStageName>();
  for (const token of normalized.split(",")) {
    for (const stage of expandCompactToken(token.trim(), raw)) selected.add(stage);
  }
  return COMPACT_STAGE_NAMES.filter((stage) => selected.has(stage));
}

const LIST_CONFLICT_FLAGS = new Set([
  "-T", "--tasks",
  "-P", "--package",
  "--allow-workspace-scope",
  "-c", "--count",
  "-r", "--resolve-every",
  "-p", "--push",
  "-n", "--no-find",
  "--max-find-rounds",
  "--notify-stages",
  "--push-stages",
  "-C", "--compact-at",
]);

/** Require -w and -S with -l/--list and reject explicitly supplied pipeline-only flags. */
export function validateListModeInvocation(input: {
  listPath?: string;
  watcherConfig?: string;
  sessionId?: string;
  mode?: ProviderMode;
  argv: readonly string[];
}): void {
  if (input.listPath === undefined) return;
  if (input.watcherConfig === undefined || input.watcherConfig.trim() === "") {
    throw new SessionCliError(
      "LIST_WATCHER_REQUIRED",
      "-l / --list requires -w / --watcher (reserved execution)",
    );
  }
  if (input.sessionId === undefined || input.sessionId.trim() === "") {
    throw new SessionCliError(
      "SESSION_REQUIRED",
      "-S / --session <id> is required with -w; the session is the resume identity",
    );
  }
  for (const token of input.argv) {
    const flag = token.includes("=") ? token.slice(0, token.indexOf("=")) : token;
    if (LIST_CONFLICT_FLAGS.has(flag)) {
      throw new SessionCliError(
        "LIST_FLAG_CONFLICT",
        `${flag} is not valid with -l / --list; list entries carry their own prompts`,
      );
    }
  }
  const argvMuse = input.argv.some((token, index) => (
    token === "--mode=muse"
    || token === "-M=muse"
    || (token === "--mode" || token === "-M") && input.argv[index + 1] === "muse"
  ));
  if (input.mode === "muse" || argvMuse) {
    throw new SessionCliError(
      "LIST_MUSE_UNSUPPORTED",
      "-M muse is not supported with -l / --list; use the default deepseek provider",
    );
  }
}

/** Require -S with -w, reject it without -w, and validate its grammar. */
export function validateSessionFlag(input: {
  watcherConfig?: string;
  sessionId?: string;
}): void {
  const sessionId = input.sessionId?.trim();
  if (input.watcherConfig !== undefined) {
    if (sessionId === undefined || sessionId === "") {
      throw new SessionCliError(
        "SESSION_REQUIRED",
        "-S / --session <id> is required with -w; the session is the resume identity",
      );
    }
    try {
      canonicalizeSessionId(sessionId);
    } catch (error) {
      if (error instanceof SessionLedgerError) {
        throw new SessionCliError("INVALID_SESSION_ID", error.message);
      }
      throw error;
    }
    return;
  }
  if (sessionId !== undefined && sessionId !== "") {
    throw new SessionCliError(
      "SESSION_UNEXPECTED",
      "-S / --session is only valid with -w",
    );
  }
}
