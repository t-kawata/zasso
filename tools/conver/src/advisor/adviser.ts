// adviser.ts — the generic entry point that plans, analyzes and reports.
import { createAnalyzerRegistry, runAnalyzers } from "./analyzers/index.js";
import { buildAssetIndex } from "./asset-index.js";
import { DEFAULT_ADVISOR_COMMAND } from "./invocation.js";
import { planQuery } from "./planner.js";
import { validateScope } from "./scope-closure.js";
import type { AdvisorRequest, AdvisoryReport, AssetIndex, DiffRequest, Scope } from "./types.js";

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface RunAdvisorOptions {
  readonly root?: string;
  readonly index?: AssetIndex;
  readonly invocation?: string;
}

/** Render a scope selector in the CLI grammar. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function formatScopeArgument(scope: Scope): string {
  if (scope.kind === "workspace") return "workspace";
  if (scope.kind === "package") return `package:${scope.packageId}`;
  if (scope.kind === "file") return `file:${scope.path}`;
  return `glob:${scope.pattern}`;
}

/** Render diff options in the CLI grammar for reproduction. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
function formatDiffArgument(diff: DiffRequest | undefined): string {
  if (diff === undefined) return "";
  if (diff.base !== undefined) return ` --diff=${diff.base}`;
  if (diff.staged === true) return " --staged";
  if (diff.unstaged === true) return " --unstaged";
  return "";
}

/** Run one advice request against a fresh or supplied index. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
export function runAdvisor(request: AdvisorRequest, options: RunAdvisorOptions = {}): AdvisoryReport {
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
  const index = options.index ?? buildAssetIndex(options.root ?? process.cwd());
  validateScope(index, request.scope);
  const plan = planQuery(request, index);
  const registry = createAnalyzerRegistry();
  const selected = plan.analyzers.flatMap((angle) => {
    const analyzer = registry.find((candidate) => candidate.angle === angle);
    return analyzer === undefined ? [] : [analyzer];
  });
  const findings = runAnalyzers(selected, {
    index,
    request,
    question: request.question ?? "",
  });
  const obligations = [...new Set(findings.flatMap((finding) => finding.obligations))];
  const unknowns = [
    ...index.notAnalyzed.map((asset) => `${asset.path}: ${asset.reason}`),
    ...index.truncations,
  ];
  const angleArgument = request.angles.length > 0 ? request.angles.join(",") : "purpose-default";
  return {
    request,
    analyzed: index.analyzed,
    notAnalyzed: index.notAnalyzed,
    findings,
    obligations,
    minimalScope: plan.expandedScope,
    unknowns,
    reproductions: [
      `${options.invocation ?? DEFAULT_ADVISOR_COMMAND} --angle=${angleArgument} --purpose=${request.purpose} --scope=${formatScopeArgument(request.scope)}${formatDiffArgument(request.diff)}`,
    ],
    confidence: index.notAnalyzed.length === 0 && index.truncations.length === 0 ? "deterministic" : "high",
    qualification: index.qualification,
  };
}
