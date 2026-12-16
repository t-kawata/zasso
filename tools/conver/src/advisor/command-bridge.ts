// command-bridge.ts — bounded read-only calls into conver command helpers.
//
// The advisor does not reimplement every command renderer, but it must never
// execute a script that writes orchestration state. Only an explicit allowlist
// of read-only helpers is callable; every failure becomes an explicit unknown.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
export interface ReadOnlyCommandSpec {
  readonly id: string;
  readonly relativeScript: string;
  readonly args: readonly string[];
  readonly timeoutMs: number;
  readonly maxOutputBytes: number;
}

// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
export interface BridgeResult {
  readonly ok: boolean;
  readonly command: string;
  readonly stdout: string;
  readonly stderr: string;
  readonly reason?: string;
}

/** Scripts known to be safe to invoke without modifying workspace state. */
const READ_ONLY_SCRIPTS: ReadonlySet<string> = new Set([
  ".claude/scripts/rfc-graph/query.js",
  ".claude/scripts/tickets/show-ticket-context.js",
  ".claude/scripts/tickets/review/find-all-stubs.js",
  ".claude/scripts/tickets/verify-red-coverage.js",
]);

/** Scripts that write state or initialize records and are always denied. */
const SIDE_EFFECT_SCRIPT_MARKERS: readonly string[] = [
  "check-ticket-prerequisites.js",
  "scan-crimes.sh",
  "ensure-malfeasance.js",
  "malfeasance-create.js",
  "malfeasance-update.js",
  "verify-smooth-verdict.mjs",
  "build-test-index.js",
  "reverify-ticket.js",
  "assist.mjs",
  "update-ticket.js",
  "add-ticket.js",
  "ensure-ticket.js",
  "insert-field-template.js",
  "run-history.js",
  "backfill-history.js",
];

/** Normalize a script path to workspace-relative POSIX form. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function normalizeScriptPath(relativeScript: string): string {
  return relativeScript.split("\\").join("/").replace(/^\.\//, "");
}

/** True when a script is not on the read-only allowlist or is explicitly denied. */
export function isSideEffectingScript(relativeScript: string): boolean {
  const normalized = normalizeScriptPath(relativeScript);
  if (SIDE_EFFECT_SCRIPT_MARKERS.some((marker) => normalized.endsWith(marker))) return true;
  return !READ_ONLY_SCRIPTS.has(normalized);
}

/** Run one allowlisted read-only helper with bounded time and output. */
export function runReadOnlyBridge(
  workspaceRoot: string,
  spec: ReadOnlyCommandSpec,
): BridgeResult {
  const normalized = normalizeScriptPath(spec.relativeScript);
  const root = path.resolve(workspaceRoot);
  const scriptPath = path.resolve(root, normalized);
  const command = `node ${normalized}${spec.args.length > 0 ? ` ${spec.args.join(" ")}` : ""}`;

  if (!scriptPath.startsWith(root + path.sep)) {
    return {
      ok: false,
      command,
      stdout: "",
      stderr: "",
      reason: `script path escapes workspace: ${normalized}`,
    };
  }
  if (isSideEffectingScript(normalized)) {
    return {
      ok: false,
      command,
      stdout: "",
      stderr: "",
      reason: `side-effecting script denied by read-only bridge: ${normalized}`,
    };
  }
  if (!existsSync(scriptPath)) {
    return {
      ok: false,
      command,
      stdout: "",
      stderr: "",
      reason: `read-only script not found: ${normalized}`,
    };
  }

  const result = spawnSync(process.execPath, [scriptPath, ...spec.args], {
    cwd: root,
    encoding: "utf8",
    timeout: spec.timeoutMs,
    maxBuffer: spec.maxOutputBytes,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const stdout = (result.stdout ?? "").slice(0, spec.maxOutputBytes);
  const stderr = (result.stderr ?? "").slice(0, spec.maxOutputBytes);
  if (result.error !== undefined) {
    return {
      ok: false,
      command,
      stdout,
      stderr,
      reason: result.error.message,
    };
  }
  if (result.status !== 0) {
    return {
      ok: false,
      command,
      stdout,
      stderr,
      reason: `script exited with status ${String(result.status)}`,
    };
  }
  return { ok: true, command, stdout, stderr };
}
