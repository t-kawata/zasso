// render.ts — Markdown primary, JSON sidecar, and secret redaction.
//
// The rendered report is the adviser's product. It always carries analyzed,
// not_analyzed, unknowns, reproduction and confidence so a reader can tell what
// was read from what was not. Every surface states that observations are
// advisory and limited to the analyzed scope; no output is a confirmed fact base.
import { homedir } from "node:os";

import { MAX_EXCERPT_CHARS } from "./language.js";
import { formatScope } from "./scope-closure.js";
import type { AdvisoryReport, Finding, ReportQualification, Severity } from "./types.js";

const MAX_ANALYZED = 15;
const MAX_NOT_ANALYZED = 10;
const MAX_EVIDENCE_PER_FINDING = 2;
const MAX_FINDING_OBLIGATIONS = 3;
const MAX_FINDINGS_PER_SEVERITY = 10;
const MAX_INFO_FINDINGS = 5;
const MAX_OBLIGATIONS = 10;
const MAX_SCOPE_ENTRIES = 10;
const SEVERITY_ORDER: readonly Severity[] = ["violation", "warn", "info"];
const ADVISORY_BANNER =
  "> Advisory only. Observations are limited to the analyzed scope and are not a confirmed fact base. The AI must judge and verify before acting.";
const DEFAULT_SCOPE_LIMIT =
  "Limited to the conver assets the advisor could read in the analyzed scope; omitted and unreadable inputs are listed separately.";

const SECRET_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = Object.freeze([
  [/\bsk-[A-Za-z0-9_-]{8,}\b/g, "[REDACTED]"],
  [/\bxox[baprs]-[A-Za-z0-9-]{8,}\b/g, "[REDACTED]"],
  [/\bBearer\s+[A-Za-z0-9._-]{8,}\b/gi, "Bearer [REDACTED]"],
  [/\b(api[_-]?key|token|secret)\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]"],
  [/\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{8,}\b/g, "[REDACTED]"],
  [/\bAKIA[0-9A-Z]{12,}\b/g, "[REDACTED]"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "[REDACTED]"],
]);

/** Replace secret-shaped values before they reach stdout or a JSON sidecar. */
export function redactSecrets(text: string): string {
  return SECRET_PATTERNS.reduce((current, [pattern, replacement]) => current.replace(pattern, replacement), text);
}

