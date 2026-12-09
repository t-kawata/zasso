import { FINDING_CODES } from './lib/finding-codes.mjs';
import {
  finding,
  readJson,
  readMarkdown,
  renderFinding,
  resolveInputPath,
} from './lib/spec-io.mjs';
import { printLine } from './lib/spec-io.mjs';

const KNOWN_GATES = new Set([
  'coverage',
  'consistency',
  'preservation',
  'decisions',
  'links',
  'run-all',
]);

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function normativeText(documentText) {
  const marker = documentText.indexOf('<!-- BEGIN NON-NORMATIVE APPENDIX E -->');
  return marker >= 0 ? documentText.slice(0, marker) : documentText;
}

export function verifyDecisions({ docPath, decisionMatrixPath, ruleRegistryPath }) {
  const documentText = readMarkdown(resolveInputPath(docPath));
  const normative = normativeText(documentText);
  const matrix = readJson(resolveInputPath(decisionMatrixPath));
  const registry = readJson(resolveInputPath(ruleRegistryPath));
  const findings = [];
  const decisionIds = new Set();
  const ruleIds = new Set(registry.rules.map((rule) => rule.id));
  const seenRuleIds = new Set();

  for (const rule of registry.rules) {
    if (seenRuleIds.has(rule.id)) {
      findings.push(
        finding(
          FINDING_CODES.REGISTRY_DUPLICATE,
          rule.id,
          'unique rule ID',
          'duplicate rule ID',
          0,
          'Remove the duplicate rule row.',
        ),
      );
    }
    seenRuleIds.add(rule.id);
  }

  for (const decision of matrix.decisions) {
    if (decisionIds.has(decision.id)) {
      findings.push(
        finding(
          FINDING_CODES.REGISTRY_DUPLICATE,
          decision.id,
          'unique decision ID',
          'duplicate decision ID',
          0,
          'Remove the duplicate decision row.',
        ),
      );
    }
    decisionIds.add(decision.id);

    if (!new RegExp(`\\b${decision.id}\\b`).test(normative)) {
      findings.push(
        finding(
          FINDING_CODES.DECISION_MISSING,
          decision.id,
          'decision ID appears in the normative document',
          'decision ID not found',
          0,
          `Reference ${decision.id} in Part 0 and its owning Part.`,
        ),
      );
    }

    if (!Array.isArray(decision.ownerRules) || decision.ownerRules.length === 0) {
      findings.push(
        finding(
          FINDING_CODES.DECISION_RULE_MISSING,
          decision.id,
          'decision has at least one owner rule',
          'ownerRules is empty',
          0,
          'Name the rule IDs that enforce this decision.',
        ),
      );
    }
    for (const ruleId of decision.ownerRules ?? []) {
      if (!ruleIds.has(ruleId)) {
        findings.push(
          finding(
            FINDING_CODES.DECISION_RULE_MISSING,
            `${decision.id}:${ruleId}`,
            'owner rule exists in RULE-REGISTRY.json',
            'rule ID not found',
            0,
            `Add ${ruleId} to the rule registry or correct the decision row.`,
          ),
        );
      }
    }

    if (!Array.isArray(decision.gates) || decision.gates.length === 0) {
      findings.push(
        finding(
          FINDING_CODES.DECISION_GATE_MISSING,
          decision.id,
          'decision has at least one gate',
          'gates is empty',
          0,
          'Name the gates that prove this decision.',
        ),
      );
    }
    for (const gate of decision.gates ?? []) {
      if (!KNOWN_GATES.has(gate)) {
        findings.push(
          finding(
            FINDING_CODES.DECISION_GATE_MISSING,
            `${decision.id}:${gate}`,
            `known gate (${[...KNOWN_GATES].join(', ')})`,
            'unknown gate ID',
            0,
            'Use a gate name implemented by run-all.',
          ),
        );
      }
    }

    for (const subdecision of decision.subdecisions ?? []) {
      const [subId] = subdecision;
      if (!subId.startsWith(`${decision.id}.`)) {
        findings.push(
          finding(
            FINDING_CODES.DECISION_GATE_MISSING,
            subId,
            `sub-decision belongs to ${decision.id}`,
            'parent prefix mismatch',
            0,
            'Correct the sub-decision ID.',
          ),
        );
      }
      if (!normative.includes(subId)) {
        findings.push(
          finding(
            FINDING_CODES.DECISION_MISSING,
            subId,
            'sub-decision ID appears in the normative document',
            'sub-decision ID not found',
            0,
            `Reference ${subId} in the owning Part.`,
          ),
        );
      }
    }
  }

  for (const rule of registry.rules) {
    if (!normative.includes(rule.id)) {
      findings.push(
        finding(
          FINDING_CODES.RULE_MISSING,
          rule.id,
          'rule ID appears in the normative document',
          'rule ID not found',
          0,
          `List ${rule.id} in Appendix D and its owning Part.`,
        ),
      );
    }
    if (!decisionIds.has(rule.source.replace('conversation-', ''))) {
      findings.push(
        finding(
          FINDING_CODES.ORPHAN_RULE,
          rule.id,
          'rule source resolves to a decision',
          `unknown decision ${rule.source}`,
          0,
          'Link the rule to an existing decision.',
        ),
      );
    }
  }

  const referenced = new Set(matrix.decisions.flatMap((decision) => decision.ownerRules ?? []));
  for (const rule of registry.rules) {
    if (!referenced.has(rule.id)) {
      findings.push(
        finding(
          FINDING_CODES.ORPHAN_RULE,
          rule.id,
          'rule is referenced by a decision',
          'no decision names this rule',
          0,
          'Add the rule to a decision ownerRules list or remove it.',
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
  if (!args.doc || !args.decisions || !args.rules) {
    console.error('usage: verify-spec-decisions.mjs --doc=<path> --decisions=<path> --rules=<path>');
    process.exit(2);
  }
  const findings = verifyDecisions({
    docPath: args.doc,
    decisionMatrixPath: args.decisions,
    ruleRegistryPath: args.rules,
  });
  for (const item of findings) console.error(renderFinding(item));
  printLine(JSON.stringify({ gate: 'decisions', findings: findings.length }));
  process.exit(findings.length === 0 ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
