// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-506 --for-spec --no-implementation-order`.
// watcher.ts — prioritized watcher filters, validation and config loading.
//
// A watcher config holds one top-level interval and an ordered list of
// filters. Filters are evaluated low index first; the first match decides
// whether the firing runs, and no match means the firing waits. The legacy
// single-window shape is normalized to a one-element filter list so existing
// workspace configs keep working without being edited.
import { readFileSync } from "node:fs";
import type { FailureRecord } from "./failure-policy.js";
import { getLocalizedIsoDate, isInTimeWindow } from "./time-window.js";
import { shouldStopBeforeBackoff } from "../.claude/scripts/conver/assist/lib/failure-classifier.mjs";

export { shouldStopBeforeBackoff };

const TIME_FORMAT_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_FORMAT_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const INTERVAL_MIN_MINUTES = 1;
const INTERVAL_MAX_MINUTES = 525_600;

/** One prioritized execution filter. All present conditions must hold. */
// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
export interface WatcherFilter {
  /** Exact calendar dates (YYYY-MM-DD) on which the filter may match. */
  days?: string[];
  /** Allowed weekdays (0=Sunday..6=Saturday). */
  daysOfWeek?: number[];
  /** Window start "HH:mm". */
  startTime: string;
  /** Window end "HH:mm". */
  endTime: string;
}

/** How many times the watcher launches the selected plan. */
// [::TICKET::] PX-470 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-470 --for-spec --no-implementation-order`.
export type WatcherRunMode = "recurring" | "once";

/** The backward-compatible default: keep ticking until the plan settles. */
export const DEFAULT_WATCHER_RUN_MODE: WatcherRunMode = "recurring";

