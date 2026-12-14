#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  WorkspaceError,
  readManifests,
  discoverPackages,
  discoverWorkspaceArtifacts,
  discoverPackageArtifacts,
  parseTimestamp,
  mtime,
  ticketsOf,
  ticketKeyOf,
} from './progress-gif/parse.js';
import { derivePackageState, reconstructTicketGrowth, buildModel, buildFrames, buildTimeline, clamp01, displayDateKey, progressAt, replayHistoryProgress, reconcileProgressToReference, STAGE_ORDER } from './progress-gif/loop.js';
import { collectHistoryCutoffs } from './progress-gif/backfill.js';
import { historyRunMarkers, mergeHistoryRecords } from './progress-gif/history.js';
import { aggregateUsage, dailySeries, expandHome } from './progress-gif/usage.js';
import { CACHE_FILE_NAME } from './progress-gif/usage-cache.js';
import { computeLayout, formatPercent } from './progress-gif/layout.js';
import { renderHtml } from './progress-gif/html.js';
import { countUnresolvedStubs } from './progress-gif/stubs.js';
import { findLastResolvedAt } from './progress-gif/repair.js';
import { isFatalViolation, validateTimeline } from './progress-gif/validator.js';
import { fitFramesToCeiling } from './progress-gif/engine.js';
import { DEFAULT_FRAMES, clampFrames } from './progress-gif/viewer.js';
import { loadFontBundle, collectUsedText } from './progress-gif/fonts.js';
import {
  listHtmlRenders,
  listSnapshots,
  readSnapshot,
  SNAPSHOT_SCHEMA,
  snapshotFromModel,
  writeSnapshot,
} from './progress-gif/snapshot.js';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_MAX_BYTES = 300 * 1024 * 1024;
const DEFAULT_FPS = 10;
// [::TICKET::] PX-480 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-480 --for-spec --no-implementation-order`.
const CRYSTAL_ASSET_NAME = 'crystal.png';
// A local `git rev-parse` answers immediately; the timeout only bounds a hung
// git on a broken mount so a render never stalls on the version lookup.
const GIT_TOPLEVEL_TIMEOUT_MS = 5000;

// [::TICKET::] PX-349 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-349 --for-spec --no-implementation-order`.
function stampNow(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

export function parseArgs(argv = process.argv.slice(2)) {
  const options = {
    target: null,
    open: true,
    dryRun: false,
    sourceScan: true,
    frames: DEFAULT_FRAMES,
    fps: DEFAULT_FPS,
    speedMs: null,
    scale: 1,
    maxBytes: DEFAULT_MAX_BYTES,
    snapshotDir: null,
    referenceSnapshot: null,
    allowUncovered: false,
    strict: false,
    quiet: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '-t' || argument === '--target') options.target = argv[++index];
    else if (argument === '--no-open') options.open = false;
    else if (argument === '--dry-run') options.dryRun = true;
    else if (argument === '--no-source-scan') options.sourceScan = false;
    else if (argument === '--frames') options.frames = clampFrames(argv[++index]);
    else if (argument === '--fps') {
      options.fps = Math.max(1, Math.min(30, Number(argv[++index]) || DEFAULT_FPS));
      options.speedMs = Math.round(1000 / options.fps);
    }
    else if (argument === '--scale') options.scale = Math.max(0.5, Math.min(3, Number(argv[++index]) || 1));
    else if (argument === '--max-bytes') options.maxBytes = Math.max(1, Number(argv[++index]) || DEFAULT_MAX_BYTES);
    else if (argument === '--snapshot-dir') options.snapshotDir = argv[++index];
    else if (argument === '--reference-snapshot') options.referenceSnapshot = argv[++index];
    else if (argument.startsWith('--reference-snapshot=')) options.referenceSnapshot = argument.slice('--reference-snapshot='.length);
    // Retained for existing scripts: named gaps no longer block publication, so
    // this flag has no effect. --strict is the replacement for CI.
    else if (argument === '--allow-uncovered') options.allowUncovered = true;
    else if (argument === '--strict') options.strict = true;
    else if (argument === '--quiet') options.quiet = true;
    else throw new Error(`unknown argument: ${argument}\nusage: node draw-progress-gif.js -t <workspace> [options]`);
  }
  if (!options.target) throw new Error('usage: node draw-progress-gif.js -t <workspace> [options]: target is required');
  return options;
}

