// [::TICKET::] PX-527 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-527 --for-spec --no-implementation-order`.
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-506 --for-spec --no-implementation-order`.
// [::TICKET::] PX-435 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-435 --for-spec --no-implementation-order`.
// watcher.test.ts — prioritized filters, days and legacy config normalization.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  isWithinAnyFilter,
  loadWatcherConfig,
  normalizeWatcherConfig,
  validateWatcherConfig,
} from "./watcher.js";
import type { WatcherConfig } from "./watcher.js";

// [::TICKET::] PX-403, PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-403|PX-404) --for-spec --no-implementation-order`.
function config(overrides: Partial<WatcherConfig> = {}): WatcherConfig {
  return {
    timezone: "Asia/Tokyo",
    intervalMinutes: 5,
    filters: [{ startTime: "09:00", endTime: "18:00" }],
    ...overrides,
  };
}

/** 2026-11-10T03:00:00Z = 2026-11-10 12:00 Asia/Tokyo */
const NOON_TOKYO = new Date("2026-11-10T03:00:00Z");
/** 2026-11-10T14:00:00Z = 2026-11-10 23:00 Asia/Tokyo */
const LATE_TOKYO = new Date("2026-11-10T14:00:00Z");
/** 2026-11-10T17:00:00Z = 2026-11-11 02:00 Asia/Tokyo */
const AFTER_MIDNIGHT_TOKYO = new Date("2026-11-10T17:00:00Z");

describe("validateWatcherConfig", () => {
  it("accepts the new filter shape", () => {
    const result = validateWatcherConfig(config());
    assert.deepStrictEqual(result, { valid: true, errors: [] });
  });

  it("accepts days and daysOfWeek together", () => {
    const result = validateWatcherConfig(
      config({
        filters: [
          {
            days: ["2026-11-10", "2026-11-11"],
            daysOfWeek: [1, 2, 3],
            startTime: "09:00",
            endTime: "18:00",
          },
        ],
      }),
    );
    assert.strictEqual(result.valid, true);
  });

  it("rejects a missing or invalid intervalMinutes", () => {
    for (const intervalMinutes of [undefined, 0, 1.5, "5", 525_601]) {
      const result = validateWatcherConfig({ ...config(), intervalMinutes });
      assert.strictEqual(result.valid, false);
    }
  });

  it("rejects an empty filters array", () => {
    const result = validateWatcherConfig(config({ filters: [] }));
    assert.strictEqual(result.valid, false);
    assert.ok(result.errors.some((error) => error.includes("filters")));
  });

  it("rejects an invalid time in a filter", () => {
    const result = validateWatcherConfig(
      config({ filters: [{ startTime: "25:00", endTime: "18:00" }] }),
    );
    assert.strictEqual(result.valid, false);
  });

  it("rejects invalid days: bad format, impossible date, duplicate, empty", () => {
    const invalidDays = [
      ["2026/11/10"],
      ["2026-02-30"],
      ["2026-11-10", "2026-11-10"],
      [],
    ];
    for (const days of invalidDays) {
      const result = validateWatcherConfig(
        config({ filters: [{ days, startTime: "09:00", endTime: "18:00" }] }),
      );
      assert.strictEqual(result.valid, false, JSON.stringify(days));
    }
  });

  it("rejects a duplicated or invalid daysOfWeek", () => {
    for (const daysOfWeek of [[7], [1, 1], [1.5], []]) {
      const result = validateWatcherConfig(
        config({ filters: [{ daysOfWeek, startTime: "09:00", endTime: "18:00" }] }),
      );
      assert.strictEqual(result.valid, false, JSON.stringify(daysOfWeek));
    }
  });

  it("rejects packages that are not an array of non-empty strings", () => {
    for (const packages of [[], "", ["a", "a"], [1]]) {
      const result = validateWatcherConfig({ ...config(), packages });
      assert.strictEqual(result.valid, false, JSON.stringify(packages));
    }
  });
});

