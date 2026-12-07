// Skill isolation and required companion reference.
//
// The three remediation documents are build-time inputs under docs/. They are
// never a runtime dependency of either shipped skill. The companion
// fiveos-on-mac-okf is the opposite: it is the allowed and required knowledge
// plane.
//
// @verifies C001
// @verifies C015

import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { resolveOkfSkill } from '../scripts/okf.mjs';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const repoRoot = dirname(dirname(dirname(skillRoot)));

// The prohibition list is constructed, not stored as a literal path, so this
// policy test does not flag itself.
const FORBIDDEN = [
  ['fiveos', 'gates', 'ja.json'].join('-'),
  ['fiveos', 'okf', 'revision', '001.md'].join('-'),
  ['FIVEOS', 'SKILL', 'REMEDIATION', '001'].join('-'),
];

// The OKF update command mandates these provenance artifacts. They may record
// the revision input alias and hash; they are never runtime dependencies.
const PROVENANCE_ALLOWLIST = [
  /fiveos-on-mac-okf[/\\]source[/\\]manifest\.toml$/,
  /fiveos-on-mac-okf[/\\]source[/\\]input-ledger\.json$/,
  /fiveos-on-mac-okf[/\\]source[/\\]pre-okf-original\.json$/,
  /fiveos-on-mac-okf[/\\]source[/\\]source\.baseline\.md$/,
  /fiveos-on-mac-okf[/\\]source[/\\]source-view\.md$/,
  /fiveos-on-mac-okf[/\\]source[/\\]revisions[/\\]/,
  /fiveos-on-mac-okf[/\\]PRE-OKF-ORIGINAL\.md$/,
  // The canonical update renders this test to prove the cumulative v2 original;
  // it cites the revision alias as a build-time provenance fact, not a runtime
  // dependency.
  /fiveos-on-mac-okf[/\\]tests[/\\]source-rederivation\.test\.mjs$/,
  // The canonical update materializes the revision as knowledge concepts and
  // ledgers. The alias is provenance metadata for those artifacts, not a
  // runtime dependency on the remediation document.
  /fiveos-on-mac-okf[/\\]okf[/\\]pages[/\\]fiveos-okf-revision-001[/\\]/,
  /fiveos-on-mac-okf[/\\]source[/\\]concept-inventory\.json$/,
  /fiveos-on-mac-okf[/\\]source[/\\]coverage\.json$/,
  /fiveos-on-mac-okf[/\\]source[/\\]revision[/\\]/,
];

function isProvenance(path) {
  const normalized = path.split('\\').join('/');
  return PROVENANCE_ALLOWLIST.some((pattern) => pattern.test(normalized));
}

function listFiles(root) {
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else files.push(path);
    }
  };
  walk(root);
  return files;
}

function scanSkill(root) {
  const violations = [];
  for (const path of listFiles(root)) {
    if (isProvenance(path)) continue;
    let stat;
    try {
      stat = statSync(path);
    } catch {
      continue;
    }
    if (!stat.isFile() || stat.size > 2_000_000) continue;
    let content;
    try {
      content = readFileSync(path, 'utf8');
    } catch {
      continue;
    }
    for (const name of FORBIDDEN) {
      if (content.includes(name)) {
        violations.push(`${relative(repoRoot, path)}: ${name}`);
      }
    }
  }
  return violations;
}

test('C001: no shipped skill file references a remediation document', () => {
  const violations = [
    ...scanSkill(join(repoRoot, '.claude/skills/fiveos-on-mac')),
    ...scanSkill(join(repoRoot, '.claude/skills/fiveos-on-mac-okf')),
  ];
  assert.deepEqual(violations, []);
});

test('C015: the companion OKF skill is referenced and resolvable', () => {
  const skill = readFileSync(join(skillRoot, 'SKILL.md'), 'utf8');
  assert.match(skill, /fiveos-on-mac-okf/);
  const resolved = resolveOkfSkill({ env: {}, skillRoot });
  assert.equal(resolved.path.endsWith('fiveos-on-mac-okf'), true);
  assert.match(readFileSync(join(skillRoot, 'scripts/okf.mjs'), 'utf8'), /fiveos-on-mac-okf/);
});
