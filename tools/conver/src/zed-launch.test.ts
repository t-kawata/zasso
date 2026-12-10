// zed-launch.test.ts — PX-500: the DeepSeek launcher must keep the DeepSeek
// token in the agent environment and deliver the Meta key only to the proxy.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { usageText } from "./cli.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const DEEPSEEK_LAUNCHER = path.join(REPO_ROOT, "scripts", "zed-deepseek-launch.sh");
const META_LAUNCHER = path.join(REPO_ROOT, "scripts", "zed-meta-launch.sh");

// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "px500-launcher-"));
}

// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
function writeExecutable(file: string, content: string): void {
  fs.writeFileSync(file, content, { mode: 0o755 });
}

// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
function fakeZedEnvironment(): { dir: string; envFile: string } {
  const dir = makeTempDir();
  const envFile = path.join(dir, "agent.env");
  writeExecutable(path.join(dir, "zed"), `#!/bin/sh
{
  printf 'ANTHROPIC_BASE_URL=%s\\n' "\${ANTHROPIC_BASE_URL-}"
  printf 'ANTHROPIC_AUTH_TOKEN=%s\\n' "\${ANTHROPIC_AUTH_TOKEN-}"
  printf 'ANTHROPIC_MODEL=%s\\n' "\${ANTHROPIC_MODEL-}"
  printf 'ANTHROPIC_DEFAULT_MODEL=%s\\n' "\${ANTHROPIC_DEFAULT_MODEL-}"
  printf 'ANTHROPIC_DEFAULT_OPUS_MODEL=%s\\n' "\${ANTHROPIC_DEFAULT_OPUS_MODEL-}"
  printf 'ANTHROPIC_DEFAULT_SONNET_MODEL=%s\\n' "\${ANTHROPIC_DEFAULT_SONNET_MODEL-}"
  printf 'ANTHROPIC_DEFAULT_HAIKU_MODEL=%s\\n' "\${ANTHROPIC_DEFAULT_HAIKU_MODEL-}"
  printf 'ANTHROPIC_DEFAULT_HAIKU_MODEL_NAME=%s\\n' "\${ANTHROPIC_DEFAULT_HAIKU_MODEL_NAME-}"
  printf 'ANTHROPIC_DEFAULT_FABLE_MODEL=%s\\n' "\${ANTHROPIC_DEFAULT_FABLE_MODEL-}"
  printf 'CLAUDE_CODE_SUBAGENT_MODEL=%s\\n' "\${CLAUDE_CODE_SUBAGENT_MODEL-}"
  printf 'CLAUDE_CODE_EFFORT_LEVEL=%s\\n' "\${CLAUDE_CODE_EFFORT_LEVEL-}"
  if [ "\${META_API_KEY+x}" = x ]; then printf 'META_API_KEY=present\\n'; else printf 'META_API_KEY=absent\\n'; fi
} > "\${ZED_ENV_FILE:?}"
exit 0
`);
  return { dir, envFile };
}

// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
function fakeProxy(): { path: string; keyFile: string; argvFile: string; pidFile: string } {
  const dir = makeTempDir();
  const proxyPath = path.join(dir, "fake-proxy.mjs");
  const keyFile = path.join(dir, "proxy.key");
  const argvFile = path.join(dir, "proxy.argv");
  const pidFile = path.join(dir, "proxy.pid");
  writeExecutable(proxyPath, `import fs from "node:fs";
import http from "node:http";
fs.writeFileSync(${JSON.stringify(argvFile)}, process.argv.slice(2).join("\\n"));
let key = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => { key += chunk; });
process.stdin.on("end", () => {
  fs.writeFileSync(${JSON.stringify(keyFile)}, key);
  const server = http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end('{"ok":true}');
      return;
    }
    res.writeHead(404);
    res.end();
  });
  server.listen(0, "127.0.0.1", () => {
    fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));
    process.stdout.write(JSON.stringify({ ready: true, port: server.address().port, pid: process.pid }) + "\\n");
  });
  process.on("SIGTERM", () => server.close(() => process.exit(0)));
  process.on("SIGINT", () => server.close(() => process.exit(0)));
});
`);
  return { path: proxyPath, keyFile, argvFile, pidFile };
}

// [::TICKET::] PX-500 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-500 --for-spec --no-implementation-order`.
function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

