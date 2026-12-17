// PX-366 @verifies C001 @verifies C002
// PX-432 @verifies C006
// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { writeWorkspace } from './fixtures.mjs';
import {
  HISTORY_FILE_NAME,
  HISTORY_STAGES,
  appendHistoryRecord,
  readHistoryFile,
  validateHistoryRecord,
} from '../../.claude/scripts/conver/progress-gif/history.js';
import { STAGE_ORDER } from '../../.claude/scripts/conver/progress-gif/loop.js';
import {
  resolveWorkspaceRoot,
  resolvePackageId,
  resolveHistoryStartDir,
  parseArgs,
  recordStart,
  recordFinish,
  withRunHistory,
} from '../../.claude/scripts/conver/run-history.js';

const AT_START = '2026-11-04T12:00:00.000Z';
const AT_FINISH = '2026-11-04T12:01:00.000Z';

/** One package whose directory exists, so the history path can be written. */
// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function createRoot() {
  return writeWorkspace({
    packages: [{ id: 'pkg-1', path: 'pkg-1' }],
    files: { 'pkg-1/.keep': '' },
  });
}

// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
function startRecord(overrides = {}) {
  return {
    v: 1,
    runId: 'run-1',
    event: 'start',
    command: 'drill-rfc-down',
    stage: 'drill',
    packageId: 'pkg-1',
    at: AT_START,
    ...overrides,
  };
}

// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
function finishRecord(overrides = {}) {
  return startRecord({
    event: 'finish',
    status: 'COMPLETE',
    addedTicketKeys: ['PX-401'],
    at: AT_FINISH,
    ...overrides,
  });
}

test('C001 append: one start and one finish are readable and the duplicate event is skipped', () => {
  const root = createRoot();
  const file = path.join(root, 'pkg-1', HISTORY_FILE_NAME);

  appendHistoryRecord(path.join(root, 'pkg-1'), startRecord());
  appendHistoryRecord(path.join(root, 'pkg-1'), startRecord());
  appendHistoryRecord(path.join(root, 'pkg-1'), finishRecord());

  const { records, warnings } = readHistoryFile(file);

  assert.equal(warnings.length, 0);
  assert.equal(records.length, 2);
  assert.equal(records[0].runId, 'run-1');
  assert.equal(records[0].event, 'start');
  assert.equal(records[1].event, 'finish');
  assert.equal(records[1].status, 'COMPLETE');
  assert.deepEqual(records[1].addedTicketKeys, ['PX-401']);
});

test('C001 boundary: appending keeps every existing byte and adds one newline-terminated line', () => {
  const root = createRoot();
  const file = path.join(root, 'pkg-1', HISTORY_FILE_NAME);
  appendHistoryRecord(path.join(root, 'pkg-1'), startRecord());
  const before = fs.readFileSync(file);

  appendHistoryRecord(path.join(root, 'pkg-1'), finishRecord());
  const after = fs.readFileSync(file);

  assert.ok(after.subarray(0, before.length).equals(before));
  assert.equal(after.toString('utf8').trimEnd().split('\n').length, 2);
});

test('C002 error: a malformed line is skipped with its line number and valid records survive', () => {
  const root = createRoot();
  const file = path.join(root, 'pkg-1', HISTORY_FILE_NAME);
  fs.writeFileSync(file, [
    JSON.stringify(startRecord()),
    'not-json',
    JSON.stringify(finishRecord()),
  ].join('\n') + '\n');

  const { records, warnings } = readHistoryFile(file);

  assert.equal(records.length, 2);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /line 2/);
  assert.doesNotThrow(() => readHistoryFile(file));
});

test('C002 error: an unknown stage is a warning, not an exception', () => {
  const root = createRoot();
  const file = path.join(root, 'pkg-1', HISTORY_FILE_NAME);
  fs.writeFileSync(file, JSON.stringify(startRecord({ stage: 'not-a-stage' })) + '\n');

  const { records, warnings } = readHistoryFile(file);

  assert.equal(records.length, 0);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /unknown stage/);
});

test('C001 boundary: a record over 4096 bytes is refused with a warning', () => {
  const root = createRoot();
  const huge = finishRecord({ addedTicketKeys: Array.from({ length: 500 }, (_, index) => `PX-${index}`) });

  const result = appendHistoryRecord(path.join(root, 'pkg-1'), huge);

  assert.equal(result.ok, false);
  assert.match(result.warning, /4096/);
});

test('resolveWorkspaceRoot finds the manifest above a nested package directory', () => {
  const root = createRoot();

  assert.equal(resolveWorkspaceRoot(path.join(root, 'pkg-1')), root);
  assert.equal(resolveWorkspaceRoot(root), root);
});

test('resolvePackageId matches the tree path and returns null at the workspace root', () => {
  const root = createRoot();

  assert.equal(resolvePackageId(root, path.join(root, 'pkg-1')), 'pkg-1');
  assert.equal(resolvePackageId(root, root), null);
});

