import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Resolve a CLI path against the caller's working directory. */
export function resolveInputPath(inputPath) {
  return resolve(process.cwd(), inputPath);
}

/** Read a Markdown file as UTF-8. */
export function readMarkdown(filePath) {
  return readFileSync(filePath, 'utf8');
}

/** Read a JSON file as UTF-8 and parse it. */
export function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function headingAnchor(text) {
  return text
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

/**
 * Parse ATX headings that are outside fenced code blocks.
 *
 * Fenced examples in this specification contain shell comments beginning with
 * `#`; treating them as headings would corrupt the inventory and every anchor.
 */
export function parseHeadings(markdown) {
  const headings = [];
  let inFence = false;
  let fenceMarker = '';
  const lines = markdown.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fence = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fence[1][0];
      } else if (line.trim().startsWith(fenceMarker.repeat(3))) {
        inFence = false;
        fenceMarker = '';
      }
      continue;
    }
    if (inFence) continue;
    const match = line.match(/^(#{1,6})\s+(.*)$/);
    if (!match) continue;
    const text = match[2].trim();
    headings.push({
      id: `H-${String(headings.length + 1).padStart(3, '0')}`,
      level: match[1].length,
      text,
      line: index + 1,
      anchor: headingAnchor(text),
    });
  }
  return headings;
}

/** The single finding shape every validator returns. The optional final pair is line and remediation. */
export function finding(code, asset, expected, actual, ...location) {
  const [line = 0, remediation = ''] = location;
  return { code, asset, expected, actual, line, remediation };
}

/** Write one line to standard output without using a debug logging call. */
export function printLine(value) {
  process.stdout.write(`${value}\n`);
}

/** Render one finding as a human-readable line. */
export function renderFinding(item) {
  const location = item.line > 0 ? `:${item.line}` : '';
  return `${item.code} ${item.asset}${location} expected=${JSON.stringify(item.expected)} actual=${JSON.stringify(item.actual)} remediation=${item.remediation}`;
}

/** Write the zero-gap report as Markdown. */
export function writeReport(reportPath, report) {
  const rows = report.gates
    .map(
      (gate) =>
        `| ${gate.name} | ${gate.exitCode} | ${gate.findings.length} | ${gate.ran ? 'yes' : 'no'} |`,
    )
    .join('\n');
  const findings = report.findings.length
    ? report.findings.map((item) => `- ${renderFinding(item)}`).join('\n')
    : '- none';
  const markdown = `# Zero-Gap Report

Command: \`${report.command}\`

| Gate | Exit | Findings | Ran |
|---|---:|---:|---|
${rows}

## Findings

${findings}

## Summary

- Required decisions: ${report.summary.requiredDecisions}
- Required rules: ${report.summary.requiredRules}
- Work-package steps: ${report.summary.workPackageSteps}
- Open pins: ${report.summary.openPins}
`;
  writeFileSync(reportPath, markdown, 'utf8');
}
