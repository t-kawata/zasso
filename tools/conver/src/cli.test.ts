// [::TICKET::] PX-454 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-454 --for-spec --no-implementation-order`.
// [::TICKET::] PX-151 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-151 --for-spec --no-implementation-order`.
// cli.test.ts — parseCliOptions のユニットテスト
// ビルド後、dist/ 以下の compiled JS に対して node --test で実行する
//
// process.exit(1) / exit(0) を含むテスト（--help 表示、必須フラグ欠如など）は
// test.sh の統合テストで検証する。本ファイルでは全フラグ指定時の正常系と
// デフォルト値・型変換の確認に集中する。
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseCliOptions,
  parseCompactSelection,
  SessionCliError,
  normalizeBaseUrl,
  resolveProviderPreset,
  ProviderModeError,
  ProviderKeyConflictError,
  resolveCredentialKeys,
  usageText,
} from "./cli.js";
import * as cliModule from "./cli.js";

// [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
const FULL_STAGE_PLAN =
  "workspacify,educe:2,explain,grill:2,smooth:2,graphify:1,boundify:1,split:1,make,plan,start,review,resolve,consolidate,find,crystalize,drill";

// [::TICKET::] PX-494 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-494 --for-spec --no-implementation-order`.
describe("parseCliOptions", () => {
// [::TICKET::] PX-404 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-404 --for-spec --no-implementation-order`.
// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
// [::TICKET::] PX-403 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-403 --for-spec --no-implementation-order`.
  it("全フラグ指定時のパース結果が期待値と一致する", () => {
    const argv = [
      "node",
      "conver.js",
      "-k",
      "sk-test-key",
      "-s",
      "https://hooks.slack.com/test",
      "-c",
      "5",
      "-r",
      "1",
      "-p",
      "0",
      "-m",
      "deepseek-v4-pro",
      "-u",
      "https://openrouter.ai/api",
      "-v",
      "1",
      "--timeout",
      "3600",
    ];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.apiKey, "sk-test-key");
    assert.strictEqual(options.slackWebhookUrl, "https://hooks.slack.com/test");
    assert.deepStrictEqual(options.packages, []);
    assert.strictEqual(options.maxCount, 5);
    assert.strictEqual(options.resolveEvery, 1);
    assert.strictEqual(options.pushEnabled, false);
    assert.strictEqual(options.model, "deepseek-v4-pro");
    assert.strictEqual(options.baseUrl, "https://openrouter.ai/api");
    assert.strictEqual(options.verbose, true);
    assert.strictEqual(options.timeoutMs, 3600000);
  });

  it("最小構成（必須フラグのみ）でデフォルト値が適用される", () => {
    const argv = ["node", "conver.js", "-k", "sk-test-key", "-s", "https://hooks.slack.com/test"];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.mode, "deepseek");
    assert.strictEqual(options.model, "deepseek-flash");
    assert.strictEqual(options.baseUrl, "https://api.deepseek.com/anthropic");
    assert.deepStrictEqual(options.packages, []);
    assert.strictEqual(options.maxCount, 999999);
    assert.strictEqual(options.resolveEvery, 3);
    assert.strictEqual(options.pushEnabled, true);
    assert.strictEqual(options.verbose, true);
    assert.strictEqual(options.timeoutMs, 5400000);
    assert.strictEqual(options.bindReviewInOneSession, true);
    assert.strictEqual(options.maxFindRounds, 5);
    assert.strictEqual(options.watcherConfig, undefined);
  });

  it("--max-find-rounds で探索ラウンド上限を指定できる", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "--max-find-rounds", "7"];
    assert.strictEqual(parseCliOptions(argv).maxFindRounds, 7);
  });

  it("--max-find-rounds の不正値は既定の5に戻る", () => {
    for (const raw of ["abc", "0"]) {
      const argv = ["node", "conver.js", "-k", "k", "-s", "s", "--max-find-rounds", raw];
      assert.strictEqual(parseCliOptions(argv).maxFindRounds, 5, `raw=${raw}`);
    }
  });

  it("C001: -T accepts the raw stage list and is absent by default", () => {
    const short = ["node", "conver.js", "-k", "k", "-s", "s", "-T", "make,plan"];
    assert.strictEqual(parseCliOptions(short).tasks, "make,plan");

    const long = ["node", "conver.js", "-k", "k", "-s", "s", "--tasks", "educe:2,explain"];
    assert.strictEqual(parseCliOptions(long).tasks, "educe:2,explain");

    const absent = ["node", "conver.js", "-k", "k", "-s", "s"];
    assert.strictEqual(parseCliOptions(absent).tasks, undefined);
  });

  it("-w /path/to/config.json で watcherConfig に格納される", () => {
    const argv = ["node", "conver.js", "-k", "sk-test-key", "-s", "https://hooks.slack.com/test", "-w", "/path/to/watcher.json"];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.watcherConfig, "/path/to/watcher.json");
  });

  it("--watcher /path/to/config.json でロングオプション同等", () => {
    const argv = ["node", "conver.js", "-k", "sk-test-key", "-s", "https://hooks.slack.com/test", "--watcher", "/path/to/watcher.json"];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.watcherConfig, "/path/to/watcher.json");
  });

  it("全フラグ指定時に -w が混在しても正しい", () => {
    const argv = [
      "node", "conver.js",
      "-k", "sk-test-key",
      "-s", "https://hooks.slack.com/test",
      "-P", "doors-core",
      "-P", "doors-operation",
      "-c", "5",
      "-r", "1",
      "-p", "0",
      "-m", "deepseek-v4-pro",
      "-v", "1",
      "--timeout", "3600",
      "-w", "/custom/watcher.json",
    ];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.apiKey, "sk-test-key");
    assert.strictEqual(options.slackWebhookUrl, "https://hooks.slack.com/test");
    assert.deepStrictEqual(options.packages, ["doors-core", "doors-operation"]);
    assert.strictEqual(options.maxCount, 5);
    assert.strictEqual(options.resolveEvery, 1);
    assert.strictEqual(options.pushEnabled, false);
    assert.strictEqual(options.model, "deepseek-v4-pro");
    assert.strictEqual(options.verbose, true);
    assert.strictEqual(options.timeoutMs, 3600000);
    assert.strictEqual(options.watcherConfig, "/custom/watcher.json");
  });

  it("最小構成 + -w 指定でデフォルト値 + watcherConfig が正しい", () => {
    const argv = ["node", "conver.js", "-k", "sk-test-key", "-s", "https://hooks.slack.com/test", "-w", "/min/watcher.json"];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.model, "deepseek-flash");
    assert.strictEqual(options.watcherConfig, "/min/watcher.json");
  });

  it("-v 1 で verbose=true になる", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "-v", "1"];
    assert.strictEqual(parseCliOptions(argv).verbose, true);
  });

  it("-v 0 で verbose=false になる", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "-v", "0"];
    assert.strictEqual(parseCliOptions(argv).verbose, false);
  });

  it("-p 1 で pushEnabled=true になる", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "-p", "1"];
    assert.strictEqual(parseCliOptions(argv).pushEnabled, true);
  });

  it("-p 0 で pushEnabled=false になる", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "-p", "0"];
    assert.strictEqual(parseCliOptions(argv).pushEnabled, false);
  });

  it("--timeout 3600 で timeoutMs=3600000 になる", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "--timeout", "3600"];
    assert.strictEqual(parseCliOptions(argv).timeoutMs, 3600000);
  });

  it("-c 5 -r 1 で maxCount=5, resolveEvery=1 になる", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "-c", "5", "-r", "1"];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.maxCount, 5);
    assert.strictEqual(options.resolveEvery, 1);
  });

  it("-P を繰り返すと package 配列になり、カンマ区切りも分割される", () => {
    const argv = [
      "node", "conver.js", "-k", "k", "-s", "s",
      "-P", "doors-core,doors-operation", "-P", "pjsip-prebuilt",
    ];
    const options = parseCliOptions(argv);
    assert.deepStrictEqual(options.packages, [
      "doors-core",
      "doors-operation",
      "pjsip-prebuilt",
    ]);
  });

  it("--package のロングオプションも同じ配列になる", () => {
    const argv = [
      "node", "conver.js", "-k", "k", "-s", "s",
      "--package", "doors-core", "--package", "doors-cli",
    ];
    const options = parseCliOptions(argv);
    assert.deepStrictEqual(options.packages, ["doors-core", "doors-cli"]);
  });

  it("keeps the raw -P values so an empty token cannot disappear", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "-P", "doors-core,", "-P", ""];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.packageSelectionGiven, true);
    assert.deepStrictEqual(options.packageSelectionRaw, ["doors-core,", ""]);
    assert.deepStrictEqual(options.packages, ["doors-core"]);
  });

  it("reports that -P was omitted", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s"];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.packageSelectionGiven, false);
    assert.deepStrictEqual(options.packageSelectionRaw, []);
  });

  it("allows workspace-scoped stages only when the flag is explicit", () => {
    const absent = parseCliOptions(["node", "conver.js", "-k", "k", "-s", "s"]);
    assert.strictEqual(absent.allowWorkspaceScope, false);

    const enabled = parseCliOptions([
      "node", "conver.js", "-k", "k", "-s", "s", "--allow-workspace-scope", "1",
    ]);
    assert.strictEqual(enabled.allowWorkspaceScope, true);

    const disabled = parseCliOptions([
      "node", "conver.js", "-k", "k", "-s", "s", "--allow-workspace-scope", "0",
    ]);
    assert.strictEqual(disabled.allowWorkspaceScope, false);
  });

  it("-r と -P が共存し resolveEvery と packages が正しい", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "-r", "1", "-P", "doors-core"];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.resolveEvery, 1);
    assert.deepStrictEqual(options.packages, ["doors-core"]);
  });

  // @verifies C001
  it("-u 指定で baseUrl が格納される（短縮フラグ）", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "-u", "https://openrouter.ai/api"];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.baseUrl, "https://openrouter.ai/api");
  });

  // @verifies C001
  it("--url ロング形式で baseUrl が格納される", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "--url", "http://localhost:11434"];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.baseUrl, "http://localhost:11434");
  });

  // @verifies C001
  it("baseUrl の末尾スラッシュは正規化される", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "-u", "https://foo/api/"];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.baseUrl, "https://foo/api");
  });

  // @verifies C001
  it("-u 空文字はデフォルト baseUrl にフォールバックする", () => {
    const argv = ["node", "conver.js", "-k", "k", "-s", "s", "-u", ""];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.baseUrl, "https://api.deepseek.com/anthropic");
  });

  // @verifies C002
  it("-k 省略時も apiKey が空文字になり exit しない", () => {
    const argv = ["node", "conver.js", "-s", "https://hooks.slack.com/x"];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.apiKey, "");
  });

  // @verifies C001
  it("normalizeBaseUrl: 空文字・空白はデフォルト、末尾スラッシュは除去、スキーマなしは透過", () => {
    assert.strictEqual(normalizeBaseUrl(""), "https://api.deepseek.com/anthropic");
    assert.strictEqual(normalizeBaseUrl("   "), "https://api.deepseek.com/anthropic");
    assert.strictEqual(normalizeBaseUrl("https://x/"), "https://x");
    assert.strictEqual(normalizeBaseUrl("https://x//"), "https://x");
    assert.strictEqual(normalizeBaseUrl("localhost:11434"), "localhost:11434");
  });

  // @verifies C001
  it("-M deepseek explicitly equals the unspecified default and -M muse stays available", () => {
    const base = ["node", "conver.js", "-k", "sk-test", "-s", "https://hooks.slack.com/test"];
    const defaultOptions = parseCliOptions(base);
    const explicitDeepseek = parseCliOptions([...base, "-M", "deepseek"]);
    for (const options of [defaultOptions, explicitDeepseek]) {
      assert.strictEqual(options.mode, "deepseek");
      assert.strictEqual(options.model, "deepseek-flash");
      assert.strictEqual(options.baseUrl, "https://api.deepseek.com/anthropic");
    }
    const muse = parseCliOptions([...base, "-M", "muse"]);
    assert.strictEqual(muse.mode, "muse");
    assert.strictEqual(muse.model, "muse-ember-1.1");
    assert.strictEqual(muse.baseUrl, "https://api.meta.ai");
    assert.strictEqual(normalizeBaseUrl("   "), "https://api.deepseek.com/anthropic");
  });

  // @verifies C002
  // C002 precondition: argv contains -M deepseek and no -m/--model or -u/--url
  it("-M deepseek restores the legacy deepseek pair, empty -u stays on the preset", () => {
    const argv = ["node", "conver.js", "-k", "sk-test", "-s", "https://hooks.slack.com/test", "-M", "deepseek"];
    const options = parseCliOptions(argv);
    assert.strictEqual(options.mode, "deepseek");
    assert.strictEqual(options.model, "deepseek-flash");
    assert.strictEqual(options.baseUrl, "https://api.deepseek.com/anthropic");
    const withEmptyUrl = parseCliOptions([...argv, "-u", ""]);
    assert.strictEqual(withEmptyUrl.baseUrl, "https://api.deepseek.com/anthropic");
  });

  // @verifies C003
  it("explicit -m/-u win per field over the -M preset, order independent", () => {
    const base = ["node", "conver.js", "-k", "sk-test", "-s", "https://hooks.slack.com/test", "-M", "deepseek"];
    const modelOnly = parseCliOptions([...base, "-m", "custom-model"]);
    assert.strictEqual(modelOnly.model, "custom-model");
    assert.strictEqual(modelOnly.baseUrl, "https://api.deepseek.com/anthropic");
    const urlOnly = parseCliOptions([...base, "-u", "https://openrouter.ai/api"]);
    assert.strictEqual(urlOnly.model, "deepseek-flash");
    assert.strictEqual(urlOnly.baseUrl, "https://openrouter.ai/api");
    const swapped = parseCliOptions(["node", "conver.js", "-m", "custom-model", "-u", "https://openrouter.ai/api", "-M", "deepseek", "-k", "sk-test", "-s", "https://hooks.slack.com/test"]);
    assert.strictEqual(swapped.model, "custom-model");
    assert.strictEqual(swapped.baseUrl, "https://openrouter.ai/api");
    assert.strictEqual(swapped.model, parseCliOptions([...base, "-m", "custom-model", "-u", "https://openrouter.ai/api"]).model);
  });

  // @verifies C004
  it("unsupported -M value is rejected by resolveProviderPreset, never silently defaulted", () => {
    assert.throws(() => resolveProviderPreset("gpt"), ProviderModeError);
    assert.throws(() => resolveProviderPreset(""), ProviderModeError);
    assert.strictEqual(resolveProviderPreset(" DeepSeek ").model, "deepseek-flash");
    assert.strictEqual(resolveProviderPreset("MUSE").baseUrl, "https://api.meta.ai");
  });

  it("normalizeBaseUrl honors the fallback argument per preset", () => {
    assert.strictEqual(normalizeBaseUrl("", "https://api.meta.ai"), "https://api.meta.ai");
    assert.strictEqual(normalizeBaseUrl("   ", "https://api.deepseek.com/anthropic"), "https://api.deepseek.com/anthropic");
  });

  it("usage documents -M/--mode and per-preset -m/-u defaults", () => {
    const usage = usageText().replace(/\s+/g, " ");
    assert.ok(usage.includes("-M, --mode <muse|deepseek>"));
    assert.ok(usage.includes("muse-ember-1.1"));
    assert.ok(usage.includes("https://api.meta.ai"));
    assert.ok(usage.includes("deepseek-flash"));
    assert.ok(usage.includes("https://api.deepseek.com/anthropic"));
  });
});