test('recordFinish pairs with the latest unmatched start of the same command and package', () => {
  const root = createRoot();
  recordStart({ root, cwd: path.join(root, 'pkg-1'), command: 'drill-rfc-down', stage: 'drill' });
  recordFinish({
    root,
    cwd: path.join(root, 'pkg-1'),
    command: 'drill-rfc-down',
    stage: 'drill',
    status: 'COMPLETE',
    addedTicketKeys: ['PX-401'],
  });

  const { records } = readHistoryFile(path.join(root, 'pkg-1', HISTORY_FILE_NAME));
  const starts = records.filter((record) => record.event === 'start');
  const finishes = records.filter((record) => record.event === 'finish');

  assert.equal(starts.length, 1);
  assert.equal(finishes.length, 1);
  assert.equal(finishes[0].runId, starts[0].runId);
  assert.deepEqual(finishes[0].addedTicketKeys, ['PX-401']);
});

test('recordFinish without a start creates a standalone finish', () => {
  const root = createRoot();
  recordFinish({
    root,
    cwd: path.join(root, 'pkg-1'),
    command: 'drill-rfc-down',
    stage: 'drill',
    status: 'BLOCKED_PREREQUISITE',
  });

  const { records } = readHistoryFile(path.join(root, 'pkg-1', HISTORY_FILE_NAME));

  assert.equal(records.length, 1);
  assert.equal(records[0].event, 'finish');
  assert.equal(records[0].status, 'BLOCKED_PREREQUISITE');
});

test('recordStart never throws when the history path is not writable', () => {
  const root = createRoot();
  const historyPath = path.join(root, 'pkg-1', HISTORY_FILE_NAME);
  fs.mkdirSync(historyPath);

  const result = recordStart({
    root,
    cwd: path.join(root, 'pkg-1'),
    command: 'drill-rfc-down',
    stage: 'drill',
  });

  assert.equal(result.ok, false);
  assert.match(result.warning, /history/);
});

test('withRunHistory records one start and one COMPLETE finish around the work', async () => {
  const root = createRoot();
  const result = await withRunHistory({
    root,
    cwd: path.join(root, 'pkg-1'),
    command: 'smooth-sequences',
    stage: 'smooth',
    exitHook: false,
  }, () => 0);

  const { records } = readHistoryFile(path.join(root, 'pkg-1', HISTORY_FILE_NAME));

  assert.equal(result, 0);
  assert.equal(records.filter((record) => record.event === 'start').length, 1);
  assert.equal(records.filter((record) => record.event === 'finish')[0].status, 'COMPLETE');
});

test('withRunHistory records BLOCKED_PREREQUISITE when the work throws', async () => {
  const root = createRoot();

  await assert.rejects(
    withRunHistory({
      root,
      cwd: path.join(root, 'pkg-1'),
      command: 'smooth-sequences',
      stage: 'smooth',
      exitHook: false,
    }, () => { throw new Error('refused'); }),
    /refused/,
  );

  const { records } = readHistoryFile(path.join(root, 'pkg-1', HISTORY_FILE_NAME));

  assert.equal(records.filter((record) => record.event === 'finish')[0].status, 'BLOCKED_PREREQUISITE');
});

// [::TICKET::] PX-432 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-432 --for-spec --no-implementation-order`.
test('HISTORY_STAGES keeps the same vocabulary as STAGE_ORDER', () => {
  assert.deepEqual(HISTORY_STAGES, STAGE_ORDER);
});

test('an amend finish is accepted and written to the named package history', () => {
  const root = createRoot();
  const cwd = path.join(root, 'pkg-1');

  assert.equal(recordStart({ root, cwd, command: 'amend-rfc-up', stage: 'amend', packageId: 'pkg-1' }).ok, true);
  assert.equal(recordFinish({ root, cwd, command: 'amend-rfc-up', stage: 'amend', packageId: 'pkg-1', status: 'COMPLETE' }).ok, true);

  const { records, warnings } = readHistoryFile(path.join(cwd, HISTORY_FILE_NAME));

  assert.equal(warnings.length, 0);
  assert.deepEqual(records.map((record) => [record.event, record.stage, record.packageId]), [
    ['start', 'amend', 'pkg-1'],
    ['finish', 'amend', 'pkg-1'],
  ]);
});

test('an unknown explicit package id is refused and writes no root history', () => {
  const root = createRoot();
  const result = recordStart({
    root,
    cwd: path.join(root, 'pkg-1'),
    command: 'amend-rfc-up',
    stage: 'amend',
    packageId: 'missing',
  });

  assert.equal(result.ok, false);
  assert.match(result.warning, /unknown package/);
  assert.equal(fs.existsSync(path.join(root, HISTORY_FILE_NAME)), false);
});

