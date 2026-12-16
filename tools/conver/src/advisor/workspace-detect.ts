// workspace-detect.ts — resolve any directory to its containing conver workspace.
//
// Detection is cache-first: a recorded workspace root answers every path under
// it with zero filesystem checks. Cache entries live under $HOME and are stored
// only in ~ form so committed and shared state never names a machine.
import { existsSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

import { writeFileAtomically } from "../atomic-write.js";
import { ALLOCATE_MANIFEST, ORDER_MANIFEST, TREE_MANIFEST } from "../workspace.js";
import { AdvisorError } from "./types.js";

export const WORKSPACE_CACHE_PATH = "~/.conver/workspaces.json";
export const WORKSPACE_CACHE_VERSION = 1;
export const WORKSPACE_MANIFESTS = [TREE_MANIFEST, ALLOCATE_MANIFEST, ORDER_MANIFEST] as const;
export const LEGACY_WORKSPACE_MARKERS = [
  "RFC.md",
  "RFC-ROOT.md",
  ".claude/commands/make-ticket.md",
  ".claude/scripts/tickets/show-ticket-context.js",
  ".claude/scripts/conver/advisor.js",
] as const;
export const PRE_MANIFEST_MARKERS = [
  "SYSTEM-DESIGN.md",
  "RFC-SEED.md",
] as const;
export const CONVER_HARNESS_MARKERS = [
  ".claude/commands/make-ticket.md",
  ".claude/scripts/tickets/show-ticket-context.js",
  ".claude/scripts/conver/advisor.js",
] as const;

// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
export type WorkspaceTier =
  | "complete-workspacify"
  | "incomplete-workspacify"
  | "legacy-single"
  | "pre-manifest";

const CACHE_DIRECTORY = ".conver";
const CACHE_FILE_NAME = "workspaces.json";
const HOME_PREFIX = "~/";
const OBVIOUS_SYSTEM_PREFIXES = [
  "/usr",
  "/etc",
  "/bin",
  "/sbin",
  "/opt",
  "/proc",
  "/sys",
  "/dev",
  "/System",
  "/Library",
  "/Applications",
] as const;
const OBVIOUS_HOME_TOP_LEVEL = new Set([
  ".cache",
  ".local",
  ".npm",
  ".rustup",
  ".cargo",
  ".config",
  ".Trash",
  "Library",
]);

// [::TICKET::] PX-520 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-520 --for-spec --no-implementation-order`.
export interface WorkspaceDetectIo {
  readonly home?: string;
  readonly exists?: (target: string) => boolean;
  readonly warn?: (message: string) => void;
}

/** Resolve a user-supplied path, expanding a leading ~ against the given home. */
// [::TICKET::] PX-520 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-520 --for-spec --no-implementation-order`.
function resolveTargetPath(target: string, home: string): string {
  if (target === "~") return home;
  if (target.startsWith(HOME_PREFIX)) return path.resolve(home, target.slice(HOME_PREFIX.length));
  return path.resolve(target);
}

/** The cache file path under one home directory. */
// [::TICKET::] PX-520 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-520 --for-spec --no-implementation-order`.
function cacheFilePath(home: string): string {
  return path.join(home, CACHE_DIRECTORY, CACHE_FILE_NAME);
}

/** Convert a path under $HOME to ~/ form; leave paths outside $HOME absolute. */
export function normalizeHomePath(target: string, home: string = homedir()): string {
  const resolvedHome = path.resolve(home);
  const resolvedTarget = resolveTargetPath(target, resolvedHome);
  if (resolvedTarget === resolvedHome) return "~";
  if (resolvedTarget.startsWith(resolvedHome + path.sep)) {
    return HOME_PREFIX + resolvedTarget.slice(resolvedHome.length + 1).split(path.sep).join("/");
  }
  return resolvedTarget;
}

/** True when one cache entry is a safe ~/-relative path under this home. */
// [::TICKET::] PX-520 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-520 --for-spec --no-implementation-order`.
function isValidCacheEntry(entry: unknown, home: string): entry is string {
  if (typeof entry !== "string" || !entry.startsWith(HOME_PREFIX) || entry.length <= HOME_PREFIX.length) {
    return false;
  }
  const expanded = path.resolve(home, entry.slice(HOME_PREFIX.length));
  return expanded === home || expanded.startsWith(home + path.sep);
}

/** Read the ~-relative workspace cache; malformed data is ignored with a warning. */
export function readWorkspaceCache(
  home: string = homedir(),
  warn?: (message: string) => void,
): string[] {
  const resolvedHome = path.resolve(home);
  const file = cacheFilePath(resolvedHome);
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8")) as unknown;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      warn?.(`CACHE_WARNING: cannot read ${WORKSPACE_CACHE_PATH}: ${error instanceof Error ? error.message : String(error)}`);
    }
    return [];
  }
  const workspaces = (parsed as { workspaces?: unknown } | null)?.workspaces;
  if (!Array.isArray(workspaces)) {
    warn?.(`CACHE_WARNING: ignored malformed ${WORKSPACE_CACHE_PATH}`);
    return [];
  }
  const validEntries: string[] = [];
  let invalidCount = 0;
  for (const entry of workspaces) {
    if (isValidCacheEntry(entry, resolvedHome)) {
      validEntries.push(entry);
    } else {
      invalidCount += 1;
    }
  }
  if (invalidCount > 0) {
    warn?.(`CACHE_WARNING: ignored ${invalidCount} invalid workspace cache entr${invalidCount === 1 ? "y" : "ies"}`);
  }
  return [...new Set(validEntries)].sort();
}