describe("dashboard flags", () => {
  it("--no-dashboard disables the fixed header", () => {
    const options = parseCliOptions(["node", "conver.js", "-k", "k", "-s", "s", "--no-dashboard"]);
    assert.strictEqual(options.noDashboard, true);
  });

  it("--dashboard-interval accepts a value in range and clamps out-of-range values", () => {
    assert.strictEqual(
      parseCliOptions(["node", "conver.js", "-k", "k", "-s", "s", "--dashboard-interval", "10"]).dashboardIntervalSeconds,
      10,
    );
    assert.strictEqual(
      parseCliOptions(["node", "conver.js", "-k", "k", "-s", "s", "--dashboard-interval", "0"]).dashboardIntervalSeconds,
      1,
    );
    assert.strictEqual(
      parseCliOptions(["node", "conver.js", "-k", "k", "-s", "s", "--dashboard-interval", "999"]).dashboardIntervalSeconds,
      60,
    );
  });
});

// [::TICKET::] PX-456 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-456 --for-spec --no-implementation-order`.
describe("usageText", () => {
  it("C001: names the full default stage plan", () => {
    const usage = (cliModule as { usageText?: () => string }).usageText?.() ?? "";
    assert.ok(usage.includes(FULL_STAGE_PLAN), "the usage must name the default plan");
  });

  it("C001: names the watcher's completion condition", () => {
    const usage = (cliModule as { usageText?: () => string }).usageText?.() ?? "";
    // The help wraps at the terminal width, so compare across line breaks.
    const normalized = usage.replace(/\s+/g, " ");
    assert.ok(
      normalized.includes("ticks until the plan settles"),
      "the -w help must state the recurring completion behavior",
    );
    assert.ok(
      normalized.includes("runs the plan once and exits"),
      "the -w help must state the one-shot completion behavior",
    );
    assert.ok(
      !normalized.includes("implementation group is used"),
      "the watcher must not advertise a mode-specific default",
    );
  });

  it("C008: states the -P scope and the workspace-stage override", () => {
    const usage = (cliModule as { usageText?: () => string }).usageText?.() ?? "";
    const normalized = usage.replace(/\s+/g, " ");
    assert.ok(
      normalized.includes("every package-scoped stage"),
      "the -P help must state that the selection applies to package-scoped stages",
    );
    assert.ok(
      normalized.includes("--allow-workspace-scope"),
      "the help must name the explicit workspace-scope override",
    );
    assert.ok(
      normalized.includes("not limited by -P"),
      "the override help must state that workspace stages stay workspace-wide",
    );
  });
});