// [::TICKET::] PX-349 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-349 --for-spec --no-implementation-order`.
function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** The git toplevel of a directory, or null when it is not inside a git repository. */
function gitToplevel(directory) {
  const result = spawnSync('git', ['rev-parse', '--show-toplevel'], {
    cwd: directory,
    encoding: 'utf8',
    timeout: GIT_TOPLEVEL_TIMEOUT_MS,
  });
  if (result.error || result.status !== 0) return null;
  const toplevel = result.stdout.trim();
  return toplevel === '' ? null : toplevel;
}

/**
 * The title suffix describing the version of the repository the script runs in.
 * Only a VERSION.json at the git toplevel whose "version" is a non-empty string
 * yields " v<version>"; every other case yields an empty suffix so the title
 * keeps its previous form.
 */
export function readVersionSuffix(directory = process.cwd()) {
  const toplevel = gitToplevel(directory);
  if (!toplevel) return '';
  const document = readJson(path.join(toplevel, 'VERSION.json'));
  if (!document || typeof document.version !== 'string' || document.version === '') return '';
  return ` v${document.version}`;
}

/**
 * The crystal badge as a data URI. A missing or unreadable asset disables the
 * badge with a warning instead of aborting the render.
 */
// [::TICKET::] PX-480 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-480 --for-spec --no-implementation-order`.
export function readCrystalImageSource(file = path.join(MODULE_DIR, 'progress-gif', CRYSTAL_ASSET_NAME)) {
  try {
    const bytes = fs.readFileSync(file);
    return { dataUrl: `data:image/png;base64,${bytes.toString('base64')}`, warnings: [] };
  } catch (error) {
    const reason = error && error.code === 'ENOENT' ? 'missing' : `unreadable: ${error.message}`;
    return {
      dataUrl: '',
      warnings: [`[asset] ${CRYSTAL_ASSET_NAME} ${reason}; crystal badges disabled`],
    };
  }
}

// [::TICKET::] PX-349 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-349 --for-spec --no-implementation-order`.
function omissionTicketKeys(document) {
  if (!document) return [];
  if (Array.isArray(document.phases)) return ticketsOf(document).map(ticketKeyOf);
  const items = Array.isArray(document.omissions) ? document.omissions : [];
  return items.map((item) => item.ticketKey || item.key || (item.phaseId !== undefined && item.id !== undefined ? ticketKeyOf(item) : null)).filter(Boolean);
}

// [::TICKET::] PX-349 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-349 --for-spec --no-implementation-order`.
function manifestTicketKeys(document) {
  if (!document) return [];
  if (Array.isArray(document)) return document.map((item) => item.sourceKey || item.ticketKey).filter(Boolean);
  const units = document.units || document.manifests || [];
  if (Array.isArray(units)) return units.map((item) => item.sourceKey || item.ticketKey).filter(Boolean);
  return [];
}

// [::TICKET::] PX-349 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-349 --for-spec --no-implementation-order`.
function drillTicketKeys(artifacts) {
  const tickets = artifacts.tickets ? ticketsOf(artifacts.tickets) : [];
  return tickets.filter((ticket) => ticket.forNextRound || ticket.fromStub).map(ticketKeyOf);
}

/** The drill growth source: history runs when present, the single status file otherwise. */
// [::TICKET::] PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-366 --for-spec --no-implementation-order`.
function drillGrowthRuns(artifacts) {
  const finishes = (artifacts.historyRecords ?? []).filter(
    (record) => record.event === 'finish' && record.stage === 'drill',
  );
  if (finishes.length > 0) {
    const runs = finishes
      .map((record) => ({
        path: artifacts.historyPath,
        t: parseTimestamp(record.at)?.t,
        prec: 'ms',
        ticketKeys: record.addedTicketKeys ?? [],
      }))
      .filter((run) => Number.isFinite(run.t));
    return { fromHistory: true, runs };
  }
  if (!artifacts.drillStatus) return { fromHistory: false, runs: [] };
  const at = parseTimestamp(artifacts.drillStatus.updatedAt);
  return {
    fromHistory: false,
    runs: at ? [{ path: artifacts.drillStatusPath, ...at, ticketKeys: drillTicketKeys(artifacts) }] : [],
  };
}

