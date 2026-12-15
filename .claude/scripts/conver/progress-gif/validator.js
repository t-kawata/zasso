// [::TICKET::] PX-434 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-434 --for-spec --no-implementation-order`.
/**
 * Chronology invariants for the progress timeline.
 *
 * A broken timeline must fail before an HTML file is published. The validator
 * reports named violations; the caller decides whether the failure is fatal.
 */
import {
  clamp01, computeDensity, findReferencePackage, gateImplementationProgress, indexReferencePackages,
  progressAt, progressAtExcludingStage, progressStateAt, STAGE_ORDER, STAGE_WEIGHT,
} from './loop.js';

export const MAX_ORDER_SKEW_MS = 60 * 1000;
export const MAX_COLLAPSE_MS = 60 * 1000;
export const FINAL_STATE_TOLERANCE = 0.01;
const PREVIOUS_PROGRESS_EPSILON = 1e-6;
// Mirrors createPackageModels: every package weighs at least one obligation.
const MIN_PACKAGE_WEIGHT = 1;

/** Weight one snapshot package contributed when its overall progress was recorded. */
function snapshotPackageWeight(snapshotPkg, currentPkg) {
  const storedTotal = snapshotPkg && snapshotPkg.obligations
    ? Number(snapshotPkg.obligations.total)
    : Number.NaN;
  if (Number.isFinite(storedTotal)) return Math.max(MIN_PACKAGE_WEIGHT, storedTotal);
  // A snapshot without a stored obligation total cannot recover its weight;
  // fall back to the live package weight so unchanged models still round-trip.
  const currentTotal = currentPkg && currentPkg.obligations
    ? Number(currentPkg.obligations.total)
    : 0;
  return Math.max(MIN_PACKAGE_WEIGHT, Number.isFinite(currentTotal) ? currentTotal : 0);
}

/** Stage-weighted density, dropping one stage from the denominator when it predates the snapshot. */
function densityExcludingStage(globalStage, excludedStage) {
  const excludedIndex = excludedStage === null || excludedStage === undefined
    ? -1
    : STAGE_ORDER.indexOf(excludedStage);
  if (excludedIndex < 0) return clamp01(computeDensity(globalStage));
  let weighted = 0;
  let totalWeight = 0;
  for (let index = 0; index < STAGE_ORDER.length; index += 1) {
    if (index === excludedIndex) continue;
    weighted += STAGE_WEIGHT[index] * globalStage[index];
    totalWeight += STAGE_WEIGHT[index];
  }
  return totalWeight > 0 ? clamp01(weighted / totalWeight) : 0;
}

/**
 * Recompute the previous snapshot's overall progress on its own package set and
 * weights. Obligation totals grow after a snapshot, so using current weights
 * changes the denominator of a historical weighted average.
 */
function progressAtPreviousWeights(model, timestamp, previousSnapshot, excludedStage = null) {
  const previousPackages = Array.isArray(previousSnapshot && previousSnapshot.packages)
    ? previousSnapshot.packages
    : [];
  if (previousPackages.length === 0) {
    return excludedStage === null || excludedStage === undefined
      ? progressAt(model, timestamp)
      : progressAtExcludingStage(model, timestamp, excludedStage);
  }
  const state = progressStateAt(model, timestamp);
  const indexById = new Map();
  const indexByPath = new Map();
  for (const [index, pkg] of (model.packages || []).entries()) {
    indexById.set(pkg.id, index);
    if (pkg.path) indexByPath.set(pkg.path, index);
  }
  const weightedStages = STAGE_ORDER.map(() => 0);
  let totalWeight = 0;
  for (const snapshotPkg of previousPackages) {
    const hasId = snapshotPkg.id !== undefined && snapshotPkg.id !== null;
    let currentIndex = hasId ? indexById.get(snapshotPkg.id) : undefined;
    if (currentIndex === undefined && snapshotPkg.path) currentIndex = indexByPath.get(snapshotPkg.path);
    const currentPkg = currentIndex === undefined ? null : model.packages[currentIndex];
    const stages = currentIndex === undefined
      ? STAGE_ORDER.map(() => 0)
      : (state.pi[currentIndex] || []);
    const weight = snapshotPackageWeight(snapshotPkg, currentPkg);
    if (!(weight > 0)) continue;
    totalWeight += weight;
    for (let stageIndex = 0; stageIndex < STAGE_ORDER.length; stageIndex += 1) {
      weightedStages[stageIndex] += (Number(stages[stageIndex]) || 0) * weight;
    }
  }
  if (!(totalWeight > 0)) return 0;
  const globalStage = weightedStages.map((value) => value / totalWeight);
  return densityExcludingStage(globalStage, excludedStage);
}