/** Store workspace roots atomically in ~ form; paths outside $HOME are dropped. */
export function writeWorkspaceCache(home: string, roots: readonly string[]): void {
  const resolvedHome = path.resolve(home);
  const normalizedRoots = [
    ...new Set(
      roots
        .map((root) => normalizeHomePath(root, resolvedHome))
        .filter((entry) => isValidCacheEntry(entry, resolvedHome)),
    ),
  ].sort();
  mkdirSync(path.join(resolvedHome, CACHE_DIRECTORY), { recursive: true });
  writeFileAtomically(
    cacheFilePath(resolvedHome),
    JSON.stringify({ version: WORKSPACE_CACHE_VERSION, workspaces: normalizedRoots }, null, 2) + "\n",
  );
}

/** True when every workspacify manifest exists directly under the directory. */
export function isCompleteWorkspacifyRoot(
  directory: string,
  exists: (target: string) => boolean = existsSync,
): boolean {
  return WORKSPACE_MANIFESTS.every((manifest) => exists(path.join(directory, manifest)));
}

/** True when at least one workspacify manifest exists (possibly incomplete). */
export function isWorkspacifyWorkspaceRoot(
  directory: string,
  exists: (target: string) => boolean = existsSync,
): boolean {
  return WORKSPACE_MANIFESTS.some((manifest) => exists(path.join(directory, manifest)));
}

/** True when a single-package conver project keeps Tickets.json and a conver marker. */
export function isLegacyWorkspaceRoot(
  directory: string,
  exists: (target: string) => boolean = existsSync,
): boolean {
  if (!exists(path.join(directory, "Tickets.json"))) return false;
  return LEGACY_WORKSPACE_MARKERS.some((marker) => exists(path.join(directory, marker)));
}

/** True when a pre-manifest conver project has a design source and harness marker. */
export function isPreManifestWorkspaceRoot(
  directory: string,
  exists: (target: string) => boolean = existsSync,
): boolean {
  const hasDesign = PRE_MANIFEST_MARKERS.some((marker) => exists(path.join(directory, marker)));
  if (!hasDesign) return false;
  return CONVER_HARNESS_MARKERS.some((marker) => exists(path.join(directory, marker)));
}

/** Classify the conver workspace tier of a directory, or null when it has no evidence. */
export function detectWorkspaceTier(
  directory: string,
  exists: (target: string) => boolean = existsSync,
): WorkspaceTier | null {
  if (isCompleteWorkspacifyRoot(directory, exists)) return "complete-workspacify";
  if (isWorkspacifyWorkspaceRoot(directory, exists)) return "incomplete-workspacify";
  if (isLegacyWorkspaceRoot(directory, exists)) return "legacy-single";
  if (isPreManifestWorkspaceRoot(directory, exists)) return "pre-manifest";
  return null;
}

/** True when a directory is a conver workspace root of any supported shape. */
export function isWorkspaceRoot(
  directory: string,
  exists: (target: string) => boolean = existsSync,
): boolean {
  return detectWorkspaceTier(directory, exists) !== null;
}