// [::TICKET::] PX-349, PX-350, PX-366 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-349|PX-350|PX-366) --for-spec --no-implementation-order`.
function growthEventsOf(pkg, artifacts) {
  const snapshots = (artifacts.ticketSnapshots || []).map((entry) => ({
    ...entry,
    tickets: ticketsOf(readJson(entry.path)),
  }));
  const omissions = (artifacts.omissions || []).map((entry) => ({
    ...entry,
    ticketKeys: omissionTicketKeys(readJson(entry.path)),
  }));
  const manifests = (artifacts.manifests || []).map((entry) => ({
    ...entry,
    ticketKeys: manifestTicketKeys(readJson(entry.path)),
  }));
  const drillSource = drillGrowthRuns(artifacts);
  const events = reconstructTicketGrowth({
    snapshots,
    omissions,
    manifests,
    drills: drillSource.fromHistory ? [] : drillSource.runs,
    priorityDrills: drillSource.fromHistory ? drillSource.runs : [],
    tickets: artifacts.tickets ? ticketsOf(artifacts.tickets) : [],
  });
  return events.map((event) => ({
    ...event,
    packageId: pkg.id,
    addedMass: event.addedContracts > 0 ? event.addedContracts : (event.addedTicketKeys || []).length,
  }));
}

/**
 * Exact command-written receipts that can complete a run missing from the live
 * log. These are not estimates: the producing command wrote the timestamp.
 */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
export function receiptEventsOf(packageId, artifacts) {
  const events = [];
  const add = (stage, value, evidenceKey, provenance = { source: 'status', confidence: 'exact' }) => {
    const at = typeof value === 'number' ? value : Date.parse(value);
    if (!Number.isFinite(at)) return;
    events.push({
      stage, packageId, t: at, prec: 'ms', evidence: provenance.source, timeSource: 'history',
      recordId: `receipt:${packageId}:${stage}:${at}`, recordSource: provenance.source, role: 'pipeline',
      receipt: true, confidence: provenance.confidence, evidenceKey,
    });
  };
  const receiptOf = (status) => status && status.receipt && (status.receipt.recordedAt || status.receipt.recorded_at);
  for (const [stage, status] of [
    ['graphify', artifacts.graphStatus],
    ['boundify', artifacts.boundifyStatus],
    ['split', artifacts.splitStatus],
  ]) add(stage, receiptOf(status), `${packageId}/${stage}`);
  // A DONE status carries the command-written completion instant. Without it,
  // the last answered design question is the best available evidence; a stage
  // with neither remains uncovered rather than gaining a fabricated receipt.
  const grillStatus = artifacts.status;
  const grillCompletedAt = grillStatus && grillStatus.state === 'DONE'
    ? Date.parse(grillStatus.completedAt ?? grillStatus.completed_at ?? '')
    : Number.NaN;
  if (Number.isFinite(grillCompletedAt)) {
    add('grill', grillCompletedAt, `${packageId}/Status.json#completedAt`, { source: 'status', confidence: 'exact' });
  } else if (grillStatus) {
    const resolvedAt = findLastResolvedAt(artifacts.designTree);
    if (Number.isFinite(resolvedAt)) {
      add('grill', resolvedAt, `${packageId}/DesignTree.json#maxResolvedAt`, { source: 'artifact', confidence: 'approx' });
    }
  }
  for (const item of artifacts.manifests || []) add('consolidate', item.t, `${packageId}/${item.name}`);
  for (const item of artifacts.omissions || []) {
    add('find', item.t, `${packageId}/${item.name}`);
    // The model credits consolidation when omission evidence exists, so the
    // omission run is the receipt for a consolidate bar with no manifest.
    if ((artifacts.manifests || []).length === 0) add('consolidate', item.t, `${packageId}/${item.name}`);
  }
  return events;
}

// [::TICKET::] PX-349 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-349 --for-spec --no-implementation-order`.
function initialTimeOf(root, tree, alloc, treePath) {
  const manifest = (tree.run && parseTimestamp(tree.run.generated_at))
    || (alloc.run && parseTimestamp(alloc.run.generated_at));
  if (manifest) return manifest.t;
  const treeMtime = mtime(treePath);
  return treeMtime === null ? 0 : treeMtime;
}

