// Concise Markdown renderers. The default budget is a product choice, not a test
// convenience: an assist report must fit one screen unless --full is explicit.

export const DEFAULT_LINE_BUDGET = 40;
const TRUNCATION_MARKER = '…';

/** Join a value that may be a string or an array into one readable line. */
// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505)' --for-spec --no-implementation-order`.
function oneLine(value, fallback = 'not applicable') {
  if (Array.isArray(value)) return value.length > 0 ? value.join(' · ') : fallback;
  if (typeof value === 'string' && value.trim().length > 0) return value;
  return fallback;
}

/** Render one finding as a single Markdown bullet. */
export function renderFinding(finding) {
  const suffix = finding.recheck === null || finding.recheck === undefined
    ? ''
    : ` (recheck: ${finding.recheck})`;
  return `- severity: ${finding.severity} · ${finding.code} — ${finding.subject}: ${finding.why} → ${finding.fix}${suffix}`;
}

/** Render all findings, optionally with options and evidence. */
export function renderFindings(findings = [], { full = false } = {}) {
  const lines = [];
  for (const finding of findings) {
    lines.push(renderFinding(finding));
    if (full) {
      for (const option of finding.options ?? []) lines.push(`  option: ${option}`);
      for (const evidence of finding.evidence ?? []) lines.push(`  evidence: ${evidence}`);
    }
  }
  return lines.join('\n');
}

/** Trim a report to the default budget and name what was hidden. */
export function enforceLineBudget(text, budget = DEFAULT_LINE_BUDGET) {
  const lines = String(text).trimEnd().split('\n');
  if (lines.length <= budget) return lines.join('\n');
  const hidden = lines.length - budget + 1;
  return [...lines.slice(0, budget - 1), `${TRUNCATION_MARKER} (${hidden} more lines; use --full)`].join('\n');
}

/** Render the workspace brief. */
export function renderBrief(model, { full = false } = {}) {
  const lines = [
    `# ${oneLine(model.title, 'conver workspace')}`,
    `State: ${oneLine(model.state, 'unknown')}`,
    `Gate: ${oneLine(model.gates, 'not applicable')}`,
    `Cycle: ${oneLine(model.cycle, 'not applicable')}`,
    `Next: ${oneLine(model.next, 'not applicable')}`,
    `Read: ${oneLine(model.read, 'not applicable')}`,
    `Risk: ${oneLine(model.risks, 'none')}`,
  ];
  const findings = renderFindings(model.findings ?? [], { full });
  if (findings.length > 0) lines.push(findings);
  const text = lines.join('\n');
  return full ? text : enforceLineBudget(text);
}

/** Render the artifact doctor table. */
export function renderDoctor(model, { full = false } = {}) {
  const lines = ['# Artifact doctor'];
  if (model.links.length === 0) {
    lines.push(`Links: ${oneLine(model.status, 'not applicable')}`);
  } else {
    lines.push('| From | To | Status | Fix |');
    lines.push('|---|---|---|---|');
    for (const link of model.links) {
      lines.push(`| ${link.from} | ${link.to} | ${link.status} | ${link.fix ?? '—'} |`);
    }
  }
  lines.push(`Stale: ${model.stale.length} · Missing: ${model.missing.length}`);
  const findings = renderFindings(model.findings ?? [], { full });
  if (findings.length > 0) lines.push(findings);
  const text = lines.join('\n');
  return full ? text : enforceLineBudget(text);
}

/** Render a generic list report used by next, evidence, read-plan, and similar tools. */
export function renderList(title, rows, { full = false } = {}) {
  const lines = [`# ${title}`];
  if (rows.length === 0) lines.push('No items.');
  for (const row of rows) lines.push(`- ${row}`);
  const text = lines.join('\n');
  return full ? text : enforceLineBudget(text);
}
