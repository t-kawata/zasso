// command-completion-oracles.ts — read-only terminal completion oracles for all conver commands.
//
// The oracle never writes workspace state. Each command maps to the documented
// read-only terminal gate or artifact; a verdict that cannot be proven is
// rejected with a named code. Legacy workspaces lacking .claude/scripts keep
// their previous behavior as an accepted, unverified verdict.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { readStageAcceptance } from "./stage-acceptance.js";
import type { CompletionCommand, CompletionRequest, CompletionSnapshot, CompletionTarget, CompletionVerdict, GateCommandResult } from "./command-completion.js";
import type { StageName } from "./stage-plan.js";

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export interface GateCommandInput {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export type GateRunner = (input: GateCommandInput) => GateCommandResult;

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export interface CompletionOracleDeps {
  readonly runGate: GateRunner;
  readonly now: () => number;
  readonly capability: boolean | ((command: CompletionCommand, target: CompletionTarget) => boolean);
  readonly gates: Readonly<Partial<Record<CompletionCommand, GateCommandResult>>>;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export interface CaptureSnapshotOptions {
  readonly gateResults?: Partial<Record<CompletionCommand, GateCommandResult>>;
  readonly receiptAt?: number;
  readonly now?: () => number;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
export interface CommandCompletionOracle {
  judge(request: CompletionRequest): CompletionVerdict;
  capabilityOf(command: CompletionCommand, target: CompletionTarget): "present" | "absent";
  listCapabilities(target: CompletionTarget): ReadonlyArray<{ command: CompletionCommand; available: boolean }>;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
interface TicketsMetadataShape {
  readonly metadata?: {
    readonly resolvedPaths?: {
      readonly rfcPath?: unknown;
      readonly graphPath?: unknown;
      readonly dirsTreePath?: unknown;
    };
    readonly source?: unknown;
  };
}

const GATE_TIMEOUT_MS = 30_000;
const ACCEPTED: CompletionVerdict = { accepted: true, verified: true, code: "ACCEPTED", reason: "terminal state accepted" };
const EVIDENCE_ARTIFACTS = [
  "WORKSPACIFY-TREE-MANIFEST.json",
  "WORKSPACIFY-ALLOCATE-MANIFEST.json",
  "WORKSPACIFY-ALLOCATE-EXTENSION.json",
  "educe-sequences/status.json",
  "smooth-sequences/status.json",
  "smooth-sequences/COMPLETION-CERTIFICATE.json",
  "RFC-SEED.md",
  "RFC.md",
  "RFC-GRAPHIFY-Status.json",
  "RFC-BOUNDIFY-Status.json",
  "RFC-SPLIT-Status.json",
  "RFC-GRAPH.json",
  "RFC-Dirs-Tree.json",
  "EXPLAIN-RFC-SEED.md",
  "Status.json",
  "DesignTree.json",
  "CheckList.md",
  "Tickets.json",
  "README.md",
  "DRILL-REPORT.json",
  "DRILL-REPORT.md",
  ".conver-history.jsonl",
  "OMISSION-CONVERGENCE-V3.json",
  "OMISSION-GAP-SCAN.json",
  ".conver-boundary.json",
] as const;
const ALL_COMMANDS: readonly CompletionCommand[] = [
  "workspacify", "educe", "explain", "grill", "smooth", "graphify", "boundify", "split",
  "make", "plan", "start", "review", "resolve", "consolidate", "find", "crystalize", "drill",
];
const STAGE_ACCEPTANCE_COMMANDS = new Set<CompletionCommand>([
  "workspacify", "educe", "smooth", "graphify", "boundify", "split",
]);
const TICKET_COMMANDS = new Set<CompletionCommand>(["make", "plan", "start", "review"]);
const SCRIPT_REQUIRED: Partial<Record<CompletionCommand, readonly string[]>> = {
  explain: [".claude", "scripts", "explain-seed", "run.mjs"],
  grill: [".claude", "scripts", "grill-me-for-rfc", "complete-run.js"],
  resolve: [".claude", "scripts", "conver", "run-history.js"],
  consolidate: [".claude", "scripts", "tickets", "consolidate-stubs-gate.sh"],
  find: [".claude", "scripts", "tickets", "detect-unfinished-find.js"],
  crystalize: [".claude", "scripts", "crystalize-readme", "loop-drive-readme.js"],
  drill: [".claude", "scripts", "drill-rfc-down", "drill-report.js"],
};

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function makeVerdict(
  accepted: boolean,
  code: string,
  reason: string,
): CompletionVerdict {
  return { accepted, verified: true, code, reason };
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function rejectVerdict(code: string, reason: string): CompletionVerdict {
  return makeVerdict(false, code, reason);
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function findUp(startDirectory: string, relativeParts: readonly string[]): string | null {
  let directory = path.resolve(startDirectory);
  for (;;) {
    const candidate = path.join(directory, ...relativeParts);
    if (existsSync(candidate)) return candidate;
    const parent = path.dirname(directory);
    if (parent === directory) return null;
    directory = parent;
  }
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function findUpDirectory(startDirectory: string, relativeParts: readonly string[]): string | null {
  let directory = path.resolve(startDirectory);
  for (;;) {
    const candidate = path.join(directory, ...relativeParts);
    if (existsSync(candidate)) return candidate;
    const parent = path.dirname(directory);
    if (parent === directory) return null;
    directory = parent;
  }
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function targetStartDirectory(target: CompletionTarget): string {
  return target.directory ?? target.cwd ?? target.root;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function defaultCapability(command: CompletionCommand, target: CompletionTarget): boolean {
  const required = SCRIPT_REQUIRED[command];
  if (required !== undefined) {
    return findUp(targetStartDirectory(target), required) !== null;
  }
  return findUpDirectory(targetStartDirectory(target), [".claude", "scripts"]) !== null;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function defaultRunGate(input: GateCommandInput): GateCommandResult {
  const result = spawnSync(input.command, [...input.args], {
    cwd: input.cwd,
    encoding: "utf8",
    timeout: GATE_TIMEOUT_MS,
  });
  return {
    exitCode: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function fileDigest(file: string): string {
  if (!existsSync(file)) return "absent";
  try {
    const fileStats = statSync(file);
    if (!fileStats.isFile()) return "not-a-file";
    const hash = createHash("sha256");
    hash.update(readFileSync(file));
    return `${fileStats.mtimeMs}:${fileStats.size}:${hash.digest("hex")}`;
  } catch {
    return "unreadable";
  }
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function artifactDirectories(target: CompletionTarget): readonly string[] {
  const directories = new Set<string>();
  directories.add(path.resolve(target.root));
  if (target.directory !== undefined) directories.add(path.resolve(target.directory));
  if (target.cwd !== undefined) directories.add(path.resolve(target.cwd));
  return [...directories];
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function readTicketsSnapshots(target: CompletionTarget): Readonly<Record<string, string>> {
  const ticketsPath = path.join(targetStartDirectory(target), "Tickets.json");
  if (!existsSync(ticketsPath)) return {};
  try {
    const parsed = JSON.parse(readFileSync(ticketsPath, "utf8")) as {
      phases?: Array<{ id?: number; tickets?: Array<{ id?: number; status?: string }> }>;
    };
    const statuses: Record<string, string> = {};
    for (const phase of parsed.phases ?? []) {
      const phaseId = phase.id ?? 0;
      for (const ticket of phase.tickets ?? []) {
        const key = `${phaseId === -1 ? "PX" : `P${phaseId}`}-${String(ticket.id ?? 0)}`;
        statuses[key] = String(ticket.status ?? "todo");
      }
    }
    return statuses;
  } catch {
    return {};
  }
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function readReceipts(target: CompletionTarget): Readonly<Record<string, string | number | null>> {
  const start = targetStartDirectory(target);
  const history = path.join(start, ".conver-history.jsonl");
  let resolveFinishCount = 0;
  let resolveFinishAt = "";
  if (existsSync(history)) {
    try {
      for (const line of readFileSync(history, "utf8").split(/\r?\n/)) {
        if (line.trim() === "") continue;
        const record = JSON.parse(line) as Record<string, unknown>;
        if (record.command === "resolve-ticket" && record.status === "COMPLETE") {
          resolveFinishCount += 1;
          const at = record.at ?? record.finishedAt ?? record.timestamp;
          if (typeof at === "string") resolveFinishAt = at;
        }
      }
    } catch {
      // A malformed history is reported by the oracle as missing terminal evidence.
    }
  }
  const v3 = path.join(start, "OMISSION-CONVERGENCE-V3.json");
  let v3Runs = 0;
  if (existsSync(v3)) {
    try {
      const parsed = JSON.parse(readFileSync(v3, "utf8")) as { runs?: unknown[] };
      v3Runs = Array.isArray(parsed.runs) ? parsed.runs.length : 0;
    } catch {
      v3Runs = 0;
    }
  }
  const status = path.join(start, "Status.json");
  let grillGeneration: number | null = null;
  if (existsSync(status)) {
    try {
      const parsed = JSON.parse(readFileSync(status, "utf8")) as Record<string, unknown>;
      const value = parsed.distributionGeneration ?? parsed.completedSessions;
      if (typeof value === "number") grillGeneration = value;
    } catch {
      grillGeneration = null;
    }
  }
  return {
    resolveFinishCount,
    resolveFinishAt,
    v3Runs,
    grillGeneration,
    drillReportDigest: fileDigest(resolveDrillReportPath(target)),
  };
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function listTransientFindFiles(directories: readonly string[]): readonly string[] {
  const found: string[] = [];
  for (const directory of directories) {
    if (!existsSync(directory)) continue;
    try {
      for (const name of readdirSync(directory)) {
        if (/^_tmp-(?:omissions|check-target-tickets-cmds)-\d{14}\.json$/.test(name)) {
          found.push(`${directory}/${name}`);
        }
      }
    } catch {
      // Unreadable directory contributes no evidence.
    }
  }
  return found;
}

/** Capture the read-only state used to prove a round advanced. */
export function captureCompletionSnapshot(
  target: CompletionTarget,
  options: CaptureSnapshotOptions = {},
): CompletionSnapshot {
  const artifacts: Record<string, string> = {};
  for (const directory of artifactDirectories(target)) {
    for (const relative of EVIDENCE_ARTIFACTS) {
      artifacts[`${directory}\0${relative}`] = fileDigest(path.join(directory, relative));
    }
    if (existsSync(directory)) {
      try {
        for (const name of readdirSync(directory)) {
          if (name.endsWith("-sequences.json") || name.startsWith("OMISSIONS-")) {
            artifacts[`${directory}\0${name}`] = fileDigest(path.join(directory, name));
          }
        }
      } catch {
        // Directory read failure is captured by absent artifact entries.
      }
    }
  }
  const transient = listTransientFindFiles(artifactDirectories(target));
  artifacts["\0find-transient-files"] = transient.length === 0 ? "clean" : transient.join("|");
  const receipts: Record<string, string | number | null> = {
    ...readReceipts(target),
  };
  if (options.receiptAt !== undefined) {
    receipts.round = options.receiptAt;
  }
  const now = options.now ?? Date.now;
  const atMs = options.receiptAt ?? now();
  return {
    atMs,
    artifacts,
    tickets: readTicketsSnapshots(target),
    receipts,
    ...(options.gateResults === undefined ? {} : { gateResults: options.gateResults }),
  };
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function artifactsChanged(before: CompletionSnapshot, after: CompletionSnapshot): boolean {
  const keys = new Set([...Object.keys(before.artifacts), ...Object.keys(after.artifacts)]);
  for (const key of keys) {
    if (before.artifacts[key] !== after.artifacts[key]) return true;
  }
  return false;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function ticketsChanged(before: CompletionSnapshot, after: CompletionSnapshot): boolean {
  const beforeTickets = before.tickets ?? {};
  const afterTickets = after.tickets ?? {};
  const keys = new Set([...Object.keys(beforeTickets), ...Object.keys(afterTickets)]);
  for (const key of keys) {
    if (beforeTickets[key] !== afterTickets[key]) return true;
  }
  return false;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function hasRoundProof(request: CompletionRequest): boolean {
  const { before, after, command } = request;
  if (artifactsChanged(before, after)) return true;
  const afterRound = after.receipts?.round;
  if (typeof afterRound === "number" && afterRound > before.atMs) return true;
  const gateResult = after.gateResults?.[command];
  if (gateResult !== undefined && gateResult.exitCode === 0) return true;
  return false;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function stageAcceptanceVerdict(request: CompletionRequest): CompletionVerdict {
  const { command, target, before, after } = request;
  const acceptance = readStageAcceptance(command as StageName, {
    root: target.root,
    ...(target.packagePath === undefined ? {} : { packagePath: target.packagePath }),
    ...(target.directory === undefined ? {} : { directory: target.directory }),
  });
  if (!acceptance.accepted) {
    return rejectVerdict(acceptance.code, acceptance.reason);
  }
  if (!hasRoundProof(request)) {
    return rejectVerdict(
      "ROUND_PROOF_MISSING",
      `${command} terminal state already held and no evidence changed during this invocation`,
    );
  }
  return ACCEPTED;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function ticketVerdict(request: CompletionRequest): CompletionVerdict {
  const beforeTickets = request.before.tickets ?? {};
  const afterTickets = request.after.tickets ?? {};
  if (Object.keys(beforeTickets).length === 0 || Object.keys(afterTickets).length === 0) {
    return rejectVerdict("MISSING_TICKETS", "Tickets.json is absent or unreadable for a ticket command");
  }
  if (!ticketsChanged(request.before, request.after)) {
    return rejectVerdict("ROUND_PROOF_MISSING", `${request.command} did not advance any ticket status`);
  }
  return ACCEPTED;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function resultFor(command: CompletionCommand, request: CompletionRequest, deps: CompletionOracleDeps): GateCommandResult | null {
  const provided = request.after.gateResults?.[command];
  if (provided !== undefined) return provided;
  const configured = deps.gates[command];
  if (configured !== undefined) return configured;
  return null;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function explainVerdict(request: CompletionRequest, deps: CompletionOracleDeps): CompletionVerdict {
  let result = resultFor("explain", request, deps);
  if (result === null) {
    const script = findUp(targetStartDirectory(request.target), SCRIPT_REQUIRED.explain ?? []);
    if (script === null) return legacyAbsent("explain");
    const seed = path.join(targetStartDirectory(request.target), "RFC-SEED.md");
    result = deps.runGate({ command: process.execPath, args: [script, "answers", seed], cwd: targetStartDirectory(request.target) });
  }
  if (result.exitCode !== 0) {
    return rejectVerdict("EXPLAIN_NOT_ANSWERED", `explain answers exited ${String(result.exitCode)}: ${result.stderr}`);
  }
  return hasRoundProof(request) ? ACCEPTED : rejectVerdict("ROUND_PROOF_MISSING", "explain receipt is not bound to this invocation");
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function grillVerdict(request: CompletionRequest, deps: CompletionOracleDeps): CompletionVerdict {
  const statusPath = path.join(targetStartDirectory(request.target), "Status.json");
  if (!existsSync(statusPath)) return rejectVerdict("GRILL_STATUS_MISSING", statusPath);
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(readFileSync(statusPath, "utf8")) as Record<string, unknown>;
  } catch (error) {
    return rejectVerdict("GRILL_STATUS_INVALID", error instanceof Error ? error.message : String(error));
  }
  const state = String(parsed.state ?? "");
  if (state !== "DONE" && state !== "COMPLETE") {
    return rejectVerdict("GRILL_NOT_COMPLETE", `Status.json state is ${state || "absent"}`);
  }
  const beforeGen = request.before.receipts?.grillGeneration;
  const afterGen = request.after.receipts?.grillGeneration;
  const generationAdvanced = typeof beforeGen === "number" && typeof afterGen === "number" && afterGen > beforeGen;
  if (!generationAdvanced && !hasRoundProof(request)) {
    return rejectVerdict("ROUND_PROOF_MISSING", "grill completion generation did not advance");
  }
  void deps;
  return ACCEPTED;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function resolveVerdict(request: CompletionRequest): CompletionVerdict {
  const count = Number(request.after.receipts?.resolveFinishCount ?? 0);
  if (count === 0) return rejectVerdict("RESOLVE_NOT_FINISHED", "no resolve-ticket COMPLETE record exists");
  const beforeCount = Number(request.before.receipts?.resolveFinishCount ?? 0);
  if (count <= beforeCount) {
    return rejectVerdict("ROUND_PROOF_MISSING", "no new resolve-ticket COMPLETE record belongs to this invocation");
  }
  return ACCEPTED;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function consolidateVerdict(request: CompletionRequest, deps: CompletionOracleDeps): CompletionVerdict {
  let result = resultFor("consolidate", request, deps);
  if (result === null) {
    const script = findUp(targetStartDirectory(request.target), SCRIPT_REQUIRED.consolidate ?? []);
    if (script === null) return legacyAbsent("consolidate");
    result = deps.runGate({ command: "bash", args: [script], cwd: targetStartDirectory(request.target) });
  }
  if (result.exitCode !== 0) {
    return rejectVerdict("CONSOLIDATE_GATE_FAILED", `consolidate gate exited ${String(result.exitCode)}: ${result.stderr}`);
  }
  return ACCEPTED;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function remandedTicketKeys(target: CompletionTarget): readonly string[] {
  const tickets = readTicketsSnapshots(target);
  return Object.entries(tickets)
    .filter(([key, status]) => status === "remanded" && !key.startsWith("PX-"))
    .map(([key]) => key);
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function findVerdict(request: CompletionRequest, deps: CompletionOracleDeps): CompletionVerdict {
  const targetDir = targetStartDirectory(request.target);
  const remanded = remandedTicketKeys(request.target);
  if (remanded.length > 0) {
    return rejectVerdict("FIND_UNFINISHED", `remanded tickets remain: ${remanded.join(", ")}`);
  }
  const transient = listTransientFindFiles(artifactDirectories(request.target));
  if (transient.length > 0) {
    return rejectVerdict("FIND_UNFINISHED", `transient find files remain: ${transient.join(", ")}`);
  }
  let result = resultFor("find", request, deps);
  if (result === null) {
    const script = findUp(targetDir, SCRIPT_REQUIRED.find ?? []);
    if (script === null) return legacyAbsent("find");
    result = deps.runGate({ command: process.execPath, args: [script, "--cwd=.", "--format=json"], cwd: targetDir });
  }
  if (result.exitCode !== 0 && result.exitCode !== 10) {
    return rejectVerdict("FIND_DETECTOR_ERROR", `detector exited ${String(result.exitCode)}: ${result.stderr}`);
  }
  let parsed: { unfinished?: boolean; evidence?: Array<{ kind?: string }> } = { unfinished: false, evidence: [] };
  if (result.stdout.trim() !== "") {
    let candidate: unknown;
    try {
      candidate = JSON.parse(result.stdout);
    } catch {
      return rejectVerdict("FIND_DETECTOR_INVALID", "detector output is not valid JSON");
    }
    if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) {
      return rejectVerdict("FIND_DETECTOR_INVALID", "detector output is not a JSON object");
    }
    parsed = candidate as { unfinished?: boolean; evidence?: Array<{ kind?: string }> };
  }
  const detectorUnfinished = result.exitCode === 10 || parsed.unfinished === true;
  if (detectorUnfinished) {
    const evidence = Array.isArray(parsed.evidence) ? parsed.evidence : [];
    const evidenceKinds = evidence
      .map((entry) => (entry !== null && typeof entry === "object" ? String(entry.kind ?? "") : ""))
      .filter((kind) => kind !== "");
    // The runner writes find.status=IN_PROGRESS before this invocation and
    // writes COMPLETE only after the oracle accepts. A boundary marker is this
    // round's own lifecycle record, never evidence of an earlier interrupted run.
    const blockingKinds = evidenceKinds.filter((kind) => kind !== "boundary");
    if (blockingKinds.length > 0) {
      return rejectVerdict("FIND_UNFINISHED", `detector reports unfinished find: ${blockingKinds.join(", ")}`);
    }
    if (evidenceKinds.length === 0) {
      return rejectVerdict("FIND_UNFINISHED", "detector reports unfinished find: unknown evidence");
    }
  }
  const beforeRuns = Number(request.before.receipts?.v3Runs ?? 0);
  const afterRuns = Number(request.after.receipts?.v3Runs ?? 0);
  if (!(afterRuns > beforeRuns) && !hasRoundProof(request)) {
    return rejectVerdict("ROUND_PROOF_MISSING", "find left no round-specific completion evidence");
  }
  return ACCEPTED;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function crystalizeVerdict(request: CompletionRequest, deps: CompletionOracleDeps): CompletionVerdict {
  let result = resultFor("crystalize", request, deps);
  if (result === null) {
    const directory = targetStartDirectory(request.target);
    const script = findUp(directory, SCRIPT_REQUIRED.crystalize ?? []);
    if (script === null) return legacyAbsent("crystalize");
    const scriptsDir = path.dirname(script);
    const graphResult = deps.runGate({
      command: process.execPath,
      args: [path.join(scriptsDir, "derive-graph-path.js")],
      cwd: directory,
    });
    if (graphResult.exitCode !== 0 || graphResult.stdout.trim() === "") {
      return rejectVerdict("CRYSTALIZE_GATE_ERROR", `derive-graph-path exited ${String(graphResult.exitCode)}`);
    }
    const graphPath = graphResult.stdout.trim().split(/\r?\n/).pop() ?? "";
    const rootResult = deps.runGate({
      command: process.execPath,
      args: [path.join(scriptsDir, "discover-boundary.js"), directory, "--field=packageRoot"],
      cwd: directory,
    });
    const packageRoot = rootResult.stdout.trim().split(/\r?\n/).pop() || directory;
    const digestResult = deps.runGate({
      command: process.execPath,
      args: [path.join(scriptsDir, "collect-evidence.js"), directory, "--field=packageDigest"],
      cwd: directory,
    });
    const evidenceDigest = digestResult.stdout.trim().split(/\r?\n/).pop() ?? "";
    const checks: Array<{ args: string[]; code: string }> = [
      { args: ["--graph=" + graphPath, "--package-root=" + packageRoot, "--check"], code: "CRYSTALIZE_CHECK_FAILED" },
      { args: ["--graph=" + graphPath, "--package-root=" + packageRoot, "--check-residues", "--evidence-digest=" + evidenceDigest], code: "CRYSTALIZE_RESIDUES_FAILED" },
      { args: ["--graph=" + graphPath, "--package-root=" + packageRoot, "--check-examples"], code: "CRYSTALIZE_EXAMPLES_FAILED" },
    ];
    for (const check of checks) {
      const checkResult = deps.runGate({
        command: process.execPath,
        args: [script, ...check.args],
        cwd: directory,
      });
      if (checkResult.exitCode !== 0) {
        return rejectVerdict(check.code, `crystalize ${check.args.join(" ")} exited ${String(checkResult.exitCode)}: ${checkResult.stderr}`);
      }
    }
    result = { exitCode: 0, stdout: "", stderr: "" };
  }
  if (result.exitCode !== 0) {
    return rejectVerdict("CRYSTALIZE_CHECK_FAILED", `crystalize gate exited ${String(result.exitCode)}: ${result.stderr}`);
  }
  return hasRoundProof(request) ? ACCEPTED : rejectVerdict("ROUND_PROOF_MISSING", "crystalize gate is not bound to this invocation");
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function expandHomeRelative(filePath: string): string {
  const home = homedir();
  if (home === "") return filePath;
  if (filePath === "~") return home;
  if (filePath.startsWith("~/")) return path.resolve(home, filePath.slice(2));
  return filePath;
}

/** Mirror preflight's relative metadata source lookup, including upward search. */
// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function resolveMetadataSourcePath(rawSource: string, ticketsDirectory: string): string {
  const expanded = expandHomeRelative(rawSource);
  if (path.isAbsolute(expanded)) return path.resolve(expanded);
  const viaTicketsDirectory = path.resolve(ticketsDirectory, expanded);
  if (existsSync(viaTicketsDirectory)) return viaTicketsDirectory;
  let base = path.dirname(ticketsDirectory);
  while (base !== path.dirname(base)) {
    const candidate = path.resolve(base, expanded);
    if (existsSync(candidate)) return candidate;
    base = path.dirname(base);
  }
  return viaTicketsDirectory;
}

/**
 * Derive where `/drill-rfc-down` writes its session report.
 *
 * The command binds `$SESSION_DIR` from Tickets.json metadata in preflight
 * (`<rfcDir>/drills`); the oracle must read the same path or a completed run
 * is rejected as missing.
 */
// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function metadataDrillReportPath(startDirectory: string): string | null {
  const ticketsPath = path.join(startDirectory, "Tickets.json");
  if (!existsSync(ticketsPath)) return null;
  let parsed: TicketsMetadataShape;
  try {
    parsed = JSON.parse(readFileSync(ticketsPath, "utf8")) as TicketsMetadataShape;
  } catch {
    return null;
  }
  const resolvedPaths = parsed.metadata?.resolvedPaths;
  if (
    resolvedPaths !== undefined &&
    typeof resolvedPaths.rfcPath === "string" &&
    typeof resolvedPaths.graphPath === "string" &&
    typeof resolvedPaths.dirsTreePath === "string" &&
    resolvedPaths.rfcPath !== "" &&
    resolvedPaths.graphPath !== "" &&
    resolvedPaths.dirsTreePath !== ""
  ) {
    const rfcPath = path.resolve(startDirectory, expandHomeRelative(resolvedPaths.rfcPath));
    return path.join(path.dirname(rfcPath), "drills", "DRILL-REPORT.json");
  }
  const rawSource = parsed.metadata?.source;
  if (typeof rawSource === "string" && rawSource !== "") {
    const sourcePath = resolveMetadataSourcePath(rawSource, startDirectory);
    return path.join(path.dirname(sourcePath), "drills", "DRILL-REPORT.json");
  }
  return null;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function resolveDrillReportPath(target: CompletionTarget): string {
  const startDirectory = targetStartDirectory(target);
  const metadataReport = metadataDrillReportPath(startDirectory);
  if (metadataReport !== null) return metadataReport;
  const sessionReport = path.join(startDirectory, "drills", "DRILL-REPORT.json");
  if (existsSync(sessionReport)) return sessionReport;
  return path.join(startDirectory, "DRILL-REPORT.json");
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function drillVerdict(request: CompletionRequest, deps: CompletionOracleDeps): CompletionVerdict {
  const reportPath = resolveDrillReportPath(request.target);
  if (!existsSync(reportPath)) return rejectVerdict("DRILL_REPORT_MISSING", reportPath);
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(readFileSync(reportPath, "utf8")) as Record<string, unknown>;
  } catch (error) {
    return rejectVerdict("DRILL_REPORT_INVALID", error instanceof Error ? error.message : String(error));
  }
  const state = String(parsed.state ?? "");
  if (state !== "COMPLETE") {
    return rejectVerdict("DRILL_NOT_COMPLETE", `DRILL-REPORT.json state is ${state || "absent"}`);
  }
  // Step 5 rewrites DRILL-REPORT.json on every run, so an unchanged digest
  // means this invocation stopped before its terminal step.
  const beforeDigest = request.before.receipts?.drillReportDigest;
  const afterDigest = request.after.receipts?.drillReportDigest;
  if (typeof beforeDigest !== "string" || typeof afterDigest !== "string" || beforeDigest === afterDigest) {
    return rejectVerdict("ROUND_PROOF_MISSING", "drill report was not rewritten during this invocation");
  }
  void deps;
  return ACCEPTED;
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function legacyAbsent(command: string): CompletionVerdict {
  return {
    accepted: true,
    verified: false,
    code: "LEGACY_CAPABILITY_ABSENT",
    reason: `${command} completion capability is absent in this legacy workspace; prior behavior retained`,
  };
}

// [::TICKET::] PX-524 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-524 --for-spec --no-implementation-order`.
function judgeOne(
  request: CompletionRequest,
  deps: CompletionOracleDeps,
  capabilityAvailable: boolean,
): CompletionVerdict {
  const { command } = request;
  if (!ALL_COMMANDS.includes(command)) {
    return rejectVerdict("UNKNOWN_COMMAND", `no completion oracle is registered for ${String(command)}`);
  }
  const resultProvided = resultFor(command, request, deps) !== null;
  if (!capabilityAvailable && !resultProvided) {
    return legacyAbsent(command);
  }
  if (STAGE_ACCEPTANCE_COMMANDS.has(command)) return stageAcceptanceVerdict(request);
  if (TICKET_COMMANDS.has(command)) return ticketVerdict(request);
  switch (command) {
    case "explain":
      return explainVerdict(request, deps);
    case "grill":
      return grillVerdict(request, deps);
    case "resolve":
      return resolveVerdict(request);
    case "consolidate":
      return consolidateVerdict(request, deps);
    case "find":
      return findVerdict(request, deps);
    case "crystalize":
      return crystalizeVerdict(request, deps);
    case "drill":
      return drillVerdict(request, deps);
    default:
      return rejectVerdict("UNKNOWN_COMMAND", `no completion oracle is registered for ${String(command)}`);
  }
}

export function createCompletionOracle(overrides: Partial<CompletionOracleDeps> = {}): CommandCompletionOracle {
  const capabilityOverride = overrides.capability;
  const capabilityCheck = (command: CompletionCommand, target: CompletionTarget): boolean =>
    typeof capabilityOverride === "boolean"
      ? capabilityOverride
      : capabilityOverride !== undefined
        ? capabilityOverride(command, target)
        : defaultCapability(command, target);
  const deps: CompletionOracleDeps = {
    runGate: overrides.runGate ?? defaultRunGate,
    now: overrides.now ?? Date.now,
    capability: capabilityCheck,
    gates: overrides.gates ?? {},
  };
  return {
    judge(request: CompletionRequest): CompletionVerdict {
      const capabilityAvailable = capabilityCheck(request.command, request.target);
      return judgeOne(request, deps, capabilityAvailable);
    },
    capabilityOf(command: CompletionCommand, target: CompletionTarget): "present" | "absent" {
      return capabilityCheck(command, target) ? "present" : "absent";
    },
    listCapabilities(target: CompletionTarget): ReadonlyArray<{ command: CompletionCommand; available: boolean }> {
      return ALL_COMMANDS.map((command) => ({
        command,
        available: capabilityCheck(command, target),
      }));
    },
  };
}

export const defaultCompletionOracle = createCompletionOracle();
