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

/** Normalize line endings and trailing whitespace before hashing. */
export function normalizeMarkdown(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** A content hash that ignores line-ending and trailing-space differences. */
export function normalizedHash(text) {
  return createHash('sha256').update(normalizeMarkdown(text), 'utf8').digest('hex');
}

/** The byte hash, used to pin the untouched baseline. */
export function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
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

/** Parse fenced code blocks and record the normalized content hash. */
export function parseFences(markdown) {
  const fences = [];
  const lines = markdown.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const open = lines[index].match(/^\s*`{3,}\s*([A-Za-z0-9_+-]*)\s*$/);
    if (!open) continue;
    const startLine = index + 1;
    const language = open[1] || '';
    const body = [];
    let endLine = startLine;
    for (index += 1; index < lines.length; index += 1) {
      if (/^\s*`{3,}\s*$/.test(lines[index])) {
        endLine = index + 1;
        break;
      }
      body.push(lines[index]);
    }
    const content = body.join('\n');
    fences.push({
      id: `F-${String(fences.length + 1).padStart(3, '0')}`,
      language,
      startLine,
      endLine,
      firstLine: body[0] ?? '',
      normalizedHash: normalizedHash(content),
    });
  }
  return fences;
}

/** Return the lines of one heading-delimited section, excluding the heading. */
export function parseSection(markdown, headingPattern) {
  const lines = markdown.split('\n');
  const start = lines.findIndex((line) => headingPattern.test(line));
  if (start < 0) return [];
  const level = (lines[start].match(/^(#+)/) || ['', ''])[1].length;
  const section = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const heading = lines[index].match(/^(#+)\s+/);
    if (heading && heading[1].length <= level) break;
    section.push(lines[index]);
  }
  return section;
}

/** Parse the sixteen numbered directives in Chapter 0.2. */
export function parseDirectives(markdown) {
  const section = parseSection(markdown, /^###\s+0\.2\s+/);
  const directives = [];
  let current = null;
  for (const line of section) {
    const start = line.match(/^\d+\.\s+\*\*(.+?)\*\*/);
    if (start) {
      if (current) directives.push(current);
      current = {
        id: `D-${String(directives.length + 1).padStart(2, '0')}`,
        title: start[1].trim(),
        text: [],
      };
      continue;
    }
    if (current && line.trim().length > 0) current.text.push(line.trim());
  }
  if (current) directives.push(current);
  return directives.map((directive) => ({
    ...directive,
    text: directive.text.join(' ').replace(/\s+/g, ' ').trim(),
  }));
}

/** Parse the pinned stack table in Chapter 0.1. */
export function parseStackPins(markdown) {
  const section = parseSection(markdown, /^###\s+0\.1\s+/);
  const pins = [];
  for (const line of section) {
    if (!line.trim().startsWith('|')) continue;
    if (/^\|\s*-+/.test(line.trim())) continue;
    const cells = line
      .trim()
      .slice(1, -1)
      .split('|')
      .map((cell) => cell.trim().replace(/\*\*/g, ''));
    if (cells.length < 3 || cells[0] === 'Layer') continue;
    pins.push({
      id: `S-${String(pins.length + 1).padStart(3, '0')}`,
      layer: cells[0],
      technology: cells[1],
      constraint: cells[2],
    });
  }
  return pins;
}

/** Count the terms whose disappearance would mean lost information. */
export function parseKeyTerms(markdown, terms) {
  const lines = markdown.split('\n');
  return terms.map((term) => {
    let count = 0;
    const lineNumbers = [];
    lines.forEach((line, index) => {
      const occurrences = line.split(term).length - 1;
      if (occurrences > 0) {
        count += occurrences;
        lineNumbers.push(index + 1);
      }
    });
    return { term, count, lineNumbers };
  });
}

/** Build the complete deterministic inventory of the original document. */
export function buildInventory(markdown, keyTerms) {
  const headings = parseHeadings(markdown);
  const fences = parseFences(markdown);
  const directives = parseDirectives(markdown);
  const stackPins = parseStackPins(markdown);
  return {
    schemaVersion: 1,
    baseline: {
      sha256: sha256(markdown),
      bytes: Buffer.byteLength(markdown, 'utf8'),
      lines: markdown.split('\n').length,
    },
    headings,
    fences,
    directives,
    stackPins,
    keyTerms: parseKeyTerms(markdown, keyTerms),
  };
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
  const markdown = `# PX-492 Zero-Gap Report

Command: \`${report.command}\`

| Gate | Exit | Findings | Ran |
|---|---:|---:|---|
${rows}

## Findings

${findings}

## Conservation

- Required decisions: ${report.summary.requiredDecisions}
- Required rules: ${report.summary.requiredRules}
- Preserved assets: ${report.summary.preservedAssets}
- Preservation percentage: ${report.summary.preservationPercent}
`;
  writeFileSync(reportPath, markdown, 'utf8');
}