// [::TICKET::] PX-364 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-364 --for-spec --no-implementation-order`.
// [::TICKET::] PX-381 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-381 --for-spec --no-implementation-order`.
export function analyzeWorkspace(root, options = {}) {
// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
  const { tree, alloc, warnings, treePath, allocPath } = readManifests(root);
  const discovered = discoverPackages(root, tree, alloc);
  warnings.push(...discovered.warnings);
  const initialT = initialTimeOf(root, tree, alloc, treePath);
  // Both manifests are a render precondition, so the workspacify stage is
  // complete at the artifact end; the 0.5 state remains reachable only when a
  // caller supplies a partial view directly.
  const workspaceArtifacts = {
    ...discoverWorkspaceArtifacts(root, warnings),
    initialT,
    workspacify: { tree: Boolean(treePath), allocate: Boolean(allocPath) },
  };
  if (!workspaceArtifacts.smoothStatusPath) {
    workspaceArtifacts.smoothStatusPath = path.join(root, 'smooth-sequences', 'status.json');
  }
  const registry = Array.isArray(alloc.contract_registry) ? alloc.contract_registry : [];
  const packages = [];
  const artifactEvents = [];
  const growthEvents = [];
  const artifactRuns = [];
  const historyRecords = [];
  const backfillRecords = [];
  const receiptEvents = [];
  const packageDirs = new Set(discovered.packages.map((pkg) => pkg.dir));
  for (const pkg of discovered.packages) {
    const artifacts = discoverPackageArtifacts(root, pkg, warnings);
    const nested = new Set([...packageDirs].filter((dir) => dir !== pkg.dir && dir.startsWith(pkg.dir + path.sep)));
    artifacts.unresolvedStubs = options.sourceScan === false ? 0 : countUnresolvedStubs(pkg.dir, nested);
    const state = derivePackageState(pkg, artifacts, workspaceArtifacts, registry, warnings);
    packages.push(state.packageModel);
    artifactEvents.push(...state.events);
    growthEvents.push(...growthEventsOf(pkg, artifacts));
    artifactRuns.push(...historyRunMarkers(pkg.id, artifacts.historyRecords));
    historyRecords.push(...artifacts.historyRecords);
    backfillRecords.push(...(artifacts.backfillRecords || []));
    receiptEvents.push(...receiptEventsOf(pkg.id, artifacts));
  }
  artifactRuns.push(...historyRunMarkers(null, workspaceArtifacts.historyRecords));
  historyRecords.push(...workspaceArtifacts.historyRecords);
  backfillRecords.push(...(workspaceArtifacts.backfillRecords || []));
  // The two manifests are a render precondition and their run instant is
  // command-written. When history has no workspacify command, this receipt lets
  // the read-only model credit the stage without borrowing an artifact mtime.
  const workspacifyManifestTime = (tree.run && parseTimestamp(tree.run.generated_at))
    || (alloc.run && parseTimestamp(alloc.run.generated_at));
  if (workspaceArtifacts.workspacify.tree && workspacifyManifestTime) {
    receiptEvents.push({
      stage: 'workspacify', packageId: null, t: workspacifyManifestTime.t, prec: 'ms',
      evidence: 'artifact', timeSource: 'history',
      recordId: `receipt:workspace:workspacify:${workspacifyManifestTime.t}`,
      recordSource: 'artifact', role: 'pipeline', receipt: true, confidence: 'approx',
      evidenceKey: 'WORKSPACIFY-TREE-MANIFEST.json#run.generated_at', wholeStage: true,
    });
  }

  const mergedRecords = mergeHistoryRecords(historyRecords, backfillRecords);
  const historyMode = mergedRecords.some((record) => record.event === 'finish');
  const replay = historyMode ? replayHistoryProgress(mergedRecords, packages) : null;
  const referenceSnapshot = historyMode ? readReferenceSnapshot(root, options, warnings) : null;
  const cutoffs = historyMode ? collectHistoryCutoffs(root, discovered.packages) : {};
  const reconciled = historyMode
    ? reconcileProgressToReference(replay.events, packages, { referenceSnapshot, cutoffs, initialT, receiptEvents, warnings })
    : { events: artifactEvents, checkpointEvents: [], uncovered: [] };
  const events = historyMode ? reconciled.events : artifactEvents;
  const runs = historyMode ? replay.runs : artifactRuns;
  const earliestEventT = events.reduce((earliest, event) => Math.min(earliest, event.t), Number.POSITIVE_INFINITY);
  const timelineInitialT = historyMode && Number.isFinite(earliestEventT)
    ? Math.min(initialT, earliestEventT)
    : initialT;
  const model = buildModel({
    workspaceRoot: root, tree, allocate: alloc, packages, events, growthEvents, runs,
    warnings, initialT: timelineInitialT, previousProgress: null,
    timelineMode: historyMode ? 'history' : 'estimated',
  });
  // [::TICKET::] PX-480 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-480 --for-spec --no-implementation-order`.
  model.crystalizedCount = packages.filter((pkg) => Number.isFinite(pkg.crystalizedAt)).length;
  model.historyRecordCount = mergedRecords.length;
  model.backfillCount = backfillRecords.length;
  model.referenceSnapshot = referenceSnapshot;
  model.receiptCount = receiptEvents.length;
  model.completionCount = (reconciled.completionEvents || []).length;
  model.checkpointCount = reconciled.checkpointEvents.length;
  model.uncovered = reconciled.uncovered;
  // The future-sanity bound is anchored to the render clock, not to the
  // workspace origin, so a legitimate late stage is never mistaken for skew.
  if (Number.isFinite(options.now)) model.analysisTime = options.now;
  let previous = readPreviousProgress(root, options, warnings, model);
  if (referenceSnapshot && Number.isFinite(Date.parse(referenceSnapshot.generatedAt))) {
    const referenceT = Date.parse(referenceSnapshot.generatedAt);
    // A repair must compare against the last accepted snapshot, not the broken
    // render it is replacing.
    previous = {
      value: progressAt(model, referenceT),
      t: referenceT,
      source: 'reference',
      path: options.referenceSnapshot || null,
    };
  }
  model.previousProgress = previous && Number.isFinite(previous.value) ? clamp01(previous.value) : null;
  if (previous) {
    model.previousRender = { t: previous.t, source: previous.source, path: previous.path };
  }
  return model;
}

