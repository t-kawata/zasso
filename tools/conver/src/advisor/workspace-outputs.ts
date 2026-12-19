// workspace-outputs.ts — workspace-root artifacts documented package-scoped commands own.
//
// A package-scoped conver command may invoke a workspace script that writes a
// root-level sidecar required by later stages. The post-command guard accepts
// only these exact command/path pairs and only when the bytes match the
// artifact's structural contract; every other root write stays out of scope.
import { readFileSync } from "node:fs";
import path from "node:path";

/** The tree manifest that names every package id the order sidecar must cover. */
export const TREE_MANIFEST_FILE_NAME = "WORKSPACIFY-TREE-MANIFEST.json";

/** The workspace implementation-order sidecar written by the order writer. */
export const IMPLEMENTATION_ORDER_SIDECAR = "WORKSPACIFY-IMPLEMENTATION-ORDER.json";

/** The workspace smooth-verdict receipt written by graphify Step 0. */
export const SMOOTH_VERDICT_RECEIPT = "SMOOTH-VERDICT.json";

/** One root artifact that one package-scoped command may create or update. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
export interface WorkspaceOutputContract {
  readonly command: string;
  readonly relativePath: string;
  readonly validate: (workspaceRoot: string, content: string) => boolean;
}

/** The required digest fields on a smooth-verdict receipt. */
const SMOOTH_VERDICT_DIGEST_FIELDS = [
  "statusDigest",
  "inputDigest",
  "artifactDigest",
  "worklistDigest",
] as const;

/** Extract the command name from a command string with arguments or a prompt. */
export function commandNameOf(command: string): string {
  const [firstLine = ""] = command.split("\n");
  return firstLine.trim().split(/\s+/)[0] ?? "";
}

/** Parse a JSON object, or null when the content is malformed or not an object. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function parseJsonObject(content: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(content);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** True when a value is a non-null, non-array object. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Read the package ids declared by the workspace tree manifest, or null when unreadable. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function readTreePackageIds(workspaceRoot: string): ReadonlySet<string> | null {
  let content: string;
  try {
    content = readFileSync(path.join(workspaceRoot, TREE_MANIFEST_FILE_NAME), "utf8");
  } catch {
    return null;
  }
  const record = parseJsonObject(content);
  if (record === null || !isPlainRecord(record.workspace)) return null;
  const packages = record.workspace.packages;
  if (!Array.isArray(packages)) return null;
  const ids = new Set<string>();
  for (const entry of packages) {
    if (!isPlainRecord(entry)) return null;
    const id = entry.id;
    if (typeof id !== "string" || id.length === 0) return null;
    ids.add(id);
  }
  return ids;
}

/** Flatten a levels document into package ids, or null when its shape or uniqueness is invalid. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function flattenedLevelIds(origin: unknown): string[] | null {
  if (!isPlainRecord(origin)) return null;
  const levels = origin.levels;
  if (!Array.isArray(levels) || levels.length === 0) return null;
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const level of levels) {
    if (!Array.isArray(level) || level.length === 0) return null;
    for (const id of level) {
      if (typeof id !== "string" || id.length === 0 || seen.has(id)) return null;
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

/** True when the order ids cover each tree package id exactly once. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function idsMatchPackageSet(ids: readonly string[], packageIds: ReadonlySet<string>): boolean {
  return ids.length === packageIds.size && ids.every((id) => packageIds.has(id));
}

/** True when a digest map holds only non-empty strings or null provenance entries. */
// [::TICKET::] PX-530 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-530 --for-spec --no-implementation-order`.
function isDigestMap(value: unknown): boolean {
  if (!isPlainRecord(value)) return false;
  return Object.values(value).every(
    (entry) => entry === null || (typeof entry === "string" && entry.length > 0),
  );
}

/** Validate the implementation-order sidecar shape and its package coverage. */
export function validateImplementationOrderSidecar(workspaceRoot: string, content: string): boolean {
  const record = parseJsonObject(content);
  if (record === null) return false;
  const packageIds = readTreePackageIds(workspaceRoot);
  if (packageIds === null) return false;
  const implementationIds = flattenedLevelIds(record.implementationOrder);
  if (implementationIds === null || !idsMatchPackageSet(implementationIds, packageIds)) return false;
  if (record.buildOrder !== undefined) {
    const buildIds = flattenedLevelIds(record.buildOrder);
    if (buildIds === null || !idsMatchPackageSet(buildIds, packageIds)) return false;
  }
  if (record.schemaVersion !== undefined) {
    if (typeof record.schemaVersion !== "number" || !Number.isFinite(record.schemaVersion)) return false;
  }
  if (record.prerequisites !== undefined && !Array.isArray(record.prerequisites)) return false;
  return true;
}

/** Validate the smooth-verdict receipt's pass fields and digest-map shapes. */
export function validateSmoothVerdictReceipt(_workspaceRoot: string, content: string): boolean {
  const record = parseJsonObject(content);
  if (record === null) return false;
  if (typeof record.schemaVersion !== "number" || !Number.isFinite(record.schemaVersion)) return false;
  if (record.verdictPass !== true) return false;
  if (!isPlainRecord(record.formulaCompleteness) || record.formulaCompleteness.status !== "pass") {
    return false;
  }
  for (const field of SMOOTH_VERDICT_DIGEST_FIELDS) {
    const value = record[field];
    if (typeof value !== "string" || value.length === 0) return false;
  }
  if (!isDigestMap(record.viewDigests)) return false;
  if (!isDigestMap(record.mapDigests)) return false;
  if (!isDigestMap(record.formulaDigests)) return false;
  return true;
}

/** Declared workspace-root artifacts per owning package-scoped command. */
export const WORKSPACE_OUTPUT_CONTRACTS: readonly WorkspaceOutputContract[] = Object.freeze([
  Object.freeze({
    command: "/split-to-tickets",
    relativePath: IMPLEMENTATION_ORDER_SIDECAR,
    validate: validateImplementationOrderSidecar,
  }),
  Object.freeze({
    command: "/condense-tickets",
    relativePath: IMPLEMENTATION_ORDER_SIDECAR,
    validate: validateImplementationOrderSidecar,
  }),
  Object.freeze({
    command: "/graphify-rfc",
    relativePath: SMOOTH_VERDICT_RECEIPT,
    validate: validateSmoothVerdictReceipt,
  }),
]);

/** Contracts whose owner is the given command name. */
export function workspaceOutputContractsFor(command: string): readonly WorkspaceOutputContract[] {
  const commandName = commandNameOf(command);
  if (commandName === "") return [];
  return WORKSPACE_OUTPUT_CONTRACTS.filter((contract) => contract.command === commandName);
}

/** Unique root-relative paths whose ownership the given command declares. */
export function workspaceOutputPathsFor(command: string): readonly string[] {
  return [
    ...new Set(workspaceOutputContractsFor(command).map((contract) => contract.relativePath)),
  ];
}
