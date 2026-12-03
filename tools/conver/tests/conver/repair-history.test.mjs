// PX-481 @verifies C005 @verifies C006 @verifies C007 @verifies C008 @verifies C011 @verifies C012
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { writeWorkspace } from './fixtures.mjs';
import { packageModel } from './models.mjs';
import { readBackfillFile } from '../../.claude/scripts/conver/progress-gif/backfill.js';
import { reconcileProgressToReference } from '../../.claude/scripts/conver/progress-gif/loop.js';
import {
  applyRepairRecords,
  buildRepairRecord,
  collectRepairEvidence,
  selectRepairEvidence,
} from '../../.claude/scripts/conver/progress-gif/repair.js';
import { main as repairMain, parseArgs as parseRepairArgs } from '../../.claude/scripts/conver/repair-history.js';
const DONE_AT = '2026-12-01T10:58:12.886Z';
const UPDATED_AT = '2026-12-01T10:58:12.886Z';

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function statusDocument(overrides = {}) {
  return {
    state: 'DONE',
    researchPath: 'x',
    materialPaths: [],
    rfcPath: 'x',
    rfcDir: 'x',
    reviewLoopCount: 0,
    createdAt: '2026-11-30T10:43:55.264Z',
    updatedAt: UPDATED_AT,
    completedAt: DONE_AT,
    ...overrides,
  };
}

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function designTree(questions = []) {
  return {
    version: 1,
    updatedAt: UPDATED_AT,
    nodes: questions.length === 0
      ? []
      : [{ id: 'n1', title: 'n1', status: 'resolved', children: [], questions }],
  };
}

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function onePackageWorkspace({ status = statusDocument(), tree = designTree() } = {}) {
  return writeWorkspace({
    packages: [{ id: 'pkg-1', path: 'pkg-1' }],
    files: {
      'pkg-1/.keep': '',
      'pkg-1/Status.json': status,
      'pkg-1/DesignTree.json': tree,
    },
  });
}

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function packagesOf(root) {
  return [{ id: 'pkg-1', path: 'pkg-1' }];
}

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function repairRecord(overrides = {}) {
  const evidence = { ok: true, at: DONE_AT, source: 'status', confidence: 'exact', derivedFrom: 'Status.json#completedAt', evidenceKey: 'pkg-1/Status.json#completedAt', ...overrides.evidence };
  return buildRepairRecord({ packageId: 'pkg-1', stage: 'grill', evidence, completionAnchor: DONE_AT });
}

test('C005: a DONE package with completedAt produces one exact grill repair', () => {
  const root = onePackageWorkspace();
  const result = collectRepairEvidence({ root, packages: packagesOf(root), stage: 'grill' });

  assert.equal(result.skipped.length, 0);
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].at, DONE_AT);
  assert.equal(result.records[0].source, 'status');
  assert.equal(result.records[0].confidence, 'exact');
  assert.equal(result.records[0].event, 'finish');
  assert.equal(result.records[0].status, 'COMPLETE');
  assert.equal(result.records[0].stage, 'grill');
  assert.equal(result.records[0].packageId, 'pkg-1');
});

test('C006: GRILLING and REVIEWING packages are skipped without writing a ledger', () => {
  const root = writeWorkspace({
    packages: [{ id: 'pkg-1', path: 'pkg-1' }, { id: 'pkg-2', path: 'pkg-2' }],
    files: {
      'pkg-1/.keep': '',
      'pkg-2/.keep': '',
      'pkg-1/Status.json': statusDocument({ state: 'GRILLING', completedAt: undefined }),
      'pkg-2/Status.json': statusDocument({ state: 'REVIEWING', completedAt: undefined }),
    },
  });
  const packages = [{ id: 'pkg-1', path: 'pkg-1' }, { id: 'pkg-2', path: 'pkg-2' }];
  const result = collectRepairEvidence({ root, packages, stage: 'grill' });

  assert.equal(result.records.length, 0);
  assert.deepEqual(result.skipped.map((entry) => entry.packageId).sort(), ['pkg-1', 'pkg-2']);
  assert.equal(fs.existsSync(path.join(root, 'pkg-1', '.conver-history.backfill.jsonl')), false);
  assert.equal(fs.existsSync(path.join(root, 'pkg-2', '.conver-history.backfill.jsonl')), false);
});

test('C007: the fallback ladder selects max resolvedAt before updatedAt', () => {
  const resolvedEvidence = selectRepairEvidence({
    packageId: 'pkg-1',
    status: statusDocument({ completedAt: undefined }),
    designTree: designTree([{ resolvedAt: '2026-11-30T21:37:15.931Z', answer: 'a' }]),
  });
  const resolved = buildRepairRecord({ packageId: 'pkg-1', stage: 'grill', evidence: resolvedEvidence });
  assert.equal(resolved.at, '2026-11-30T21:37:15.931Z');
  assert.equal(resolved.source, 'artifact');
  assert.equal(resolved.confidence, 'approx');
  assert.equal(resolved.derivedFrom, 'DesignTree.json#maxResolvedAt');

  const fallbackEvidence = selectRepairEvidence({
    packageId: 'pkg-2',
    status: statusDocument({ completedAt: undefined }),
    designTree: designTree(),
  });
  const fallback = buildRepairRecord({ packageId: 'pkg-2', stage: 'grill', evidence: fallbackEvidence });
  assert.equal(fallback.at, UPDATED_AT);
  assert.equal(fallback.source, 'status');
  assert.equal(fallback.confidence, 'approx');
  assert.equal(fallback.derivedFrom, 'Status.json#updatedAt');
});