// [::TICKET::] PX-349, PX-353 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-349|PX-353) --for-spec --no-implementation-order`.
function snapshotDirectory(root, options, outputDir = path.join(root, 'progress-gif')) {
  return options.snapshotDir || path.join(outputDir, 'snapshots');
}

/** Read the newest snapshot for the previous-progress round-trip check. */
// [::TICKET::] PX-433 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-433 --for-spec --no-implementation-order`.
function readPreviousSnapshot(root, options, warnings) {
  const snapshotDir = snapshotDirectory(root, options, path.join(root, 'progress-gif'));
  const newest = listSnapshots(snapshotDir, Number.isFinite(options.now) ? options.now : Date.now())[0];
  return newest ? readSnapshot(newest.path) : null;
}

/**
 * The accepted visual checkpoint. A repair passes the last known-good snapshot
 * explicitly, because the newest snapshot may be the broken render being replaced.
 */
// [::TICKET::] PX-434 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-434 --for-spec --no-implementation-order`.
function readReferenceSnapshot(root, options, warnings) {
  if (options.referenceSnapshot) {
    const snapshot = readSnapshot(path.resolve(options.referenceSnapshot));
    if (snapshot) return snapshot;
    warnings.push(`[snapshot] ${options.referenceSnapshot}: unreadable; falling back to the newest snapshot`);
  }
  const newest = readPreviousSnapshot(root, options, warnings);
  // A render pins the accepted checkpoint it used. Later renders reuse that
  // baseline instead of treating the newly rendered final state as the
  // checkpoint, which would erase intermediate state.
  if (newest && newest.reference && Number.isFinite(Date.parse(newest.reference.generatedAt))) {
    return newest.reference;
  }
  return newest;
}

/**
 * The previous render boundary. The newest past HTML filename is the clock and
 * the current model supplies the value; a snapshot value is never used because
 * it was computed by the model and code of an older render.
 */
