import { test } from 'node:test';
import assert from 'node:assert/strict';

import { enforcePersistenceMatrix } from '../../../.claude/scripts/workspacify-expand/lib/integration.mjs';
import { detectPersistencePolicy } from '../../../.claude/scripts/workspacify-expand/lib/persistence-policy.mjs';
import { nonRelationalWorkspace } from '../helpers/fixtures.mjs';

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
test('C001 a KVS workspace is skipped and receives no SQL package', () => {
  const { packages, databasePolicy } = nonRelationalWorkspace();
  const policy = detectPersistencePolicy({ databasePolicy, packages });
  assert.equal(policy.enabled, false);
  let applied = false;
  const result = enforcePersistenceMatrix({
    packages,
    databasePolicy,
    apply: () => { applied = true; },
    reload: () => packages,
  });
  assert.equal(result.status, 'SKIPPED');
  assert.equal(applied, false);
});

test('C001 a LadyBugDB or document store is not coerced into the matrix', () => {
  const { packages, databasePolicy } = nonRelationalWorkspace();
  const graph = {
    packages: packages.map((pkg) => ({ ...pkg, engine_model: 'graph' })),
    databasePolicy: { ...databasePolicy, domain_store: 'non-relational' },
  };
  const policy = detectPersistencePolicy({ databasePolicy: graph.databasePolicy, packages: graph.packages });
  assert.equal(policy.enabled, false);
  assert.equal(enforcePersistenceMatrix({ packages: graph.packages, databasePolicy: graph.databasePolicy }).status, 'SKIPPED');
});