// @verifies C007
// [::TICKET::] PX-469 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-469 --for-spec --no-implementation-order`.
// [::TICKET::] PX-470 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-470 --for-spec --no-implementation-order`.
describe("relative -T help", () => {
  it("C007: documents +M, the 1..99 cap and the session requirement", () => {
    const usage = (cliModule as { usageText?: () => string }).usageText?.() ?? "";
    const normalized = usage.replace(/\s+/g, " ").toLowerCase();
    assert.ok(normalized.includes("+m"), "the help must document +M");
    assert.ok(normalized.includes("1..99"), "the help must document the relative cap");
    assert.ok(
      normalized.includes("-s, --session"),
      "the help must document the session identity",
    );
    assert.ok(
      normalized.includes("required with -w"),
      "the help must document that -S is required with -w",
    );
    assert.ok(
      !normalized.includes('requires "runmode": "once"'),
      "the help must not claim that +M always requires runMode once",
    );
  });

  it("C006: documents the watcher runMode matrix", () => {
    const usage = (cliModule as { usageText?: () => string }).usageText?.() ?? "";
    const normalized = usage.replace(/\s+/g, " ");
    assert.ok(normalized.includes("runMode"), "the help must document runMode");
    assert.ok(normalized.includes("once"), "the help must document once");
    assert.ok(normalized.includes("recurring"), "the help must document recurring");
  });

  it("C007: carries a relative -T value unchanged", () => {
    assert.strictEqual(
      parseCliOptions(["node", "conver.js", "-k", "k", "-s", "s", "-T", "grill+2"]).tasks,
      "grill+2",
    );
  });
});

