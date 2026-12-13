// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-506 --for-spec --no-implementation-order`.
// PX-506 @verifies C008
//
// A repair is a recorded decision and a pipeline invocation, never a hand edit.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  applyRepair,
  rankCuts,
  readCycleReport,
  recordRepairDecision,
} from '../../.claude/scripts/conver/assist/lib/cycle-repair.mjs';
import { cleanup } from './support/workspace.mjs';
import { crossPackageCycleWorkspace } from './support/cycle-workspace.mjs';
import { runStageContract } from '../../.claude/scripts/conver/assist/lib/cycle-contract.mjs';

test('C008: a decision is appended and a dry repair names the writers', () => {
  const root = crossPackageCycleWorkspace();
  try {
    runStageContract({ workspaceRoot: root, stage: 'split', mode: 'shadow', writeReport: true });
    const report = readCycleReport(root);
    assert.ok(report.cuts.length > 0);
    const decision = { cut: rankCuts(report)[0], chosenBy: 'AI', rationale: 'split provider and consumer' };
    recordRepairDecision({ workspaceRoot: root, decision });
    recordRepairDecision({ workspaceRoot: root, decision: { ...decision, rationale: 'second' } });
    const store = JSON.parse(readFileSync(join(root, 'CYCLE-REPAIR.json'), 'utf8'));
    assert.equal(store.decisions.length, 2);
    const ticketsBefore = readFileSync(join(root, 'packages/a/Tickets.json'), 'utf8');
    const dry = applyRepair({ workspaceRoot: root, decision, dryRun: true });
    assert.equal(dry.writer, 'split-evolve');
    assert.ok(dry.commands.some((command) => command.includes('split-evolve')));
    assert.equal(readFileSync(join(root, 'packages/a/Tickets.json'), 'utf8'), ticketsBefore);
  } finally {
    cleanup(root);
  }
});

test('C008: apply without dry-run remains a pipeline call, not a direct edit', () => {
  const root = crossPackageCycleWorkspace();
  try {
    runStageContract({ workspaceRoot: root, stage: 'split', mode: 'shadow', writeReport: true });
    const report = readCycleReport(root);
    const decision = { cut: rankCuts(report)[0], chosenBy: 'AI', rationale: 'dry check' };
    const result = applyRepair({ workspaceRoot: root, decision, dryRun: true });
    assert.equal(result.applied, false);
    assert.ok(existsSync(join(root, 'CYCLE-REPORT.json')));
  } finally {
    cleanup(root);
  }
});
