// @verifies C001
// @verifies C002
// @verifies C003
// @verifies C004
// @verifies C005
// @verifies C006
// @verifies C007
// @verifies C008
// @verifies C009
// @verifies C010
// @verifies C011
// @verifies C012
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FINDING_CODES } from '../../scripts/gui-spec/lib/finding-codes.mjs';
import { renderFinding } from '../../scripts/gui-spec/lib/spec-io.mjs';
import { runAll } from '../../scripts/gui-spec/run-all.mjs';
import { verifyConsistency } from '../../scripts/gui-spec/verify-spec-consistency.mjs';
import { verifyCoverage } from '../../scripts/gui-spec/verify-spec-coverage.mjs';
import { verifyDecisions } from '../../scripts/gui-spec/verify-spec-decisions.mjs';
import { verifyLinks } from '../../scripts/gui-spec/verify-spec-links.mjs';
import { verifyClosure } from '../../scripts/gui-spec/verify-spec-closure.mjs';

const ROOT = process.cwd();
const DOC = join(ROOT, 'docs/ai_gui_en_exact.md');
const DECISIONS = join(ROOT, 'docs/gui-spec/DECISION-MATRIX.json');
const RULES = join(ROOT, 'docs/gui-spec/RULE-REGISTRY.json');
const BANNED = join(ROOT, 'docs/gui-spec/BANNED-PATTERNS.json');

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function tempDirectory() {
  return mkdtempSync(join(tmpdir(), 'spec-'));
}

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function copyDocument(directory) {
  const target = join(directory, 'spec.md');
  copyFileSync(DOC, target);
  return target;
}

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function copyJson(source, directory, name, mutate) {
  const value = JSON.parse(readFileSync(source, 'utf8'));
  mutate(value);
  const target = join(directory, name);
  writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  return target;
}

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function appendToDocument(docPath, text) {
  const content = readFileSync(docPath, 'utf8');
  writeFileSync(docPath, `${content}\n${text}\n`, 'utf8');
}

test('the revised document passes every gate', () => {
  const directory = tempDirectory();
  const report = runAll({
    doc: DOC,
    decisions: DECISIONS,
    rules: RULES,
    banned: BANNED,
    report: join(directory, 'report.md'),
  });
  assert.equal(report.exitCode, 0, report.findings.map(renderFinding).join('\n'));
});

test('a document with an external ticket ID is red for semantic reasons', () => {
  const directory = tempDirectory();
  const doc = copyDocument(directory);
  appendToDocument(doc, 'PX-999');
  const report = runAll({
    doc,
    decisions: DECISIONS,
    rules: RULES,
    banned: BANNED,
    report: join(directory, 'report.md'),
  });
  assert.equal(report.exitCode, 1);
  assert.ok(report.findings.some((item) => item.code === FINDING_CODES.CLOSURE_TICKET_FOUND));
  assert.ok(report.findings.every((item) => item.remediation.length > 0));
});

test('a missing part is reported by name', () => {
  const directory = tempDirectory();
  const doc = copyDocument(directory);
  const content = readFileSync(doc, 'utf8').replace(
    '## Part 7 — Surface Kernel',
    '## Removed Surface Kernel',
  );
  writeFileSync(doc, content, 'utf8');
  const findings = verifyCoverage({
    docPath: doc,
    decisionMatrixPath: DECISIONS,
    ruleRegistryPath: RULES,
  });
  assert.ok(
    findings.some(
      (item) =>
        item.code === FINDING_CODES.SECTION_MISSING &&
        item.asset === 'Part 7 — Surface Kernel',
    ),
  );
});

test('a banned contradiction is reported', () => {
  const directory = tempDirectory();
  const doc = copyDocument(directory);
  appendToDocument(doc, 'The external transport is the default for the GUI.');
  const findings = verifyConsistency({ docPath: doc, bannedPatternsPath: BANNED });
  assert.ok(findings.some((item) => item.code === FINDING_CODES.BANNED_PATTERN));
});

test('a non-normative marker and a hash placeholder are reported', () => {
  const directory = tempDirectory();
  const doc = copyDocument(directory);
  appendToDocument(doc, '<!-- BEGIN NON-NORMATIVE APPENDIX E -->');
  appendToDocument(doc, '<sha256>');
  const findings = verifyClosure({ docPath: doc });
  assert.ok(findings.some((item) => item.code === FINDING_CODES.CLOSURE_MARKER_FOUND));
  assert.ok(findings.some((item) => item.code === FINDING_CODES.CLOSURE_PLACEHOLDER_FOUND));
});

