// render.ts — Markdown primary, JSON sidecar, and secret redaction.
//
// The rendered report is the adviser's product. It always carries analyzed,
// not_analyzed, unknowns, reproduction and confidence so a reader can tell what
// was proven from what was not read. Markdown is a bounded reading surface; the
// JSON sidecar carries every scoped finding, and the truncation line names how
// many were omitted.
import { formatScope } from "./scope-closure.js";
import type { AdvisoryReport, Finding, Severity } from "./types.js";

const MAX_ANALYZED = 15;
const MAX_NOT_ANALYZED = 10;
const MAX_EVIDENCE_PER_FINDING = 2;
const MAX_FINDING_OBLIGATIONS = 3;
const MAX_FINDINGS_PER_SEVERITY = 10;
const MAX_INFO_FINDINGS = 5;
const MAX_OBLIGATIONS = 10;
const MAX_SCOPE_ENTRIES = 10;
const SEVERITY_ORDER: readonly Severity[] = ["violation", "warn", "info"];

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
// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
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
// [::TICKET::] PX-508, PX-509, PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510)' --for-spec --no-implementation-order`.
function describeRequest(report: AdvisoryReport): string {
  const request = report.request;
  if ("reason" in request) {
    return `crossing ${request.from} -> ${request.to}: ${request.reason}`;
  }
  const angles = request.angles.length > 0 ? request.angles.join(",") : "purpose-default";
  return `angles=${angles} purpose=${request.purpose} scope=${formatScope(request.scope)}`;
}

/** One finding rendered with its evidence and obligations. */
// [::TICKET::] PX-510 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-510 --for-spec --no-implementation-order`.
function renderFinding(lines: string[], finding: Finding): void {
  lines.push(`- **[${finding.severity}] ${finding.angle}** ${finding.statement}`);
  for (const evidence of finding.evidence.slice(0, MAX_EVIDENCE_PER_FINDING)) {
    const command = evidence.command === undefined ? "" : ` — \`${evidence.command}\``;
    const excerpt = evidence.excerpt === undefined ? "" : ` — ${evidence.excerpt}`;
    lines.push(`  - evidence: \`${evidence.source}\` ${evidence.pointer}${command}${excerpt}`);
  }
  if (finding.evidence.length > MAX_EVIDENCE_PER_FINDING) {
    lines.push(`  - … and ${finding.evidence.length - MAX_EVIDENCE_PER_FINDING} more evidence`);
  }
  for (const obligation of finding.obligations.slice(0, MAX_FINDING_OBLIGATIONS)) {
    lines.push(`  - obligation: ${obligation}`);
  }
  if (finding.obligations.length > MAX_FINDING_OBLIGATIONS) {
    lines.push(`  - … and ${finding.obligations.length - MAX_FINDING_OBLIGATIONS} more obligation(s)`);
  }
}

/** Render the bounded Markdown report. */
export function renderMarkdown(report: AdvisoryReport): string {
  const lines: string[] = ["# conver-project-advisor", "", describeRequest(report), ""];
  if (report.verdict !== undefined) lines.push(`**Verdict:** ${report.verdict}`, "");
  const counts = SEVERITY_ORDER.map((severity) => ({
    severity,
    count: report.findings.filter((finding) => finding.severity === severity).length,
  }));
  const angles = new Map<string, number>();
  for (const finding of report.findings) {
    angles.set(finding.angle, (angles.get(finding.angle) ?? 0) + 1);
  }
  lines.push("## Summary", "");
  lines.push(
    `findings=${report.findings.length} (${counts.map((entry) => `${entry.severity}=${entry.count}`).join(", ")}) ` +
      `obligations=${report.obligations.length} analyzed=${report.analyzed.length} ` +
      `not_analyzed=${report.notAnalyzed.length}`,
  );
  if (angles.size > 0) {
    lines.push(`angles: ${[...angles.entries()].map(([angle, count]) => `${angle}=${count}`).join(", ")}`);
  }
  lines.push("", "## Analyzed", "");
  if (report.analyzed.length === 0) lines.push("- (none)", "");
  for (const asset of report.analyzed.slice(0, MAX_ANALYZED)) {
    lines.push(`- \`${asset.path}\` (${asset.kind}, ${asset.count}) ${asset.hash}`);
  }
  if (report.analyzed.length > MAX_ANALYZED) {
    lines.push(`- … and ${report.analyzed.length - MAX_ANALYZED} more (full list in --json)`);
  }
  lines.push("", "## Not analyzed", "");
  if (report.notAnalyzed.length === 0) lines.push("- (none)", "");
  for (const asset of report.notAnalyzed.slice(0, MAX_NOT_ANALYZED)) {
    lines.push(`- \`${asset.path}\` — ${asset.reason}`);
  }
  if (report.notAnalyzed.length > MAX_NOT_ANALYZED) {
    lines.push(`- … and ${report.notAnalyzed.length - MAX_NOT_ANALYZED} more`);
  }
  lines.push("", "## Findings", "");
  if (report.findings.length === 0) lines.push("- (none)", "");
  for (const severity of SEVERITY_ORDER) {
    const group = report.findings.filter((finding) => finding.severity === severity);
    const cap = severity === "info" ? MAX_INFO_FINDINGS : MAX_FINDINGS_PER_SEVERITY;
    for (const finding of group.slice(0, cap)) renderFinding(lines, finding);
    if (group.length > cap) {
      lines.push(
        `- … and ${group.length - cap} more finding(s) (${severity}); the JSON sidecar has all ${group.length}`,
      );
    }
  }
  lines.push("", "## Obligations", "");
  if (report.obligations.length === 0) lines.push("- (none)", "");
  for (const obligation of report.obligations.slice(0, MAX_OBLIGATIONS)) lines.push(`- ${obligation}`);
  if (report.obligations.length > MAX_OBLIGATIONS) {
    lines.push(`- … and ${report.obligations.length - MAX_OBLIGATIONS} more`);
  }
  lines.push("", "## Minimal scope", "");
  if (report.minimalScope.length === 0) lines.push("- (none)", "");
  for (const entry of report.minimalScope.slice(0, MAX_SCOPE_ENTRIES)) lines.push(`- \`${entry}\``);
  if (report.minimalScope.length > MAX_SCOPE_ENTRIES) {
    lines.push(`- … and ${report.minimalScope.length - MAX_SCOPE_ENTRIES} more`);
  }
  lines.push("", "## Unknowns", "");
  if (report.unknowns.length === 0) lines.push("- (none)", "");
  for (const unknown of report.unknowns) lines.push(`- ${unknown}`);
  lines.push("", "## Reproduction", "");
  if (report.reproductions.length === 0) lines.push("- (none)", "");
  for (const command of report.reproductions) lines.push(`- \`${command}\``);
  lines.push("", "## Confidence", "", report.confidence, "");
  return redactSecrets(lines.join("\n"));
}

/** Render the redacted JSON sidecar. */
export function renderJson(report: AdvisoryReport): string {
  return JSON.stringify(redactValue(report), null, 2) + "\n";
}
