import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { enforceMandatoryRoles } from '../../../.claude/scripts/workspacify-expand/lib/integration.mjs';
import { ensureMandatoryRolesForTree } from '../../../.claude/scripts/workspacify-tree/run.mjs';
import { completePackages, makePackage } from '../../workspacify-expand/helpers/fixtures.mjs';

test('C002 a complete interface workspace passes the mandatory-role gate', () => {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  const result = enforceMandatoryRoles({ packages: completePackages(), prefix: 'doors', profile: { rust: true } });
  assert.equal(result.status, 'PASS');
  assert.deepEqual(result.missing, []);
});

test('C002 a missing role is self-healed and re-checked', () => {
  const packages = completePackages().filter((pkg) => pkg.name !== 'doors-mcp');
  let current = packages;
  const result = enforceMandatoryRoles({
    packages: current,
    prefix: 'doors',
    profile: { rust: true },
    apply: (plan) => {
      current = [...current, makePackage('pkg-0099', 'doors-mcp')];
      return current;
    },
    reload: () => current,
  });
  assert.equal(result.status, 'SELF_HEALED');
  assert.equal(result.after.ok, true);
});

test('C003 self-heal repeats until the role set is complete', () => {
  let current = completePackages().filter((pkg) => pkg.name !== 'doors-mcp' && pkg.name !== 'doors-a2a');
  const result = enforceMandatoryRoles({
    packages: current,
    prefix: 'doors',
    profile: { rust: true },
    apply: (plan) => {
      const role = plan.missing[0];
      current = [...current, makePackage(`pkg-${9000 + current.length}`, `doors-${role}`)];
      return current;
    },
    reload: () => current,
  });
  assert.equal(result.status, 'SELF_HEALED');
  assert.equal(result.iterations, 2);
});

test('C009 a non-interface workspace skips the gate', () => {
  const result = enforceMandatoryRoles({ packages: [makePackage('pkg-0001', 'alpha')], prefix: 'alpha' });
  assert.equal(result.status, 'SKIPPED');
});

test('C003 stage one self-heal appends the missing role to decisions', () => {
  const existing = completePackages().filter((pkg) => pkg.name !== 'doors-mcp');
  const decisions = {
    workspace: existing,
    tree: [{ name: 'crates', path: 'crates', kind: 'dir', children: existing.map((pkg) => ({ name: pkg.name, path: pkg.path, kind: 'dir', children: [] })) }],
    ownership: { entries: [] },
    dependencies: [],
    boundaries: [],
    adapters: { ports: [], databasePolicy: { applicable: false } },
    approvals: [],
    semantic_review: { status: 'APPROVED', statement: 'fixture', approver: 'test' },
  };
  const root = mkdtempSync(join(tmpdir(), 'workspacify-tree-role-'));
  const decisionsPath = join(root, 'workspacify', 'tree', 'DECISIONS.json');
  mkdirSync(join(root, 'workspacify', 'tree'), { recursive: true });

  const result = ensureMandatoryRolesForTree({ decisions, decisionsPath });
  assert.equal(result.status, 'SELF_HEALED');
  assert.equal(decisions.workspace.some((pkg) => pkg.name === 'doors-mcp'), true);
  assert.equal(decisions.tree[0].children.some((child) => child.name === 'doors-mcp'), true);
  assert.equal(['0', '3'].includes(String(decisions.law_scope.exitCode)), true);
});