// [::TICKET::] PX-474 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-474 --for-spec --no-implementation-order`.
// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
describe("session and upstream hook flags", () => {
  it("C001: parses -S and the opt-in notify/push selections", () => {
    const parsed = parseCliOptions([
      "node", "conver.js", "-k", "k", "-s", "s",
      "-S", "S-0001",
      "--notify-stages", "all",
      "--push-stages", "explain,grill",
      "--allow-protected-branch", "1",
    ]);
    assert.equal(parsed.sessionId, "S-0001");
    assert.equal(parsed.notifyStages, "all");
    assert.deepEqual(parsed.pushStages, ["explain", "grill"]);
    assert.equal(parsed.allowProtectedBranch, true);
  });

  it("C001: defaults notifyStages to all and keeps pushStages off", () => {
    const parsed = parseCliOptions(["node", "conver.js", "-k", "k", "-s", "s"]);
    assert.equal(parsed.sessionId, undefined);
    assert.equal(parsed.notifyStages, "all");
    assert.equal(parsed.pushStages, "off");
    assert.equal(parsed.allowProtectedBranch, false);
  });

  it("C001: parses -l/--list and rejects list without watcher or with conflicting flags", () => {
    const { validateListModeInvocation } = cliModule as {
      validateListModeInvocation: (input: {
        listPath?: string;
        watcherConfig?: string;
        sessionId?: string;
        argv: readonly string[];
      }) => void;
    };
    const listed = parseCliOptions([
      "node", "conver.js", "-k", "k", "-s", "s",
      "-l", "/tmp/list.json", "-w", "/tmp/w.json", "-S", "S-0001",
    ]);
    assert.equal(listed.listPath, "/tmp/list.json");
    assert.equal(parseCliOptions(["node", "conver.js", "-k", "k", "-s", "s"]).listPath, undefined);
    assert.throws(
      () => validateListModeInvocation({
        listPath: "/tmp/list.json",
        watcherConfig: undefined,
        sessionId: "S-0001",
        argv: ["-l", "/tmp/list.json"],
      }),
      (error: unknown) => error instanceof Error && (error as { code?: string }).code === "LIST_WATCHER_REQUIRED",
    );
    assert.throws(
      () => validateListModeInvocation({
        listPath: "/tmp/list.json",
        watcherConfig: "/tmp/w.json",
        sessionId: "S-0001",
        argv: ["-l", "/tmp/list.json", "-T", "make"],
      }),
      (error: unknown) => error instanceof Error && (error as { code?: string }).code === "LIST_FLAG_CONFLICT",
    );
    assert.doesNotThrow(() => validateListModeInvocation({
      listPath: "/tmp/list.json",
      watcherConfig: "/tmp/w.json",
      sessionId: "S-0001",
      argv: ["-l", "/tmp/list.json", "-w", "/tmp/w.json", "-S", "S-0001"],
    }));
  });

  it("C001: requires -S with -w and rejects -S without -w", () => {
    const { validateSessionFlag, SessionCliError } = cliModule as {
      validateSessionFlag: (input: { watcherConfig?: string; sessionId?: string }) => void;
      SessionCliError: new (code: string, message: string) => Error & { code: string };
    };
    assert.throws(
      () => validateSessionFlag({ watcherConfig: "/tmp/w.json" }),
      (error: unknown) => error instanceof SessionCliError && error.code === "SESSION_REQUIRED",
    );
    assert.throws(
      () => validateSessionFlag({ sessionId: "0001" }),
      (error: unknown) => error instanceof SessionCliError && error.code === "SESSION_UNEXPECTED",
    );
    assert.doesNotThrow(() => validateSessionFlag({ watcherConfig: "/tmp/w.json", sessionId: "S-0001" }));
  });

  it("C001: rejects an invalid session id and an unknown hook stage", () => {
    const { validateSessionFlag, parseStageHookSelection, SessionCliError } = cliModule as {
      validateSessionFlag: (input: { watcherConfig?: string; sessionId?: string }) => void;
      parseStageHookSelection: (raw: string | undefined) => unknown;
      SessionCliError: new (code: string, message: string) => Error & { code: string };
    };
    assert.throws(
      () => validateSessionFlag({ watcherConfig: "/tmp/w.json", sessionId: "../x" }),
      (error: unknown) => error instanceof SessionCliError && error.code === "INVALID_SESSION_ID",
    );
    assert.throws(() => parseStageHookSelection("make"), /upstream/);
  });
});

