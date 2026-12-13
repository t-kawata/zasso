// analyzers/index.ts — the registry and the failure-isolating runner.
//
// Every initial grain is registered exactly once. An analyzer that throws is
// reported as ANALYZER_FAILED and does not suppress the remaining analyzers.
import { analyzeAssetQuery, analyzeDiagnosis, analyzeExplain, analyzePlanning } from "./insight.js";
import { analyzeAudit, analyzeContract, analyzeOmission, analyzeReview } from "./quality.js";
import { analyzeNextAction, analyzeOrder, analyzeStatus, analyzeTicket } from "./work.js";
import type { Analyzer, AnalyzerContext, Finding } from "../types.js";

/** The crossing grain is exercised through the preset; this analyzer explains it. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function analyzeCrossing(): Finding[] {
  return [
    {
      id: "crossing-preset",
      angle: "crossing",
      severity: "info",
      statement:
        "crossing advice is requested with --preset=crossing --from <package> --to <package> --reason <text> --evidence <fact>",
      evidence: [{ source: "advisor", pointer: "--preset=crossing" }],
      obligations: [],
    },
  ];
}

/** Every analyzer, one per angle. */
export function createAnalyzerRegistry(): Analyzer[] {
  return [
    { angle: "next-action", analyze: analyzeNextAction },
    { angle: "order", analyze: analyzeOrder },
    { angle: "ticket", analyze: analyzeTicket },
    { angle: "contract", analyze: analyzeContract },
    { angle: "omission", analyze: analyzeOmission },
    { angle: "review", analyze: analyzeReview },
    { angle: "diagnosis", analyze: analyzeDiagnosis },
    { angle: "status", analyze: analyzeStatus },
    { angle: "explain", analyze: analyzeExplain },
    { angle: "planning", analyze: analyzePlanning },
    { angle: "audit", analyze: analyzeAudit },
    { angle: "asset-query", analyze: analyzeAssetQuery },
    { angle: "crossing", analyze: analyzeCrossing },
  ];
}

/** Run the selected analyzers and isolate a failure to its own finding. */
export function runAnalyzers(analyzers: readonly Analyzer[], context: AnalyzerContext): Finding[] {
  const findings: Finding[] = [];
  for (const analyzer of analyzers) {
    try {
      findings.push(...analyzer.analyze(context));
    } catch (error) {
      findings.push({
        id: `ANALYZER_FAILED-${analyzer.angle}`,
        angle: analyzer.angle,
        severity: "violation",
        statement: `${analyzer.angle} analyzer failed: ${error instanceof Error ? error.message : String(error)}`,
        evidence: [{ source: "advisor", pointer: `analyzer:${analyzer.angle}` }],
        obligations: [],
      });
    }
  }
  return findings;
}
