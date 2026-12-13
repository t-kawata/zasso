// render.ts — Markdown primary, JSON sidecar, and secret redaction.
//
// The rendered report is the adviser's product. It always carries analyzed,
// not_analyzed, unknowns, reproduction and confidence so a reader can tell what
// was proven from what was not read.
import type { AdvisoryReport } from "./types.js";

const SECRET_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = Object.freeze([
  [/\bsk-[A-Za-z0-9_-]{8,}\b/g, "[REDACTED]"],
  [/\bxox[baprs]-[A-Za-z0-9-]{8,}\b/g, "[REDACTED]"],
  [/\bBearer\s+[A-Za-z0-9._-]{8,}\b/gi, "Bearer [REDACTED]"],
  [/\b(api[_-]?key|token|secret)\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]"],
]);

/** Replace secret-shaped values before they reach stdout or a JSON sidecar. */
export function redactSecrets(text: string): string {
  return SECRET_PATTERNS.reduce((current, [pattern, replacement]) => current.replace(pattern, replacement), text);
}

/** Recursively redact every string in the report. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function redactValue(value: unknown): unknown {
  if (typeof value === "string") return redactSecrets(value);
  if (Array.isArray(value)) return value.map(redactValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, redactValue(entry)]),
    );
  }
  return value;
}

/** Describe the request in one line. */
// [::TICKET::] PX-508, PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509)' --for-spec --no-implementation-order`.
function describeRequest(report: AdvisoryReport): string {
  const request = report.request;
  if ("reason" in request) {
    return `crossing ${request.from} -> ${request.to}: ${request.reason}`;
  }
  const angles = request.angles.length > 0 ? request.angles.join(",") : "purpose-default";
  return `angles=${angles} purpose=${request.purpose} scope=${request.scope.kind}`;
}

/** Render the report as Markdown. */
export function renderMarkdown(report: AdvisoryReport): string {
  const lines: string[] = ["# conver-project-advisor", "", describeRequest(report), ""];
  if (report.verdict !== undefined) lines.push(`**Verdict:** ${report.verdict}`, "");
  lines.push("## Analyzed", "");
  if (report.analyzed.length === 0) lines.push("- (none)", "");
  for (const asset of report.analyzed) {
    lines.push(`- \`${asset.path}\` (${asset.kind}, ${asset.count}) ${asset.hash}`);
  }
  lines.push("", "## Not analyzed", "");
  if (report.notAnalyzed.length === 0) lines.push("- (none)", "");
  for (const asset of report.notAnalyzed) lines.push(`- \`${asset.path}\` — ${asset.reason}`);
  lines.push("", "## Findings", "");
  if (report.findings.length === 0) lines.push("- (none)", "");
  for (const finding of report.findings) {
    lines.push(`- **[${finding.severity}] ${finding.angle}** ${finding.statement}`);
    for (const evidence of finding.evidence) {
      const command = evidence.command === undefined ? "" : ` — \`${evidence.command}\``;
      const excerpt = evidence.excerpt === undefined ? "" : ` — ${evidence.excerpt}`;
      lines.push(`  - evidence: \`${evidence.source}\` ${evidence.pointer}${command}${excerpt}`);
    }
    for (const obligation of finding.obligations) lines.push(`  - obligation: ${obligation}`);
  }
  lines.push("", "## Obligations", "");
  if (report.obligations.length === 0) lines.push("- (none)", "");
  for (const obligation of report.obligations) lines.push(`- ${obligation}`);
  lines.push("", "## Minimal scope", "");
  if (report.minimalScope.length === 0) lines.push("- (none)", "");
  for (const entry of report.minimalScope) lines.push(`- \`${entry}\``);
  lines.push("", "## Unknowns", "");
  if (report.unknowns.length === 0) lines.push("- (none)", "");
  for (const unknown of report.unknowns) lines.push(`- ${unknown}`);
  lines.push("", "## Reproduction", "");
  if (report.reproductions.length === 0) lines.push("- (none)", "");
  for (const command of report.reproductions) lines.push(`- \`${command}\``);
  lines.push("", `## Confidence`, "", report.confidence, "");
  return redactSecrets(lines.join("\n"));
}

/** Render the report as a redacted JSON sidecar. */
export function renderJson(report: AdvisoryReport): string {
  return JSON.stringify(redactValue(report), null, 2) + "\n";
}