// PX-493: --idle-timeout maps seconds to idleTimeoutMs (default 0 = disabled).
// [::TICKET::] PX-493 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-493 --for-spec --no-implementation-order`.
describe("--idle-timeout (PX-493)", () => {
  it("defaults to 0 and maps seconds to milliseconds", () => {
    const base = ["node", "conver.js", "-k", "k", "-s", "s"];
    assert.strictEqual(parseCliOptions(base).idleTimeoutMs, 0);
    assert.strictEqual(parseCliOptions([...base, "--idle-timeout", "300"]).idleTimeoutMs, 300_000);
    assert.strictEqual(parseCliOptions([...base, "--idle-timeout", "0"]).idleTimeoutMs, 0);
  });
});


// PX-500: two provider credentials. -k/--deepseek-api-key is the client
// credential; --meta-api-key is the proxy-only Meta credential.
describe("PX-500 credential flags", () => {
  it("@verifies C002 parseCliOptions keeps the Meta key separate from the client key", () => {
    const options = parseCliOptions([
      "node", "conver.js",
      "-k", "deepseek-key",
      "--meta-api-key", "meta-key",
      "-s", "https://hooks.slack.com/test",
    ]);
    assert.equal(options.apiKey, "deepseek-key");
    assert.equal(options.metaApiKey, "meta-key");
  });

  it("@verifies C002 --deepseek-api-key aliases -k and a disagreement is rejected", () => {
    const options = parseCliOptions([
      "node", "conver.js",
      "-k", "same-key",
      "--deepseek-api-key", "same-key",
      "-s", "https://hooks.slack.com/test",
    ]);
    assert.equal(options.apiKey, "same-key");
    assert.throws(() => resolveCredentialKeys("left", "right"), ProviderKeyConflictError);
    assert.equal(resolveCredentialKeys("", "alias-only"), "alias-only");
    assert.equal(resolveCredentialKeys("flag-only", ""), "flag-only");
  });

  it("@verifies C002 the default provider remains deepseek-flash and muse stays selectable", () => {
    const base = ["node", "conver.js", "-k", "k", "-s", "s"];
    assert.equal(parseCliOptions(base).mode, "deepseek");
    assert.equal(parseCliOptions(base).model, "deepseek-flash");
    assert.equal(parseCliOptions([...base, "-M", "muse"]).model, "muse-ember-1.1");
  });

  it("@verifies C004 usageText documents both credential flags and the routing", () => {
    const usage = usageText().replace(/\s+/g, " ");
    assert.ok(usage.includes("--meta-api-key"));
    assert.ok(usage.includes("--deepseek-api-key"));
    assert.ok(usage.includes("muse"));
    assert.ok(usage.includes("deepseek-flash"));
    assert.ok(usage.includes("api.deepseek.com/anthropic"));
    assert.match(usage, /muse-ember-1\.1 is forced to max/i);
  });
});