/** The watcher configuration consumed by conver. */
// [::TICKET::] PX-403, PX-404, PX-470, PX-474, PX-493, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-403|PX-404|PX-470|PX-474|PX-493|PX-527)' --for-spec --no-implementation-order`.
export interface WatcherConfig {
  /** IANA timezone name. */
  timezone: string;
  /** The single execution interval, in minutes, shared by every filter. */
  intervalMinutes: number;
  /**
   * How many times the watcher launches the selected plan.
   *
   * "recurring" (default) ticks until the plan settles. "once" waits for the
   * first matching window, runs the plan exactly once, and exits. A watcher
   * always carries an explicit -S session; a relative (+M) selection resumes
   * from that durable cursor across ticks and restarts.
   */
  runMode?: WatcherRunMode;
  /** Upper bound for tick-failure backoff, in minutes. Default 60. */
  backoffMaxMinutes?: number;
  /** Consecutive tick failures before a Slack degraded notice. Default 4. */
  backoffNotifyAfterFailures?: number;
  /** Inactivity minutes before watchdog escalation; 0 disables. Default 180. */
  idleTimeoutMinutes?: number;
  /** Legacy compatibility field; repair-first loops no longer stop on this count. Default 3. */
  onceRepairMaxRetries?: number;
  /** Legacy compatibility field; repair-first loops no longer stop on this count. Default 3. */
  repairMaxRetries?: number;
  /** Optional package selection; empty or absent means every package. */
  packages?: string[];
  /** Ordered filters; lower index has higher priority. */
  filters: WatcherFilter[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

/** True only for a real calendar date in YYYY-MM-DD form. */
export function isRealIsoDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DATE_FORMAT_PATTERN.exec(value);
  if (match === null) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Convert the legacy single-window shape into the filter array. The new shape
 * is returned unchanged (a defensive copy is not needed because the loader
 * validates before use and conver only reads the result).
 */
export function normalizeWatcherConfig(raw: unknown): WatcherConfig {
  const record = isRecord(raw) ? raw : {};
  let filters: WatcherFilter[];
  if (Array.isArray(record.filters)) {
    filters = record.filters as WatcherFilter[];
  } else if (typeof record.startTime === "string" && typeof record.endTime === "string") {
    filters = [{
      startTime: record.startTime,
      endTime: record.endTime,
      ...(Array.isArray(record.daysOfWeek) ? { daysOfWeek: record.daysOfWeek as number[] } : {}),
    }];
  } else {
    filters = [];
  }
  return {
    timezone: typeof record.timezone === "string" ? record.timezone : "",
    intervalMinutes: typeof record.intervalMinutes === "number" ? record.intervalMinutes : NaN,
    ...(record.runMode === "recurring" || record.runMode === "once"
      ? { runMode: record.runMode }
      : {}),
    ...(typeof record.backoffMaxMinutes === "number" ? { backoffMaxMinutes: record.backoffMaxMinutes } : {}),
    ...(typeof record.backoffNotifyAfterFailures === "number" ? { backoffNotifyAfterFailures: record.backoffNotifyAfterFailures } : {}),
    ...(typeof record.idleTimeoutMinutes === "number" ? { idleTimeoutMinutes: record.idleTimeoutMinutes } : {}),
    ...(typeof record.onceRepairMaxRetries === "number" ? { onceRepairMaxRetries: record.onceRepairMaxRetries } : {}),
    ...(typeof record.repairMaxRetries === "number" ? { repairMaxRetries: record.repairMaxRetries } : {}),
    ...(Array.isArray(record.packages) ? { packages: record.packages as string[] } : {}),
    filters,
  };
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function validateDaysOfWeek(value: unknown, errors: string[], label: string): void {
  if (value === undefined || value === null) return;
  if (!Array.isArray(value)) {
    errors.push(`${label} must be an array`);
    return;
  }
  if (value.length === 0) {
    errors.push(`${label} must not be empty (omit it for every day)`);
    return;
  }
  const seen = new Set<number>();
  for (const item of value) {
    if (typeof item !== "number" || !Number.isInteger(item)) {
      errors.push(`${label} entries must be integers: ${String(item)}`);
    } else if (item < 0 || item > 6) {
      errors.push(`${label} entries must be 0..6: ${item}`);
    } else if (seen.has(item)) {
      errors.push(`${label} has a duplicate: ${item}`);
    } else {
      seen.add(item);
    }
  }
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function validateDays(value: unknown, errors: string[], label: string): void {
  if (value === undefined || value === null) return;
  if (!Array.isArray(value)) {
    errors.push(`${label} must be an array`);
    return;
  }
  if (value.length === 0) {
    errors.push(`${label} must not be empty (omit it for every date)`);
    return;
  }
  const seen = new Set<string>();
  for (const item of value) {
    if (!isRealIsoDate(item)) {
      errors.push(`${label} entry is not a real YYYY-MM-DD date: ${String(item)}`);
    } else if (seen.has(item)) {
      errors.push(`${label} has a duplicate: ${item}`);
    } else {
      seen.add(item);
    }
  }
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function validateFilter(filter: unknown, index: number, errors: string[]): void {
  const label = `filters[${index}]`;
  if (!isRecord(filter)) {
    errors.push(`${label} must be an object`);
    return;
  }
  if (typeof filter.startTime !== "string" || !TIME_FORMAT_PATTERN.test(filter.startTime)) {
    errors.push(`${label}.startTime must be "HH:mm": ${String(filter.startTime)}`);
  }
  if (typeof filter.endTime !== "string" || !TIME_FORMAT_PATTERN.test(filter.endTime)) {
    errors.push(`${label}.endTime must be "HH:mm": ${String(filter.endTime)}`);
  }
  validateDaysOfWeek(filter.daysOfWeek, errors, `${label}.daysOfWeek`);
  validateDays(filter.days, errors, `${label}.days`);
}

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function validatePackages(value: unknown, errors: string[]): void {
  if (value === undefined || value === null) return;
  if (!Array.isArray(value)) {
    errors.push("packages must be an array");
    return;
  }
  if (value.length === 0) {
    errors.push("packages must not be empty (omit it for every package)");
    return;
  }
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || item.trim() === "") {
      errors.push(`packages entries must be non-empty strings: ${String(item)}`);
    } else if (seen.has(item)) {
      errors.push(`packages has a duplicate: ${item}`);
    } else {
      seen.add(item);
    }
  }
}

/** Validate either the new filter shape or the legacy single-window shape. */
export function validateWatcherConfig(config: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isRecord(config)) {
    return { valid: false, errors: ["config must be an object"] };
  }

  const normalized = normalizeWatcherConfig(config);
  if (
    typeof normalized.intervalMinutes !== "number" ||
    !Number.isInteger(normalized.intervalMinutes) ||
    normalized.intervalMinutes < INTERVAL_MIN_MINUTES ||
    normalized.intervalMinutes > INTERVAL_MAX_MINUTES
  ) {
    errors.push(
      `intervalMinutes must be an integer ${INTERVAL_MIN_MINUTES}..${INTERVAL_MAX_MINUTES}`,
    );
  }
  if (
    config.runMode !== undefined
    && config.runMode !== "recurring"
    && config.runMode !== "once"
  ) {
    errors.push('runMode must be "recurring" or "once"');
  }
  if (
    config.backoffMaxMinutes !== undefined
    && (
      typeof config.backoffMaxMinutes !== "number"
      || !Number.isFinite(config.backoffMaxMinutes)
      || config.backoffMaxMinutes < normalized.intervalMinutes
    )
  ) {
    errors.push("backoffMaxMinutes must be a finite number >= intervalMinutes");
  }
  if (
    config.backoffNotifyAfterFailures !== undefined
    && (
      typeof config.backoffNotifyAfterFailures !== "number"
      || !Number.isInteger(config.backoffNotifyAfterFailures)
      || config.backoffNotifyAfterFailures < 1
    )
  ) {
    errors.push("backoffNotifyAfterFailures must be an integer >= 1");
  }
  if (
    config.idleTimeoutMinutes !== undefined
    && (
      typeof config.idleTimeoutMinutes !== "number"
      || !Number.isFinite(config.idleTimeoutMinutes)
      || config.idleTimeoutMinutes < 0
    )
  ) {
    errors.push("idleTimeoutMinutes must be a finite number >= 0 (0 disables the watchdog)");
  }
  if (
    config.onceRepairMaxRetries !== undefined
    && (
      typeof config.onceRepairMaxRetries !== "number"
      || !Number.isInteger(config.onceRepairMaxRetries)
      || config.onceRepairMaxRetries < 0
    )
  ) {
    errors.push("onceRepairMaxRetries must be an integer >= 0");
  }
  if (
    config.repairMaxRetries !== undefined
    && (
      typeof config.repairMaxRetries !== "number"
      || !Number.isInteger(config.repairMaxRetries)
      || config.repairMaxRetries < 0
    )
  ) {
    errors.push("repairMaxRetries must be an integer >= 0");
  }
  if (typeof config.timezone !== "string" || config.timezone.trim() === "") {
    errors.push("timezone must be a non-empty string");
  } else if (!isValidTimezone(config.timezone)) {
    errors.push(`timezone is not a valid IANA timezone: ${config.timezone}`);
  }
  if (!Array.isArray(config.filters) && !(typeof config.startTime === "string" && typeof config.endTime === "string")) {
    errors.push("filters must be a non-empty array (or provide the legacy startTime/endTime)");
  }
  if (Array.isArray(config.filters) && config.filters.length === 0) {
    errors.push("filters must not be empty");
  }
  normalized.filters.forEach((filter, index) => validateFilter(filter, index, errors));
  validatePackages(config.packages, errors);

  return { valid: errors.length === 0, errors };
}

/** Load, validate and normalize a watcher config file. */
export function loadWatcherConfig(configPath: string): WatcherConfig {
  const raw: unknown = JSON.parse(readFileSync(configPath, "utf-8"));
  const validation = validateWatcherConfig(raw);
  if (!validation.valid) {
    throw new Error(
      `Watcher config validation failed: ${validation.errors.join("; ")}`,
    );
  }
  return normalizeWatcherConfig(raw);
}

/**
 * True when the instant matches at least one filter. Filters are evaluated in
 * order and the first match wins; no match means the firing waits.
 */
// [::TICKET::] PX-435 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-435 --for-spec --no-implementation-order`.
export function isWithinAnyFilter(config: WatcherConfig, now: Date): boolean {
  for (const filter of config.filters) {
    if (filter.days !== undefined) {
      const currentDate = getLocalizedIsoDate(now, config.timezone);
      if (!filter.days.includes(currentDate)) continue;
    }
    if (
      !isInTimeWindow(
        now,
        filter.startTime,
        filter.endTime,
        config.timezone,
        filter.daysOfWeek,
      )
    ) {
      continue;
    }
    return true;
  }
  return false;
}

/** Effective resilience settings after defaults are applied (PX-493). */
// [::TICKET::] PX-493, PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-493|PX-527)' --for-spec --no-implementation-order`.
export interface WatcherResilienceConfig {
  backoffMaxMinutes: number;
  backoffNotifyAfterFailures: number;
  idleTimeoutMinutes: number;
  onceRepairMaxRetries: number;
  repairMaxRetries: number;
}

export const DEFAULT_BACKOFF_MAX_MINUTES = 60;
export const DEFAULT_BACKOFF_NOTIFY_AFTER_FAILURES = 4;
export const DEFAULT_IDLE_TIMEOUT_MINUTES = 180;
export const DEFAULT_ONCE_REPAIR_MAX_RETRIES = 3;
export const DEFAULT_REPAIR_MAX_RETRIES = 3;
/** Extra inactivity beyond the idle threshold before the watchdog stops the watcher. */
export const WATCHDOG_GRACE_MINUTES = 30;

/** once-mode repair pacing bounds (PX-493 C008). */
export const ONCE_REPAIR_BASE_DELAY_MS = 1000;
export const ONCE_REPAIR_MAX_DELAY_MS = 60_000;
export const ONCE_REPAIR_JITTER_MS = 500;

/** Delay before once-mode repair retry number `retryIndex` (1-based). */
export function computeOnceRepairDelayMs(retryIndex: number, randomUnit: number): number {
  const exponentialMs = Math.min(
    ONCE_REPAIR_BASE_DELAY_MS * 2 ** Math.max(0, retryIndex - 1),
    ONCE_REPAIR_MAX_DELAY_MS,
  );
  return exponentialMs + Math.min(1, Math.max(0, randomUnit)) * ONCE_REPAIR_JITTER_MS;
}

// [::TICKET::] PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-493 --for-spec --no-implementation-order`.
function finiteOrDefault(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/** Resolve the effective resilience settings; absent fields take the defaults. */
export function resolveWatcherResilienceConfig(config: WatcherConfig): WatcherResilienceConfig {
  return {
    backoffMaxMinutes: finiteOrDefault(config.backoffMaxMinutes, DEFAULT_BACKOFF_MAX_MINUTES),
    backoffNotifyAfterFailures: finiteOrDefault(config.backoffNotifyAfterFailures, DEFAULT_BACKOFF_NOTIFY_AFTER_FAILURES),
    idleTimeoutMinutes: finiteOrDefault(config.idleTimeoutMinutes, DEFAULT_IDLE_TIMEOUT_MINUTES),
    onceRepairMaxRetries: finiteOrDefault(config.onceRepairMaxRetries, DEFAULT_ONCE_REPAIR_MAX_RETRIES),
    repairMaxRetries: finiteOrDefault(config.repairMaxRetries, DEFAULT_REPAIR_MAX_RETRIES),
  };
}

/** Mutable tick-failure pacing state held by the watcher loop (PX-493 C004/C005). */
// [::TICKET::] PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-493 --for-spec --no-implementation-order`.
export interface WatcherBackoffState {
  consecutiveFailures: number;
  nextTickNotBeforeMs: number | null;
  degradedNotified: boolean;
}

export function createWatcherBackoffState(
  restored?: Partial<WatcherBackoffState> | null,
): WatcherBackoffState {
  return {
    consecutiveFailures: restored?.consecutiveFailures ?? 0,
    nextTickNotBeforeMs: restored?.nextTickNotBeforeMs ?? null,
    degradedNotified: restored?.degradedNotified ?? false,
  };
}

/** Delay before the next tick body after the given consecutive failure count. */
export function computeTickBackoffDelayMs(
  intervalMinutes: number,
  consecutiveFailures: number,
  backoffMaxMinutes: number,
): number {
  const exponent = Math.max(0, consecutiveFailures - 1);
  const minutes = Math.min(intervalMinutes * 2 ** exponent, backoffMaxMinutes);
  return minutes * 60_000;
}

/** Record one failed tick: grow the deferral and report whether to notify. */
export function registerTickFailure(
  state: WatcherBackoffState,
  nowMs: number,
  config: WatcherConfig,
): { state: WatcherBackoffState; shouldNotifyDegraded: boolean } {
  const resilience = resolveWatcherResilienceConfig(config);
  const consecutiveFailures = state.consecutiveFailures + 1;
  const shouldNotifyDegraded = !state.degradedNotified
    && consecutiveFailures >= resilience.backoffNotifyAfterFailures;
  return {
    state: {
      consecutiveFailures,
      nextTickNotBeforeMs: nowMs + computeTickBackoffDelayMs(
        config.intervalMinutes,
        consecutiveFailures,
        resilience.backoffMaxMinutes,
      ),
      degradedNotified: state.degradedNotified || shouldNotifyDegraded,
    },
    shouldNotifyDegraded,
  };
}

/**
 * Record one failed tick with its resolved failure policy.
 *
 * A transport failure keeps the exponential pace. An internal failure changed
 * nothing the next tick could wait for, so it leaves the pacing state and the
 * degraded counter untouched.
 */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export function registerTickOutcome(
  state: WatcherBackoffState,
  nowMs: number,
  config: WatcherConfig,
  policy: FailureRecord,
): { state: WatcherBackoffState; shouldNotifyDegraded: boolean } {
  if (!policy.wait) return { state, shouldNotifyDegraded: false };
  return registerTickFailure(state, nowMs, config);
}

/** Record a successful tick: reset pacing and report whether to notify recovery. */
export function registerTickSuccess(
  state: WatcherBackoffState,
): { state: WatcherBackoffState; shouldNotifyRecovery: boolean } {
  return {
    state: createWatcherBackoffState(),
    shouldNotifyRecovery: state.degradedNotified,
  };
}

// [::TICKET::] PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-493 --for-spec --no-implementation-order`.
export type IdleWatchdogDecision = "none" | "notify" | "stop";

/**
 * Decide the watchdog escalation for a running tick. Off-window waits and a
 * disabled idleTimeoutMinutes never escalate; the first sighting past the
 * threshold notifies, and only a later check past threshold+grace stops.
 */
export function evaluateIdleWatchdog(input: {
  nowMs: number;
  lastActivityMs: number;
  tickRunning: boolean;
  isWithinWindow: boolean;
  idleTimeoutMinutes: number;
  alreadyNotified: boolean;
}): IdleWatchdogDecision {
  if (!input.tickRunning || !input.isWithinWindow || input.idleTimeoutMinutes <= 0) {
    return "none";
  }
  const idleMs = input.nowMs - input.lastActivityMs;
  if (idleMs < input.idleTimeoutMinutes * 60_000) {
    return "none";
  }
  if (!input.alreadyNotified) {
    return "notify";
  }
  return idleMs >= (input.idleTimeoutMinutes + WATCHDOG_GRACE_MINUTES) * 60_000
    ? "stop"
    : "none";
}