// [::TICKET::] PX-433 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-433 --for-spec --no-implementation-order`.
function createViolation(code, detail, severity = 'error') {
  return { code, severity, ...detail };
}

/** The gated stage vector of one package model. */
// [::TICKET::] PX-450 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-450 --for-spec --no-implementation-order`.
function computeGatedStageVector(pkg) {
  return gateImplementationProgress(STAGE_ORDER.map((stage) => Number(pkg && pkg.stages && pkg.stages[stage]) || 0));
}

/**
 * Did the accepted snapshot carry this stage at all?
 *
 * A snapshot written before the stage existed has no field; treating it as zero
 * would report a regression the stage never had.
 */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function referenceHasStage(referenceSnapshot, stage) {
  return ((referenceSnapshot && referenceSnapshot.packages) || [])
    .some((pkg) => Boolean(pkg && pkg.stages)
      && Object.prototype.hasOwnProperty.call(pkg.stages, stage));
}

/**
 * The final state the monotonic timeline can reach.
 *
 * The renderer scales pre-reference events to the gated reference and the rest
 * to the gated artifact, so a stage can only end at the larger of the two.
 * Comparing a frame with the raw artifact fails for every legitimate rework
 * reset; comparing it with this maximum keeps the check meaningful.
 */
// [::TICKET::] PX-450 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-450 --for-spec --no-implementation-order`.
export function buildExpectedFinalState(artifactModel, previousSnapshot = null, tolerance = FINAL_STATE_TOLERANCE) {
  const referenceIndex = indexReferencePackages(previousSnapshot);
  const packages = [];
  const regressions = [];
  for (const artifactPkg of (artifactModel && artifactModel.packages) || []) {
    const gatedArtifact = computeGatedStageVector(artifactPkg);
    const referencePkg = findReferencePackage(referenceIndex, artifactPkg);
    const gatedReference = referencePkg ? computeGatedStageVector(referencePkg) : gatedArtifact;
    const expected = gatedArtifact.slice();
    for (let index = 0; index < STAGE_ORDER.length; index += 1) {
      if (gatedReference[index] - gatedArtifact[index] > tolerance) {
        regressions.push({
          packageId: artifactPkg.id,
          stage: STAGE_ORDER[index],
          artifact: gatedArtifact[index],
          reference: gatedReference[index],
        });
        expected[index] = gatedReference[index];
      }
    }
    packages.push({
      id: artifactPkg.id,
      stages: Object.fromEntries(STAGE_ORDER.map((stage, index) => [stage, expected[index]])),
    });
  }
  return { packages, regressions };
}

/** True when a violation must block publication. Named warnings block only under --strict. */
// [::TICKET::] PX-450 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-450 --for-spec --no-implementation-order`.
export function isFatalViolation(entry, { strict = false } = {}) {
  return strict || entry.severity !== 'warning';
}

/**
 * Check the timeline's clock, collapse, previous-progress round-trip, and final
 * state parity. A clean timeline returns an empty array.
 */
