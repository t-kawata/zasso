import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ROLE_SUFFIXES,
  detectMandatoryRolePolicy,
  evaluateMandatoryRoles,
  roleSuffixOf,
} from '../../../.claude/scripts/workspacify-expand/lib/policy.mjs';
import { completePackages, makePackage } from '../helpers/fixtures.mjs';

test('C001 policy is enabled by profile, unit role, or an interface package', () => {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  assert.equal(ROLE_SUFFIXES.length, 9);
  assert.equal(detectMandatoryRolePolicy({ profile: { rust: true } }).enabled, true);
  assert.equal(detectMandatoryRolePolicy({ units: [{ role: 'rest' }] }).enabled, true);
  assert.equal(detectMandatoryRolePolicy({ packages: [makePackage('pkg-0001', 'doors-rest')] }).enabled, true);
  assert.equal(detectMandatoryRolePolicy({ packages: [] }).enabled, false);
  assert.deepEqual(
    detectMandatoryRolePolicy({ profile: { rust: true } }),
    detectMandatoryRolePolicy({ profile: { rust: true } }),
  );
});

test('C002 suffix matching is exact and prefix-aware', () => {
  assert.equal(roleSuffixOf('doors-core', 'doors'), 'core');
  assert.equal(roleSuffixOf('crystal-rest', 'crystal'), 'rest');
  assert.equal(roleSuffixOf('gaia-rest', 'gaia'), 'rest');
  assert.equal(roleSuffixOf('rest', 'doors'), null);
  assert.equal(roleSuffixOf('doors-core-extra', 'doors'), null);
  assert.equal(roleSuffixOf('doors-REST', 'doors'), null);
});

test('C002 missing, duplicate and conformance findings are explicit', () => {
  const packages = completePackages().filter((pkg) => pkg.name !== 'doors-mcp');
  packages.push(makePackage('pkg-0100', 'doors-rest'));
  const verdict = evaluateMandatoryRoles({ packages, prefix: 'doors' });
  assert.equal(verdict.missing.includes('mcp'), true);
  assert.equal(verdict.duplicates.some((entry) => entry.suffix === 'rest'), true);
  assert.equal(verdict.present.length + verdict.missing.length, 9);
  assert.equal(verdict.ok, false);
});

test('C002 conformance kind and runtime edge direction are enforced', () => {
  const packages = completePackages();
  const conformance = packages.find((pkg) => pkg.name === 'doors-conformance');
  const runtime = packages.find((pkg) => pkg.name === 'doors-rest');
  const badKind = packages.map((pkg) => (pkg.id === conformance.id ? { ...pkg, kind: 'production-library' } : pkg));
  assert.equal(evaluateMandatoryRoles({ packages: badKind, prefix: 'doors' }).invalidConformance.length, 1);
  const verdict = evaluateMandatoryRoles({
    packages,
    prefix: 'doors',
    edges: [{ from: runtime.id, to: conformance.id }],
  });
  assert.equal(verdict.runtimeConformanceEdges.length, 1);
  assert.equal(verdict.ok, false);
});
