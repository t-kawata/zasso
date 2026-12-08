import { FINDING_CODES } from './lib/finding-codes.mjs';
import {
  finding,
  readJson,
  readMarkdown,
  renderFinding,
  resolveInputPath,
} from './lib/spec-io.mjs';
import { printLine } from './lib/spec-io.mjs';

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function normativeText(documentText) {
  const marker = documentText.indexOf('<!-- BEGIN NON-NORMATIVE APPENDIX E -->');
  return marker >= 0 ? documentText.slice(0, marker) : documentText;
}

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function scannableText(documentText) {
  return normativeText(documentText)
    .replace(/```[\s\S]*?```/g, '')
    .replace(/<!--\s*spec-consistency:ignore\s*-->[\s\S]*?<!--\s*\/spec-consistency:ignore\s*-->/g, '');
}

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function lineOf(text, index) {
  return index < 0 ? 0 : text.slice(0, index).split('\n').length;
}

export function verifyConsistency({ docPath, bannedPatternsPath }) {
  const documentText = readMarkdown(resolveInputPath(docPath));
  const banned = readJson(resolveInputPath(bannedPatternsPath));
  const scanText = scannableText(documentText);
  const findings = [];

  for (const pattern of banned.patterns) {
    const expression = new RegExp(pattern.pattern, 'i');
    const match = expression.exec(scanText);
    if (match) {
      findings.push(
        finding(
          FINDING_CODES.BANNED_PATTERN,
          pattern.code,
          'the rejected assertion is absent from the normative region',
          match[0],
          lineOf(scanText, match.index),
          pattern.reason,
        ),
      );
    }
  }

  for (const required of banned.requiredPositive) {
    if (!scanText.toLowerCase().includes(required.toLowerCase())) {
      findings.push(
        finding(
          FINDING_CODES.REQUIRED_PATTERN_MISSING,
          required,
          'required positive declaration is present',
          'declaration not found in the normative region',
          0,
          `State the required concept "${required}" explicitly.`,
        ),
      );
    }
  }

  return findings;
}

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function main() {
  const args = Object.fromEntries(
    process.argv.slice(2).map((argument) => {
      const [key, value] = argument.replace(/^--/, '').split('=');
      return [key, value];
    }),
  );
  if (!args.doc || !args.banned) {
    console.error('usage: verify-spec-consistency.mjs --doc=<path> --banned=<path>');
    process.exit(2);
  }
  const findings = verifyConsistency({ docPath: args.doc, bannedPatternsPath: args.banned });
  for (const item of findings) console.error(renderFinding(item));
  printLine(JSON.stringify({ gate: 'consistency', findings: findings.length }));
  process.exit(findings.length === 0 ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
