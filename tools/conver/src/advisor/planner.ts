// planner.ts — resolve a request to the smallest analyzer set and scope closure.
//
// "Necessary angle" is not inferred by an LLM. The purpose names a fixed set of
// grains, each grain names the grains it depends on, and an unknown name fails
// closed with the supported list.
import { relativePackagePath, selectPackages } from "./scope-closure.js";
import type { AssetIndex, AdvisorRequest, AnalyzerPlan, Angle, Purpose } from "./types.js";
import { AdvisorError } from "./types.js";

// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
export const SUPPORTED_ANGLES: readonly Angle[] = Object.freeze([
  "next-action",
  "order",
  "ticket",
  "contract",
  "omission",
  "review",
  "diagnosis",
  "status",
  "explain",
  "planning",
  "audit",
  "asset-query",
  "brief",
  "preflight",
  "outline",
  "references",
  "impact",
  "build-test",
  "crossing",
]);

export const SUPPORTED_PURPOSES: readonly Purpose[] = Object.freeze([
  "understand",
  "implement",
  "plan",
  "review",
  "diagnose",
  "decide",
  "justify-crossing",
  "split",
  "resume",
  "audit",
  "report",
]);

/** The grains that satisfy each purpose. */
const GRAINS_FOR_PURPOSE: Readonly<Record<Purpose, readonly Angle[]>> = Object.freeze({
  understand: ["explain", "contract", "status"],
  implement: ["next-action", "ticket", "contract", "planning"],
  plan: ["order", "ticket", "planning"],
  review: ["review", "omission", "contract"],
  diagnose: ["diagnosis", "status", "next-action"],
  decide: ["order", "contract", "planning"],
  "justify-crossing": ["crossing", "order", "contract", "ticket", "omission", "diagnosis"],
  split: ["order", "contract", "omission"],
  resume: ["diagnosis", "next-action", "status"],
  audit: ["audit", "omission", "status"],
  report: ["status", "planning"],
});

/** The grains a grain needs to be meaningful. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
const GRAIN_DEPENDENCIES: Readonly<Partial<Record<Angle, readonly Angle[]>>> = Object.freeze({
  ticket: ["order"],
  contract: ["ticket"],
  planning: ["order", "ticket"],
  review: ["omission"],
  audit: ["omission", "status"],
  brief: ["ticket", "contract"],
  preflight: ["ticket", "contract", "omission", "status"],
  impact: ["outline"],
  crossing: ["order", "contract", "ticket", "omission", "diagnosis"],
});

/** A stable de-duplication that preserves the first occurrence. */
function deduplicate<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

/** Expand the scope using the index when it is available. */
// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
function expandScope(request: AdvisorRequest, index?: AssetIndex): string[] {
  const scope = request.scope;
  if (scope.kind === "workspace") return ["workspace"];
  if (scope.kind === "file") return [scope.path];
  if (index === undefined) {
    return scope.kind === "glob" ? [scope.pattern] : [scope.packageId];
  }
  const selected = selectPackages(index, scope);
  if (scope.kind === "glob") {
    return selected.length > 0
      ? selected.map((pkg) => relativePackagePath(index, pkg))
      : [scope.pattern];
  }
  return selected.length > 0
    ? selected.map((pkg) => relativePackagePath(index, pkg))
    : [scope.packageId];
}

/** Resolve the request to analyzers and an expanded scope. */
export function planQuery(request: AdvisorRequest, index?: AssetIndex): AnalyzerPlan {
  const purpose = request.purpose;
  if (!SUPPORTED_PURPOSES.includes(purpose)) {
    throw new AdvisorError(
      "UNSUPPORTED_PURPOSE",
      `unsupported purpose "${String(purpose)}"; supported: ${SUPPORTED_PURPOSES.join(", ")}`,
    );
  }
  const requested = request.angles.length > 0 ? request.angles : GRAINS_FOR_PURPOSE[purpose];
  for (const angle of requested) {
    if (!SUPPORTED_ANGLES.includes(angle)) {
      throw new AdvisorError(
        "UNSUPPORTED_ANGLE",
        `unsupported angle "${String(angle)}"; supported: ${SUPPORTED_ANGLES.join(", ")}`,
      );
    }
  }
  const withDependencies = requested.flatMap((angle) => [angle, ...(GRAIN_DEPENDENCIES[angle] ?? [])]);
  return {
    request,
    analyzers: deduplicate(withDependencies),
    expandedScope: expandScope(request, index),
  };
}
