// @work-package 16 five-OS and release (Part 10.3 VER-010 closure gate)
import { FINDING_CODES } from './lib/finding-codes.mjs';
import {
  finding,
  readMarkdown,
  renderFinding,
  resolveInputPath,
} from './lib/spec-io.mjs';
import { printLine } from './lib/spec-io.mjs';

function lineOf(text, index) {
  return index < 0 ? 0 : text.slice(0, index).split('\n').length;
}

function headingTexts(documentText) {
  return documentText
    .split('\n')
    .filter((line) => /^#{1,6}\s+/.test(line))
    .map((line) => line.replace(/^#{1,6}\s+/, '').trim());
}

function sectionExists(headings, ref) {
  return headings.some(
    (heading) => heading === ref || heading.startsWith(`${ref} `) || heading.startsWith(`Part ${ref} `),
  );
}

export function verifyClosure({ docPath }) {
  const documentText = readMarkdown(resolveInputPath(docPath));
  const findings = [];

  const markerPatterns = [
    [/BEGIN NON-NORMATIVE APPENDIX E/, 'non-normative appendix marker'],
    [/\bAppendix E\b/, 'Appendix E'],
    [/\bdisposition\b/i, 'disposition'],
    [/preservation manifest/i, 'preservation manifest'],
    [/baseline (copy|hash)/i, 'baseline copy or hash'],
  ];
  for (const [pattern, label] of markerPatterns) {
    const match = pattern.exec(documentText);
    if (match) {
      findings.push(
        finding(
          FINDING_CODES.CLOSURE_MARKER_FOUND,
          label,
          'no superseded specification text is retained',
          match[0],
          lineOf(documentText, match.index),
          'Remove the retained text; consolidate its normative content into Parts 0-18.',
        ),
      );
    }
  }

  for (const pattern of [/\bPX-\d+\b/, /\btickets?\b/i]) {
    const match = pattern.exec(documentText);
    if (match) {
      findings.push(
        finding(
          FINDING_CODES.CLOSURE_TICKET_FOUND,
          match[0],
          'no external ticket reference',
          match[0],
          lineOf(documentText, match.index),
          'Replace the ticket reference with the Part 14.2 work-package step.',
        ),
      );
    }
  }

  const placeholder = /<sha256>/i.exec(documentText);
  if (placeholder) {
    findings.push(
      finding(
        FINDING_CODES.CLOSURE_PLACEHOLDER_FOUND,
        placeholder[0],
        'no hash placeholder',
        placeholder[0],
        lineOf(documentText, placeholder.index),
        'Remove the placeholder; generated hashes are recorded at generation time (Part 17.7).',
      ),
    );
  }

  const headings = headingTexts(documentText);
  for (const [lineIndex, line] of documentText.split('\n').entries()) {
    if (line.includes('Superseded by')) {
      for (const match of line.matchAll(/Part (\d+(?:\.\d+)?)/g)) {
        if (!sectionExists(headings, match[1])) {
          findings.push(
            finding(
              FINDING_CODES.CLOSURE_SUPERSESSION_TARGET_MISSING,
              match[1],
              'supersession target section exists',
              'section not found',
              lineIndex + 1,
              `Add Part ${match[1]} or correct the supersession reference.`,
            ),
          );
        }
      }
    }
    const tableTarget = /^\| Part [\d.]+ .*\| (\d+\.\d+) \|$/.exec(line.trim());
    if (tableTarget && !sectionExists(headings, tableTarget[1])) {
      findings.push(
        finding(
          FINDING_CODES.CLOSURE_SUPERSESSION_TARGET_MISSING,
          tableTarget[1],
          'supersession target section exists',
          'section not found',
          lineIndex + 1,
          `Add section ${tableTarget[1]} or correct the supersession table.`,
        ),
      );
    }
  }

  const orderStart = documentText.indexOf('### 14.2');
  const orderEnd = documentText.indexOf('### 14.3', orderStart);
  if (orderStart >= 0 && orderEnd > orderStart) {
    const rows = documentText
      .slice(orderStart, orderEnd)
      .split('\n')
      .filter((line) => /^\| \d+ \|/.test(line));
    const steps = rows.map((line) => Number(/^\| (\d+) \|/.exec(line)[1]));
    const expected = steps.map((_, index) => index + 1);
    if (JSON.stringify(steps) !== JSON.stringify(expected)) {
      findings.push(
        finding(
          FINDING_CODES.CLOSURE_STEP_REF_MISSING,
          'Part 14.2 step sequence',
          'work-package steps are sequential from 1',
          steps.join(','),
          lineOf(documentText, orderStart),
          'Renumber Part 14.2 steps sequentially.',
        ),
      );
    }
    const known = new Set(steps);
    for (const row of rows) {
      const cells = row.split('|');
      const depends = (cells[3] ?? '').replace(/Section [\d.]+/g, '');
      for (const match of depends.matchAll(/\d+/g)) {
        if (!known.has(Number(match[0]))) {
          findings.push(
            finding(
              FINDING_CODES.CLOSURE_STEP_REF_MISSING,
              match[0],
              'depends-on step exists in Part 14.2',
              'step not found',
              lineOf(documentText, documentText.indexOf(row)),
              'Correct the depends-on reference or add the step.',
            ),
          );
        }
      }
    }
  }

  return findings;
}

function main() {
  const args = Object.fromEntries(
    process.argv.slice(2).map((argument) => {
      const [key, value] = argument.replace(/^--/, '').split('=');
      return [key, value];
    }),
  );
  if (!args.doc) {
    console.error('usage: verify-spec-closure.mjs --doc=<path>');
    process.exit(2);
  }
  const findings = verifyClosure({ docPath: args.doc });
  for (const item of findings) console.error(renderFinding(item));
  printLine(JSON.stringify({ gate: 'closure', findings: findings.length }));
  process.exit(findings.length === 0 ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
