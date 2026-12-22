// list-completion-oracles.ts — read-only terminal checks for list-mode commands.
//
// Stage commands delegate to the existing completion oracle. Commands that only
// exist as slash commands use their documented receipts, manifests or git state;
// checks never write workspace files.
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { CompletionSnapshot, CompletionVerdict, GateCommandResult } from "./command-completion.js";
import type { GateCommandInput, GateRunner } from "./command-completion-oracles.js";
import { defaultCompletionOracle } from "./command-completion-oracles.js";
import type { StageName } from "./stage-plan.js";

const ACCEPTED: CompletionVerdict = {
  accepted: true,
  verified: true,
  code: "ACCEPTED",
  reason: "terminal state accepted",
};

const GATE_TIMEOUT_MS = 30_000;

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListCompletionIo {
  exists(file: string): boolean;
  readFile(file: string): string;
  isDirectory(file: string): boolean;
}

const NODE_COMPLETION_IO: ListCompletionIo = {
  exists: (file) => existsSync(file),
  readFile: (file) => readFileSync(file, "utf8"),
  isDirectory: (file) => {
    try {
      return statSync(file).isDirectory();
    } catch {
      return false;
    }
  },
};

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListCompletionRequest {
  readonly spec: { readonly name: string; readonly stage?: StageName };
  readonly cwd: string;
  readonly workspaceRoot: string | null;
  readonly entry: { readonly prompt: string; readonly effectivePrompt: string };
  readonly before: CompletionSnapshot;
  readonly after: CompletionSnapshot;
  readonly response?: string;
  readonly runGate?: GateRunner;
  readonly io?: Partial<ListCompletionIo>;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListCompletionOracle {
  judge(request: ListCompletionRequest): CompletionVerdict;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface ListCompletionOracleDeps {
  readonly io?: Partial<ListCompletionIo>;
  readonly runGate?: GateRunner;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function accept(code = "ACCEPTED", reason = "terminal state accepted"): CompletionVerdict {
  if (code === "ACCEPTED") return ACCEPTED;
  return { accepted: true, verified: true, code, reason };
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function reject(code: string, reason: string): CompletionVerdict {
  return { accepted: false, verified: true, code, reason };
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function mergeIo(io?: Partial<ListCompletionIo>): ListCompletionIo {
  return { ...NODE_COMPLETION_IO, ...(io ?? {}) };
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function readJsonRecord(io: ListCompletionIo, file: string): Record<string, unknown> | null {
  try {
    if (!io.exists(file)) return null;
    const parsed: unknown = JSON.parse(io.readFile(file));
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function findUp(start: string, relativeParts: readonly string[], io: ListCompletionIo): string | null {
  let current = path.resolve(start);
  for (;;) {
    const candidate = path.join(current, ...relativeParts);
    if (io.exists(candidate)) return candidate;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function defaultRunGate(input: GateCommandInput): GateCommandResult {
  const result = spawnSync(input.command, [...input.args], {
    cwd: input.cwd,
    encoding: "utf8",
    timeout: GATE_TIMEOUT_MS,
  });
  return { exitCode: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function hasBuilds(file: string, io: ListCompletionIo): CompletionVerdict {
  const parsed = readJsonRecord(io, file);
  if (parsed === null) return reject("BUILD_RECEIPT_MISSING", file);
  const builds = parsed.builds;
  if (Array.isArray(builds) && builds.length > 0) return accept("BUILD_VERIFIED", file);
  if (builds !== null && typeof builds === "object" && !Array.isArray(builds) && Object.keys(builds).length > 0) {
    return accept("BUILD_VERIFIED", file);
  }
  return reject("BUILD_RECEIPT_EMPTY", file);
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function judgeWorkspacifyTree(cwd: string, io: ListCompletionIo): CompletionVerdict {
  const manifest = readJsonRecord(io, path.join(cwd, "WORKSPACIFY-TREE-MANIFEST.json"));
  if (manifest === null) return reject("TREE_MANIFEST_MISSING", "WORKSPACIFY-TREE-MANIFEST.json");
  return manifest.status === "COMPLETE"
    ? accept()
    : reject("TREE_MANIFEST_INCOMPLETE", `status=${String(manifest.status ?? "absent")}`);
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function judgeWorkspacifyAllocate(cwd: string, io: ListCompletionIo): CompletionVerdict {
  const manifest = readJsonRecord(io, path.join(cwd, "WORKSPACIFY-ALLOCATE-MANIFEST.json"));
  if (manifest === null) return reject("ALLOCATE_MANIFEST_MISSING", "WORKSPACIFY-ALLOCATE-MANIFEST.json");
  if (manifest.status !== "COMPLETE") {
    return reject("ALLOCATE_MANIFEST_INCOMPLETE", `status=${String(manifest.status ?? "absent")}`);
  }
  const tree = readJsonRecord(io, path.join(cwd, "WORKSPACIFY-TREE-MANIFEST.json"));
  if (tree === null || tree.status !== "COMPLETE") {
    return reject("TREE_MANIFEST_INCOMPLETE", "tree manifest must also be COMPLETE");
  }
  return accept();
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function judgeAmendRfcUp(cwd: string, io: ListCompletionIo): CompletionVerdict {
  const report = readJsonRecord(io, path.join(cwd, "amend", "amend-rfc-up-report.json"));
  if (report === null) return reject("AMEND_REPORT_MISSING", "amend/amend-rfc-up-report.json");
  const outcome = String(report.outcome ?? "");
  if (outcome === "DESIGN_AMENDED" || outcome === "NO_CHANGE") return accept();
  return reject("AMEND_OUTCOME_INCOMPLETE", `outcome=${outcome || "absent"}`);
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function judgeWorkspacifyExpand(request: ListCompletionRequest, io: ListCompletionIo, runGate: GateRunner): CompletionVerdict {
  const gate = request.runGate ?? runGate;
  const script = findUp(request.cwd, [".claude", "scripts", "workspacify-expand", "run.mjs"], io)
    ?? path.join(request.cwd, ".claude", "scripts", "workspacify-expand", "run.mjs");
  const result = gate({ command: process.execPath, args: [script, "preflight"], cwd: request.cwd });
  return result.exitCode === 0
    ? accept("EXPAND_READY", "preflight exited 0")
    : reject("EXPAND_NOT_READY", `preflight exited ${String(result.exitCode)}: ${result.stderr}`);
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function judgeWorkspacifyReverse(cwd: string, io: ListCompletionIo): CompletionVerdict {
  const spec = readJsonRecord(io, path.join(cwd, "workspacify", "reverse", "ORIGIN-LONG-SPEC.json"));
  if (spec === null) return reject("ORIGIN_SPEC_MISSING", "workspacify/reverse/ORIGIN-LONG-SPEC.json");
  return accept();
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function judgeCondense(request: ListCompletionRequest, io: ListCompletionIo, runGate: GateRunner): CompletionVerdict {
  const script = findUp(request.cwd, [".claude", "scripts", "tickets", "condense-tickets.js"], io)
    ?? "condense-tickets.js";
  const args = request.spec.name === "/condense-workspace"
    ? [script, "--gate", `--workspace=${request.workspaceRoot ?? request.cwd}`]
    : [script, "--gate", "--tickets=Tickets.json"];
  const result = (request.runGate ?? runGate)({ command: process.execPath, args, cwd: request.cwd });
  return result.exitCode === 0
    ? accept("CONDENSE_GATE_PASS", "condense gate exited 0")
    : reject("CONDENSE_GATE_FAILED", `gate exited ${String(result.exitCode)}: ${result.stderr}`);
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function judgePushCommand(request: ListCompletionRequest, runGate: GateRunner): CompletionVerdict {
  const gate = request.runGate ?? runGate;
  const status = gate({ command: "git", args: ["status", "--porcelain"], cwd: request.cwd });
  if (status.exitCode !== 0) return reject("GIT_STATUS_FAILED", status.stderr);
  const unpushed = gate({
    command: "git",
    args: ["rev-list", "--count", "@{u}..HEAD"],
    cwd: request.cwd,
  });
  if (unpushed.exitCode !== 0) return reject("GIT_UPSTREAM_FAILED", unpushed.stderr);
  if (status.stdout.trim() !== "") return reject("GIT_UNCOMMITTED", "working tree still dirty");
  if (unpushed.stdout.trim() !== "0") {
    return reject("GIT_UNPUSHED", `${unpushed.stdout.trim()} commits remain unpushed`);
  }
  return accept("PUSH_COMPLETE", "clean tree and no unpushed commits");
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function judgePickup(request: ListCompletionRequest, io: ListCompletionIo): CompletionVerdict {
  const root = request.workspaceRoot ?? request.cwd;
  if ((request.response ?? "").includes("skipped:no-changes")) {
    return accept("PICKUP_NO_CHANGES", "no local .claude changes");
  }
  const ledger = readJsonRecord(io, path.join(root, "CONVER-UPDATE-CANDIDATES.json"));
  if (ledger === null) return reject("PICKUP_LEDGER_MISSING", "CONVER-UPDATE-CANDIDATES.json");
  if (!io.exists(path.join(root, "CONVER-UPDATE-CANDIDATES.md"))) {
    return reject("PICKUP_MARKDOWN_MISSING", "CONVER-UPDATE-CANDIDATES.md");
  }
  return accept();
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function promptDirectories(prompt: string, cwd: string): readonly string[] {
  const firstLine = prompt.split("\n", 1)[0] ?? "";
  const tokens = firstLine.trim().split(/\s+/).slice(1);
  return tokens
    .filter((token) => !token.includes("="))
    .map((token) => path.resolve(cwd, token));
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function judgePrepareConverUpdate(request: ListCompletionRequest, io: ListCompletionIo): CompletionVerdict {
  const directories = promptDirectories(request.entry.prompt, request.cwd);
  if (directories.length === 0) {
    return reject("PREPARE_TARGET_MISSING", "no workspace directory argument named");
  }
  for (const directory of directories) {
    const ledger = readJsonRecord(io, path.join(directory, "CONVER-UPDATE-CANDIDATES.json"));
    if (ledger === null) {
      return reject("PREPARE_LEDGER_INVALID", path.join(directory, "CONVER-UPDATE-CANDIDATES.json"));
    }
    if (!io.exists(path.join(directory, "CONVER-UPDATE-CANDIDATES.md"))) {
      return reject("PREPARE_MARKDOWN_MISSING", path.join(directory, "CONVER-UPDATE-CANDIDATES.md"));
    }
  }
  return accept();
}

export function createListCompletionOracle(overrides: ListCompletionOracleDeps = {}): ListCompletionOracle {
  return {
    judge(request: ListCompletionRequest): CompletionVerdict {
      const io = mergeIo({ ...(overrides.io ?? {}), ...(request.io ?? {}) });
      const runGate = request.runGate ?? overrides.runGate ?? defaultRunGate;
      const name = request.spec.name;
      if (name === "/suggest-min-tickets") {
        const response = request.response ?? "";
        return response.trim() !== ""
          ? accept("RESPONSE_ACCEPTED", "response-terminal report present")
          : reject("RESPONSE_EMPTY", "response-terminal report is empty");
      }
      if (name === "/workspacify-tree") return judgeWorkspacifyTree(request.cwd, io);
      if (name === "/workspacify-allocate") return judgeWorkspacifyAllocate(request.cwd, io);
      if (name === "/amend-rfc-up") return judgeAmendRfcUp(request.cwd, io);
      if (name === "/workspacify-expand") return judgeWorkspacifyExpand(request, io, runGate);
      if (name === "/workspacify-reverse") return judgeWorkspacifyReverse(request.cwd, io);
      if (name === "/build-law-skill") return hasBuilds(path.join(request.cwd, "target", "law", "law-builds.json"), io);
      if (name === "/build-okf-skill") return hasBuilds(path.join(request.cwd, "target", "okf", "okf-builds.json"), io);
      if (name === "/condense-tickets" || name === "/condense-workspace") {
        return judgeCondense(request, io, runGate);
      }
      if (name === "/epush-branch" || name === "/jpush-branch") return judgePushCommand(request, runGate);
      if (name === "/pickup-conver-update-candidates") return judgePickup(request, io);
      if (name === "/prepare-conver-update") return judgePrepareConverUpdate(request, io);
      if (request.spec.stage !== undefined) {
        return defaultCompletionOracle.judge({
          command: request.spec.stage,
          target: {
            root: request.workspaceRoot ?? request.cwd,
            directory: request.cwd,
            cwd: request.cwd,
            packageId: null,
            round: 1,
          },
          before: request.before,
          after: request.after,
        });
      }
      return reject("UNKNOWN_COMMAND", `no completion oracle for ${name}`);
    },
  };
}
