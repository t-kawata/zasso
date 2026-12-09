import { FINDING_CODES } from './lib/finding-codes.mjs';
import {
  finding,
  parseHeadings,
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
function lineOf(text, index) {
  return index < 0 ? 0 : text.slice(0, index).split('\n').length;
}

export function verifyLinks({
  docPath,
  manifestPath,
  ruleRegistryPath,
  decisionMatrixPath,
}) {
  const documentText = readMarkdown(resolveInputPath(docPath));
  const normative = normativeText(documentText);
  const manifest = readJson(resolveInputPath(manifestPath));
  const registry = readJson(resolveInputPath(ruleRegistryPath));
  const matrix = readJson(resolveInputPath(decisionMatrixPath));
  const findings = [];
  const anchors = new Set(parseHeadings(documentText).map((heading) => heading.anchor));
  const ruleIds = new Set(registry.rules.map((rule) => rule.id));
  const decisionIds = new Set(matrix.decisions.map((decision) => decision.id));

  for (const match of normative.matchAll(/\]\(#([a-z0-9-]+)\)/g)) {
    if (!anchors.has(match[1])) {
      findings.push(
        finding(
          FINDING_CODES.LINK_DANGLING,
          `#${match[1]}`,
          'internal anchor resolves to a heading',
          'anchor not found',
          lineOf(normative, match.index),
          'Correct the anchor or add the target heading.',
        ),
      );
    }
  }

  const familyPattern = /\b(SRV|DB|ID|CRY|OPS|EVT|BRD|SUR|SEC|EXC|VER)-\d{3}\b/g;
  for (const match of normative.matchAll(familyPattern)) {
    if (!ruleIds.has(match[0])) {
      findings.push(
        finding(
          FINDING_CODES.LINK_DANGLING,
          match[0],
          'referenced rule exists in RULE-REGISTRY.json',
          'rule ID not found',
          lineOf(normative, match.index),
          'Add the rule to the registry or correct the reference.',
        ),
      );
    }
  }

  for (const match of normative.matchAll(/\bD\d{1,2}(?:\.\d{1,2})?\b/g)) {
    const id = match[0];
    if (!decisionIds.has(id) && ![...decisionIds].some((parent) => id.startsWith(`${parent}.`))) {
      findings.push(
        finding(
          FINDING_CODES.LINK_DANGLING,
          id,
          'referenced decision exists in DECISION-MATRIX.json',
          'decision ID not found',
          lineOf(normative, match.index),
          'Add the decision or correct the reference.',
        ),
      );
    }
  }

  for (const asset of manifest.assets) {
    if (asset.target && asset.target.startsWith('Appendix') && !documentText.includes(asset.target)) {
      findings.push(
        finding(
          FINDING_CODES.LINK_DANGLING,
          asset.assetId,
          `manifest target "${asset.target}" exists`,
          'target heading not found',
          0,
          'Add the appendix heading or correct the manifest target.',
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
  if (!args.doc || !args.manifest || !args.rules || !args.decisions) {
    console.error(
      'usage: verify-spec-links.mjs --doc=<path> --manifest=<path> --rules=<path> --decisions=<path>',
    );
    process.exit(2);
  }
  const findings = verifyLinks({
    docPath: args.doc,
    manifestPath: args.manifest,
    ruleRegistryPath: args.rules,
    decisionMatrixPath: args.decisions,
  });
  for (const item of findings) console.error(renderFinding(item));
  printLine(JSON.stringify({ gate: 'links', findings: findings.length }));
  process.exit(findings.length === 0 ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