/** Resolve symlinks when the path exists; nonexistent paths keep their lexical form. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function safeRealpath(target: string): string {
  try {
    return realpathSync(target);
  } catch {
    return target;
  }
}

/**
 * Map a real path under the real home back to the logical home path.
 *
 * macOS maps /var to /private/var, while callers and the cache use the logical
 * home. Keeping the logical form preserves cache matching and ~ display.
 */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function logicalPathForHome(target: string, home: string): string {
  const canonicalHome = safeRealpath(home);
  const canonicalTarget = safeRealpath(target);
  if (canonicalTarget === canonicalHome) return home;
  if (canonicalTarget.startsWith(canonicalHome + path.sep)) {
    return path.join(home, canonicalTarget.slice(canonicalHome.length + 1));
  }
  return target;
}

/** True for clearly non-workspace prefixes that need no upward walk. */
export function isObviousNonWorkspacePrefix(target: string, home: string = homedir()): boolean {
  const resolvedHome = path.resolve(home);
  const resolvedTarget = resolveTargetPath(target, resolvedHome);
  if (resolvedTarget === resolvedHome) return false;
  if (resolvedTarget.startsWith(resolvedHome + path.sep)) {
    const relative = resolvedTarget.slice(resolvedHome.length + 1);
    const firstSegment = relative.split(path.sep)[0] ?? "";
    return OBVIOUS_HOME_TOP_LEVEL.has(firstSegment);
  }
  return OBVIOUS_SYSTEM_PREFIXES.some(
    (prefix) => resolvedTarget === prefix || resolvedTarget.startsWith(prefix + path.sep),
  );
}

/** Return the deepest cached root containing the resolved target, or null. */
// [::TICKET::] PX-520 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-520 --for-spec --no-implementation-order`.
function matchCachedRoot(
  resolvedTarget: string,
  cachedRoots: readonly string[],
  home: string,
): string | null {
  let deepest: string | null = null;
  for (const entry of cachedRoots) {
    const expandedRoot = resolveTargetPath(entry, home);
    const containsTarget = resolvedTarget === expandedRoot || resolvedTarget.startsWith(expandedRoot + path.sep);
    if (containsTarget && (deepest === null || expandedRoot.length > deepest.length)) {
      deepest = expandedRoot;
    }
  }
  return deepest;
}

/** Resolve a directory upward to its containing conver workspace root, or null. */
export function findContainingWorkspace(
  start: string,
  io: WorkspaceDetectIo = {},
): string | null {
  const home = path.resolve(io.home ?? homedir());
  const exists = io.exists ?? existsSync;
  const resolvedStart = resolveTargetPath(start, home);

  const cachedRoots = readWorkspaceCache(home, io.warn);
  const cachedMatch = matchCachedRoot(resolvedStart, cachedRoots, home);
  if (cachedMatch !== null) return cachedMatch;

  if (isObviousNonWorkspacePrefix(resolvedStart, home)) return null;

  // Canonicalize only after the raw cache fast path so cached descendants do
  // zero filesystem checks. A symlink may name the same workspace differently.
  const logicalStart = logicalPathForHome(resolvedStart, home);
  if (logicalStart !== resolvedStart) {
    const canonicalMatch = matchCachedRoot(logicalStart, cachedRoots, home);
    if (canonicalMatch !== null) return canonicalMatch;
    if (isObviousNonWorkspacePrefix(logicalStart, home)) return null;
  }

  let current = logicalStart;
  for (;;) {
    if (isWorkspaceRoot(current, exists)) {
      if (current.startsWith(home + path.sep)) {
        try {
          const latest = readWorkspaceCache(home);
          writeWorkspaceCache(home, [...latest, ...cachedRoots, current]);
        } catch (error) {
          io.warn?.(`CACHE_WARNING: cannot write ${WORKSPACE_CACHE_PATH}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

/** Resolve --root input and fail closed when it is not a conver workspace root. */
export function resolveWorkspaceRootTarget(
  input: string,
  io: WorkspaceDetectIo = {},
): string {
  if (input.trim() === "") {
    throw new AdvisorError("INVALID_ARGUMENT", "--root needs a directory");
  }
  const home = path.resolve(io.home ?? homedir());
  const exists = io.exists ?? existsSync;
  const resolvedTarget = resolveTargetPath(input, home);
  const logicalTarget = logicalPathForHome(resolvedTarget, home);
  if (exists(logicalTarget) && isWorkspaceRoot(logicalTarget, exists)) {
    return logicalTarget;
  }
  if (exists(logicalTarget)) {
    const containing = findContainingWorkspace(logicalTarget, io);
    if (containing !== null) return containing;
  }
  throw new AdvisorError(
    "MISSING_MANIFEST",
    `target is not a conver workspace root: ${normalizeHomePath(logicalTarget, home)}`,
  );
}