describe("normalizeWatcherConfig", () => {
  it("normalizes the legacy single-window shape to one filter", () => {
    const normalized = normalizeWatcherConfig({
      intervalMinutes: 60,
      startTime: "09:00",
      endTime: "19:00",
      timezone: "Asia/Tokyo",
      daysOfWeek: [1, 2, 3, 4, 5],
    });
    assert.strictEqual(normalized.filters.length, 1);
    assert.deepStrictEqual(normalized.filters[0], {
      startTime: "09:00",
      endTime: "19:00",
      daysOfWeek: [1, 2, 3, 4, 5],
    });
  });

  it("keeps the new filter shape unchanged", () => {
    const normalized = normalizeWatcherConfig(config());
    assert.deepStrictEqual(normalized.filters, config().filters);
  });
});

describe("loadWatcherConfig", () => {
  it("loads and normalizes a legacy config file", () => {
    const directory = mkdtempSync(join(tmpdir(), "watcher-"));
    const file = join(directory, "watcher.json");
    writeFileSync(
      file,
      JSON.stringify({
        intervalMinutes: 5,
        startTime: "19:30",
        endTime: "09:30",
        timezone: "Asia/Tokyo",
        daysOfWeek: [1, 2, 3, 4, 5],
      }),
    );
    const loaded = loadWatcherConfig(file);
    assert.strictEqual(loaded.filters.length, 1);
    assert.strictEqual(loaded.filters[0]?.startTime, "19:30");
  });

  it("throws when the file is missing or invalid", () => {
    assert.throws(() => loadWatcherConfig("/no/such/watcher.json"), /ENOENT/);
  });
});

describe("isWithinAnyFilter", () => {
  it("returns true when the first filter matches", () => {
    assert.strictEqual(isWithinAnyFilter(config(), NOON_TOKYO), true);
  });

  it("returns false when no filter matches", () => {
    assert.strictEqual(
      isWithinAnyFilter(config({ filters: [{ startTime: "20:00", endTime: "22:00" }] }), NOON_TOKYO),
      false,
    );
  });

  it("uses the first matching filter and ignores later ones", () => {
    const firstOnly = config({
      filters: [
        { startTime: "09:00", endTime: "18:00" },
        { startTime: "12:00", endTime: "13:00" },
      ],
    });
    assert.strictEqual(isWithinAnyFilter(firstOnly, NOON_TOKYO), true);
  });

  it("ANDs days with daysOfWeek", () => {
    const filtered = config({
      filters: [
        {
          days: ["2026-11-10"],
          daysOfWeek: [2],
          startTime: "09:00",
          endTime: "18:00",
        },
      ],
    });
    assert.strictEqual(isWithinAnyFilter(filtered, NOON_TOKYO), true);
    const wrongWeekday = config({
      filters: [
        {
          days: ["2026-11-10"],
          daysOfWeek: [1],
          startTime: "09:00",
          endTime: "18:00",
        },
      ],
    });
    assert.strictEqual(isWithinAnyFilter(wrongWeekday, NOON_TOKYO), false);
  });

  // @verifies C003
  it("matches a cross-midnight window by the current calendar date for days", () => {
    const crossMidnight = config({
      filters: [
        {
          days: ["2026-11-10"],
          startTime: "22:00",
          endTime: "06:00",
        },
      ],
    });
    assert.strictEqual(isWithinAnyFilter(crossMidnight, LATE_TOKYO), true);
    assert.strictEqual(isWithinAnyFilter(crossMidnight, AFTER_MIDNIGHT_TOKYO), false);
    assert.strictEqual(
      isWithinAnyFilter(crossMidnight, new Date("2026-11-10T16:00:00Z")),
      false,
    );
  });

  // @verifies C003
  it("matches an after-midnight time whose current date is listed", () => {
    const crossMidnight = config({
      filters: [
        {
          days: ["2026-11-11"],
          startTime: "22:00",
          endTime: "06:00",
        },
      ],
    });
    assert.strictEqual(isWithinAnyFilter(crossMidnight, AFTER_MIDNIGHT_TOKYO), true);
    assert.strictEqual(isWithinAnyFilter(crossMidnight, LATE_TOKYO), false);
  });

  // @verifies C004
  it("closes the Monday-morning gap in the shipped DeepSeek off-peak config", () => {
    const shippedPath = fileURLToPath(
      new URL(
        "../../../.claude/scripts/conver/watcher-config-deepseek-off-peek.json",
        import.meta.url,
      ),
    );
    const shipped = loadWatcherConfig(shippedPath);
    assert.strictEqual(isWithinAnyFilter(shipped, new Date("2026-11-15T11:00:00Z")), true);
    assert.strictEqual(isWithinAnyFilter(shipped, new Date("2026-11-15T15:00:00Z")), true);
    // Execution-day attribution (PX-435): Monday 09:31 JST is inside the
    // weekday cross-midnight window; the remaining gap is 09:45-13:05.
    assert.strictEqual(isWithinAnyFilter(shipped, new Date("2026-11-16T00:31:00Z")), true);
    assert.strictEqual(isWithinAnyFilter(shipped, new Date("2026-11-16T01:00:00Z")), false);
    assert.strictEqual(isWithinAnyFilter(shipped, new Date("2026-11-16T04:00:00Z")), false);
    assert.strictEqual(isWithinAnyFilter(shipped, new Date("2026-11-16T10:05:00Z")), true);
  });
});

