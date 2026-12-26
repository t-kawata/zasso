// PX-537 C006 — one shared fullyCrystallized predicate and display token.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  evaluateFullyCrystallized,
  formatCrystalDisplayToken,
  readCrystalDisplayState,
  readCrystalDisplayToken,
} from '../../../.claude/scripts/workspacify-order/lib/crystal-completion.mjs';
import { writeCrystalPackage } from '../helpers/crystal-package.mjs';

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function fixture(t, options = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'px537-completion-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  writeCrystalPackage(directory, options);
  return directory;
}

test('C006 a fresh endpoint-ready residue-free package is fully crystallized', (t) => {
  const directory = fixture(t);
  const state = evaluateFullyCrystallized({ packageDirectory: directory });
  assert.equal(state.fullyCrystallized, true);
  assert.equal(state.token, '💎');
  assert.equal(readCrystalDisplayToken(directory), '💎');
  assert.ok(Number.isFinite(state.completedAt));
});

test('C006 amend-added non-terminal tickets demote the display token to C?', (t) => {
  const directory = fixture(t, { ticketStatus: 'todo' });
  const state = readCrystalDisplayState(directory);
  assert.equal(state.rawToken, '💎');
  assert.equal(state.fullyCrystallized, false);
  assert.equal(state.token, 'C?');
  assert.equal(state.completedAt, null);
});

test('C006 stale or endpoint-missing packages never display the diamond', (t) => {
  const staleDirectory = fixture(t, { staleAfterDigest: true });
  assert.equal(readCrystalDisplayToken(staleDirectory), 'C?');
  assert.equal(readCrystalDisplayState(staleDirectory).fullyCrystallized, false);

  const missingBoundaryDirectory = fixture(t, { writeBoundary: false });
  assert.equal(readCrystalDisplayToken(missingBoundaryDirectory), 'C?');
});

test('C006 raw token vocabulary is preserved for non-gem cases', (t) => {
  const residueDirectory = fixture(t, { readme: '# Package\n<::README-RESIDUE::>\n', runs: 3 });
  assert.equal(readCrystalDisplayToken(residueDirectory), 'C3');
  assert.equal(evaluateFullyCrystallized({ packageDirectory: residueDirectory }).fullyCrystallized, false);

  const absentDirectory = mkdtempSync(join(tmpdir(), 'px537-absent-'));
  t.after(() => rmSync(absentDirectory, { recursive: true, force: true }));
  assert.equal(readCrystalDisplayToken(absentDirectory), '--');
});

test('C006 display formatter maps raw complete to C? until fullyCrystallized', () => {
  assert.equal(formatCrystalDisplayToken({ rawToken: '💎', fullyCrystallized: true }), '💎');
  assert.equal(formatCrystalDisplayToken({ rawToken: '💎', fullyCrystallized: false }), 'C?');
  assert.equal(formatCrystalDisplayToken({ rawToken: 'C3', fullyCrystallized: false }), 'C3');
  assert.equal(formatCrystalDisplayToken({ rawToken: '--', fullyCrystallized: false }), '--');
  assert.equal(formatCrystalDisplayToken({ rawToken: 'C?', fullyCrystallized: false }), 'C?');
});