test('C001: a successful retry after a BLOCKED finish appends COMPLETE', () => {
  const root = createRoot();
  const cwd = path.join(root, 'pkg-1');

  recordStart({ root, cwd, command: 'grill-me-for-rfc', stage: 'grill' });
  recordFinish({ root, cwd, command: 'grill-me-for-rfc', stage: 'grill', status: 'BLOCKED_PREREQUISITE' });
  const result = recordFinish({ root, cwd, command: 'grill-me-for-rfc', stage: 'grill', status: 'COMPLETE' });

  const { records } = readHistoryFile(path.join(cwd, HISTORY_FILE_NAME));
  const finishes = records.filter((record) => record.event === 'finish');

  assert.equal(result.appended, true);
  assert.deepEqual(finishes.map((record) => record.status), ['BLOCKED_PREREQUISITE', 'COMPLETE']);
  assert.notEqual(finishes[0].runId, finishes[1].runId);
  assert.equal(finishes[0].at.length, 24);
});

test('C002: a repeated finish with the same status is a no-op', () => {
  const root = createRoot();
  const cwd = path.join(root, 'pkg-1');

  recordStart({ root, cwd, command: 'grill-me-for-rfc', stage: 'grill' });
  recordFinish({ root, cwd, command: 'grill-me-for-rfc', stage: 'grill', status: 'COMPLETE' });
  const historyPath = path.join(cwd, HISTORY_FILE_NAME);
  const before = fs.readFileSync(historyPath);

  const result = recordFinish({ root, cwd, command: 'grill-me-for-rfc', stage: 'grill', status: 'COMPLETE' });

  assert.equal(result.appended, false);
  assert.equal(fs.readFileSync(historyPath).equals(before), true);
});

test('C003: targetDir attributes a finish to the package while cwd is the root', () => {
  const root = writeWorkspace({
    packages: [{ id: 'pkg-1', path: 'pkg-1' }, { id: 'pkg-2', path: 'pkg-2' }],
    files: { 'pkg-1/.keep': '', 'pkg-2/.keep': '' },
  });
  const targetDir = path.join(root, 'pkg-1');

  const result = recordFinish({
    root,
    cwd: root,
    targetDir,
    command: 'grill-me-for-rfc',
    stage: 'grill',
    status: 'COMPLETE',
  });

  const records = readHistoryFile(path.join(targetDir, HISTORY_FILE_NAME)).records;

  assert.equal(result.appended, true);
  assert.equal(records.length, 1);
  assert.equal(records[0].packageId, 'pkg-1');
  assert.equal(fs.existsSync(path.join(root, HISTORY_FILE_NAME)), false);
});

test('C003: parseArgs accepts --target-dir', () => {
  const options = parseArgs(['finish', '--command=x', '--stage=grill', '--target-dir=/tmp/pkg']);
  assert.equal(options.targetDir, '/tmp/pkg');
});

test('resolveHistoryStartDir honors CONVER_PACKAGE_DIR over the process cwd', () => {
  const root = createRoot();
  const packageDir = path.join(root, 'pkg-1');

  assert.equal(
    resolveHistoryStartDir({}, { CONVER_PACKAGE_DIR: packageDir }),
    path.resolve(packageDir),
  );
});

test('recordStart from the workspace root writes to the CONVER_PACKAGE_DIR package history', () => {
  const root = createRoot();
  const packageDir = path.join(root, 'pkg-1');
  const previous = process.env.CONVER_PACKAGE_DIR;
  process.env.CONVER_PACKAGE_DIR = packageDir;
  try {
    const result = recordStart({ root, command: 'resolve-ticket', stage: 'resolve' });

    assert.equal(result.ok, true);
    const records = readHistoryFile(path.join(packageDir, HISTORY_FILE_NAME)).records;
    assert.equal(records.length, 1);
    assert.equal(records[0].packageId, 'pkg-1');
    assert.equal(fs.existsSync(path.join(root, HISTORY_FILE_NAME)), false);
  } finally {
    if (previous === undefined) delete process.env.CONVER_PACKAGE_DIR;
    else process.env.CONVER_PACKAGE_DIR = previous;
  }
});

test('C001 schema: artifact source and derivedFrom are accepted on a v1 record', () => {
  const record = {
    v: 1,
    runId: 'repair-run',
    event: 'finish',
    command: 'repair:status',
    stage: 'grill',
    packageId: 'pkg-1',
    at: '2026-12-01T00:00:00.000Z',
    status: 'COMPLETE',
    addedTicketKeys: [],
    source: 'artifact',
    confidence: 'approx',
    derivedFrom: 'DesignTree.json#maxResolvedAt',
  };

  assert.equal(validateHistoryRecord(record), null);
  assert.match(validateHistoryRecord({ ...record, derivedFrom: '' }), /derivedFrom/);
});