// @verifies C001
// @verifies C005
// [::TICKET::] PX-470 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-470 --for-spec --no-implementation-order`.
describe("runMode", () => {
  it("C001: validates the closed union and accepts an absent runMode", () => {
    for (const runMode of [undefined, "recurring", "once"] as const) {
      assert.strictEqual(validateWatcherConfig({ ...config(), runMode }).valid, true, String(runMode));
    }
    const rejected = validateWatcherConfig({ ...config(), runMode: "sometimes" });
    assert.strictEqual(rejected.valid, false);
    assert.ok(rejected.errors.some((error) => error.includes("runMode")));
  });

  it("C001: normalizes a valid runMode and drops an unknown one", () => {
    assert.strictEqual(normalizeWatcherConfig({ ...config(), runMode: "once" }).runMode, "once");
    assert.strictEqual(normalizeWatcherConfig({ ...config(), runMode: "recurring" }).runMode, "recurring");
    assert.strictEqual(normalizeWatcherConfig(config()).runMode, undefined);
    assert.strictEqual(
      normalizeWatcherConfig({ ...config(), runMode: "sometimes" }).runMode,
      undefined,
    );
  });

  it("C001: loads a config with runMode once", () => {
    const directory = mkdtempSync(join(tmpdir(), "watcher-runmode-"));
    const file = join(directory, "watcher.json");
    writeFileSync(file, JSON.stringify({ ...config(), runMode: "once" }));
    assert.strictEqual(loadWatcherConfig(file).runMode, "once");
  });

  it("C005: every shipped watcher config carries the expected runMode", () => {
    const directory = fileURLToPath(new URL("../.claude/scripts/conver/", import.meta.url));
    const expected: Array<[string, "once" | "recurring"]> = [
      ["watcher-specific-days.json", "once"],
      ["watcher-config.json", "recurring"],
      ["watcher-config-night.json", "recurring"],
      ["watcher-config-every-minutes.json", "recurring"],
      ["watcher-config-deepseek-off-peek.json", "recurring"],
      ["watcher-dont-work-test.json", "recurring"],
    ];
    for (const [file, runMode] of expected) {
      assert.strictEqual(loadWatcherConfig(join(directory, file)).runMode, runMode, file);
    }
  });

  it("C005: package.json is not a watcher config", () => {
    const directory = fileURLToPath(new URL("../.claude/scripts/conver/", import.meta.url));
    assert.strictEqual(existsSync(join(directory, "package.json")), true);
    assert.throws(() => loadWatcherConfig(join(directory, "package.json")));
  });
});