// @verifies C001
// @verifies C006
// [::TICKET::] PX-535 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-535 --for-spec --no-implementation-order`.
describe("-C/--compact-at (PX-535)", () => {
  const base = ["node", "conver.js", "-k", "k", "-s", "s"];

  it("C001: defaults to plan and review and accepts every documented spelling", () => {
    assert.deepStrictEqual(parseCliOptions(base).compactAt, ["plan", "review"]);
    assert.deepStrictEqual(parseCompactSelection(undefined), ["plan", "review"]);
    assert.strictEqual(parseCompactSelection("none"), "off");
    assert.strictEqual(parseCompactSelection("OFF"), "off");
    assert.strictEqual(parseCompactSelection(" off "), "off");
    assert.deepStrictEqual(parseCompactSelection("all"), ["plan", "start", "review"]);
    assert.deepStrictEqual(parseCompactSelection("PR"), ["plan", "review"]);
    assert.deepStrictEqual(parseCompactSelection("sr"), ["start", "review"]);
    assert.deepStrictEqual(parseCompactSelection("psr"), ["plan", "start", "review"]);
    assert.deepStrictEqual(parseCompactSelection("r"), ["review"]);
    assert.deepStrictEqual(parseCompactSelection("s"), ["start"]);
    assert.deepStrictEqual(parseCompactSelection("p"), ["plan"]);
    assert.deepStrictEqual(parseCompactSelection("PLAN,START,REVIEW"), ["plan", "start", "review"]);
    assert.deepStrictEqual(parseCompactSelection("review,plan,review"), ["plan", "review"]);
    assert.deepStrictEqual(parseCompactSelection("p,r"), ["plan", "review"]);
    assert.deepStrictEqual(
      parseCliOptions([...base, "-C", "psr"]).compactAt,
      ["plan", "start", "review"],
    );
    assert.deepStrictEqual(
      parseCliOptions([...base, "--compact-at", "PLAN,START,REVIEW"]).compactAt,
      ["plan", "start", "review"],
    );
    assert.deepStrictEqual(parseCliOptions([...base, "-C", "none"]).compactAt, "off");
  });

  it("C001: rejects make, unknown stages and empty selections without fallback", () => {
    for (const invalid of ["make", "resolve", "xyz", "", "plan,", ",pr", "pm"]) {
      assert.throws(
        () => parseCompactSelection(invalid),
        (error: unknown) =>
          error instanceof SessionCliError && error.code === "INVALID_COMPACT_SELECTION",
        `expected invalid selection to throw: ${invalid}`,
      );
    }
    assert.throws(
      () => parseCliOptions([...base, "-C", "make"]),
      (error: unknown) => error instanceof SessionCliError && error.code === "INVALID_COMPACT_SELECTION",
    );
  });

  it("C006: lists compact flags in usage and rejects them in list mode", () => {
    const usage = usageText().replace(/\s+/g, " ");
    assert.ok(usage.includes("-C, --compact-at <sel>"));
    assert.ok(usage.includes("default"));
    assert.ok(usage.includes("plan"));
    assert.ok(usage.includes("review"));
    assert.ok(usage.includes("-P, --package"));
    assert.ok(usage.includes("-T, --tasks"));
    const { validateListModeInvocation } = cliModule as {
      validateListModeInvocation: (input: {
        listPath?: string;
        watcherConfig?: string;
        sessionId?: string;
        argv: readonly string[];
      }) => void;
    };
    for (const argv of [
      ["-l", "/tmp/list.json", "-C", "pr"],
      ["-l", "/tmp/list.json", "--compact-at=pr"],
    ]) {
      assert.throws(
        () => validateListModeInvocation({
          listPath: "/tmp/list.json",
          watcherConfig: "/tmp/w.json",
          sessionId: "S-0001",
          argv,
        }),
        (error: unknown) =>
          error instanceof SessionCliError && error.code === "LIST_FLAG_CONFLICT",
      );
    }
  });
});