test('C008: a completedAt after a downstream COMPLETE is capped by one millisecond', () => {
  const evidence = selectRepairEvidence({
    packageId: 'pkg-1',
    status: statusDocument({ completedAt: '2026-12-01T18:00:00.000Z' }),
    designTree: designTree(),
    downstreamCompletes: ['2026-12-01T17:00:00.000Z'],
  });

  assert.equal(evidence.ok, true);
  assert.equal(evidence.at, '2026-12-01T16:59:59.999Z');
  assert.equal(evidence.confidence, 'approx');
  assert.equal(evidence.derivedFrom, 'downstream-order-cap');
});

test('C011: applying the same repair twice appends once and keeps provenance', () => {
  const root = onePackageWorkspace();
  const packages = packagesOf(root);
  const records = [repairRecord()];

  const first = applyRepairRecords({ root, packages, records });
  const ledger = path.join(root, 'pkg-1', '.conver-history.backfill.jsonl');
  const afterFirst = fs.readFileSync(ledger);
  const second = applyRepairRecords({ root, packages, records });

  assert.equal(first.written, 1);
  assert.equal(second.written, 0);
  assert.equal(fs.readFileSync(ledger).equals(afterFirst), true);

  const persisted = readBackfillFile(ledger).records;
  assert.equal(persisted.length, 1);
  assert.equal(persisted[0].source, 'status');
  assert.equal(persisted[0].confidence, 'exact');
  assert.equal(persisted[0].derivedFrom, 'Status.json#completedAt');
  assert.match(persisted[0].backfillId, /^[0-9a-f]{20}$/);
});

test('C012: a state change before the write skips the package and writes nothing', () => {
  const root = onePackageWorkspace();
  const packages = packagesOf(root);
  const records = [repairRecord()];

  const result = applyRepairRecords({
    root,
    packages,
    records,
    readStatus: () => ({ state: 'GRILLING' }),
  });

  assert.equal(result.written, 0);
  assert.equal(result.skipped.length, 1);
  assert.match(result.warnings.join(' '), /state changed/);
  assert.equal(fs.existsSync(path.join(root, 'pkg-1', '.conver-history.backfill.jsonl')), false);
});

test('IT: a repaired record closes the grill gap against a reference checkpoint', () => {
  const pkg = packageModel({ id: 'pkg-1' });
  pkg.stages.grill = 1;
  const reference = {
    generatedAt: '2026-12-01T06:44:58.859Z',
    packages: [{ id: 'pkg-1', path: 'pkg-1', stages: { ...pkg.stages, grill: 0 } }],
  };
  const record = repairRecord();
  const result = reconcileProgressToReference(
    [{
      stage: 'grill',
      packageId: 'pkg-1',
      t: Date.parse(record.at),
      prec: 'ms',
      inc: 1,
      evidence: record.source,
      timeSource: 'history',
      recordId: record.runId,
      recordSource: record.source,
    }],
    [pkg],
    {
      referenceSnapshot: reference,
      cutoffs: { root: Number.POSITIVE_INFINITY, packages: { 'pkg-1': Number.POSITIVE_INFINITY } },
      initialT: 0,
    },
  );

  assert.equal(result.uncovered.filter((entry) => entry.stage === 'grill').length, 0);
});

test('IT: repair-history CLI writes one exact record and is idempotent', () => {
  const root = onePackageWorkspace();
  const originalWrite = process.stdout.write;
  let report = '';
  process.stdout.write = (chunk) => {
    report += chunk;
    return true;
  };
  try {
    assert.equal(repairMain([`--root=${root}`, '--stage=grill', '--apply']), 0);
    assert.equal(repairMain([`--root=${root}`, '--stage=grill', '--apply']), 0);
  } finally {
    process.stdout.write = originalWrite;
  }

  assert.match(report, /repaired exact: 1/);
  assert.match(report, /already complete: 1/);

  const ledger = path.join(root, 'pkg-1', '.conver-history.backfill.jsonl');
  const records = readBackfillFile(ledger).records;
  assert.equal(records.length, 1);
  assert.equal(records[0].stage, 'grill');
  assert.equal(records[0].status, 'COMPLETE');
  assert.equal(records[0].source, 'status');
});

test('IT: repair-history accepts repeated and comma-separated --stage flags', () => {
  const options = parseRepairArgs([
    '--root=/tmp/workspace',
    '--stage=grill',
    '--stage=explain,graphify',
  ]);

  assert.deepEqual(options.stages, ['grill', 'explain', 'graphify']);
});