// [::TICKET::] PX-370, PX-374 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-370|PX-374) --for-spec --no-implementation-order`.
function readPreviousProgress(root, options, warnings, model) {
  const outputDir = path.join(root, 'progress-gif');
  const cutoff = Number.isFinite(options.now) ? options.now : Date.now();
  const newestHtml = listHtmlRenders(outputDir, cutoff, warnings)[0];
  const newestSnapshot = newestHtml
    ? null
    : listSnapshots(snapshotDirectory(root, options, outputDir), cutoff)[0];
  if (newestSnapshot) {
    const snapshot = readSnapshot(newestSnapshot.path);
    if (!snapshot || snapshot.schema !== SNAPSHOT_SCHEMA) {
      warnings.push(`[snapshot] ${newestSnapshot.path}: unreadable; filename used as the previous boundary clock`);
    }
  }
  const render = newestHtml ?? newestSnapshot;
  if (!render) return null;
  return {
    value: progressAt(model, render.t),
    t: render.t,
    source: newestHtml ? 'html' : 'snapshot',
    path: render.path,
  };
}

// [::TICKET::] PX-353 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-353 --for-spec --no-implementation-order`.
function usageCachePath(root, options) {
  // A dry run promises no filesystem writes, so it never touches the cache.
  if (options.dryRun) return null;
  return path.join(snapshotDirectory(root, options), CACHE_FILE_NAME);
}

// [::TICKET::] PX-349, PX-350, PX-351, PX-374 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-349|PX-350|PX-351|PX-374) --for-spec --no-implementation-order`.
/**
 * Render the named timeline findings as report lines. A published warning is
 * invisible in the snapshot alone, so every finding is printed with its scope.
 */
// [::TICKET::] PX-450 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-450 --for-spec --no-implementation-order`.
export function formatTimelineSection(violations = []) {
  if (violations.length === 0) return [];
  const lines = ['', '## timeline'];
  for (const entry of violations) {
    const scope = [entry.packageId, entry.stage].filter(Boolean).join(' ');
    lines.push(`- ${entry.severity} ${entry.code}${scope ? ` ${scope}` : ''}: ${entry.detail}`);
  }
  return lines;
}

// [::TICKET::] PX-450, PX-480 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-450|PX-480) --for-spec --no-implementation-order`.
export function formatMarkdownReport(model, report) {
  const { options, output, layout, frames, violations = [] } = report;
  const firstDensity = frames.length > 0 ? frames[0].density : 0;
  const finalDensity = frames.length > 0 ? frames[frames.length - 1].density : 0;
  const finalProgress = frames.length > 0 ? frames[frames.length - 1].overallProgress : 0;
  const previous = model.previousRender;
  const historyBacked = model.events.filter((event) => event.timeSource === 'history').length;
  const completionReceipts = model.events.filter((event) => event.receipt === true);
  const receiptSources = [...new Set(completionReceipts.map((event) => event.evidence))].sort().join(', ') || 'none';
  const unverified = model.warnings.filter((warning) => warning.startsWith('[evidence]')).length;
  const lines = [
    '# draw-progress-gif',
    '',
    `PASS: ${model.workspaceRoot}`,
    `- packages: ${model.totals.packages}`,
    `- split packages: ${model.totals.splitPackages}`,
    `- events: ${model.events.length}`,
    `- growth events: ${model.growthEvents.length}`,
    `- obligations: ${model.totals.obligations}`,
    `- covered: ${model.totals.covered}`,
    `- reviewed: ${model.totals.reviewed}`,
    `- crystal badges: ${model.crystalizedCount || 0}`,
    `- canvas: ${layout.width}x${layout.height}`,
    `- density: ${firstDensity.toFixed(3)} -> ${finalDensity.toFixed(3)}`,
    `- overall progress: ${formatPercent(finalProgress)}`,
    `- frames: ${options.frames}`,
    `- previous render: ${previous ? `${new Date(previous.t).toISOString()} (${previous.source})` : 'none'}`,
    `- history-backed stage events: ${historyBacked}`,
    `- completion receipts: ${completionReceipts.length} (${receiptSources})`,
    `- unverified artifacts: ${unverified}`,
  ];
  if (output) {
    lines.push(`- html: ${output.html}`);
    lines.push(`- snapshot: ${output.snapshot}`);
  }
  if (model.warnings.length > 0) {
    lines.push('', '## warnings');
    for (const warning of model.warnings) lines.push(`- ${warning}`);
  }
  lines.push(...formatTimelineSection(violations));
  return `${lines.join('\n')}\n`;
}

