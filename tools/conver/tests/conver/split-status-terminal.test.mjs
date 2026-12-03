// split-status-terminal.test.mjs — the status updater refuses an out-of-order final step.
//
// C005: completion requires every recorded step to be done. The failure prints
// the seven-field diagnostic and writes nothing; the reset-and-close path then
// completes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SPLIT = join(ROOT, '.claude', 'scripts', 'rfc-graph', 'update-split-step-status.js');
const GRAPHIFY = join(ROOT, '.claude', 'scripts', 'rfc-graph', 'update-step-status.js');

const SPLIT_STEPS = {
  '0-1': 'done',
  '0-2': 'done',
  1: 'done',
  2: 'done',
  3: 'done',
  '4-1': 'done',
  '4-2': 'done',
  '5-1': 'running',
  '5-2': 'pending',
  '5-3': 'pending',
  6: 'pending',
};

// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
function writeStatus(directory, steps, currentStep) {
  const path = join(directory, 'RFC-SPLIT-Status.json');
  writeFileSync(path, JSON.stringify({
    sourceFile: 'RFC.md',
    graphFile: 'RFC-GRAPH.json',
    currentStep,
    steps,
  }, null, 2));
  return path;
}

// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
function run(script, statusPath, subcommand, step) {
  return spawnSync('node', [script, `--status=${statusPath}`, subcommand, step], {
    encoding: 'utf8',
  });
}

test('C005: end-step 6 refuses while 5-1..5-3 are not done and writes nothing', () => {
  const directory = mkdtempSync(join(tmpdir(), 'px484-split-'));
  try {
    const statusPath = writeStatus(directory, { ...SPLIT_STEPS }, '5-1');
    const result = run(SPLIT, statusPath, 'end-step', '6');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /^\[ERROR\] SPLIT_STEPS_INCOMPLETE/m);
    assert.match(result.stdout, /Problem:/);
    assert.match(result.stdout, /Cause:/);
    assert.match(result.stdout, /Why:/);
    assert.match(result.stdout, /Remedy: run reset-to-step 5-1/);
    assert.match(result.stdout, /Recheck:/);
    const persisted = JSON.parse(readFileSync(statusPath, 'utf8'));
    assert.equal(persisted.steps['6'], 'pending');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('C005: start-step 6 refuses while a prior step is not done', () => {
  const directory = mkdtempSync(join(tmpdir(), 'px484-split-'));
  try {
    const statusPath = writeStatus(directory, { ...SPLIT_STEPS }, '5-1');
    const result = run(SPLIT, statusPath, 'start-step', '6');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /SPLIT_STEPS_INCOMPLETE/);
    const persisted = JSON.parse(readFileSync(statusPath, 'utf8'));
    assert.equal(persisted.currentStep, '5-1');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('C005: the reset-and-close path then completes end-step 6', () => {
  const directory = mkdtempSync(join(tmpdir(), 'px484-split-'));
  try {
    const closed = { ...SPLIT_STEPS, '5-1': 'done', '5-2': 'done', '5-3': 'done' };
    const statusPath = writeStatus(directory, closed, '6');
    const result = run(SPLIT, statusPath, 'end-step', '6');
    assert.equal(result.status, 0);
    const persisted = JSON.parse(readFileSync(statusPath, 'utf8'));
    assert.equal(persisted.steps['6'], 'done');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('C005: the graphify updater applies the same final-step gate', () => {
  const directory = mkdtempSync(join(tmpdir(), 'px484-graphify-'));
  try {
    const statusPath = join(directory, 'RFC-GRAPHIFY-Status.json');
    writeFileSync(statusPath, JSON.stringify({
      sourceFile: 'RFC.md',
      graphFile: 'RFC-GRAPH.json',
      currentStep: 4,
      steps: { 0: 'done', 1: 'done', 2: 'done', 3: 'done', 4: 'pending', 5: 'pending' },
    }, null, 2));
    const refused = run(GRAPHIFY, statusPath, 'end-step', '5');
    assert.equal(refused.status, 1);
    assert.match(refused.stdout, /GRAPHIFY_STEPS_INCOMPLETE/);
    assert.match(refused.stdout, /Remedy: run reset-to-step 4/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
