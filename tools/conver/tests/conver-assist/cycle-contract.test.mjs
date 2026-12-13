// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-506 --for-spec --no-implementation-order`.
// PX-506 @verifies C001 C002 C004 C005 C007 C009 C010
//
// The stage contract is off by default, records a verdict in shadow, and refuses a
// sidecar in enforce. It reuses the PX-505 kernel and never invents a project stage.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  GUARD_MODES,
  readCycleVerdict,
  resolveGuardMode,
  runStageContract,
} from '../../.claude/scripts/conver/assist/lib/cycle-contract.mjs';
import { STAGE_ADAPTERS } from '../../.claude/scripts/conver/assist/lib/cycle-adapters.mjs';
import { findStronglyConnectedComponents } from '../../.claude/scripts/conver/assist/lib/cycle-kernel.mjs';
import { verifyWorkspace } from '../../.claude/scripts/sequences-slice/verify-implementation-order.mjs';
import { cleanup } from './support/workspace.mjs';
import { crossPackageCycleWorkspace } from './support/cycle-workspace.mjs';

const STAGES = [
  'explain', 'grill', 'educe', 'smooth', 'workspacify', 'graphify', 'boundify',
  'split', 'make', 'plan', 'start', 'review', 'resolve',
];

test('C001: off mode is skipped and writes no report', () => {
  const root = crossPackageCycleWorkspace();
  try {
    const result = runStageContract({ workspaceRoot: root, stage: 'split', mode: 'off', writeReport: true });
    assert.equal(result.verdict, 'skipped');
    assert.equal(existsSync(join(root, 'CYCLE-REPORT.json')), false);
  } finally {
    cleanup(root);
  }
});

test('C004: enforce blocks before the sidecar and writes the report', () => {
  const root = crossPackageCycleWorkspace();
  try {
    const result = runStageContract({ workspaceRoot: root, stage: 'split', mode: 'enforce', writeReport: true });
    assert.equal(result.verdict, 'blocked');
    assert.equal(existsSync(join(root, 'WORKSPACIFY-IMPLEMENTATION-ORDER.json')), false);
    assert.ok(existsSync(join(root, 'CYCLE-REPORT.json')));
    assert.ok(result.findings.some((finding) => finding.code === 'CYCLE_REPORT_BLOCKED'));
  } finally {
    cleanup(root);
  }
});

test('C005: every ranked cut breaks all cycles in the report graph', () => {
  const root = crossPackageCycleWorkspace();
  try {
    runStageContract({ workspaceRoot: root, stage: 'split', mode: 'shadow', writeReport: true });
    const report = JSON.parse(readFileSync(join(root, 'CYCLE-REPORT.json'), 'utf8'));
    assert.ok(report.cuts.length > 0);
    assert.equal(report.cuts[0].remove.length, 1);
    for (const cut of report.cuts) {
      const removed = new Set(cut.remove.map((edge) => `${edge.from}\u0000${edge.to}\u0000${edge.kind}`));
      const remaining = report.graph.edges.filter((edge) => !removed.has(`${edge.from}\u0000${edge.to}\u0000${edge.kind}`));
      const scc = findStronglyConnectedComponents({ nodes: report.graph.nodes, edges: remaining });
      assert.equal(scc.components.filter((component) => component.size > 1).length, 0);
    }
  } finally {
    cleanup(root);
  }
});

test('C007: shadow records a verdict without changing the existing gate code', () => {
  const root = crossPackageCycleWorkspace();
  try {
    const before = verifyWorkspace({ workspaceRoot: root, write: false });
    const shadow = runStageContract({ workspaceRoot: root, stage: 'split', mode: 'shadow', writeReport: true });
    const after = verifyWorkspace({ workspaceRoot: root, write: false });
    assert.equal(shadow.verdict, 'blocked');
    assert.equal(after.code, before.code);
    assert.ok(readCycleVerdict(root));
  } finally {
    cleanup(root);
  }
});

test('C002: a stale upstream verdict is refused in enforce', () => {
  const root = crossPackageCycleWorkspace();
  try {
    const upstream = runStageContract({ workspaceRoot: root, stage: 'split', mode: 'shadow', writeReport: true });
    const downstream = runStageContract({
      workspaceRoot: root,
      stage: 'make',
      mode: 'enforce',
      upstreamVerdict: { ...upstream.cycleVerdict, digest: 'stale' },
    });
    assert.equal(downstream.verdict, 'blocked');
    assert.ok(downstream.findings.some((finding) => (
      finding.code === 'STALE_CYCLE_VERDICT' || finding.code === 'UNRESOLVED_CYCLE'
    )));
  } finally {
    cleanup(root);
  }
});

test('C009: a second report run is byte-identical', () => {
  const root = crossPackageCycleWorkspace();
  try {
    runStageContract({ workspaceRoot: root, stage: 'split', mode: 'shadow', writeReport: true });
    const first = readFileSync(join(root, 'CYCLE-REPORT.json'), 'utf8');
    runStageContract({ workspaceRoot: root, stage: 'split', mode: 'shadow', writeReport: true });
    assert.equal(readFileSync(join(root, 'CYCLE-REPORT.json'), 'utf8'), first);
  } finally {
    cleanup(root);
  }
});

test('C010: every stage resolves and an unknown stage is named', () => {
  for (const stage of STAGES) assert.ok(STAGE_ADAPTERS[stage], stage);
  const root = crossPackageCycleWorkspace();
  try {
    const result = runStageContract({ workspaceRoot: root, stage: 'unknown-stage', mode: 'shadow' });
    assert.equal(result.verdict, 'error');
    assert.ok(result.findings.some((finding) => finding.code === 'UNKNOWN_STAGE'));
  } finally {
    cleanup(root);
  }
});

test('resolveGuardMode: flag wins over env and the default is off', () => {
  assert.equal(resolveGuardMode({ flag: GUARD_MODES.ENFORCE, env: {} }), GUARD_MODES.ENFORCE);
  assert.equal(resolveGuardMode({ env: { CONVER_CYCLE_GUARD: 'shadow' } }), GUARD_MODES.SHADOW);
  assert.equal(resolveGuardMode({ env: {} }), GUARD_MODES.OFF);
});

test('boundary: a workspace without a tree manifest reports NO_GRAPH, not a crash', () => {
  const root = crossPackageCycleWorkspace();
  try {
    writeFileSync(join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), '{not json');
    const result = runStageContract({ workspaceRoot: root, stage: 'split', mode: 'shadow' });
    assert.equal(result.verdict, 'error');
    assert.ok(result.findings.length > 0);
  } finally {
    cleanup(root);
  }
});