export function validateTimeline(options = {}) {
  const {
    model = {}, timeline = {}, previousSnapshot = null, artifactModel = null, finalModel = null, uncovered = [],
  } = options;
  const violations = [];
  const events = (timeline.timeline || []).filter((entry) => entry.kind === 'stage');
  const historyMode = model.timelineMode === 'history';

  for (const event of events) {
    if (historyMode && !event.recordId) {
      violations.push(createViolation('MISSING_STAGE_RECORD', {
        packageId: event.packageId ?? null,
        stage: event.stage,
        detail: 'history mode stage event has no record id',
      }));
    }
    if (Number.isFinite(event.orderT) && Number.isFinite(event.evidenceT)
      && Math.abs(event.orderT - event.evidenceT) > MAX_ORDER_SKEW_MS) {
      violations.push(createViolation('ORDER_SKEW', {
        packageId: event.packageId ?? null,
        stage: event.stage,
        detail: `orderT ${event.orderT} differs from evidenceT ${event.evidenceT}`,
      }));
    }
  }

  const buckets = new Map();
  for (const event of events) {
    if (!Number.isFinite(event.orderT) || !Number.isFinite(event.evidenceT)) continue;
    const bucket = buckets.get(event.orderT) || { min: event.evidenceT, max: event.evidenceT, packages: new Set(), stages: new Set() };
    bucket.min = Math.min(bucket.min, event.evidenceT);
    bucket.max = Math.max(bucket.max, event.evidenceT);
    bucket.packages.add(event.packageId ?? 'workspace');
    bucket.stages.add(event.stage);
    buckets.set(event.orderT, bucket);
  }
  for (const [orderT, bucket] of buckets) {
    if (bucket.max - bucket.min > MAX_COLLAPSE_MS) {
      violations.push(createViolation('COLLAPSED_ORDER_TIME', {
        packageId: [...bucket.packages].join(','),
        stage: [...bucket.stages].join(','),
        detail: `orderT ${orderT} holds evidence spanning ${bucket.max - bucket.min}ms`,
      }));
    }
  }

  const previousMode = previousSnapshot && previousSnapshot.timelineHealth && previousSnapshot.timelineHealth.mode;
  const previousSnapshotT = previousSnapshot && Number.isFinite(Date.parse(previousSnapshot.generatedAt))
    ? Date.parse(previousSnapshot.generatedAt)
    : (model.previousRender && model.previousRender.t);
  const previousHasWorkspacify = referenceHasStage(previousSnapshot, 'workspacify');
  if (previousMode === 'history'
    && Number.isFinite(previousSnapshotT)
    && Number.isFinite(previousSnapshot && previousSnapshot.overallProgress)) {
    // A pinned reference and the newest rendered snapshot are different clocks.
    // Compare against the snapshot's own generatedAt, not the display marker.
    // A pre-PX-489 snapshot measured progress without the workspacify weight.
    const excludedStage = previousHasWorkspacify ? null : 'workspacify';
    const current = progressAtPreviousWeights(model, previousSnapshotT, previousSnapshot, excludedStage);
    if (Math.abs(current - previousSnapshot.overallProgress) > PREVIOUS_PROGRESS_EPSILON) {
      violations.push(createViolation('PREVIOUS_PROGRESS_MISMATCH', {
        packageId: null,
        stage: null,
        detail: `progressAt(previous) ${current} != snapshot ${previousSnapshot.overallProgress}`,
      }));
    }
  }

  const referenceT = previousSnapshot && Number.isFinite(Date.parse(previousSnapshot.generatedAt))
    ? Date.parse(previousSnapshot.generatedAt)
    : null;
  if (referenceT !== null && Array.isArray(previousSnapshot.packages) && previousSnapshot.packages.length > 0) {
    // An old snapshot has no timelineHealth, but its package stages are still
    // the last accepted visual state. Skipping it is how a collapsed render
    // published unnoticed.
    const state = progressStateAt(model, referenceT);
    // The id is the snapshot's label; the path is the workspace identity that
    // survives a manifest renumbering. Resolve both before declaring the
    // previous package gone.
    const currentById = new Map();
    const currentByPath = new Map();
    (model.packages || []).forEach((pkg, index) => {
      const progress = state.pi[index] || [];
      currentById.set(pkg.id, progress);
      if (pkg.path) currentByPath.set(pkg.path, progress);
    });
    for (const previousPkg of previousSnapshot.packages) {
      const current = currentById.get(previousPkg.id)
        || (previousPkg.path ? currentByPath.get(previousPkg.path) : undefined);
      if (!current) continue;
      const expected = gateImplementationProgress(STAGE_ORDER.map((stage) => Number(previousPkg.stages && previousPkg.stages[stage]) || 0));
      for (let index = 0; index < STAGE_ORDER.length; index += 1) {
        // A stage the snapshot never carried is unknown, not a 0 regression.
        if (STAGE_ORDER[index] === 'workspacify' && !previousHasWorkspacify) continue;
        const value = Number(current[index]) || 0;
        if (Math.abs(value - expected[index]) <= FINAL_STATE_TOLERANCE) continue;
        violations.push(createViolation('PREVIOUS_STATE_MISMATCH', {
          packageId: previousPkg.id,
          stage: STAGE_ORDER[index],
          detail: `previous ${expected[index]} != current ${value}`,
        }));
      }
    }
  }

  if (referenceT !== null && Array.isArray(previousSnapshot.runs) && previousSnapshot.runs.length > 0) {
    const present = new Set((model.runs || [])
      .filter((run) => Number.isFinite(run.t) && run.t <= referenceT && run.runId)
      .map((run) => run.runId));
    for (const run of previousSnapshot.runs) {
      if (!run.runId) continue;
      const at = Number.isFinite(run.t) ? run.t : Date.parse(run.at);
      if (Number.isFinite(at) && at > referenceT) continue;
      if (present.has(run.runId)) continue;
      violations.push(createViolation('PREVIOUS_RUN_MISSING', {
        packageId: run.packageId ?? null,
        stage: run.stage ?? null,
        detail: `run ${run.runId} is missing from the live model`,
      }));
    }
  }

  // Hard causal edges only. A rerun may revisit an earlier stage; a producer
  // appearing after its consumer cannot be a real command order.
  const CAUSAL_PAIRS = [['educe', 'explain'], ['graphify', 'boundify'], ['boundify', 'split'], ['split', 'make']];
  const firstAt = new Map();
  for (const event of events) {
    if (!Number.isFinite(event.orderT) || firstAt.has(event.stage)) continue;
    firstAt.set(event.stage, event.orderT);
  }
  for (const [producer, consumer] of CAUSAL_PAIRS) {
    const producerAt = firstAt.get(producer);
    const consumerAt = firstAt.get(consumer);
    if (!Number.isFinite(producerAt) || !Number.isFinite(consumerAt)) continue;
    if (consumerAt >= producerAt) continue;
    violations.push(createViolation('CAUSAL_ORDER_VIOLATION', {
      packageId: null,
      stage: `${producer}->${consumer}`,
      detail: `${consumer} at ${consumerAt} precedes ${producer} at ${producerAt}`,
    }));
  }

  for (const entry of uncovered) {
    // A named gap is published with a warning: the stage and package are known
    // and the missing run is reported, so refusing the whole render adds no
    // information. --strict restores the blocking behavior for CI.
    violations.push({ ...entry, code: entry.code || 'UNCOVERED_ARTIFACT_STAGE', severity: 'warning' });
  }

  if (artifactModel) {
    // A real render compares the final frame, not the artifact model it came
    // from. Unit checks without a frame keep the warning shape.
    const expected = buildExpectedFinalState(artifactModel, previousSnapshot);
    for (const regression of expected.regressions) {
      violations.push(createViolation('ARTIFACT_REGRESSION', {
        packageId: regression.packageId,
        stage: regression.stage,
        detail: `artifact ${regression.artifact} < reference ${regression.reference}; the final frame holds at the reference ceiling`,
      }, 'warning'));
    }
    const uncoveredKeys = new Set(uncovered.map((entry) => `${entry.stage}\u0000${entry.packageId ?? ''}`));
    const parity = compareFinalState(finalModel || model, { packages: expected.packages }, {
      severity: finalModel ? 'error' : 'warning',
    });
    for (const discrepancy of parity.discrepancies) {
      // The uncovered warning already names this gap; a second error would only
      // duplicate it. A workspace stage's gap is reported once at workspace
      // scope, so it explains the same discrepancy on every package.
      if (uncoveredKeys.has(`${discrepancy.stage}\u0000${discrepancy.packageId ?? ''}`)) continue;
      if (uncoveredKeys.has(`${discrepancy.stage}\u0000`)) continue;
      violations.push(createViolation(discrepancy.code, discrepancy));
    }
  }
  return violations;
}