// [::TICKET::] PX-349 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-349 --for-spec --no-implementation-order`.
function uniqueBase(outputDir, date) {
  let cursor = new Date(date.getTime());
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const stamp = stampNow(cursor);
    const base = path.join(outputDir, stamp);
    if (!fs.existsSync(`${base}.html`) && !fs.existsSync(`${base}.gif`)) return { base, stamp };
    cursor = new Date(cursor.getTime() + 1000);
  }
  throw new WorkspaceError('could not allocate a unique output name', 3, 'Wait one second and re-run.');
}

// [::TICKET::] PX-349 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-349 --for-spec --no-implementation-order`.
function writeHtmlFile(file, html) {
  const temporary = `${file}.tmp`;
  fs.writeFileSync(temporary, html, 'utf8');
  fs.renameSync(temporary, file);
}

// [::TICKET::] PX-349, PX-511 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-349|PX-511)' --for-spec --no-implementation-order`.
function sources() {
  const read = (name) => fs.readFileSync(path.join(MODULE_DIR, 'progress-gif', name), 'utf8');
  return {
    icodSource: read('icod.js'),
    loopSource: read('loop.js'),
    layoutSource: read('layout.js'),
    engineSource: read('engine.js'),
    viewerSource: read('viewer.js'),
  };
}

// [::TICKET::] PX-352, PX-353 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-352|PX-353) --for-spec --no-implementation-order`.
async function collectUsageSeries(root, model, options) {
  try {
    const aggregation = await aggregateUsage({
      directory: root,
      cachePath: usageCachePath(root, options),
      dateKey: (ms) => displayDateKey(ms, 'ms'),
    });
    model.warnings.push(...aggregation.warnings);
    return { series: dailySeries(aggregation.groups), available: !aggregation.projectsDirMissing };
  } catch (error) {
    model.warnings.push(`usage unavailable: ${error.message}`);
    return { series: [], available: false };
  }
}

