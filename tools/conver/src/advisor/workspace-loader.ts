// workspace-loader.ts — tolerant loading of complete, incomplete and legacy workspaces.
//
// An incomplete conver project is input, not a refusal condition. The loader
// returns whatever packages and evidence can be read, and records each absent
// or unreadable input together with what cannot be determined because of it.
import { readFileSync } from "node:fs";
import path from "node:path";

import { ALLOCATE_MANIFEST, ORDER_MANIFEST, TREE_MANIFEST, readWorkspace } from "../workspace.js";
import type { WorkspacePackage } from "../workspace.js";
import { AdvisorError } from "./types.js";
import type { IncompleteInput } from "./types.js";
import { detectWorkspaceTier } from "./workspace-detect.js";
import type { WorkspaceTier } from "./workspace-detect.js";

// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
export interface LoadedWorkspace {
  readonly root: string;
  readonly tier: WorkspaceTier;
  readonly packages: readonly WorkspacePackage[];
  readonly incomplete: readonly IncompleteInput[];
  readonly treeManifest?: Record<string, unknown>;
}

// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
interface PackageManifestEntry {
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly seedRequired: boolean;
}

/** Read JSON without throwing; a failure keeps its reason. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function readJsonResult(file: string): { ok: true; value: unknown } | { ok: false; reason: string } {
  try {
    return { ok: true, value: JSON.parse(readFileSync(file, "utf8")) as unknown };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return { ok: false, reason: "ENOENT: file is absent" };
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

/** Extract package entries from a tree manifest without requiring COMPLETE status. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function readTreePackages(
  tree: Record<string, unknown> | undefined,
): { entries: PackageManifestEntry[]; reason?: string } {
  if (tree === undefined) return { entries: [], reason: "workspace tree manifest is unreadable" };
  const workspace = tree.workspace;
  if (workspace === null || typeof workspace !== "object" || Array.isArray(workspace)) {
    return { entries: [], reason: "workspace.packages is not an array" };
  }
  const rawPackages = (workspace as Record<string, unknown>).packages;
  if (!Array.isArray(rawPackages)) return { entries: [], reason: "workspace.packages is not an array" };
  const entries: PackageManifestEntry[] = [];
  for (const raw of rawPackages) {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) continue;
    const record = raw as Record<string, unknown>;
    if (typeof record.id !== "string" || typeof record.name !== "string" || typeof record.path !== "string") {
      continue;
    }
    entries.push({
      id: record.id,
      name: record.name,
      path: record.path,
      seedRequired: record.seed_required !== false,
    });
  }
  return { entries };
}

/** Build WorkspacePackage values for a tree manifest even when COMPLETE is not proven. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function packagesFromEntries(
  root: string,
  entries: readonly PackageManifestEntry[],
): WorkspacePackage[] {
  return entries.map((entry) => {
    const directory = path.resolve(root, entry.path);
    return {
      id: entry.id,
      name: entry.name,
      path: entry.path,
      directory,
      ticketsPath: path.join(directory, "Tickets.json"),
      seedRequired: entry.seedRequired,
    };
  });
}

/** Order tolerant packages by a readable implementation order when possible. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function orderPackages(
  packages: WorkspacePackage[],
  order: Record<string, unknown> | undefined,
  incomplete: IncompleteInput[],
): WorkspacePackage[] {
  if (order === undefined) return packages;
  const implementationOrder = order.implementationOrder;
  if (implementationOrder === null || typeof implementationOrder !== "object" || Array.isArray(implementationOrder)) {
    incomplete.push({
      path: ORDER_MANIFEST,
      reason: "ORDER_MISMATCH: implementationOrder.levels is not an array of arrays",
      consequence: "implementation order is advisory; package listing still works",
    });
    return packages;
  }
  const levels = (implementationOrder as Record<string, unknown>).levels;
  if (!Array.isArray(levels) || levels.some((level) => !Array.isArray(level))) {
    incomplete.push({
      path: ORDER_MANIFEST,
      reason: "ORDER_MISMATCH: implementationOrder.levels is not an array of arrays",
      consequence: "implementation order is advisory; package listing still works",
    });
    return packages;
  }
  const orderedIds = levels.flat().filter((value): value is string => typeof value === "string");
  const byId = new Map(packages.map((pkg) => [pkg.id, pkg]));
  const known = new Set(byId.keys());
  const ordered: WorkspacePackage[] = [];
  const placed = new Set<string>();
  for (const id of orderedIds) {
    if (!known.has(id)) {
      incomplete.push({
        path: ORDER_MANIFEST,
        reason: `ORDER_MISMATCH: implementation order names unknown package ${id}`,
        consequence: "the unknown package is omitted from the ordered list",
      });
      continue;
    }
    if (placed.has(id)) continue;
    const pkg = byId.get(id);
    if (pkg !== undefined) ordered.push(pkg);
    placed.add(id);
  }
  for (const pkg of packages) {
    if (!placed.has(pkg.id)) {
      incomplete.push({
        path: ORDER_MANIFEST,
        reason: `ORDER_MISMATCH: package ${pkg.id} is not placed in the implementation order`,
        consequence: "package is appended after placed packages as advisory ordering",
      });
      ordered.push(pkg);
    }
  }
  return ordered;
}

/** Synthesize the single root package of a legacy conver workspace. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function legacyRootPackage(root: string): WorkspacePackage {
  return {
    id: "root",
    name: path.basename(root),
    path: ".",
    directory: root,
    ticketsPath: path.join(root, "Tickets.json"),
    seedRequired: true,
  };
}

/** Build the single-package pre-manifest workspace model. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function preManifestModel(root: string): LoadedWorkspace {
  const incomplete: IncompleteInput[] = [
    {
      path: TREE_MANIFEST,
      reason: "MISSING_MANIFEST: workspacify tree manifest is absent",
      consequence: "no authoritative package list or ownership can be determined yet",
    },
    {
      path: ALLOCATE_MANIFEST,
      reason: "MISSING_MANIFEST: workspacify allocate manifest is absent",
      consequence: "contract registry and allocation boundaries cannot be checked yet",
    },
    {
      path: ORDER_MANIFEST,
      reason: "MISSING_MANIFEST: implementation order is absent",
      consequence: "safe implementation order cannot be checked yet",
    },
  ];
  return { root, tier: "pre-manifest", packages: [], incomplete };
}

/** Load a workspace without refusing incomplete conver evidence. */
export function loadWorkspaceModel(root: string): LoadedWorkspace {
  const resolvedRoot = path.resolve(root);
  const tier = detectWorkspaceTier(resolvedRoot);
  if (tier === null) {
    throw new AdvisorError(
      "MISSING_MANIFEST",
      `cannot read workspace manifests: no conver workspace evidence at ${resolvedRoot}; expected ${TREE_MANIFEST} or conver markers`,
    );
  }

  if (tier === "legacy-single") {
    return {
      root: resolvedRoot,
      tier,
      packages: [legacyRootPackage(resolvedRoot)],
      incomplete: [],
    };
  }
  if (tier === "pre-manifest") {
    return preManifestModel(resolvedRoot);
  }

  if (tier === "complete-workspacify") {
    try {
      const model = readWorkspace(resolvedRoot);
      return {
        root: resolvedRoot,
        tier,
        packages: model.packages,
        incomplete: [],
        treeManifest: readTreeManifest(resolvedRoot),
      };
    } catch (error) {
      // A present-but-incomplete workspace is degraded, not refused.
      const reason =
        typeof (error as { code?: unknown }).code === "string"
          ? `${(error as { code: string }).code}: ${error instanceof Error ? error.message : String(error)}`
          : error instanceof Error
            ? error.message
            : String(error);
      const incomplete: IncompleteInput[] = [
        {
          path: "workspace manifests",
          reason,
          consequence: "manifest acceptance is not proven; package data shown below is advisory",
        },
      ];
      return degradedWorkspacify(resolvedRoot, incomplete);
    }
  }

  return degradedWorkspacify(resolvedRoot, []);
}

