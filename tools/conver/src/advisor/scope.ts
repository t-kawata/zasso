// scope.ts — what one ACP command may write, and why a tool call is rejected.
//
// Reads are free. Writes inside the package directory are free. Protected
// orchestration state may only be written by the documented tool that owns it.
// Everything else is out of scope and needs an explicit grant.
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import type { Grant, GrantRegistry } from "./grant.js";
import { AdvisorError } from "./types.js";

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export interface ToolCallView {
  readonly name: string | null;
  readonly kind: string | null;
  readonly locations: readonly string[];
  readonly rawInput: unknown;
}

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
/** The conver command currently running inside this scope, if any. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export interface CommandContext {
  currentCommand: string | null;
}

// [::TICKET::] PX-512, PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-512|PX-531)' --for-spec --no-implementation-order`.
export type CommandScopePolicy =
  | { readonly kind: "package" }
  | {
    readonly kind: "workspace-wide";
    readonly workspaceRoot: string;
    readonly allowCrossPackageTicketWrites?: boolean;
  }
  | {
    readonly kind: "multi-root";
    readonly workspaceRoots: readonly string[];
    readonly allowCrossPackageTicketWrites?: boolean;
  };

// [::TICKET::] PX-512, PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-512|PX-531)' --for-spec --no-implementation-order`.
export interface CommandScope {
  readonly packageDirectory: string;
  readonly workspaceRoot: string | null;
  readonly writeRoots: readonly string[];
  readonly protectedPaths: readonly string[];
  readonly command?: CommandContext;
  readonly policy?: CommandScopePolicy;
}

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export type ScopeVerdict = "allow" | "reject";

// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
export interface ScopeDecision {
  readonly verdict: ScopeVerdict;
  readonly reason: string;
  readonly path?: string;
  readonly grantKind?: Grant["kind"];
}

const READ_ONLY_TOOLS = new Set(["Read", "Glob", "Grep", "WebFetch", "WebSearch", "TodoWrite"]);
/** Commands whose own procedure may update the current package's Tickets.json. */
const TICKET_WRITE_COMMANDS: ReadonlySet<string> = new Set([
  "/make-ticket",
  "/plan-ticket",
  "/start-ticket",
  "/review-ticket",
  "/split-to-tickets",
  "/find-omissions",
  "/drill-rfc-down",
]);

/** The command name without arguments or a following prompt line. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
function firstLineOf(command: string): string {
  const [first = ""] = command.split("\n");
  return first.trim().split(/\s+/)[0] ?? "";
}

const TICKET_TOOLS = [
  "update-ticket.js",
  "add-ticket.js",
  "ensure-ticket.js",
  "insert-field-template.js",
  "batch-create-resolving-tickets.js",
  "add-tickets-for-phase.js",
  "bulk-add-tickets.js",
  "split-evolve.js",
  "split-step.js",
  "update-phase.js",
];
const READ_ONLY_COMMANDS = [
  /^\s*(?:cd\s+\S+\s*&&\s*)?(?:ls|cat|grep|rg|find|head|tail|wc|pwd|echo)\b/,
  /^\s*(?:cd\s+\S+\s*&&\s*)?git\s+(?:status|diff|log|show|rev-parse|branch|ls-files)\b/,
  /^\s*(?:cd\s+\S+\s*&&\s*)?(?:node\s+--test|npx\s+tsc|cargo\s+(?:test|check|clippy)|npm\s+(?:test|run\s+typecheck)|make\s+(?:check[^\s]*|test-conver))\b/,
];
const WRITE_SHAPED = /(?:^|[^>])>{1,2}\s*\S|\b(?:tee|sed\s+-i|mv|cp|rm)\b|\b(?:python[0-9.]*|perl|ruby|php|sh\s+-c|bash\s+-c|node\s+-e)\b/;
const OPAQUE_INTERPRETER = /\b(?:python[0-9.]*|perl|ruby|php|sh\s+-c|bash\s+-c|node\s+-e)\b/;

/** The workspace root above a package directory, or null. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function findWorkspaceRoot(start: string): string | null {
  let current = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(current, "WORKSPACIFY-TREE-MANIFEST.json"))) return current;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

/** The package directories declared by the tree manifest. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function readPackageDirectories(root: string): string[] {
  try {
    const record = JSON.parse(readFileSync(path.join(root, "WORKSPACIFY-TREE-MANIFEST.json"), "utf8")) as {
      workspace?: { packages?: Array<{ path?: unknown }> };
    };
    const packages = record.workspace?.packages;
    if (!Array.isArray(packages)) return [];
    return packages
      .filter((entry): entry is { path: string } => typeof entry.path === "string")
      .map((entry) => path.resolve(root, entry.path));
  } catch {
    return [];
  }
}

/** Protected orchestration paths rooted at one workspace root. */
// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function protectedPathsForRoot(workspaceRoot: string): string[] {
  return [
    path.join(workspaceRoot, ".conver"),
    ...readPackageDirectories(workspaceRoot).flatMap((directory) => [
      path.join(directory, "Tickets.json"),
      path.join(directory, ".conver-boundary.json"),
      path.join(directory, ".conver-history.jsonl"),
    ]),
  ];
}

