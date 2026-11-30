import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  acquireWorkspaceLock,
  readJournal,
  releaseWorkspaceLock,
  startExtensionTransaction,
} from '../../../.claude/scripts/workspacify-expand/lib/transaction.mjs';

// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
function workspace() {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-expand-tx-'));
  writeFileSync(join(root, 'existing.txt'), 'before\n');
  return root;
}

test('C005 apply writes only planned files and leaves existing bytes alone', () => {
  const root = workspace();
  const lock = acquireWorkspaceLock(root, 'plan-hash');
  const transaction = startExtensionTransaction({
    workspaceRoot: root,
    plan: {
      planHash: 'plan-hash',
      writes: [
        { path: 'crates/doors-mcp/RFC-SEED.md', content: 'seed\n' },
        { path: 'extensions/plan.json', content: '{}\n' },
      ],
    },
  });
  transaction.apply();
  assert.equal(readFileSync(join(root, 'existing.txt'), 'utf8'), 'before\n');
  assert.equal(readFileSync(join(root, 'crates/doors-mcp/RFC-SEED.md'), 'utf8'), 'seed\n');
  assert.equal(readJournal(root).state, 'committed');
  releaseWorkspaceLock(root, lock);
});

test('C005 injected write failure rolls back every touched path', () => {
  const root = workspace();
  const before = readFileSync(join(root, 'existing.txt'), 'utf8');
  const transaction = startExtensionTransaction({
    workspaceRoot: root,
    plan: {
      planHash: 'plan-hash',
      writes: [
        { path: 'crates/doors-mcp/RFC-SEED.md', content: 'seed\n' },
        { path: 'crates/doors-a2a/RFC-SEED.md', content: 'seed\n' },
      ],
    },
  });
  assert.throws(() => transaction.apply({ failAt: 1 }), /INJECTED_WRITE_FAILURE/);
  assert.equal(readFileSync(join(root, 'existing.txt'), 'utf8'), before);
  assert.equal(existsSync(join(root, 'crates/doors-mcp/RFC-SEED.md')), false);
  assert.equal(readJournal(root).state, 'rolledback');
});

test('C005 the workspace lock is exclusive', () => {
  const root = workspace();
  const lock = acquireWorkspaceLock(root, 'plan-hash');
  assert.throws(() => acquireWorkspaceLock(root, 'other-plan'), /WORKSPACE_LOCKED/);
  releaseWorkspaceLock(root, lock);
  assert.doesNotThrow(() => {
    const next = acquireWorkspaceLock(root, 'next-plan');
    releaseWorkspaceLock(root, next);
  });
});