test('a decision without an owner rule is reported', () => {
  const directory = tempDirectory();
  const decisions = copyJson(DECISIONS, directory, 'decisions.json', (value) => {
    value.decisions[0].ownerRules = [];
  });
  const findings = verifyDecisions({
    docPath: DOC,
    decisionMatrixPath: decisions,
    ruleRegistryPath: RULES,
  });
  assert.ok(findings.some((item) => item.code === FINDING_CODES.DECISION_RULE_MISSING));
});

test('a duplicate rule ID is reported', () => {
  const directory = tempDirectory();
  const rules = copyJson(RULES, directory, 'rules.json', (value) => {
    value.rules.push({ ...value.rules[0] });
  });
  const findings = verifyDecisions({
    docPath: DOC,
    decisionMatrixPath: DECISIONS,
    ruleRegistryPath: rules,
  });
  assert.ok(findings.some((item) => item.code === FINDING_CODES.REGISTRY_DUPLICATE));
});

test('an unknown work-package step is reported', () => {
  const directory = tempDirectory();
  const doc = copyDocument(directory);
  const content = readFileSync(doc, 'utf8').replace('| 2 | app-stores', '| 99 | app-stores');
  writeFileSync(doc, content, 'utf8');
  const findings = verifyClosure({ docPath: doc });
  assert.ok(findings.some((item) => item.code === FINDING_CODES.CLOSURE_STEP_REF_MISSING));
});

test('a dangling internal link is reported', () => {
  const directory = tempDirectory();
  const doc = copyDocument(directory);
  appendToDocument(doc, '[broken](#definitely-missing-anchor)');
  const findings = verifyLinks({
    docPath: doc,
    ruleRegistryPath: RULES,
    decisionMatrixPath: DECISIONS,
  });
  assert.ok(findings.some((item) => item.code === FINDING_CODES.LINK_DANGLING));
});

test('a missing operation matrix row is reported', () => {
  const directory = tempDirectory();
  const doc = copyDocument(directory);
  const content = readFileSync(doc, 'utf8').replace(/^\|\s*gaia\s*\|.*$/gm, '');
  writeFileSync(doc, content, 'utf8');
  const findings = verifyCoverage({
    docPath: doc,
    decisionMatrixPath: DECISIONS,
    ruleRegistryPath: RULES,
  });
  assert.ok(
    findings.some(
      (item) => item.code === FINDING_CODES.MATRIX_ROW_MISSING && item.asset === 'operation:gaia',
    ),
  );
});

test('a lossy doors event row without a durable sink is reported', () => {
  const directory = tempDirectory();
  const doc = copyDocument(directory);
  const content = readFileSync(doc, 'utf8');
  const start = content.indexOf('## Appendix C — Event Coverage Matrix');
  const end = content.indexOf('## Appendix D —', start);
  const section = content
    .slice(start, end)
    .replace(/^\|\s*doors\s*\|.*$/m, '| doors | lossy broadcast only | none | none | none |');
  writeFileSync(doc, content.slice(0, start) + section + content.slice(end), 'utf8');
  const findings = verifyCoverage({
    docPath: doc,
    decisionMatrixPath: DECISIONS,
    ruleRegistryPath: RULES,
  });
  assert.ok(findings.some((item) => item.code === FINDING_CODES.EVENT_DURABILITY_MISSING));
});

test('a brand code branch is reported', () => {
  const directory = tempDirectory();
  const doc = copyDocument(directory);
// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
  appendToDocument(doc, 'if (brand === "x") { renderSpecial(); }');
  const findings = verifyConsistency({ docPath: doc, bannedPatternsPath: BANNED });
  assert.ok(findings.some((item) => item.code === FINDING_CODES.BANNED_PATTERN));
});

test('convenience-based process separation is reported', () => {
  const directory = tempDirectory();
  const doc = copyDocument(directory);
  appendToDocument(doc, 'Run a separate server for convenience.');
  const findings = verifyConsistency({ docPath: doc, bannedPatternsPath: BANNED });
  assert.ok(findings.some((item) => item.code === FINDING_CODES.BANNED_PATTERN));
});