/** Build the write scope for one command. */
export function createCommandScope(
  cwd: string,
  command?: string,
  policy?: CommandScopePolicy,
): CommandScope {
  if (policy !== undefined && policy.kind !== "package") {
    return createListCommandScope(cwd, command, policy);
  }
  const packageDirectory = path.resolve(cwd);
  const workspaceRoot = findWorkspaceRoot(packageDirectory);
  const writeRoots: string[] =
    workspaceRoot === null
      ? [packageDirectory]
      : [packageDirectory, path.join(workspaceRoot, ".git")];
  if (workspaceRoot !== null && command !== undefined && firstLineOf(command) === "/crystalize-readme") {
    writeRoots.push(path.join(workspaceRoot, "README.md"));
  }
  const protectedPaths =
    workspaceRoot === null
      ? []
      : protectedPathsForRoot(workspaceRoot);
  return {
    packageDirectory,
    workspaceRoot,
    writeRoots,
    protectedPaths,
    command: { currentCommand: command ?? null },
  };
}

/** Build an additive list-mode scope with explicit workspace-wide or multi-root policy. */
export function createListCommandScope(
  cwd: string,
  command: string | undefined,
  policy: CommandScopePolicy,
): CommandScope {
  if (policy.kind === "package") return createCommandScope(cwd, command);
  const packageDirectory = path.resolve(cwd);
  const roots = policy.kind === "workspace-wide"
    ? [path.resolve(policy.workspaceRoot)]
    : policy.workspaceRoots.map((root) => path.resolve(root));
  const writeRoots = [
    ...new Set([
      packageDirectory,
      ...roots.flatMap((root) => [root, path.join(root, ".git")]),
    ]),
  ];
  const protectedPaths = roots.flatMap(protectedPathsForRoot);
  return {
    packageDirectory,
    workspaceRoot: roots[0] ?? null,
    writeRoots,
    protectedPaths,
    command: { currentCommand: command ?? null },
    policy,
  };
}

/** True when a list policy explicitly allows valid ticket-state writes across packages. */
// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function policyAllowsTicketWrite(scope: CommandScope, absolutePath: string): boolean {
  const policy = scope.policy;
  if (policy === undefined || policy.kind === "package" || policy.allowCrossPackageTicketWrites !== true) {
    return false;
  }
  const roots = policy.kind === "workspace-wide"
    ? [path.resolve(policy.workspaceRoot)]
    : policy.workspaceRoots.map((root) => path.resolve(root));
  const normalized = path.resolve(absolutePath);
  if (!roots.some((root) => normalized === root || normalized.startsWith(root + path.sep))) return false;
  return normalized.endsWith(`${path.sep}Tickets.json`)
    || normalized.endsWith(".conver-boundary.json")
    || normalized.endsWith(".conver-history.jsonl");
}

/** Set the conver command the permission handler should attribute writes to. */
// [::TICKET::] PX-512 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-512 --for-spec --no-implementation-order`.
export function setCurrentCommand(scope: CommandScope, command: string | null): void {
  if (scope.command === undefined) return;
  scope.command.currentCommand = command;
}

/** True when the path is orchestration state rather than implementation. */
export function isProtectedPath(scope: CommandScope, absolutePath: string): boolean {
  const normalized = path.resolve(absolutePath);
  if (scope.workspaceRoot !== null) {
    const relative = path.relative(scope.workspaceRoot, normalized).split(path.sep).join("/");
    if (relative === ".conver" || relative.startsWith(".conver/")) {
      if (
        relative.startsWith(".conver/grants/")
        || relative.startsWith(".conver/advisories/")
        || relative.startsWith(".conver/restore-backups/")
      ) {
        return false;
      }
      return true;
    }
  }
  return scope.protectedPaths.some(
    (protectedPath) => normalized === protectedPath || normalized.startsWith(protectedPath + path.sep),
  );
}

/** The Bash command carried by a tool call, or null. */
export function readCommandText(rawInput: unknown): string | null {
  if (typeof rawInput === "string") return rawInput;
  if (rawInput !== null && typeof rawInput === "object") {
    const command = (rawInput as Record<string, unknown>).command;
    if (typeof command === "string") return command;
  }
  return null;
}

