// list-completion-oracles.ts — read-only terminal checks for list-mode commands.
//
// Stage commands delegate to the existing completion oracle. Commands that only
// exist as slash commands use their documented receipts, manifests or git state;
// checks never write workspace files.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { CompletionSnapshot, CompletionVerdict, GateCommandResult } from "./command-completion.js";
import type { GateCommandInput, GateRunner } from "./command-completion-oracles.js";
import { defaultCompletionOracle } from "./command-completion-oracles.js";
import type { StageName } from "./stage-plan.js";
import { resolvePromptArguments } from "./directory-scope.js";

const ACCEPTED: CompletionVerdict = {
  accepted: true,
  verified: true,
  code: "ACCEPTED",
  reason: "terminal state accepted",
};

const GATE_TIMEOUT_MS = 30_000;
const AMEND_REPORT_SUFFIX = "amend/amend-rfc-up-report.json";

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
export interface ListCompletionIo {
  exists(file: string): boolean;
  readFile(file: string): string;
  isDirectory(file: string): boolean;
  homeDir?: () => string;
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
  homeDir: () => os.homedir(),
};

export type ListEvidenceSnapshot = Readonly<Record<string, string>>;

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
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
  readonly evidenceBefore?: ListEvidenceSnapshot;
  readonly evidenceAfter?: ListEvidenceSnapshot;
  readonly startedAtMs?: number;
}

export interface ListCompletionOracle {
  judge(request: ListCompletionRequest): CompletionVerdict;
}

export interface ListCompletionOracleDeps {
  readonly io?: Partial<ListCompletionIo>;
  readonly runGate?: GateRunner;
}

function accept(code = "ACCEPTED", reason = "terminal state accepted"): CompletionVerdict {
  if (code === "ACCEPTED") return ACCEPTED;
  return { accepted: true, verified: true, code, reason };
}

function reject(code: string, reason: string): CompletionVerdict {
  return { accepted: false, verified: true, code, reason };
}

function mergeIo(io?: Partial<ListCompletionIo>): ListCompletionIo {
  return { ...NODE_COMPLETION_IO, ...(io ?? {}) };
}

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