// PX-493 C004/C005/C007/C009: backoff state machine, watchdog decision, config schema.
// @verifies C004
// @verifies C005
// @verifies C007
// @verifies C009
// [::TICKET::] PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-493 --for-spec --no-implementation-order`.
describe("watcher resilience (PX-493)", () => {
  it("C009: absent resilience fields resolve to defaults 60/4/180/3 and valid configs still parse", async () => {
    const { resolveWatcherResilienceConfig } = await import("./watcher.js");
    const resolved = resolveWatcherResilienceConfig(config());
    assert.equal(resolved.backoffMaxMinutes, 60);
    assert.equal(resolved.backoffNotifyAfterFailures, 4);
    assert.equal(resolved.idleTimeoutMinutes, 180);
    assert.equal(resolved.onceRepairMaxRetries, 3);
    assert.equal(resolved.repairMaxRetries, 3);
    assert.equal(validateWatcherConfig(config()).valid, true);
    assert.equal(validateWatcherConfig({ ...config(), backoffMaxMinutes: 3 }).valid, false); // < intervalMinutes(5)
    assert.equal(validateWatcherConfig({ ...config(), backoffNotifyAfterFailures: 0 }).valid, false);
    assert.equal(validateWatcherConfig({ ...config(), idleTimeoutMinutes: -1 }).valid, false);
    assert.equal(validateWatcherConfig({ ...config(), onceRepairMaxRetries: -1 }).valid, false);
  });

  // @verifies C006
  it("C006 validates and normalizes repairMaxRetries while accepting legacy configs without it", async () => {
    const { resolveWatcherResilienceConfig } = await import("./watcher.js");
    const legacy = normalizeWatcherConfig({ timezone: "Asia/Tokyo", intervalMinutes: 5, filters: [{ startTime: "00:00", endTime: "23:59" }] });
    assert.equal(legacy.repairMaxRetries, undefined);
    assert.equal(resolveWatcherResilienceConfig(legacy).repairMaxRetries, 3);
    const withRepair = normalizeWatcherConfig({
      timezone: "Asia/Tokyo",
      intervalMinutes: 5,
      repairMaxRetries: 2,
      filters: [{ startTime: "00:00", endTime: "23:59" }],
    });
    assert.equal(withRepair.repairMaxRetries, 2);
    assert.equal(resolveWatcherResilienceConfig(withRepair).repairMaxRetries, 2);
    assert.equal(validateWatcherConfig({ ...config(), repairMaxRetries: -1 }).valid, false);
    assert.equal(validateWatcherConfig({ ...config(), repairMaxRetries: 1.5 }).valid, false);
    assert.equal(validateWatcherConfig({ ...config(), repairMaxRetries: 0 }).valid, true);
  });

  it("C004: failure deferrals grow exponentially and cap at backoffMaxMinutes", async () => {
    const { createWatcherBackoffState, registerTickFailure } = await import("./watcher.js");
    let state = createWatcherBackoffState();
    const cfg = config({ intervalMinutes: 5, backoffMaxMinutes: 60, backoffNotifyAfterFailures: 100 });
    const delays: number[] = [];
    let now = 1_700_000_000_000;
    for (let i = 0; i < 5; i++) {
      const failureResult = registerTickFailure(state, now, cfg);
      state = failureResult.state;
      delays.push(state.nextTickNotBeforeMs! - now);
      now = state.nextTickNotBeforeMs!;
    }
    assert.deepEqual(delays, [5, 10, 20, 40, 60].map((m) => m * 60_000));
    assert.equal(state.consecutiveFailures, 5);
  });

  it("C005: degraded notification fires exactly once at threshold; success resets and recovers once", async () => {
    const { createWatcherBackoffState, registerTickFailure, registerTickSuccess } = await import("./watcher.js");
    const cfg = config({ intervalMinutes: 5, backoffNotifyAfterFailures: 3 });
    let state = createWatcherBackoffState();
    let now = 1_700_000_000_000;
    const flags: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      const failureResult = registerTickFailure(state, now, cfg);
      state = failureResult.state; flags.push(failureResult.shouldNotifyDegraded); now = (state.nextTickNotBeforeMs ?? now) + 1;
    }
    assert.deepEqual(flags, [false, false, true, false]);
    const recovered = registerTickSuccess(state);
    assert.equal(recovered.shouldNotifyRecovery, true);
    assert.equal(recovered.state.consecutiveFailures, 0);
    assert.equal(recovered.state.nextTickNotBeforeMs, null);
    assert.equal(registerTickSuccess(recovered.state).shouldNotifyRecovery, false);
  });

  it("C007: watchdog escalates notify then stop, and stays silent off-window or when idle is disabled", async () => {
    const { evaluateIdleWatchdog } = await import("./watcher.js");
    const base = { nowMs: 2000, lastActivityMs: 0, tickRunning: true, isWithinWindow: true, idleTimeoutMinutes: 1, alreadyNotified: false } as const;
    const MIN = 60_000;
    assert.equal(evaluateIdleWatchdog({ ...base, nowMs: 30_000 }), "none");
    assert.equal(evaluateIdleWatchdog({ ...base, nowMs: 61_000 }), "notify");
    assert.equal(evaluateIdleWatchdog({ ...base, nowMs: 61_000 + 31 * MIN, alreadyNotified: true }), "stop");
    assert.equal(evaluateIdleWatchdog({ ...base, nowMs: 61_000 + 31 * MIN }), "notify"); // first sighting notifies before stopping
    assert.equal(evaluateIdleWatchdog({ ...base, nowMs: 999 * MIN, isWithinWindow: false }), "none");
    assert.equal(evaluateIdleWatchdog({ ...base, nowMs: 999 * MIN, tickRunning: false }), "none");
    assert.equal(evaluateIdleWatchdog({ ...base, nowMs: 999 * MIN, idleTimeoutMinutes: 0 }), "none");
    assert.equal(evaluateIdleWatchdog({ ...base, nowMs: 999 * MIN, lastActivityMs: 999 * MIN - 1000 }), "none");
  });
});

