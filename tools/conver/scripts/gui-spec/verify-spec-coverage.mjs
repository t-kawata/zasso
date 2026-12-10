import { FINDING_CODES } from './lib/finding-codes.mjs';
import {
  finding,
  readJson,
  readMarkdown,
  renderFinding,
  resolveInputPath,
} from './lib/spec-io.mjs';
import { printLine } from './lib/spec-io.mjs';

const REQUIRED_PARTS = [
  'Part 0 — Scope, Business Strategy, and Normative Language',
  'Part 1 — Deployment Topology and In-Process Composition',
  'Part 2 — Single RDB and LadyBugDB Database Set',
  'Part 3 — Gaia-Only Identity and Authority',
  'Part 4 — Common Crypto and Zero Avoidable Leakage',
  'Part 5 — Unified Operation Gateway',
  'Part 6 — App Event Fabric',
  'Part 7 — Surface Kernel',
  'Part 8 — Brand Packs and Capability Manifests',
  'Part 9 — Platform, Security, and Release',
  'Part 10 — Verification Gates and Zero-Gap Evidence',
  'Part 11 — Implementation Blueprint',
  'Part 12 — Wire Schemas',
  'Part 13 — Vertical Slices',
  'Part 14 — Implementation Map',
  'Part 15 — Acceptance and Operations',
  'Part 16 — Decisions Closed',
  'Part 17 — Implementation Closure and Corrections',
  'Part 18 — Upstream Pin Register and Start Conditions',
  'Appendix A — Frontend Reference Data',
  'Appendix B — Operation Coverage Matrix',
  'Appendix C — Event Coverage Matrix',
  'Appendix D — Identity Map and Rule Index',
  'Appendix F — File Manifest',
  'Appendix G — Type Index',
  'Appendix H — Command Index',
  'Appendix I — Traceability Matrix',
];

const REQUIRED_PHRASES = [
  'in-process',
  'single RDB',
  'LadyBugDB',
  'gaia',
  'Unified Operation Gateway',
  'App Event Fabric',
  'brand pack',
  'surface kernel',
  'exception ADR',
  'five-OS',
  'normative closure',
  'negative fixture',
  'Implementation Blueprint',
  'BUNDLE-MANIFEST',
  'AppStores',
  'OperationDescriptor',
  'EventEnvelope',
  'BrandPack',
  'CapabilityManifest',
  'Vertical Slice',
  'Traceability',
  'SystemOperationAdapter',
  'app_event_log',
  'Implementation Closure',
  'tenant_key',
  'event type registry',
  'app-server',
  'Makefile',
  'LocalStoreKeyGrant',
  'SealedKey',
  'Certainty',
  'retention class',
  'admin policy',
  'Pin register',
  'Upstream implementation prerequisites',
];

const OPERATION_SYSTEMS = ['loom', 'gaia', 'crystal', 'rtx', 'doors'];
const EVENT_SYSTEMS = ['loom', 'gaia', 'crystal', 'rtx', 'doors'];

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function normativeText(documentText) {
  const marker = documentText.indexOf('<!-- BEGIN NON-NORMATIVE APPENDIX E -->');
  return marker >= 0 ? documentText.slice(0, marker) : documentText;
}

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function withoutFences(text) {
  return text.replace(/```[\s\S]*?```/g, '');
}

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function lineOf(text, needle) {
  const index = text.indexOf(needle);
  return index < 0 ? 0 : text.slice(0, index).split('\n').length;
}

// [::TICKET::] PX-492 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-492 --for-spec --no-implementation-order`.
function sectionText(documentText, heading) {
  const lines = documentText.split('\n');
  const start = lines.findIndex(
    (line) => line.replace(/^#+\s+/, '').trim() === heading.trim(),
  );
  if (start < 0) return '';
  const section = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^##\s+/.test(lines[index])) break;
    section.push(lines[index]);
  }
  return section.join('\n');
}

