// package-scope.ts — the single authority for which packages a run may touch.
//
// -P selects a set of package names, but every package-scoped stage, the
// implementation loop, shipping and evolution must agree on that set. This
// module parses the operator request once, rejects requests that would silently
// widen or do nothing, resolves names against the workspace manifest, and
// filters the pipeline snapshot without changing the reducer's pure interface.
import type { PipelineSnapshot } from "./pipeline-snapshot.js";
import { PackageSelectionError, resolveRequestedPackages } from "./package-selection.js";
import { stageDefinition } from "./stage-plan.js";
import type { StagePlan } from "./stage-plan.js";
import type { WorkspacePackage } from "./workspace.js";

/** The packages a run may execute package-scoped stages for. */
export type PackageScope =
  | { readonly kind: "all" }
  | {
      readonly kind: "selected";
      readonly ids: ReadonlySet<string>;
      readonly names: readonly string[];
      readonly namesById: ReadonlyMap<string, string>;
    };

/** The -P/config.packages request, kept raw so empty tokens cannot disappear. */
export interface PackageScopeRequest {
  readonly given: boolean;
  readonly raw: readonly string[];
  readonly names: readonly string[];
}

export type PackageScopeErrorCode = "EMPTY" | "UNUSED" | "WORKSPACE_STAGE" | "STALE";

export class PackageScopeError extends Error {
  constructor(
    readonly code: PackageScopeErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PackageScopeError";
  }
}

/**
 * Split and validate the operator's package selection.
 *
 * An empty token is a typo, not "every package": only an absent -P widens the
 * run. Rejecting here is what keeps a trailing comma from silently selecting
 * the whole workspace.
 */
export function parsePackageScopeRequest(
  rawValues: readonly string[],
  given: boolean,
): PackageScopeRequest {
  if (!given) {
    return { given: false, raw: [], names: [] };
  }
  if (rawValues.length === 0) {
    throw new PackageScopeError(
      "EMPTY",
      "-P/--package was given but names no package; omit -P to run all packages",
    );
  }
  const raw = [...rawValues];
  const tokens = raw
    .flatMap((value) => value.split(","))
    .map((value) => value.trim());
  if (tokens.some((token) => token.length === 0)) {
    throw new PackageScopeError(
      "EMPTY",
      `-P/--package contains an empty name: ${JSON.stringify(raw)}`,
    );
  }
  const names = [...new Set(tokens)];
  if (names.length === 0) {
    throw new PackageScopeError(
      "EMPTY",
      "-P/--package was given but names no package; omit -P to run all packages",
    );
  }
  return { given: true, raw, names };
}

/** The selected stages that run once for the whole workspace. */
export function workspaceScopedStageNames(plan: StagePlan): string[] {
  return plan.selections
    .filter((selection) => stageDefinition(selection.name).scope === "workspace")
    .map((selection) => selection.name);
}

/**
 * Reject a selection that the plan cannot honor.
 *
 * A plan with no package-scoped stage would ignore -P entirely; a plan with
 * workspace-scoped stages would execute them for the whole workspace. Both are
 * refused by default so -P cannot silently mean less than the operator expects.
 */
export function validatePackageScopeRequest(input: {
  plan: StagePlan;
  request: PackageScopeRequest;
  allowWorkspaceScope: boolean;
}): void {
  if (!input.request.given) return;
  if (input.request.names.length === 0) {
    throw new PackageScopeError(
      "EMPTY",
      "-P/--package was given but names no package; omit -P to run all packages",
    );
  }
  const stages = input.plan.selections.map((selection) => ({
    name: selection.name,
    scope: stageDefinition(selection.name).scope,
  }));
  if (!stages.some((stage) => stage.scope === "package")) {
    throw new PackageScopeError(
      "UNUSED",
      `-P/--package is set, but -T ${stages.map((stage) => stage.name).join(",")} has no package-scoped stage`,
    );
  }
  const workspaceStages = workspaceScopedStageNames(input.plan);
  if (workspaceStages.length > 0 && !input.allowWorkspaceScope) {
    throw new PackageScopeError(
      "WORKSPACE_STAGE",
      `-P cannot be combined with workspace-scoped stages (${workspaceStages.join(", ")}); ` +
        "add --allow-workspace-scope to run them once for the whole workspace",
    );
  }
}

/** Resolve the request to full package identities in workspace order. */
export function resolvePackageScope(
  packages: readonly WorkspacePackage[],
  request: PackageScopeRequest,
): PackageScope {
  if (!request.given) return { kind: "all" };
  if (request.names.length === 0) {
    throw new PackageScopeError(
      "EMPTY",
      "-P/--package was given but names no package; omit -P to run all packages",
    );
  }
  const selected = resolveRequestedPackages(packages, request.names);
  const namesById = new Map(selected.map((pkg) => [pkg.id, pkg.name]));
  return {
    kind: "selected",
    ids: new Set(selected.map((pkg) => pkg.id)),
    names: selected.map((pkg) => pkg.name),
    namesById,
  };
}

/**
 * Keep only the selected packages in a pipeline snapshot.
 *
 * Every reducer decision derives package targets from snapshot.packages, so one
 * filter here makes upstream, shipping and evolution selection-aware without
 * teaching each function about -P. An all scope returns the same snapshot.
 */
export function filterSnapshotToScope(
  snapshot: PipelineSnapshot,
  scope: PackageScope,
): PipelineSnapshot {
  if (scope.kind === "all") return snapshot;
  return {
    ...snapshot,
    packages: snapshot.packages.filter((pkg) => scope.ids.has(pkg.id)),
  };
}

/**
 * Fail closed when a selected package disappears after a structural stage.
 *
 * The scope is frozen at resolution, so a re-read that drops one of its packages
 * cannot be repaired by re-resolving: the run stops instead of silently
 * executing a narrower set than the operator asked for.
 */
export function assertScopeStillPresent(
  packages: readonly WorkspacePackage[],
  scope: PackageScope,
): void {
  if (scope.kind === "all") return;
  const present = new Set(packages.map((pkg) => pkg.id));
  for (const id of scope.ids) {
    if (present.has(id)) continue;
    const name = scope.namesById.get(id) ?? id;
    throw new PackageScopeError(
      "STALE",
      `selected package ${name} (${id}) disappeared from the workspace; refusing to continue`,
    );
  }
}

/** The full names a selected scope may execute, or an empty list for all. */
export function selectedPackageNames(scope: PackageScope): readonly string[] {
  return scope.kind === "selected" ? scope.names : [];
}

/** The selection error a deferred resolution throws, for callers that relay it. */
export function unresolvedSelectionError(stage: string): PackageSelectionError {
  return new PackageSelectionError(
    "UNKNOWN",
    `cannot resolve -P: the workspace has no packages (${stage})`,
  );
}