/** Read the tree manifest raw value for metadata when available. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function readTreeManifest(root: string): Record<string, unknown> | undefined {
  const parsed = readJsonResult(path.join(root, TREE_MANIFEST));
  if (!parsed.ok) return undefined;
  return parsed.value !== null && typeof parsed.value === "object" && !Array.isArray(parsed.value)
    ? (parsed.value as Record<string, unknown>)
    : undefined;
}

/** Build an incomplete workspacify model from whatever manifests are readable. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function degradedWorkspacify(root: string, seed: IncompleteInput[]): LoadedWorkspace {
  const incomplete: IncompleteInput[] = [...seed];
  const treeResult = readJsonResult(path.join(root, TREE_MANIFEST));
  let tree: Record<string, unknown> | undefined;
  let entries: PackageManifestEntry[] = [];
  if (treeResult.ok && treeResult.value !== null && typeof treeResult.value === "object" && !Array.isArray(treeResult.value)) {
    tree = treeResult.value as Record<string, unknown>;
    if (tree.status !== "COMPLETE") {
      incomplete.push({
        path: TREE_MANIFEST,
        reason: `INCOMPLETE_MANIFEST: status is ${String(tree.status)}, expected COMPLETE`,
        consequence: "package ownership and catalog acceptance are not proven",
      });
    }
    const parsed = readTreePackages(tree);
    entries = parsed.entries;
    if (parsed.reason !== undefined) {
      incomplete.push({
        path: TREE_MANIFEST,
        reason: `INCOMPLETE_MANIFEST: ${parsed.reason}`,
        consequence: "package list cannot be determined from the tree manifest",
      });
    }
  } else {
    incomplete.push({
      path: TREE_MANIFEST,
      reason: treeResult.ok ? `${TREE_MANIFEST} is not an object` : `${TREE_MANIFEST}: ${treeResult.reason}`,
      consequence: "package list and ownership cannot be determined from the tree manifest",
    });
  }

  const allocateResult = readJsonResult(path.join(root, ALLOCATE_MANIFEST));
  if (!allocateResult.ok) {
    incomplete.push({
      path: ALLOCATE_MANIFEST,
      reason: `${ALLOCATE_MANIFEST}: ${allocateResult.reason}`,
      consequence: "contract registry, allocation boundaries and implementation order cannot be validated",
    });
  } else if (
    allocateResult.value === null ||
    typeof allocateResult.value !== "object" ||
    Array.isArray(allocateResult.value) ||
    (allocateResult.value as Record<string, unknown>).status !== "COMPLETE"
  ) {
    incomplete.push({
      path: ALLOCATE_MANIFEST,
      reason: "INCOMPLETE_MANIFEST: allocate manifest status is not COMPLETE",
      consequence: "contract registry and allocation boundaries are advisory",
    });
  }

  const orderResult = readJsonResult(path.join(root, ORDER_MANIFEST));
  let order: Record<string, unknown> | undefined;
  if (!orderResult.ok) {
    incomplete.push({
      path: ORDER_MANIFEST,
      reason: `${ORDER_MANIFEST}: ${orderResult.reason}`,
      consequence: "safe implementation order cannot be checked",
    });
  } else if (orderResult.value !== null && typeof orderResult.value === "object" && !Array.isArray(orderResult.value)) {
    order = orderResult.value as Record<string, unknown>;
  } else {
    incomplete.push({
      path: ORDER_MANIFEST,
      reason: "ORDER_MISMATCH: implementation order is not an object",
      consequence: "safe implementation order cannot be checked",
    });
  }

  const packages = orderPackages(packagesFromEntries(root, entries), order, incomplete);
  return { root, tier: "incomplete-workspacify", packages, incomplete, ...(tree === undefined ? {} : { treeManifest: tree }) };
}

/** Re-export the manifest names so callers can cite them without another import. */
export { ALLOCATE_MANIFEST, ORDER_MANIFEST, TREE_MANIFEST };
