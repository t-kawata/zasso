// PX-481 @verifies C009 @verifies C010
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { REQUIRED_GATE_NAMES } from '../../.claude/scripts/grill-me-for-rfc/complete-run.js';
import { writeCompletionReceipt } from '../../.claude/scripts/grill-me-for-rfc/completion-receipt.js';

const PROJECT_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const UPDATE_STATUS = join(PROJECT_ROOT, '.claude/scripts/grill-me-for-rfc/update-status.js');

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function makeGrillDir({ state, reviewLoopCount }) {
  const directory = mkdtempSync(join(tmpdir(), 'px481-update-status-'));
  writeFileSync(join(directory, 'Status.json'), JSON.stringify({
    state,
    researchPath: 'x',
    materialPaths: [],
    rfcPath: 'x',
    rfcDir: 'x',
    reviewLoopCount,
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  }, null, 2));
  writeFileSync(join(directory, 'DesignTree.json'), JSON.stringify({
    version: 1,
    updatedAt: '2026-12-01T00:00:00.000Z',
    nodes: [],
  }, null, 2));
  writeFileSync(join(directory, 'CheckList.md'), '# RFC 要件チェックリスト\n', 'utf8');
  return directory;
}

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function validReceipt(directory) {
  writeCompletionReceipt(directory, REQUIRED_GATE_NAMES.map((name) => ({ name, exitCode: 0 })));
}

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function runSetStateDone(directory) {
  return spawnSync(process.execPath, [UPDATE_STATUS, directory, 'set-state', 'DONE'], { encoding: 'utf8' });
}

test('C009: an invalid proposed Status is refused before it is written', () => {
  const directory = makeGrillDir({ state: 'REVIEWING', reviewLoopCount: -1 });
  try {
    validReceipt(directory);
    const statusPath = join(directory, 'Status.json');
    const before = readFileSync(statusPath);

    const result = runSetStateDone(directory);

    assert.equal(result.status, 1);
    assert.equal(readFileSync(statusPath).equals(before), true);
    assert.equal(JSON.parse(before).state, 'REVIEWING');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('C010: DONE without a completion receipt is refused unchanged', () => {
  const directory = makeGrillDir({ state: 'REVIEWING', reviewLoopCount: 0 });
  try {
    const statusPath = join(directory, 'Status.json');
    const before = readFileSync(statusPath);

    const result = runSetStateDone(directory);

    assert.equal(result.status, 1);
    assert.match(result.stderr, /COMPLETION_RECEIPT_MISSING/);
    assert.equal(readFileSync(statusPath).equals(before), true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