export function verifyCoverage({ docPath, decisionMatrixPath, ruleRegistryPath }) {
  const documentText = readMarkdown(resolveInputPath(docPath));
  const normative = normativeText(documentText);
  const decisions = readJson(resolveInputPath(decisionMatrixPath));
  const rules = readJson(resolveInputPath(ruleRegistryPath));
  const findings = [];

  for (const part of REQUIRED_PARTS) {
    if (!normative.includes(part)) {
      findings.push(
        finding(
          FINDING_CODES.SECTION_MISSING,
          part,
          'required normative section is present',
          'section heading not found in the normative region',
          lineOf(documentText, part),
          `Add the heading "${part}" in the normative region.`,
        ),
      );
    }
  }

  for (const phrase of REQUIRED_PHRASES) {
    if (!normative.toLowerCase().includes(phrase.toLowerCase())) {
      findings.push(
        finding(
          FINDING_CODES.REQUIRED_PATTERN_MISSING,
          phrase,
          'required declaration is present',
          'declaration not found in the normative region',
          0,
          `State the required concept "${phrase}" explicitly.`,
        ),
      );
    }
  }

  for (const decision of decisions.decisions) {
    if (!new RegExp(`\\b${decision.id}\\b`).test(normative)) {
      findings.push(
        finding(
          FINDING_CODES.DECISION_MISSING,
          decision.id,
          'decision ID is present in the normative region',
          'decision ID not found',
          0,
          `Reference ${decision.id} in the decision table and its owning Part.`,
        ),
      );
    }
  }

  for (const rule of rules.rules) {
    if (!normative.includes(rule.id)) {
      findings.push(
        finding(
          FINDING_CODES.RULE_MISSING,
          rule.id,
          'rule ID is present in the normative region',
          'rule ID not found',
          0,
          `List ${rule.id} in Appendix D and its owning Part.`,
        ),
      );
    }
  }

  const operationSection = sectionText(documentText, 'Appendix B — Operation Coverage Matrix');
  const operationRows = new Set(
    [...operationSection.matchAll(/^\|\s*(loom|gaia|crystal|rtx|doors)\s*\|/gim)].map((match) =>
      match[1].toLowerCase(),
    ),
  );
  for (const system of OPERATION_SYSTEMS) {
    if (!operationRows.has(system)) {
      findings.push(
        finding(
          FINDING_CODES.MATRIX_ROW_MISSING,
          `operation:${system}`,
          'each of the five systems has an operation matrix row',
          `${system} table row not found in Appendix B`,
          0,
          `Add the ${system} row to Appendix B.`,
        ),
      );
    }
  }
  if (!/^\|\s*System\s*\|\s*Public operation surface\s*\|\s*GUI exposure\s*\|/im.test(operationSection)) {
    findings.push(
      finding(
        FINDING_CODES.MATRIX_COLUMN_MISSING,
        'operation:header',
        'the operation matrix header is System | Public operation surface | GUI exposure',
        'header row not found',
        0,
        'Restore the exact operation matrix header.',
      ),
    );
  }

  const eventSection = sectionText(documentText, 'Appendix C — Event Coverage Matrix');
  const eventRows = new Set(
    [...eventSection.matchAll(/^\|\s*(loom|gaia|crystal|rtx|doors)\s*\|/gim)].map((match) =>
      match[1].toLowerCase(),
    ),
  );
  for (const system of EVENT_SYSTEMS) {
    if (!eventRows.has(system)) {
      findings.push(
        finding(
          FINDING_CODES.MATRIX_ROW_MISSING,
          `event:${system}`,
          'each of the five systems has an event matrix row',
          `${system} table row not found in Appendix C`,
          0,
          `Add the ${system} row to Appendix C.`,
        ),
      );
    }
  }
  if (!/^\|\s*System\s*\|\s*Durable source\s*\|\s*Capture\s*\|\s*Retention\s*\|\s*Gap policy\s*\|/im.test(eventSection)) {
    findings.push(
      finding(
        FINDING_CODES.MATRIX_COLUMN_MISSING,
        'event:header',
        'the event matrix header is System | Durable source | Capture | Retention | Gap policy',
        'header row not found',
        0,
        'Restore the exact event matrix header.',
      ),
    );
  }
  const doorsEventRow = eventSection
    .split('\n')
    .find((line) => /^\|\s*doors\s*\|/i.test(line.trim()));
  if (doorsEventRow && /lossy/i.test(doorsEventRow) && !/durable sink|in-transaction/i.test(doorsEventRow)) {
    findings.push(
      finding(
        FINDING_CODES.EVENT_DURABILITY_MISSING,
        'event:doors',
        'doors has a durable in-transaction capture or an explicit gap policy',
        'doors row names only a lossy broadcast',
        0,
        'Require a commit-time durable sink and mark the native broadcast insufficient.',
      ),
    );
  }
  for (const column of ['System', 'Durable source', 'Capture', 'Retention', 'Gap policy']) {
    if (!eventSection.includes(column)) {
      findings.push(
        finding(
          FINDING_CODES.MATRIX_COLUMN_MISSING,
          `event:${column}`,
          'required event matrix column is present',
          'column not found in Appendix C',
          0,
          `Add the column "${column}" to Appendix C.`,
        ),
      );
    }
  }

  const identitySection = sectionText(documentText, 'Appendix D — Identity Map and Rule Index');
  const identityRows = new Set(
    [...identitySection.matchAll(/^\|\s*(gaia|loom|crystal|rtx|doors|brand)\s*\|/gim)].map((match) =>
      match[1].toLowerCase(),
    ),
  );
  for (const subject of ['gaia', 'loom', 'crystal', 'rtx', 'doors', 'brand']) {
    if (!identityRows.has(subject)) {
      findings.push(
        finding(
          FINDING_CODES.MATRIX_ROW_MISSING,
          `identity:${subject}`,
          'identity map covers gaia, four systems and a brand-none row',
          `${subject} table row not found in Appendix D`,
          0,
          `Add the ${subject} row to the identity map.`,
        ),
      );
    }
  }

  for (const declaration of [
    'shared connection',
    'migration',
    'prefix',
    'tenant',
    'backup',
    'encryption',
    'Operation Descriptor Registry',
    'dispatcher',
    'External',
    'Ops',
    'Admin',
    'Internal',
    'HostOnly',
    'source tap',
    'in-transaction',
    'snapshot barrier',
    'ReplayGap',
    'backpressure',
    'Tauri',
    'invariant',
    'variant',
    'data-only',
    'no code fork',
    'locale',
    'contrast',
    'rollback',
  ]) {
    if (!normative.toLowerCase().includes(declaration.toLowerCase())) {
      findings.push(
        finding(
          FINDING_CODES.REQUIRED_PATTERN_MISSING,
          declaration,
          'required declaration is present',
          'declaration not found in the normative region',
          0,
          `State the required concept "${declaration}" explicitly.`,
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
    console.error('usage: verify-spec-coverage.mjs --doc=<path> --decisions=<path> --rules=<path>');
    process.exit(2);
  }
  const findings = verifyCoverage({
    docPath: args.doc,
    decisionMatrixPath: args.decisions,
    ruleRegistryPath: args.rules,
  });
  for (const item of findings) console.error(renderFinding(item));
  printLine(JSON.stringify({ gate: 'coverage', findings: findings.length }));
  process.exit(findings.length === 0 ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
