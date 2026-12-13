// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-506 --for-spec --no-implementation-order`.
// PX-506 @verifies C003 C004
//
// The workspace ticket graph is the authority for a cross-package cycle.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildStageGraph,
  detectWorkspaceTicketCycle,
} from '../../.claude/scripts/conver/assist/lib/cycle-adapters.mjs';
import { cleanup } from '../conver-assist/support/workspace.mjs';
import { crossPackageCycleWorkspace } from '../conver-assist/support/cycle-workspace.mjs';

test('C003: the workspace ticket graph returns the cycle and its edges', () => {
  const root = crossPackageCycleWorkspace();
  try {
    const graph = buildStageGraph('split', { workspaceRoot: root });
    assert.equal(graph.nodes.length, 2);
    assert.equal(graph.edges.length, 2);
    const result = detectWorkspaceTicketCycle({ workspaceRoot: root });
    assert.equal(result.ok, false);
    assert.ok(result.findings[0].message.includes('pkg-1:P0-1'));
  } finally {
    cleanup(root);
  }
});

test('C004: an acyclic workspace ticket graph is ok', () => {
  const root = crossPackageCycleWorkspace();
  try {
    const graph = buildStageGraph('split', { workspaceRoot: root });
    const first = graph.edges[0];
    graph.edges = graph.edges.filter((edge) => edge !== first);
    const result = detectWorkspaceTicketCycle({ workspaceRoot: root, graph });
    assert.equal(result.ok, true);
  } finally {
    cleanup(root);
  }
});