function defaultRunGate(input: GateCommandInput): GateCommandResult {
  const result = spawnSync(input.command, [...input.args], {
    cwd: input.cwd,
    encoding: "utf8",
    timeout: GATE_TIMEOUT_MS,
  });
  return { exitCode: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function contentDigest(io: ListCompletionIo, file: string): string {
  if (!io.exists(file)) return "absent";
  try {
    return "sha256:" + createHash("sha256").update(io.readFile(file)).digest("hex");
  } catch {
    return "unreadable";
  }
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
interface EvidencePathsInput {
  readonly cwd: string;
  readonly workspaceRoot: string | null;
  readonly specName: string;
  readonly prompt: string;
  readonly homeDir: string;
  readonly io: ListCompletionIo;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function evidencePathsFor(input: EvidencePathsInput): readonly string[] {
  const { cwd, workspaceRoot, specName, prompt, homeDir, io } = input;
  const root = path.resolve(workspaceRoot ?? cwd);
  const base = path.resolve(cwd);
  const at = (directory: string, ...parts: string[]): string => path.join(directory, ...parts);
  switch (specName) {
    case "/amend-rfc-up":
      return [
        at(base, "amend", "amend-rfc-up-report.json"),
        at(base, "amend", "AMENDMENT.json"),
        at(base, "amend", "AMENDMENT-REQUEST.json"),
      ];
    case "/workspacify-expand":
      return [
        at(root, "WORKSPACIFY-TREE-MANIFEST.json"),
        at(root, "workspacify", "expand", "REQUEST.json"),
        at(root, "workspacify", "expand", "READINESS.json"),
      ];
    case "/workspacify-tree":
      return [at(root, "WORKSPACIFY-TREE-MANIFEST.json")];
    case "/workspacify-allocate":
      return [
        at(root, "WORKSPACIFY-TREE-MANIFEST.json"),
        at(root, "WORKSPACIFY-ALLOCATE-MANIFEST.json"),
        at(root, "WORKSPACIFY-ALLOCATE-EXTENSION.json"),
      ];
    case "/workspacify-reverse":
      return [
        at(root, "workspacify", "reverse", "ORIGIN-LONG-SPEC.json"),
        at(root, "workspacify", "reverse", "ORIGIN-LONG-SPEC.md"),
      ];
    case "/build-law-skill":
      return [at(base, "target", "law", "law-builds.json")];
    case "/build-okf-skill":
      return [at(base, "target", "okf", "okf-builds.json")];
    case "/condense-tickets":
      return [at(base, "Tickets.json")];
    case "/condense-workspace": {
      const tree = readJsonRecord(io, at(root, "WORKSPACIFY-TREE-MANIFEST.json"));
      const packages = tree !== null && isRecord(tree.workspace) && Array.isArray(tree.workspace.packages)
        ? tree.workspace.packages
        : [];
      const packageTickets = packages.flatMap((entry) => (
        isRecord(entry) && typeof entry.path === "string"
          ? [at(path.resolve(root, entry.path), "Tickets.json")]
          : []
      ));
      return [
        at(root, "WORKSPACIFY-IMPLEMENTATION-ORDER.json"),
        at(root, "Tickets.json"),
        ...packageTickets,
      ];
    }
    case "/pickup-conver-update-candidates":
      return [
        at(root, "CONVER-UPDATE-CANDIDATES.json"),
        at(root, "CONVER-UPDATE-CANDIDATES.md"),
      ];
    case "/prepare-conver-update": {
      const directories = resolvePromptArguments(prompt, cwd, homeDir);
      return directories.flatMap((directory) => [
        at(directory, "CONVER-UPDATE-CANDIDATES.json"),
        at(directory, "CONVER-UPDATE-CANDIDATES.md"),
      ]);
    }
    default:
      return [];
  }
}

/** Capture command-specific artifact digests around one list invocation. */
export function captureListEvidence(
  target: {
    readonly cwd: string;
    readonly workspaceRoot: string | null;
    readonly specName: string;
    readonly prompt: string;
  },
  ioInput?: Partial<ListCompletionIo>,
): ListEvidenceSnapshot {
  const io = mergeIo(ioInput);
  const homeDir = io.homeDir?.() ?? "";
  const artifacts: Record<string, string> = {};
  for (const file of evidencePathsFor({
    cwd: target.cwd,
    workspaceRoot: target.workspaceRoot,
    specName: target.specName,
    prompt: target.prompt,
    homeDir,
    io,
  })) {
    artifacts[file] = contentDigest(io, file);
  }
  return artifacts;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function evidenceChanged(
  before: ListEvidenceSnapshot | undefined,
  after: ListEvidenceSnapshot | undefined,
  suffix?: string,
): boolean {
  if (before === undefined || after === undefined) return false;
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    if (suffix !== undefined && !key.endsWith(suffix)) continue;
    if (before[key] !== after[key]) return true;
  }
  return false;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (!isRecord(value)) return value;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) {
    sorted[key] = canonicalValue(value[key]);
  }
  return sorted;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalValue(value));
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function requestDigest(request: unknown): string {
  return createHash("sha256").update(canonicalJson(request)).digest("hex");
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function manifestProofFields(entry: Record<string, unknown>): Record<string, unknown> | null {
  const integrity = entry.integrity;
  if (!isRecord(integrity)) return null;
  if (typeof integrity.manifest_hash !== "string" || integrity.manifest_hash.trim() === "") return null;
  return integrity;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function judgeWorkspacifyTree(request: ListCompletionRequest, io: ListCompletionIo): CompletionVerdict {
  const manifest = readJsonRecord(io, path.join(request.cwd, "WORKSPACIFY-TREE-MANIFEST.json"));
  if (manifest === null) return reject("TREE_MANIFEST_MISSING", "WORKSPACIFY-TREE-MANIFEST.json");
  if (manifest.status !== "COMPLETE") {
    return reject("TREE_MANIFEST_INCOMPLETE", `status=${String(manifest.status ?? "absent")}`);
  }
  const finalAudit = manifest.final_audit;
  const handoff = manifest.stage2_handoff;
  const semantic = manifest.semantic_review;
  const integrity = manifestProofFields(manifest);
  if (
    !isRecord(finalAudit)
    || finalAudit.status !== "PASS"
    || !isRecord(handoff)
    || handoff.eligible !== true
    || integrity === null
    || (semantic !== undefined && (!isRecord(semantic) || semantic.status !== "APPROVED"))
  ) {
    return reject(
      "TREE_MANIFEST_INVALID",
      "manifest requires final_audit.status=PASS, stage2_handoff.eligible=true, and integrity.manifest_hash",
    );
  }
  if (!evidenceChanged(request.evidenceBefore, request.evidenceAfter, "WORKSPACIFY-TREE-MANIFEST.json")) {
    return reject("STALE_TREE_MANIFEST", "tree manifest was not updated by this invocation");
  }
  return accept();
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function judgeWorkspacifyAllocate(request: ListCompletionRequest, io: ListCompletionIo): CompletionVerdict {
  const manifest = readJsonRecord(io, path.join(request.cwd, "WORKSPACIFY-ALLOCATE-MANIFEST.json"));
  if (manifest === null) return reject("ALLOCATE_MANIFEST_MISSING", "WORKSPACIFY-ALLOCATE-MANIFEST.json");
  if (manifest.status !== "COMPLETE") {
    return reject("ALLOCATE_MANIFEST_INCOMPLETE", `status=${String(manifest.status ?? "absent")}`);
  }
  const semantic = manifest.semantic_review;
  const integrity = manifestProofFields(manifest);
  const semanticApproved = isRecord(semantic) && semantic.status === "APPROVED";
  const finalAudit = manifest.final_audit;
  const handoff = manifest.stage2_handoff;
  const structuredProof = isRecord(finalAudit)
    && finalAudit.status === "PASS"
    && isRecord(handoff)
    && handoff.eligible === true;
  if (integrity === null || (!semanticApproved && !structuredProof)) {
    return reject(
      "ALLOCATE_MANIFEST_INVALID",
      "allocate manifest requires semantic_review.status=APPROVED or final_audit.status=PASS with stage2_handoff.eligible=true, plus integrity.manifest_hash",
    );
  }
  const tree = readJsonRecord(io, path.join(request.cwd, "WORKSPACIFY-TREE-MANIFEST.json"));
  if (tree === null || tree.status !== "COMPLETE") {
    return reject("TREE_MANIFEST_INCOMPLETE", "tree manifest must also be COMPLETE");
  }
  if (!evidenceChanged(request.evidenceBefore, request.evidenceAfter, "WORKSPACIFY-ALLOCATE-MANIFEST.json")) {
    return reject("STALE_ALLOCATE_MANIFEST", "allocate manifest was not updated by this invocation");
  }
  return accept();
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function judgeAmendRfcUp(request: ListCompletionRequest, io: ListCompletionIo): CompletionVerdict {
  const report = readJsonRecord(io, path.join(request.cwd, "amend", "amend-rfc-up-report.json"));
  if (report === null) return reject("AMEND_REPORT_MISSING", "amend/amend-rfc-up-report.json");
  const outcome = String(report.outcome ?? "");
  if (outcome !== "DESIGN_AMENDED" && outcome !== "NO_CHANGE") {
    return reject("AMEND_OUTCOME_INCOMPLETE", `outcome=${outcome || "absent"}`);
  }
  const reportFresh = evidenceChanged(request.evidenceBefore, request.evidenceAfter, AMEND_REPORT_SUFFIX);
  const ledgerFresh = evidenceChanged(request.evidenceBefore, request.evidenceAfter, "amend/AMENDMENT.json");
  if (!reportFresh && !(outcome === "NO_CHANGE" && ledgerFresh)) {
    return reject("STALE_AMEND_REPORT", "amend-rfc-up-report.json was not updated by this invocation");
  }
  return accept();
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function judgeWorkspacifyExpand(request: ListCompletionRequest, io: ListCompletionIo): CompletionVerdict {
  const root = request.workspaceRoot ?? request.cwd;
  const manifest = readJsonRecord(io, path.join(root, "WORKSPACIFY-TREE-MANIFEST.json"));
  if (manifest === null) return reject("TREE_MANIFEST_MISSING", "WORKSPACIFY-TREE-MANIFEST.json");
  const req = readJsonRecord(io, path.join(root, "workspacify", "expand", "REQUEST.json"));
  if (req === null) return reject("REQUEST_MISSING", "workspacify/expand/REQUEST.json");
  const requestId = typeof req.request_id === "string" ? req.request_id : null;
  if (requestId === null || requestId === "") return reject("REQUEST_INVALID", "REQUEST.json has no request_id");
  const provenance = manifest.extension_provenance;
  const applied = isRecord(provenance) && Array.isArray(provenance.applied_requests)
    ? provenance.applied_requests
    : [];
  const entry = applied.find((candidate) => isRecord(candidate) && candidate.request_id === requestId);
  if (!isRecord(entry)) {
    return reject("EXPAND_NOT_APPLIED", `request ${requestId} is absent from extension_provenance.applied_requests`);
  }
  const digest = requestDigest(req);
  if (entry.digest !== digest) {
    return reject("REQUEST_ID_REUSED", `request ${requestId} was applied with a different digest`);
  }
  const packages = isRecord(manifest.workspace) && Array.isArray(manifest.workspace.packages)
    ? manifest.workspace.packages
    : [];
  const requested = Array.isArray(req.packages) ? req.packages : [];
  for (const pkg of requested) {
    if (!isRecord(pkg)) continue;
    const pkgPath = typeof pkg.path === "string" ? pkg.path : null;
    const pkgName = typeof pkg.name === "string" ? pkg.name : null;
    const found = packages.some((candidate) => isRecord(candidate)
      && ((pkgPath !== null && candidate.path === pkgPath)
        || (pkgName !== null && candidate.name === pkgName)));
    if (!found) {
      return reject("EXPAND_NOT_APPLIED", `requested package is absent from workspace.packages: ${pkgName ?? pkgPath ?? "?"}`);
    }
  }
  return accept("EXPAND_APPLIED", "manifest records the applied expansion request");
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function judgeWorkspacifyReverse(request: ListCompletionRequest, io: ListCompletionIo): CompletionVerdict {
  const root = request.cwd;
  const specFile = path.join(root, "workspacify", "reverse", "ORIGIN-LONG-SPEC.json");
  const markdown = path.join(root, "workspacify", "reverse", "ORIGIN-LONG-SPEC.md");
  const spec = readJsonRecord(io, specFile);
  if (spec === null) return reject("ORIGIN_SPEC_MISSING", "workspacify/reverse/ORIGIN-LONG-SPEC.json");
  if (!io.exists(markdown)) {
    return reject("ORIGIN_MARKDOWN_MISSING", "workspacify/reverse/ORIGIN-LONG-SPEC.md");
  }
  if (Object.keys(spec).length === 0) return reject("ORIGIN_SPEC_INVALID", "ORIGIN-LONG-SPEC.json is empty");
  if (!evidenceChanged(request.evidenceBefore, request.evidenceAfter, "workspacify/reverse/ORIGIN-LONG-SPEC.json")) {
    return reject("STALE_ORIGIN_SPEC", "ORIGIN-LONG-SPEC.json was not updated by this invocation");
  }
  return accept();
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function readCheckSetVersion(io: ListCompletionIo, cwd: string, kind: "law" | "okf"): string | null {
  const relative = kind === "law"
    ? [".claude", "scripts", "amend-rfc-up", "law-verify", "checks.json"]
    : [".claude", "scripts", "amend-rfc-up", "okf-verify", "checks.json"];
  const file = findUp(cwd, relative, io);
  if (file === null) return null;
  const record = readJsonRecord(io, file);
  if (record === null || typeof record.check_set_version !== "string") return null;
  return record.check_set_version;
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function lawBuildsValid(file: string, io: ListCompletionIo, cwd: string): CompletionVerdict {
  const parsed = readJsonRecord(io, file);
  if (parsed === null) return reject("BUILD_RECEIPT_MISSING", file);
  const builds = parsed.builds;
  if (!Array.isArray(builds) || builds.length === 0) {
    return reject("BUILD_RECEIPT_EMPTY", file);
  }
  const current = readCheckSetVersion(io, cwd, "law");
  if (current === null) return reject("BUILD_RECEIPT_STALE", "law-verify/checks.json is absent or unreadable");
  for (const build of builds) {
    if (!isRecord(build)) return reject("BUILD_RECEIPT_INCOMPLETE", "law build entry is not an object");
    const version = String(build.check_set_version ?? "");
    const updateVersion = build.kind === "update" && version === "4";
    if (version !== current && !updateVersion) {
      return reject("BUILD_RECEIPT_STALE", `check_set_version=${version || "absent"} expected=${current}`);
    }
    const dev = build.dev;
    const installed = build.installed;
    if (
      !isRecord(dev)
      || dev.status !== "machine_verified"
      || typeof dev.required !== "number"
      || dev.required !== dev.machine_verified
      || !isRecord(installed)
      || installed.status !== "machine_verified"
      || typeof installed.required !== "number"
      || installed.required !== installed.machine_verified
      || build.installed_sha_matches_source !== true
    ) {
      return reject("BUILD_RECEIPT_INCOMPLETE", "law build requires dev/installed machine_verified closures and installed SHA match");
    }
  }
  return accept("BUILD_VERIFIED", file);
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function okfBuildsValid(file: string, io: ListCompletionIo, cwd: string): CompletionVerdict {
  const parsed = readJsonRecord(io, file);
  if (parsed === null) return reject("BUILD_RECEIPT_MISSING", file);
  const builds = parsed.builds;
  if (!Array.isArray(builds) || builds.length === 0) {
    return reject("BUILD_RECEIPT_EMPTY", file);
  }
  const current = readCheckSetVersion(io, cwd, "okf");
  if (current === null) return reject("BUILD_RECEIPT_STALE", "okf-verify/checks.json is absent or unreadable");
  for (const build of builds) {
    if (!isRecord(build)) return reject("BUILD_RECEIPT_INCOMPLETE", "okf build entry is not an object");
    const version = String(build.check_set_version ?? parsed.check_set_version ?? "");
    const updateVersion = build.kind === "update" && version === "4";
    if (version !== current && !updateVersion) {
      return reject("BUILD_RECEIPT_STALE", `check_set_version=${version || "absent"} expected=${current}`);
    }
    if (
      build.status !== "machine_verified"
      || typeof build.required !== "number"
      || build.required !== build.verified
      || build.installed_status !== "machine_verified"
      || typeof build.installed_required !== "number"
      || build.installed_required !== build.installed_verified
      || typeof build.installed_sha256 !== "string"
      || build.installed_sha256 === ""
    ) {
      return reject("BUILD_RECEIPT_INCOMPLETE", "okf build requires dev/installed machine_verified counts and installed_sha256");
    }
  }
  return accept("BUILD_VERIFIED", file);
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function judgeCondense(request: ListCompletionRequest, io: ListCompletionIo, runGate: GateRunner): CompletionVerdict {
  const script = findUp(request.cwd, [".claude", "scripts", "tickets", "condense-tickets.js"], io)
    ?? "condense-tickets.js";
  const args = request.spec.name === "/condense-workspace"
    ? [script, "--gate", `--workspace=${request.workspaceRoot ?? request.cwd}`]
    : [script, "--gate", "--tickets=Tickets.json"];
  const result = (request.runGate ?? runGate)({ command: process.execPath, args, cwd: request.cwd });
  if (result.exitCode !== 0) {
    return reject("CONDENSE_GATE_FAILED", `gate exited ${String(result.exitCode)}: ${result.stderr}`);
  }
  const response = request.response ?? "";
  const noChange = /\bNO_CHANGE\b/.test(response);
  if (!noChange && !evidenceChanged(request.evidenceBefore, request.evidenceAfter)) {
    return reject("CONDENSE_NOT_PROVEN", "condense gate passed without an invocation change or NO_CHANGE response");
  }
  return accept("CONDENSE_GATE_PASS", "condense gate exited 0");
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function judgePushCommand(request: ListCompletionRequest, runGate: GateRunner): CompletionVerdict {
  const gate = request.runGate ?? runGate;
  if ((request.response ?? "").trim() === "") {
    return reject("PUSH_RESPONSE_MISSING", "push command produced no terminal response");
  }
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

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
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
  if (!evidenceChanged(request.evidenceBefore, request.evidenceAfter, "CONVER-UPDATE-CANDIDATES")) {
    return reject("PICKUP_NOT_PROVEN", "candidate ledger and Markdown were not updated by this invocation");
  }
  return accept();
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function judgePrepareConverUpdate(request: ListCompletionRequest, io: ListCompletionIo): CompletionVerdict {
  const directories = resolvePromptArguments(
    request.entry.prompt,
    request.cwd,
    io.homeDir?.(),
  );
  if (directories.length === 0) {
    return reject("PREPARE_TARGET_MISSING", "no workspace directory argument named");
  }
  for (const directory of directories) {
    const ledgerFile = path.join(directory, "CONVER-UPDATE-CANDIDATES.json");
    const ledger = readJsonRecord(io, ledgerFile);
    if (ledger === null) return reject("PREPARE_LEDGER_INVALID", ledgerFile);
    if (!io.exists(path.join(directory, "CONVER-UPDATE-CANDIDATES.md"))) {
      return reject("PREPARE_MARKDOWN_MISSING", path.join(directory, "CONVER-UPDATE-CANDIDATES.md"));
    }
    const candidates = Array.isArray(ledger.candidates) ? ledger.candidates : [];
    if (candidates.some((candidate) => isRecord(candidate) && candidate.status === "candidate")) {
      return reject("PREPARE_CANDIDATES_PENDING", `${ledgerFile} still contains candidate status`);
    }
  }
  return accept();
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function judgeSuggestMinTickets(request: ListCompletionRequest): CompletionVerdict {
  const response = request.response ?? "";
  if (response.trim() === "") return reject("RESPONSE_EMPTY", "response-terminal report is empty");
  if (/^\s*(?:error|failed|failure)\b/i.test(response)) {
    return reject("RESPONSE_ERROR", "response-terminal report begins with an error marker");
  }
  return accept("RESPONSE_ACCEPTED", "response-terminal report present");
}

export function createListCompletionOracle(overrides: ListCompletionOracleDeps = {}): ListCompletionOracle {
  return {
    judge(request: ListCompletionRequest): CompletionVerdict {
      const io = mergeIo({ ...(overrides.io ?? {}), ...(request.io ?? {}) });
      const runGate = request.runGate ?? overrides.runGate ?? defaultRunGate;
      const name = request.spec.name;
      if (name === "/suggest-min-tickets") return judgeSuggestMinTickets(request);
      if (name === "/workspacify-tree") return judgeWorkspacifyTree(request, io);
      if (name === "/workspacify-allocate") return judgeWorkspacifyAllocate(request, io);
      if (name === "/amend-rfc-up") return judgeAmendRfcUp(request, io);
      if (name === "/workspacify-expand") return judgeWorkspacifyExpand(request, io);
      if (name === "/workspacify-reverse") return judgeWorkspacifyReverse(request, io);
      if (name === "/build-law-skill") {
        return lawBuildsValid(path.join(request.cwd, "target", "law", "law-builds.json"), io, request.cwd);
      }
      if (name === "/build-okf-skill") {
        return okfBuildsValid(path.join(request.cwd, "target", "okf", "okf-builds.json"), io, request.cwd);
      }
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