/** Resolve a path token against the package directory unless it is absolute. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function resolvePath(scope: CommandScope, value: string): string {
  return path.isAbsolute(value) ? path.resolve(value) : path.resolve(scope.packageDirectory, value);
}

/** Resolve a path token against the effective command cwd when it is relative. */
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function resolvePathAgainst(cwd: string, value: string): string {
  return path.isAbsolute(value) ? path.resolve(value) : path.resolve(cwd, value);
}

const CD_COMMAND_PATTERN = /^\s*cd\s+(?:"([^"]*)"|'([^']*)'|(\S+))\s*$/;

/** Split a shell command into top-level segments outside quotes. */
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function splitShellSegments(command: string): string[] {
  const segments: string[] = [];
  let current = "";
  let quote: string | null = null;
  for (let index = 0; index < command.length; index += 1) {
    const character = command[index];
    if (quote !== null) {
      current += character;
      if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      current += character;
      continue;
    }
    const pair = command.slice(index, index + 2);
    if (pair === "&&" || pair === "||") {
      segments.push(current);
      current = "";
      index += 1;
      continue;
    }
    if (character === ";" || character === "|") {
      segments.push(current);
      current = "";
      continue;
    }
    current += character;
  }
  segments.push(current);
  return segments;
}

/** The effective cwd after leading cd segments in one shell command. */
export function resolveCommandCwd(command: string, packageDirectory: string): string {
  let cwd = path.resolve(packageDirectory);
  for (const segment of splitShellSegments(command)) {
    const match = CD_COMMAND_PATTERN.exec(segment);
    if (match === null) continue;
    const directory = match[1] ?? match[2] ?? match[3] ?? "";
    if (directory === "" || directory === "-") continue;
    cwd = resolvePathAgainst(cwd, directory);
  }
  return cwd;
}

/** Write targets one shell segment names; reads are not included. */
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function extractSegmentWriteTargets(segment: string): string[] {
  const targets = new Set<string>();
  const add = (value: string | undefined): void => {
    if (value === undefined || value === "" || value.startsWith("&")) return;
    targets.add(value);
  };
  for (const match of segment.matchAll(/(?:^|[^>])>{1,2}\s*([^\s;&|]+)/g)) add(match[1]);
  for (const match of segment.matchAll(/--(?:file|path|tickets|spec|target|outfile|dir)=([^\s;&|]+)/g)) {
    add(match[1]);
  }
  for (const match of segment.matchAll(
    /(?:update-ticket|add-ticket|ensure-ticket|insert-field-template)\.js\s+([^\s;&|]+\.json)/g,
  )) {
    add(match[1]);
  }
  for (const match of segment.matchAll(/\bsplit-step\.js\s+([^\s;&|]+)/g)) {
    add(match[1]);
  }
  for (const match of segment.matchAll(/git\s+(?:checkout|reset|clean)\b[^--]*--\s+([^\s;&|]+)/g)) {
    add(match[1]);
  }
  for (const match of segment.matchAll(/\bsed\s+-i\b[^;&|]*\s+([^\s;&|]+)$/g)) add(match[1]);
  return [...targets];
}

/** Write targets with the effective cwd of the segment that names them. */
// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function extractCommandWriteTargets(
  command: string,
  packageDirectory: string,
): Array<{ value: string; cwd: string }> {
  const targets: Array<{ value: string; cwd: string }> = [];
  let cwd = path.resolve(packageDirectory);
  for (const segment of splitShellSegments(command)) {
    const cdMatch = CD_COMMAND_PATTERN.exec(segment);
    if (cdMatch !== null) {
      const directory = cdMatch[1] ?? cdMatch[2] ?? cdMatch[3] ?? "";
      if (directory !== "" && directory !== "-") cwd = resolvePathAgainst(cwd, directory);
      continue;
    }
    for (const value of extractSegmentWriteTargets(segment)) targets.push({ value, cwd });
  }
  return targets;
}

/** Every project path a tool call targets. */
export function extractPaths(call: ToolCallView, scope: CommandScope): string[] {
  const paths = new Set<string>();
  for (const location of call.locations) paths.add(resolvePath(scope, location));
  if (call.rawInput !== null && typeof call.rawInput === "object") {
    const raw = call.rawInput as Record<string, unknown>;
    for (const key of ["file_path", "path", "notebook_path", "target_file"]) {
      const value = raw[key];
      if (typeof value === "string") paths.add(resolvePath(scope, value));
    }
  }
  const command = readCommandText(call.rawInput);
  if (command !== null) {
    for (const target of extractCommandWriteTargets(command, scope.packageDirectory)) {
      paths.add(resolvePathAgainst(target.cwd, target.value));
    }
  }
  return [...paths];
}

