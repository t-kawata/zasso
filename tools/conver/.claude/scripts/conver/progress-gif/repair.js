/**
 * Reconstruct a missing completion record from evidence the workspace already holds.
 *
 * The live history is authoritative, but a successful completion can be lost when
 * the recorder dropped a retry or attributed a root-level run to the workspace. This
 * module builds one provenance-labelled COMPLETE record per missing stage and never
 * fabricates a completion for a package whose Status is not DONE.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

import { readBackfillFile, readHistoryFile } from './history.js';
import { writeBackfillFile } from './backfill.js';

/** How far a packageId-null run may sit from the package's own anchor. */
export const REPAIR_TOLERANCE_MS = 60_000;

/** A root run this close to the anchor is exact, not approximate. */
export const EXACT_MATCH_MS = 1_000;

/** The repaired timestamp stays one millisecond before a downstream COMPLETE. */
export const ORDER_CAP_MS = 1;

/** The backfill id prefix kept in the repair run id. */
const REPAIR_RUN_ID_SUFFIX_LENGTH = 12;

/** The backfill id length kept by stableRepairId. */
const REPAIR_ID_LENGTH = 20;

/** Stages that must follow grill in a valid timeline. */
export const DOWNSTREAM_STAGES = Object.freeze(['graphify', 'boundify', 'split']);

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function readJsonFile(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function readRecordList(reader, file) {
  const result = reader(file);
  return Array.isArray(result) ? result : (result?.records ?? []);
}

/** The latest answered DesignTree question, as an epoch millisecond. */
export function findLastResolvedAt(designTree) {
  let latest = null;
  const visit = (nodes) => {
    for (const node of nodes || []) {
      for (const question of node.questions || []) {
        const at = Date.parse(question.resolvedAt ?? '');
        if (Number.isFinite(at) && (latest === null || at > latest)) latest = at;
      }
      visit(node.children);
    }
  };
  visit(designTree?.nodes);
  return latest;
}

/** Cap the timestamp so it cannot follow the stage that consumes it. */
export function capToDownstream(at, downstreamCompletes = []) {
  const earliest = downstreamCompletes
    .map((timestamp) => Date.parse(timestamp))
    .filter(Number.isFinite)
    .sort((left, right) => left - right)[0];
  if (earliest === undefined || at <= earliest) return { at, capped: false };
  return { at: earliest - ORDER_CAP_MS, capped: true };
}

/** A deterministic id for the evidence that produced one repair record. */
export function stableRepairId(entry) {
  const key = [
    entry.stage,
    entry.packageId ?? 'workspace',
    entry.at,
    entry.source,
    entry.evidenceKey ?? '',
    entry.derivedFrom ?? '',
  ].join('\u0000');
  return createHash('sha256').update(key).digest('hex').slice(0, REPAIR_ID_LENGTH);
}

/**
 * Select the best available completion time for one package.
 *
 * The ladder is ordered by evidence strength: the command-written completedAt is
 * exact; a root run close to the package anchor is a re-attribution; DesignTree
 * and updatedAt are approximations; a missing anchor is not repaired at all.
 */
export function selectRepairEvidence(options) {
  const {
    packageId,
    stage = 'grill',
    status,
    designTree,
    otherRecords = [],
    downstreamCompletes = [],
    toleranceMs = REPAIR_TOLERANCE_MS,
  } = options;
  if (!status || status.state !== 'DONE') {
    return { ok: false, reason: `state ${status?.state ?? 'missing'} is not DONE` };
  }

  const completedAt = Date.parse(status.completedAt ?? '');
  if (Number.isFinite(completedAt)) {
    const capped = capToDownstream(completedAt, downstreamCompletes);
    return {
      ok: true,
      at: new Date(capped.at).toISOString(),
      source: 'status',
      confidence: capped.capped ? 'approx' : 'exact',
      derivedFrom: capped.capped ? 'downstream-order-cap' : 'Status.json#completedAt',
      evidenceKey: `${packageId}/Status.json#completedAt`,
    };
  }

  const resolvedAt = findLastResolvedAt(designTree);
  const updatedAt = Date.parse(status.updatedAt ?? '');
  const anchor = resolvedAt ?? (Number.isFinite(updatedAt) ? updatedAt : null);

  if (Number.isFinite(anchor)) {
    const closest = otherRecords
      .filter((record) => record.event === 'finish' && record.status === 'COMPLETE'
        && record.stage === stage
        && (record.packageId === null || record.packageId === undefined))
      .map((record) => ({ record, delta: Math.abs(Date.parse(record.at) - anchor) }))
      .filter(({ delta }) => Number.isFinite(delta) && delta <= toleranceMs)
      .sort((left, right) => left.delta - right.delta)[0];
    if (closest !== undefined) {
      return {
        ok: true,
        at: new Date(Date.parse(closest.record.at)).toISOString(),
        source: 'history',
        confidence: closest.delta <= EXACT_MATCH_MS ? 'exact' : 'approx',
        derivedFrom: `root-history#${closest.record.runId ?? 'unknown'}`,
        evidenceKey: closest.record.runId ?? `${packageId}/root-history`,
      };
    }
  }

  if (resolvedAt !== null) {
    return {
      ok: true,
      at: new Date(resolvedAt).toISOString(),
      source: 'artifact',
      confidence: 'approx',
      derivedFrom: 'DesignTree.json#maxResolvedAt',
      evidenceKey: `${packageId}/DesignTree.json#maxResolvedAt`,
    };
  }

  if (Number.isFinite(updatedAt)) {
    return {
      ok: true,
      at: new Date(updatedAt).toISOString(),
      source: 'status',
      confidence: 'approx',
      derivedFrom: 'Status.json#updatedAt',
      evidenceKey: `${packageId}/Status.json#updatedAt`,
    };
  }

  return { ok: false, reason: 'no DONE timestamp, DesignTree resolvedAt or updatedAt' };
}

/** Build the backfill record for one selected evidence item. */
export function buildRepairRecord({
  packageId,
  stage = 'grill',
  evidence,
  completionAnchor = null,
}) {
  if (!evidence?.ok) {
    throw new Error(`cannot build repair record: ${evidence?.reason ?? 'no evidence'}`);
  }
  const entry = {
    stage,
    packageId,
    at: evidence.at,
    source: evidence.source,
    evidenceKey: evidence.evidenceKey,
    derivedFrom: evidence.derivedFrom,
  };
  const backfillId = stableRepairId(entry);
  return {
    v: 1,
    runId: `repair-${stage}-${packageId}-${backfillId.slice(0, REPAIR_RUN_ID_SUFFIX_LENGTH)}`,
    event: 'finish',
    command: `repair:${evidence.source}`,
    stage,
    packageId,
    at: evidence.at,
    status: 'COMPLETE',
    addedTicketKeys: [],
    source: evidence.source,
    confidence: evidence.confidence,
    derivedFrom: evidence.derivedFrom,
    evidenceKey: evidence.evidenceKey,
    backfillId,
    role: 'pipeline',
    completionAnchor,
  };
}

/**
 * Collect one repair record per DONE package that lacks a COMPLETE stage finish.
 *
 * The first pass reads every target so a packageId-null root run can be matched to
 * a package anchor without inventing a package owner.
 */
export function collectRepairEvidence(options) {
  const {
    root,
    packages,
    stage = 'grill',
    toleranceMs = REPAIR_TOLERANCE_MS,
    readStatus = readJsonFile,
    readDesignTree = readJsonFile,
    readHistory = readHistoryFile,
    readBackfill = readBackfillFile,
    rootHistory = [],
  } = options;
  const records = [];
  const skipped = [];
  const warnings = [];
  const allRecords = [...rootHistory];
  const descriptors = packages.map((pkg) => {
    const dir = path.join(root, pkg.path || '');
    const history = readRecordList(readHistory, path.join(dir, '.conver-history.jsonl'));
    const backfill = readRecordList(readBackfill, path.join(dir, '.conver-history.backfill.jsonl'));
    allRecords.push(...history, ...backfill);
    return {
      pkg,
      history,
      backfill,
      status: readStatus(path.join(dir, 'Status.json')),
      designTree: readDesignTree(path.join(dir, 'DesignTree.json')),
    };
  });

  for (const descriptor of descriptors) {
    const { pkg, history, backfill, status, designTree } = descriptor;
    const complete = [...history, ...backfill].some((record) =>
      record.event === 'finish' && record.status === 'COMPLETE' && record.stage === stage);
    if (complete) {
      skipped.push({ packageId: pkg.id, reason: 'already-complete' });
      continue;
    }
    if (!status || status.state !== 'DONE') {
      skipped.push({ packageId: pkg.id, state: status?.state ?? 'missing' });
      continue;
    }
    const downstreamCompletes = [...history, ...backfill]
      .filter((record) => record.event === 'finish' && record.status === 'COMPLETE'
        && DOWNSTREAM_STAGES.includes(record.stage))
      .map((record) => record.at);
    const evidence = selectRepairEvidence({
      packageId: pkg.id,
      stage,
      status,
      designTree,
      otherRecords: allRecords.filter((record) => record.packageId === null || record.packageId === undefined),
      downstreamCompletes,
      toleranceMs,
    });
    if (!evidence.ok) {
      skipped.push({ packageId: pkg.id, reason: evidence.reason });
      warnings.push(`[repair] ${pkg.id}: ${evidence.reason}`);
      continue;
    }
    records.push(buildRepairRecord({
      packageId: pkg.id,
      stage,
      evidence,
      completionAnchor: status.completedAt ?? null,
    }));
  }

  return { records, skipped, warnings };
}

/**
 * Write repair records only while the package still carries the state the
 * evidence was selected from. The live history and Status.json are never touched.
 */
export function applyRepairRecords(options) {
  const {
    root,
    packages,
    records,
    readStatus = readJsonFile,
    writeBackfill = writeBackfillFile,
  } = options;
  const byId = new Map(packages.map((pkg) => [pkg.id, pkg]));
  const written = [];
  const skipped = [];
  const warnings = [];

  for (const record of records) {
    const pkg = byId.get(record.packageId);
    if (!pkg) {
      skipped.push(record);
      warnings.push(`[repair] ${record.packageId}: unknown package`);
      continue;
    }
    const dir = path.join(root, pkg.path || '');
    const current = readStatus(path.join(dir, 'Status.json'));
    const stateMatches = current && current.state === 'DONE';
    const anchorMatches = record.completionAnchor === null
      ? stateMatches
      : stateMatches && current.completedAt === record.completionAnchor;
    if (!anchorMatches) {
      skipped.push(record);
      warnings.push(`[repair] ${record.packageId}: state changed or completedAt moved; skipped`);
      continue;
    }
    const { completionAnchor, ...persisted } = record;
    const result = writeBackfill(dir, [persisted]);
    warnings.push(...(result.warnings || []));
    if (result.appended > 0) written.push(persisted);
    else skipped.push(persisted);
  }

  return { written: written.length, skipped, warnings };
}