/** Replace home-directory prefixes with ~ so reports never name a machine account. */
export function sanitizeOutputText(text: string, home: string = homedir()): string {
  let sanitized = text;
  const resolvedHome = home.replace(/[\\/]+$/, "");
  if (resolvedHome.length > 1) {
    sanitized = sanitized.split(resolvedHome).join("~");
  }
  sanitized = sanitized.replace(/\/Users\/[^/\s"'`]+/g, "~");
  sanitized = sanitized.replace(/\/home\/[^/\s"'`]+/g, "~");
  sanitized = sanitized.replace(/[A-Za-z]:\\Users\\[^\\\s"'`]+/g, "~");
  return sanitized;
}

/** Recursively redact and sanitize every string in the report. */
// [::TICKET::] PX-508, PX-509, PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-508|PX-509|PX-510|PX-522)' --for-spec --no-implementation-order`.
function redactValue(value: unknown): unknown {
  if (typeof value === "string") return redactSecrets(sanitizeOutputText(value));
  if (Array.isArray(value)) return value.map(redactValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, redactValue(entry)]),
    );
  }
  return value;
}

/** Bound and normalize one excerpt for a reading surface. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function boundedExcerpt(excerpt: string): string {
  return excerpt.replace(/\s+/g, " ").trim().slice(0, MAX_EXCERPT_CHARS);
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

/** Qualification used when a caller builds a report without one. */
// [::TICKET::] PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-522 --for-spec --no-implementation-order`.
function qualificationFor(report: AdvisoryReport): ReportQualification {
  if (report.qualification !== undefined) return report.qualification;
  return {
    advisoryOnly: true,
    scopeLimit: DEFAULT_SCOPE_LIMIT,
    completeness: report.notAnalyzed.length === 0 ? "complete" : "partial",
    notDeterminable: report.notAnalyzed.map((entry) => `${entry.path}: ${entry.reason}`),
  };
}

/** One finding rendered with its evidence and advisory obligations. */
// [::TICKET::] PX-510, PX-522 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-510|PX-522)' --for-spec --no-implementation-order`.
function renderFinding(lines: string[], finding: Finding): void {
  lines.push(`- **[${finding.severity}] ${finding.angle}** ${finding.statement}`);
  for (const evidence of finding.evidence.slice(0, MAX_EVIDENCE_PER_FINDING)) {
    const command = evidence.command === undefined ? "" : ` — \`${evidence.command}\``;
    const excerpt = evidence.excerpt === undefined ? "" : ` — ${boundedExcerpt(evidence.excerpt)}`;
    lines.push(`  - evidence: \`${evidence.source}\` ${evidence.pointer}${command}${excerpt}`);
  }
  if (finding.evidence.length > MAX_EVIDENCE_PER_FINDING) {
    lines.push(`  - … and ${finding.evidence.length - MAX_EVIDENCE_PER_FINDING} more evidence`);
  }
  for (const obligation of finding.obligations.slice(0, MAX_FINDING_OBLIGATIONS)) {
    lines.push(`  - advisory option: ${obligation}`);
  }
  if (finding.obligations.length > MAX_FINDING_OBLIGATIONS) {
    lines.push(`  - … and ${finding.obligations.length - MAX_FINDING_OBLIGATIONS} more advisory option(s)`);
  }
}

/** Render the bounded Markdown report. */
// [::TICKET::] PX-523 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-523 --for-spec --no-implementation-order`.
export function renderMarkdown(report: AdvisoryReport): string {
  const qualification = qualificationFor(report);
  const lines: string[] = [
    "# conver-project-advisor",
    "",
    ADVISORY_BANNER,
    "",
    describeRequest(report),
    "",
  ];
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
    `advisory=only completeness=${qualification.completeness} ` +
      `findings=${report.findings.length} (${counts.map((entry) => `${entry.severity}=${entry.count}`).join(", ")}) ` +
      `obligations=${report.obligations.length} analyzed=${report.analyzed.length} ` +
      `not_analyzed=${report.notAnalyzed.length}`,
  );
  lines.push(`scope_limit: ${qualification.scopeLimit}`);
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
  lines.push("", "## Not analyzed — incomplete or unreadable inputs", "");
  if (report.notAnalyzed.length === 0) lines.push("- (none)", "");
  for (const asset of report.notAnalyzed.slice(0, MAX_NOT_ANALYZED)) {
    const consequence = asset.consequence === undefined ? "" : ` (consequence: ${asset.consequence})`;
    lines.push(`- \`${asset.path}\` — ${asset.reason}${consequence}`);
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
  lines.push("", "## Obligations — Advisory options and next checks", "");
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
  lines.push("", "## Not determinable from analyzed inputs", "");
  if (qualification.notDeterminable.length === 0) lines.push("- (none)", "");
  for (const entry of qualification.notDeterminable) lines.push(`- ${entry}`);
  lines.push("", "## Unknowns", "");
  if (report.unknowns.length === 0) lines.push("- (none)", "");
  for (const unknown of report.unknowns) lines.push(`- ${unknown}`);
  lines.push("", "## Reproduction", "");
  if (report.reproductions.length === 0) lines.push("- (none)", "");
  for (const command of report.reproductions) lines.push(`- \`${command}\``);
  lines.push("", "## Confidence", "", report.confidence, "");
  return redactSecrets(sanitizeOutputText(lines.join("\n")));
}

/** Render the redacted and sanitized JSON sidecar. */
export function renderJson(report: AdvisoryReport): string {
  const qualified: AdvisoryReport = {
    ...report,
    qualification: qualificationFor(report),
  };
  return JSON.stringify(redactValue(qualified), null, 2) + "\n";
}