// PX-493 C008: once repair delay pacing (pure helper behind the repair loop).
// @verifies C008
describe("once repair delay (PX-493)", () => {
  it("C008: delays double from 1s and cap at 60s with bounded jitter", async () => {
    const { computeOnceRepairDelayMs } = await import("./watcher.js");
    assert.equal(computeOnceRepairDelayMs(1, 0), 1000);
    assert.equal(computeOnceRepairDelayMs(2, 0), 2000);
    assert.equal(computeOnceRepairDelayMs(3, 0), 4000);
    assert.equal(computeOnceRepairDelayMs(10, 0), 60_000);
    assert.ok(computeOnceRepairDelayMs(1, 0.999) <= 1500);
    assert.ok(computeOnceRepairDelayMs(1, 0.999) >= 1000);
    assert.equal(computeOnceRepairDelayMs(1, 2), 1500); // random unit clamped to <=1
  });
});

// PX-506 C006: a deterministic blocker stops before exponential backoff only when
// the explicit flag is enabled.
describe("deterministic blocker (PX-506)", () => {
  it("C006: shouldStopBeforeBackoff is true only for deterministic + enabled", async () => {
    const { shouldStopBeforeBackoff } = await import("./watcher.js");
    assert.equal(shouldStopBeforeBackoff({ classification: "deterministic", enabled: true }), true);
    assert.equal(shouldStopBeforeBackoff({ classification: "deterministic", enabled: false }), false);
    assert.equal(shouldStopBeforeBackoff({ classification: "transient", enabled: true }), false);
  });
});

// @verifies C002
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
describe("tick outcome policy (PX-512)", () => {
  it("internal failure leaves the pacing state untouched", async () => {
    const { createWatcherBackoffState, registerTickOutcome } = await import("./watcher.js");
    const { resolveFailurePolicy } = await import("./failure-policy.js");
    const outcome = registerTickOutcome(
      createWatcherBackoffState(),
      1000,
      config(),
      resolveFailurePolicy({ code: "IMPLEMENTATION_NOT_SETTLED", message: "not endpoint" }),
    );
    assert.equal(outcome.state.nextTickNotBeforeMs, null);
    assert.equal(outcome.state.consecutiveFailures, 0);
    assert.equal(outcome.shouldNotifyDegraded, false);
  });

  it("transport failure grows the deferral", async () => {
    const { createWatcherBackoffState, registerTickOutcome } = await import("./watcher.js");
    const { resolveFailurePolicy } = await import("./failure-policy.js");
    const outcome = registerTickOutcome(
      createWatcherBackoffState(),
      1000,
      config(),
      resolveFailurePolicy({ code: "COMMAND_TIMEOUT", message: "timed out" }),
    );
    assert.ok((outcome.state.nextTickNotBeforeMs ?? 0) > 1000);
    assert.equal(outcome.state.consecutiveFailures, 1);
  });
});