describe("PX-500 zed-deepseek-launch.sh", () => {
  it("@verifies C004 Help case: both help screens name every key flag, the routing rule, the isolation rule and the fallback", () => {
    const converHelp = usageText();
    const launcherHelp = spawnSync("sh", [DEEPSEEK_LAUNCHER, "--help"], { encoding: "utf8" }).stdout;
    for (const text of [converHelp, launcherHelp]) {
      assert.match(text, /--meta-api-key|<META_API_KEY>/);
      assert.match(text, /--deepseek-api-key|<DEEPSEEK_API_KEY>/);
      assert.match(text, /routing/i);
      assert.match(text, /isolation|never sent\s+to the agent|never exported\s+to the agent/i);
      assert.match(text, /fallback|falls back/i);
    }
  });

  it("@verifies C004 usage names both keys and the isolation rule", () => {
    const help = spawnSync("sh", [DEEPSEEK_LAUNCHER, "--help"], { encoding: "utf8" });
    assert.equal(help.status, 0);
    const text = `${help.stdout}${help.stderr}`;
    assert.match(text, /<DEEPSEEK_API_KEY>/);
    assert.match(text, /<META_API_KEY>/);
    assert.match(text, /proxy only/i);
    assert.match(text, /deepseek-flash/);
    assert.match(text, /muse-ember-1\.1/);
    assert.match(text, /Effort:/);
    assert.match(text, /max/);
  });

  it("@verifies C001 missing keys fail non-zero with the complete usage", () => {
    const missing = spawnSync("sh", [DEEPSEEK_LAUNCHER, "only-one-key"], { encoding: "utf8" });
    assert.notEqual(missing.status, 0);
    assert.match(`${missing.stdout}${missing.stderr}`, /Usage:/);
  });

  it("@verifies C001 splits the two keys: DeepSeek in the agent, Meta only in the proxy", () => {
    const zed = fakeZedEnvironment();
    const proxy = fakeProxy();
    const result = spawnSync("sh", [DEEPSEEK_LAUNCHER, "deepseek-key", "meta-key"], {
      encoding: "utf8",
      timeout: 20_000,
      env: {
        ...process.env,
        PATH: `${zed.dir}:${process.env.PATH ?? ""}`,
        ZED_ENV_FILE: zed.envFile,
        ZED_PROXY_JS: proxy.path,
        FAKE_PROXY_KEY_FILE: proxy.keyFile,
        FAKE_PROXY_ARGV_FILE: proxy.argvFile,
        FAKE_PROXY_PID_FILE: proxy.pidFile,
        ZED_LAUNCH_WAIT_SECONDS: "0",
        ZED_LAUNCH_TICK_SECONDS: "0",
      },
    });
    assert.equal(result.status, 0, result.stderr);
    const agentEnv = fs.readFileSync(zed.envFile, "utf8");
    assert.match(agentEnv, /^ANTHROPIC_AUTH_TOKEN=deepseek-key$/m);
    assert.match(agentEnv, /^ANTHROPIC_BASE_URL=http:\/\/127\.0\.0\.1:\d+$/m);
    assert.match(agentEnv, /^META_API_KEY=absent$/m);
    assert.match(agentEnv, /^ANTHROPIC_MODEL=deepseek-flash$/m);
    assert.match(agentEnv, /^ANTHROPIC_DEFAULT_MODEL=deepseek-flash$/m);
    assert.match(agentEnv, /^ANTHROPIC_DEFAULT_OPUS_MODEL=deepseek-flash$/m);
    assert.match(agentEnv, /^ANTHROPIC_DEFAULT_SONNET_MODEL=deepseek-flash$/m);
    assert.match(agentEnv, /^ANTHROPIC_DEFAULT_HAIKU_MODEL=muse-ember-1\.1$/m);
    assert.match(agentEnv, /^ANTHROPIC_DEFAULT_HAIKU_MODEL_NAME=muse-ember-1\.1$/m);
    assert.match(agentEnv, /^ANTHROPIC_DEFAULT_FABLE_MODEL=deepseek-flash$/m);
    assert.match(agentEnv, /^CLAUDE_CODE_SUBAGENT_MODEL=deepseek-flash$/m);
    assert.match(agentEnv, /^CLAUDE_CODE_EFFORT_LEVEL=high$/m);
    assert.equal(fs.readFileSync(proxy.keyFile, "utf8"), "meta-key");
    const proxyArgv = fs.readFileSync(proxy.argvFile, "utf8");
    assert.match(proxyArgv, /--deepseek-upstream/);
    assert.equal(proxyArgv.includes("meta-key"), false);
    assert.equal(proxyArgv.includes("deepseek-key"), false);
    assert.equal(proxyArgv.includes("--meta-api-key-fd"), true);
  });
});

describe("PX-500 zed-meta-launch.sh", () => {
  it("@verifies C004 pins the muse-only launcher to max effort", () => {
    const zed = fakeZedEnvironment();
    const proxy = fakeProxy();
    const result = spawnSync("sh", [META_LAUNCHER, "meta-key"], {
      encoding: "utf8",
      timeout: 20_000,
      env: {
        ...process.env,
        PATH: `${zed.dir}:${process.env.PATH ?? ""}`,
        ZED_ENV_FILE: zed.envFile,
        ZED_PROXY_JS: proxy.path,
        FAKE_PROXY_KEY_FILE: proxy.keyFile,
        FAKE_PROXY_ARGV_FILE: proxy.argvFile,
        FAKE_PROXY_PID_FILE: proxy.pidFile,
        ZED_LAUNCH_WAIT_SECONDS: "0",
        ZED_LAUNCH_TICK_SECONDS: "0",
      },
    });
    assert.equal(result.status, 0, result.stderr);
    const agentEnv = fs.readFileSync(zed.envFile, "utf8");
    assert.match(agentEnv, /^CLAUDE_CODE_EFFORT_LEVEL=max$/m);
    assert.match(agentEnv, /^ANTHROPIC_AUTH_TOKEN=meta-key$/m);
    assert.match(agentEnv, /^ANTHROPIC_MODEL=muse-ember-1\.1$/m);
  });

  it("@verifies C004 keeps the muse-only single-key usage", () => {
    const help = spawnSync("sh", [META_LAUNCHER, "--help"], { encoding: "utf8" });
    assert.equal(help.status, 0);
    const text = `${help.stdout}${help.stderr}`;
    assert.match(text, /<META_API_KEY>/);
    assert.match(text, /muse/i);
    assert.equal(text.includes("<DEEPSEEK_API_KEY>"), false);
  });
});