/** True when the command is a documented writer for this protected path. */
// [::TICKET::] PX-509, PX-512, PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-509|PX-512|PX-531)' --for-spec --no-implementation-order`.
function isDocumentedWriter(
  command: string | null,
  absolutePath: string,
  scope: CommandScope,
): boolean {
  if (command === null) return false;
  if (/\bgit\s+(?:checkout|reset|clean)\b/.test(command)) return false;
  if (policyAllowsTicketWrite(scope, absolutePath)) return true;
  if (absolutePath.endsWith(`${path.sep}Tickets.json`)) {
    if (path.dirname(path.resolve(absolutePath)) !== scope.packageDirectory) return false;
    const topLevel = scope.command?.currentCommand ?? null;
    if (topLevel !== null && !TICKET_WRITE_COMMANDS.has(firstLineOf(topLevel))) return false;
    return TICKET_TOOLS.some((tool) => command.includes(tool));
  }
  if (absolutePath.endsWith(".conver-history.jsonl")) return command.includes("run-history.js");
  if (absolutePath.includes(`${path.sep}.conver${path.sep}grants${path.sep}`)) {
    return command.includes("scope-request");
  }
  if (absolutePath.includes(`${path.sep}.conver${path.sep}advisories${path.sep}`)) {
    return command.includes("advisor");
  }
  return false;
}

/** True for a read-only shell command. */
export function isReadOnlyCommand(command: string): boolean {
  return READ_ONLY_COMMANDS.some((pattern) => pattern.test(command));
}

/** True for a write target outside the project or a write the scope cannot prove. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function isScratchPath(scope: CommandScope, absolutePath: string): boolean {
  const normalized = path.resolve(absolutePath);
  if (scope.workspaceRoot !== null && isUnderAny(normalized, [scope.workspaceRoot])) return false;
  if (normalized === "/dev/null") return true;
  const scratchRoots = [os.tmpdir(), "/tmp", "/var/tmp"];
  return scratchRoots.some((root) => normalized === root || normalized.startsWith(root + path.sep));
}

/** True when the command is an interpreter whose writes cannot be located. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function isOpaqueCommand(command: string, scope: CommandScope): boolean {
  if (!OPAQUE_INTERPRETER.test(command)) return false;
  const script = command.match(/\b(?:python[0-9.]*|perl|ruby|php|node)\s+([^\s;&|]+)/)?.[1];
  if (script === undefined) return true;
  if (path.isAbsolute(script)) {
    return !script.startsWith(path.join(scope.workspaceRoot ?? scope.packageDirectory, ".claude", "scripts"));
  }
  return false;
}

/** Decide one tool call against the command scope and active grants. */
export function decideToolCall(
  scope: CommandScope,
  call: ToolCallView,
  grants: GrantRegistry,
): ScopeDecision {
  if (call.kind === "read" || (call.name !== null && READ_ONLY_TOOLS.has(call.name))) {
    return { verdict: "allow", reason: "read-only tool" };
  }
  const command = readCommandText(call.rawInput);
  const paths = extractPaths(call, scope);

  for (const target of paths) {
    if (!isProtectedPath(scope, target)) continue;
    if (isDocumentedWriter(command, target, scope)) continue;
    return { verdict: "reject", reason: "PROTECTED_STATE", path: target };
  }

  if (paths.length === 0) {
    if (command !== null && isReadOnlyCommand(command)) {
      return { verdict: "allow", reason: "read-only command" };
    }
    if (command !== null && (isOpaqueCommand(command, scope) || WRITE_SHAPED.test(command))) {
      return { verdict: "reject", reason: "OPAQUE_WRITE", path: command };
    }
    return { verdict: "allow", reason: "no project path detected" };
  }

  for (const target of paths) {
    if (isScratchPath(scope, target)) continue;
    if (isUnderAny(target, scope.writeRoots)) continue;
    const grant = grants.matchingGrant(target);
    if (grant !== undefined) {
      return { verdict: "allow", reason: `grant:${grant.kind}`, path: target, grantKind: grant.kind };
    }
    return { verdict: "reject", reason: "OUT_OF_SCOPE", path: target };
  }
  return { verdict: "allow", reason: "in scope" };
}

/** True when a path is the root itself or under it. */
// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
function isUnderAny(absolutePath: string, roots: readonly string[]): boolean {
  return roots.some((root) => absolutePath === root || absolutePath.startsWith(root + path.sep));
}

/** Re-export for callers that only have an error name. */
export { AdvisorError };
