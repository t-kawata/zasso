// adviser.ts — the generic entry point that plans, analyzes and reports.
import { createAnalyzerRegistry, runAnalyzers } from "./analyzers/index.js";
import { buildAssetIndex } from "./asset-index.js";
import { planQuery } from "./planner.js";
import type { AdvisorRequest, AdvisoryReport, AssetIndex, Scope } from "./types.js";

// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
export interface RunAdvisorOptions {
  readonly root?: string;
  readonly index?: AssetIndex;
}

/** Render a scope selector in the CLI grammar. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function formatScopeArgument(scope: Scope): string {
  if (scope.kind === "workspace") return "workspace";
  if (scope.kind === "package") return `package:${scope.packageId}`;
  if (scope.kind === "file") return `file:${scope.path}`;
  return `glob:${scope.pattern}`;
}

/** Run one advice request against a fresh or supplied index. */
export function runAdvisor(request: AdvisorRequest, options: RunAdvisorOptions = {}): AdvisoryReport {
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
  const index = options.index ?? buildAssetIndex(options.root ?? process.cwd());
  const plan = planQuery(request, index);
  const registry = createAnalyzerRegistry();
  const selected = registry.filter((analyzer) => plan.analyzers.includes(analyzer.angle));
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
      `node dist/advisor.js --angle=${angleArgument} --purpose=${request.purpose} --scope=${formatScopeArgument(request.scope)}`,
    ],
    confidence: index.notAnalyzed.length === 0 && index.truncations.length === 0 ? "deterministic" : "high",
  };
}