// [::TICKET::] PX-381 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-381 --for-spec --no-implementation-order`.
export async function run(root, options) {
  const model = analyzeWorkspace(root, options);
  if (!Number.isFinite(model.analysisTime)) {
    model.analysisTime = Number.isFinite(options.now) ? options.now : Date.now();
  }
  const workspaceName = path.basename(root);
  const titleName = `${workspaceName}${readVersionSuffix()}`;
  model.titleName = titleName;
  const usageScan = await collectUsageSeries(root, model, options);
  model.usage = usageScan.series;
  model.usageAvailable = usageScan.available;
  const estimatedLayout = computeLayout(model, { measureText: (text) => String(text).length * 7, scale: options.scale });
  const fitted = fitFramesToCeiling(estimatedLayout, options.frames, options.maxBytes);
  if (fitted.frames !== options.frames) {
    options = { ...options, frames: fitted.frames };
    model.warnings.push(...fitted.warnings);
  }
  const frames = buildFrames(model, options);
  const finalFrame = frames[frames.length - 1];
  const finalPackages = model.packages.map((pkg, index) => ({
    id: pkg.id,
    stages: Object.fromEntries(STAGE_ORDER.map((stage, stageIndex) => [stage, finalFrame.pi[index][stageIndex]])),
  }));
  const violations = validateTimeline({
    model,
    timeline: buildTimeline(model),
    previousSnapshot: model.referenceSnapshot,
    artifactModel: { packages: model.packages },
    finalModel: { packages: finalPackages },
    uncovered: model.uncovered || [],
  });
  model.timelineHealth = {
    mode: model.timelineMode,
    violations: violations.map((violation) => violation.code),
    warnings: violations.filter((violation) => violation.severity === 'warning').map((violation) => violation.code),
    eventCount: model.events.length,
    backfillCount: model.backfillCount || 0,
    checkpointCount: model.checkpointCount || 0,
    uncovered: (model.uncovered || []).map((entry) => `${entry.stage}:${entry.packageId || 'workspace'}`),
    finalStateParity: violations.some((violation) => violation.code === 'FINAL_STATE_MISMATCH') ? 'mismatch' : 'ok',
  };
  const fatal = violations.filter((entry) => isFatalViolation(entry, options));
  if (fatal.length > 0) {
    for (const violation of fatal) {
      process.stderr.write(`[timeline] ${violation.code} ${violation.packageId ?? ''} ${violation.stage ?? ''} ${violation.detail}\n`);
    }
    return { model, frames, output: null, violations };
  }
  if (options.dryRun) {
    if (!options.quiet) {
      process.stdout.write(formatMarkdownReport(model, { options, output: null, layout: estimatedLayout, frames, violations }));
    }
    return { model, frames, output: null, violations };
  }
  const outputDir = path.join(root, 'progress-gif');
  fs.mkdirSync(outputDir, { recursive: true });
  const { base, stamp } = uniqueBase(outputDir, new Date());
  const title = titleName;
  const usedText = collectUsedText(model, { title });
  const font = loadFontBundle(path.join(MODULE_DIR, 'progress-gif', 'fonts'), usedText);
  model.warnings.push(...font.warnings);
  // [::TICKET::] PX-480 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-480 --for-spec --no-implementation-order`.
  const crystalImage = readCrystalImageSource();
  model.warnings.push(...crystalImage.warnings);
  const html = renderHtml({
    model,
    options: { ...options, title, frames: options.frames, fps: options.fps, stamp },
    ...sources(),
    fontCss: font.css,
    crystalImageDataUrl: crystalImage.dataUrl,
  });
  const htmlPath = `${base}.html`;
  writeHtmlFile(htmlPath, html);
  const overallProgress = finalFrame && Number.isFinite(finalFrame.overallProgress)
    ? finalFrame.overallProgress
    : null;
  const reference = model.referenceSnapshot
    ? {
      generatedAt: model.referenceSnapshot.generatedAt,
      packages: model.referenceSnapshot.packages,
      runs: model.referenceSnapshot.runs,
    }
    : null;
  const snapshotPath = writeSnapshot(
    snapshotDirectory(root, options, outputDir),
    stamp,
    snapshotFromModel(model, { overallProgress, timelineHealth: model.timelineHealth, reference }),
  );
  const output = { html: htmlPath, snapshot: snapshotPath };
  if (!options.quiet) {
    process.stdout.write(formatMarkdownReport(model, { options, output, layout: estimatedLayout, frames, violations }));
  }
  if (options.open) openBrowser(htmlPath);
  return { model, frames, output, violations };
}

// [::TICKET::] PX-349 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-349 --for-spec --no-implementation-order`.
function openBrowser(file) {
  const url = `file://${file}`;
  const command = process.platform === 'darwin'
    ? ['open', [url]]
    : process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '', url]]
      : ['xdg-open', [url]];
  try {
    spawn(command[0], command[1], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  } catch {
    // Opening a browser is a convenience; the HTML path is already in the report.
  }
}

export async function main() {
  try {
    const options = parseArgs();
    const root = path.resolve(expandHome(options.target));
    let stat;
    try {
      stat = fs.statSync(root);
    } catch {
      throw new WorkspaceError(`target is not a directory: ${root}`, 2, 'Pass an existing workspace directory with -t.');
    }
    if (!stat.isDirectory()) throw new WorkspaceError(`target is not a directory: ${root}`, 2, 'Pass an existing workspace directory with -t.');
    const result = await run(root, options);
    if (result && Array.isArray(result.violations) && result.violations.some((entry) => isFatalViolation(entry, options))) {
      process.exitCode = 1;
    }
  } catch (error) {
    if (error instanceof WorkspaceError) {
      process.stderr.write(`[ERROR] ${error.message}\nCause: ${error.message}\nAction: ${error.action || 'Fix the input and re-run.'}\n`);
      process.exit(error.exitCode || 2);
    }
    process.stderr.write(`[ERROR] ${error.message}\nCause: unexpected failure\nAction: Inspect the error and re-run.\n`);
    process.exit(3);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
