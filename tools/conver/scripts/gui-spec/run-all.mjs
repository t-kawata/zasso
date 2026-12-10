import { FINDING_CODES } from './lib/finding-codes.mjs';
import {
  finding,
  readJson,
  readMarkdown,
  renderFinding,
  resolveInputPath,
  writeReport,
} from './lib/spec-io.mjs';
import { printLine } from './lib/spec-io.mjs';
import { verifyConsistency } from './verify-spec-consistency.mjs';
import { verifyCoverage } from './verify-spec-coverage.mjs';
import { verifyDecisions } from './verify-spec-decisions.mjs';
import { verifyLinks } from './verify-spec-links.mjs';
import { verifyClosure } from './verify-spec-closure.mjs';

const DEFAULTS = Object.freeze({
  doc: 'docs/ai_gui_en_exact.md',
  decisions: 'docs/gui-spec/DECISION-MATRIX.json',
  rules: 'docs/gui-spec/RULE-REGISTRY.json',
  banned: 'docs/gui-spec/BANNED-PATTERNS.json',
  report: 'docs/gui-spec/ZERO-GAP-REPORT.md',
});

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function runGate(name, action) {
  try {
    const findings = action();
    return { name, ran: true, exitCode: findings.length === 0 ? 0 : 1, findings };
  } catch (error) {
    return {
      name,
      ran: true,
      exitCode: 1,
      findings: [
        finding(
          FINDING_CODES.RUN_FAILED,
          name,
          'the gate runs without throwing',
          error instanceof Error ? error.message : String(error),
          0,
          'Fix the gate input or the validator before rerunning.',
        ),
      ],
    };
  }
}

function countWorkPackageSteps(documentText) {
  const start = documentText.indexOf('### 14.2');
  const end = documentText.indexOf('### 14.3', start);
  if (start < 0 || end < 0) return 0;
  return (documentText.slice(start, end).match(/^\| \d+ \|/gm) ?? []).length;
}

function countOpenPins(documentText) {
  const start = documentText.indexOf('### 18.1');
  const end = documentText.indexOf('### 18.2', start);
  if (start < 0 || end < 0) return 0;
  return documentText
    .slice(start, end)
    .split('\n')
    .filter((line) => /^\| \d+ \|/.test(line))
    .filter((line) => !/\| recorded \|$/.test(line.trim())).length;
}

export function runAll(options = {}) {
  const provided = Object.fromEntries(
    Object.entries(options).filter(([, value]) => value !== undefined),
  );
  const paths = { ...DEFAULTS, ...provided };
  const command = [
    'node scripts/gui-spec/run-all.mjs',
    `--doc=${paths.doc}`,
    `--decisions=${paths.decisions}`,
    `--rules=${paths.rules}`,
    `--banned=${paths.banned}`,
    `--report=${paths.report}`,
  ].join(' ');

  const gateDefinitions = [
    [
      'coverage',
      () =>
        verifyCoverage({
          docPath: paths.doc,
          decisionMatrixPath: paths.decisions,
          ruleRegistryPath: paths.rules,
        }),
    ],
    [
      'consistency',
      () => verifyConsistency({ docPath: paths.doc, bannedPatternsPath: paths.banned }),
    ],
    [
      'closure',
      () => verifyClosure({ docPath: paths.doc }),
    ],
    [
      'decisions',
      () =>
        verifyDecisions({
          docPath: paths.doc,
          decisionMatrixPath: paths.decisions,
          ruleRegistryPath: paths.rules,
        }),
    ],
    [
      'links',
      () =>
        verifyLinks({
          docPath: paths.doc,
          ruleRegistryPath: paths.rules,
          decisionMatrixPath: paths.decisions,
        }),
    ],
  ];

  const gates = gateDefinitions.map(([name, action]) => runGate(name, action));
  const findings = gates.flatMap((gate) => gate.findings);
  const decisions = readJson(resolveInputPath(paths.decisions));
  const rules = readJson(resolveInputPath(paths.rules));
  const documentText = readMarkdown(resolveInputPath(paths.doc));
  const summary = {
    requiredDecisions: decisions.decisions.length,
    requiredRules: rules.rules.length,
    workPackageSteps: countWorkPackageSteps(documentText),
    openPins: countOpenPins(documentText),
  };
  const report = {
    command,
    gates,
    findings,
    summary,
    exitCode: findings.length === 0 ? 0 : 1,
  };
  writeReport(resolveInputPath(paths.report), report);
  return report;
}

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function main() {
  const argv = process.argv.slice(2);
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!argument.startsWith('--')) continue;
    const separator = argument.indexOf('=');
    if (separator > 2) {
      options[argument.slice(2, separator)] = argument.slice(separator + 1);
      continue;
    }
    const key = argument.slice(2);
    const next = argv[index + 1];
    if (next && !next.startsWith('--')) {
      options[key] = next;
      index += 1;
    }
  }
  const report = runAll(options);
  for (const gate of report.gates) {
    printLine(
      JSON.stringify({ gate: gate.name, exitCode: gate.exitCode, findings: gate.findings.length }),
    );
    for (const item of gate.findings) console.error(renderFinding(item));
  }
  printLine(JSON.stringify({ exitCode: report.exitCode, findings: report.findings.length }));
  process.exit(report.exitCode);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