/** Compare the history-derived final stage fractions with the artifact final state. */
export function compareFinalState(historyModel, artifactModel, { tolerance = FINAL_STATE_TOLERANCE, severity = 'warning' } = {}) {
  const historyById = new Map(((historyModel && historyModel.packages) || []).map((pkg) => [pkg.id, pkg]));
  const artifactById = new Map(((artifactModel && artifactModel.packages) || []).map((pkg) => [pkg.id, pkg]));
  const discrepancies = [];
  const staged = (pkg) => gateImplementationProgress(STAGE_ORDER.map((stage) => Number(pkg.stages && pkg.stages[stage]) || 0));

  for (const [id, historyPkg] of historyById) {
    const artifactPkg = artifactById.get(id);
    if (!artifactPkg) continue;
    const history = staged(historyPkg);
    const artifact = staged(artifactPkg);
    for (let index = 0; index < STAGE_ORDER.length; index += 1) {
      if (Math.abs(history[index] - artifact[index]) > tolerance) {
        discrepancies.push({
          code: 'FINAL_STATE_MISMATCH',
          severity,
          packageId: id,
          stage: STAGE_ORDER[index],
          detail: `history ${history[index]} != artifact ${artifact[index]}`,
        });
      }
    }
  }
  return { ok: discrepancies.length === 0, discrepancies };
}

export function assertNoViolations(violations) {
  const errors = violations.filter((entry) => entry.severity !== 'warning');
  if (errors.length === 0) return;
  const codes = [...new Set(errors.map((entry) => entry.code))].join(',');
  throw new Error(`timeline violations: ${codes}`);
}
