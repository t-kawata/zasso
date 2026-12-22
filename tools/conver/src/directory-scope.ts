// directory-scope.ts — inspect that a list entry cwd matches its command's directory contract.
//
// Workspace commands must run at the workspace root itself (no implicit ancestor
// promotion), package commands at a manifest-declared package directory, and any
// commands in an existing directory. Every failure is named and happens before an
// ACP child is spawned.
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { DirectoryScope } from "./command-registry.js";

const TREE_MANIFEST = "WORKSPACIFY-TREE-MANIFEST.json";
const SYSTEM_DESIGN = "SYSTEM-DESIGN.md";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export type DirectoryScopeErrorCode =
  | "DIRECTORY_NOT_FOUND"
  | "DIRECTORY_NOT_DIRECTORY"
  | "WORKSPACE_ROOT_REQUIRED"
  | "PACKAGE_DIRECTORY_REQUIRED"
  | "MANIFEST_INVALID"
  | "REQUIRED_FILE_MISSING"
  | "GIT_UPSTREAM_REQUIRED";

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export class DirectoryScopeError extends Error {
  constructor(
    readonly code: DirectoryScopeErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DirectoryScopeError";
  }
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface DirectoryScopeIo {
  exists(file: string): boolean;
  isDirectory(file: string): boolean;
  isFile(file: string): boolean;
  readFile(file: string): string;
  realpath(file: string): string;
  hasGitUpstream(directory: string): boolean;
}

const NODE_DIRECTORY_SCOPE_IO: DirectoryScopeIo = {
  exists: (file) => existsSync(file),
  isDirectory: (file) => {
    try {
      return statSync(file).isDirectory();
    } catch {
      return false;
    }
  },
  isFile: (file) => {
    try {
      return statSync(file).isFile();
    } catch {
      return false;
    }
  },
  readFile: (file) => readFileSync(file, "utf8"),
  realpath: (file) => {
    try {
      return realpathSync(file);
    } catch {
      return path.resolve(file);
    }
  },
  hasGitUpstream: (directory) => {
    const result = spawnSync(
      "git",
      ["-C", directory, "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    return result.status === 0 && (result.stdout ?? "").trim() !== "";
  },
};

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
export interface DirectoryInspection {
  readonly ok: true;
  readonly cwd: string;
  readonly workspaceRoot: string | null;
  readonly packageId: string | null;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
interface ManifestPackage {
  readonly id: string;
  readonly path: string;
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function mergeIo(io?: Partial<DirectoryScopeIo>): DirectoryScopeIo {
  return { ...NODE_DIRECTORY_SCOPE_IO, ...(io ?? {}) };
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function fileExists(io: DirectoryScopeIo, file: string): boolean {
  return io.isFile(file);
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function findAncestorWorkspaceRoot(cwd: string, io: DirectoryScopeIo): string | null {
  let current = path.resolve(cwd);
  for (;;) {
    if (fileExists(io, path.join(current, TREE_MANIFEST))) return current;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function readManifestPackages(root: string, io: DirectoryScopeIo): readonly ManifestPackage[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(io.readFile(path.join(root, TREE_MANIFEST)));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new DirectoryScopeError("MANIFEST_INVALID", `cannot read ${TREE_MANIFEST} under ${root}: ${message}`);
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new DirectoryScopeError("MANIFEST_INVALID", `${TREE_MANIFEST} is not an object`);
  }
  const workspace = (parsed as { workspace?: unknown }).workspace;
  const packages = workspace !== null && typeof workspace === "object"
    ? (workspace as { packages?: unknown }).packages
    : undefined;
  if (!Array.isArray(packages)) {
    throw new DirectoryScopeError("MANIFEST_INVALID", `${TREE_MANIFEST} has no workspace.packages array`);
  }
  const result: ManifestPackage[] = [];
  for (const entry of packages) {
    if (entry === null || typeof entry !== "object") continue;
    const record = entry as { id?: unknown; path?: unknown };
    if (typeof record.id === "string" && typeof record.path === "string") {
      result.push({ id: record.id, path: record.path });
    }
  }
  return result;
}

// [::TICKET::] PX-531, PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-531|PX-532)' --for-spec --no-implementation-order`.
function requireWorkspaceSentinel(
  commandName: string,
  cwd: string,
  io: DirectoryScopeIo,
): void {
  if (isDeclaredPackageDirectory(cwd, io)) {
    throw new DirectoryScopeError(
      "PACKAGE_DIRECTORY_REQUIRED",
      `${cwd} is a declared package directory; ${commandName} requires a workspace root`,
    );
  }
  if (fileExists(io, path.join(cwd, TREE_MANIFEST))) return;
  if (commandName === "/workspacify-tree") {
    if (fileExists(io, path.join(cwd, SYSTEM_DESIGN))) return;
    throw new DirectoryScopeError("WORKSPACE_ROOT_REQUIRED", `/workspacify-tree requires ${SYSTEM_DESIGN} in ${cwd}`);
  }
  if (commandName === "/build-law-skill") {
    if (fileExists(io, path.join(cwd, ".claude", "scripts", "amend-rfc-up", "verify-law-skill.mjs"))) return;
    throw new DirectoryScopeError("WORKSPACE_ROOT_REQUIRED", `/build-law-skill requires the canonical law verifier under ${cwd}`);
  }
  if (commandName === "/build-okf-skill") {
    if (fileExists(io, path.join(cwd, ".claude", "scripts", "amend-rfc-up", "verify-okf-skill.mjs"))) return;
    throw new DirectoryScopeError("WORKSPACE_ROOT_REQUIRED", `/build-okf-skill requires the canonical OKF verifier under ${cwd}`);
  }
  if (commandName === "/pickup-conver-update-candidates") {
    const commandFile = path.join(cwd, ".claude", "commands", "pickup-conver-update-candidates.md");
    if (!fileExists(io, commandFile)) {
      throw new DirectoryScopeError("REQUIRED_FILE_MISSING", `pickup command definition is absent: ${commandFile}`);
    }
    if (!io.hasGitUpstream(cwd)) {
      throw new DirectoryScopeError("GIT_UPSTREAM_REQUIRED", `pickup requires a configured git upstream in ${cwd}`);
    }
    return;
  }
  if (commandName === "/workspacify-reverse") {
    const script = path.join(cwd, ".claude", "scripts", "workspacify-reverse", "run.mjs");
    if (fileExists(io, script) || io.isDirectory(path.join(cwd, ".claude", "scripts", "workspacify-reverse"))) return;
    throw new DirectoryScopeError("WORKSPACE_ROOT_REQUIRED", `/workspacify-reverse requires the reverse scripts under ${cwd}`);
  }
  if (io.isDirectory(path.join(cwd, ".claude")) && fileExists(io, path.join(cwd, SYSTEM_DESIGN))) return;
  throw new DirectoryScopeError("WORKSPACE_ROOT_REQUIRED", `${commandName} must run at a workspace root: ${cwd}`);
}

// [::TICKET::] PX-531 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-531 --for-spec --no-implementation-order`.
function inspectPackageDirectory(
  commandName: string,
  cwd: string,
  io: DirectoryScopeIo,
): DirectoryInspection {
  const workspaceRoot = findAncestorWorkspaceRoot(cwd, io);
  if (workspaceRoot === null) {
    throw new DirectoryScopeError("PACKAGE_DIRECTORY_REQUIRED", `no workspace manifest above ${cwd}`);
  }
  const packages = readManifestPackages(workspaceRoot, io);
  const canonicalCwd = path.resolve(io.realpath(cwd));
  const matched = packages.find((entry) => {
    const candidate = path.resolve(workspaceRoot, entry.path);
    return path.resolve(io.realpath(candidate)) === canonicalCwd;
  });
  if (matched === undefined) {
    throw new DirectoryScopeError("PACKAGE_DIRECTORY_REQUIRED", `${cwd} is not a declared package directory in ${workspaceRoot}`);
  }
  if (commandName === "/condense-tickets") {
    const tickets = path.join(cwd, "Tickets.json");
    if (!fileExists(io, tickets)) {
      throw new DirectoryScopeError("REQUIRED_FILE_MISSING", `/condense-tickets requires ${tickets}`);
    }
  }
  return { ok: true, cwd: canonicalCwd, workspaceRoot, packageId: matched.id };
}

/** Expand a leading ~ against the supplied home directory and resolve the token. */
export function resolvePromptArguments(
  prompt: string,
  cwd: string,
  homeDir: string = os.homedir(),
): readonly string[] {
  const firstLine = prompt.split("\n", 1)[0] ?? "";
  return firstLine.trim().split(/\s+/).slice(1)
    .filter((token) => !token.includes("="))
    .map((token) => {
      const expanded = token === "~"
        ? homeDir
        : token.startsWith("~/")
          ? path.join(homeDir, token.slice(2))
          : token;
      return path.resolve(cwd, expanded);
    });
}

// [::TICKET::] PX-532 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-532 --for-spec --no-implementation-order`.
function isDeclaredPackageDirectory(cwd: string, io: DirectoryScopeIo): boolean {
  const canonicalCwd = path.resolve(io.realpath(cwd));
  let current = path.dirname(canonicalCwd);
  for (;;) {
    if (fileExists(io, path.join(current, TREE_MANIFEST))) {
      const packages = readManifestPackages(current, io);
      return packages.some((entry) => {
        const candidate = path.resolve(current, entry.path);
        return path.resolve(io.realpath(candidate)) === canonicalCwd;
      });
    }
    const parent = path.dirname(current);
    if (parent === current) return false;
    current = parent;
  }
}

/** Inspect one cwd against a command directory scope. */
export function inspectDirectoryScope(
  spec: { readonly name: string; readonly directoryScope: DirectoryScope },
  cwd: string,
  ioInput?: Partial<DirectoryScopeIo>,
): DirectoryInspection {
  const io = mergeIo(ioInput);
  const resolved = path.resolve(cwd);
  if (!io.isDirectory(resolved)) {
    if (!io.exists(resolved)) {
      throw new DirectoryScopeError("DIRECTORY_NOT_FOUND", `directory does not exist: ${resolved}`);
    }
    throw new DirectoryScopeError("DIRECTORY_NOT_DIRECTORY", `path is not a directory: ${resolved}`);
  }
  const canonical = path.resolve(io.realpath(resolved));
  if (spec.directoryScope === "any") {
    return { ok: true, cwd: canonical, workspaceRoot: findAncestorWorkspaceRoot(canonical, io), packageId: null };
  }
  if (spec.directoryScope === "workspace") {
    requireWorkspaceSentinel(spec.name, canonical, io);
    return { ok: true, cwd: canonical, workspaceRoot: canonical, packageId: null };
  }
  return inspectPackageDirectory(spec.name, canonical, io);
}
