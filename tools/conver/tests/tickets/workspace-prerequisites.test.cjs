// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-506 --for-spec --no-implementation-order`.
'use strict';
// PX-506 @verifies C003
//
// A cross-package ticket cycle is a workspace fact, not a package-local miss.

const { test } = require('node:test');
const assert = require('node:assert/strict');

test('C003: a cross-package ticket cycle is detected by the workspace ticket graph', async () => {
  const { createCycleWorkspace } = await import('../conver-assist/support/cycle-workspace.mjs');
  const { detectWorkspaceTicketCycle } = await import('../../.claude/scripts/conver/assist/lib/cycle-adapters.mjs');
  const root = createCycleWorkspace({
    packages: [
      { id: 'pkg-1', path: 'packages/a', tickets: [{ title: 'A', prerequisites: [{ ticket: 'P0-1', package: 'pkg-2', kind: 'implementation' }] }] },
      { id: 'pkg-2', path: 'packages/b', tickets: [{ title: 'B', prerequisites: [{ ticket: 'P0-1', package: 'pkg-1', kind: 'implementation' }] }] },
    ],
  });
  try {
    const result = detectWorkspaceTicketCycle({ workspaceRoot: root });
    assert.equal(result.ok, false);
    assert.ok(result.findings.some((finding) => finding.code === 'PREREQUISITE_CYCLE'));
  } finally {
    const { cleanup } = await import('../conver-assist/support/workspace.mjs');
    cleanup(root);
  }
});

test('C003: a workspace without manifests falls back without a crash', async () => {
  const { createWorkspace, cleanup } = await import('../conver-assist/support/workspace.mjs');
  const { detectWorkspaceTicketCycle } = await import('../../.claude/scripts/conver/assist/lib/cycle-adapters.mjs');
  const root = createWorkspace();
  try {
    const result = detectWorkspaceTicketCycle({ workspaceRoot: root });
    assert.equal(result.ok, true);
    assert.equal(result.findings.length, 0);
  } finally {
    cleanup(root);
  }
});
