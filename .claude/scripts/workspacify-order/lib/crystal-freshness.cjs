'use strict';

/**
 * crystal-freshness — semantic input identity for crystalized README artifacts.
 *
 * Filesystem timestamps move on checkout, restore and forced boundary reruns even
 * when the bytes did not change. Freshness therefore compares semantic content
 * digests when the status carries them, then legacy stage receipts, and finally
 * falls back to the historical mtime comparison.
 */

const { createHash } = require('node:crypto');
const { existsSync, readFileSync, readdirSync, statSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  computeCanonicalTicketSetDigest,
  ticketSetDigestMatches,
} = require('../../tickets/lib/ticket-set-digest.cjs');

const CRYSTALIZE_STATUS_FILE_NAME = 'CRYSTALIZE-Status.json';
const README_FILE_NAME = 'README.md';
const BOUNDARY_STATE_FILE_NAME = '.conver-boundary.json';
const CRYSTALIZE_FINAL_STEP = '3';
const COMPLETION_INSTANT_FIELDS = Object.freeze(['completed_at', 'updated_at']);
const INSTANT_WITH_TIME = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const TEMPLATE_MARKERS = Object.freeze(['<::TEMPLATE-README::>', '<::TEMPLATE-EXAMPLES::>']);
const INPUT_DIGEST_KEYS = Object.freeze(['tickets', 'boundary', 'rfc', 'graph', 'dirs']);
const GRAPHIFY_STATUS_FILE_NAME = 'RFC-GRAPHIFY-Status.json';
const BOUNDIFY_STATUS_FILE_NAME = 'RFC-BOUNDIFY-Status.json';
const VOLATILE_BOUNDARY_TIMESTAMP_KEYS = new Set(['startedAt', 'finishedAt']);

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function isPlainRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex');
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function digestString(value) {
  return 'sha256:' + sha256Hex(value);
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function digestFile(filePath) {
  if (typeof filePath !== 'string' || !existsSync(filePath)) return null;
  try {
    return digestString(readFileSync(filePath));
  } catch {
    return null;
  }
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function readJsonFile(filePath) {
  if (typeof filePath !== 'string' || !existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function expandHomePath(value) {
  if (typeof value !== 'string' || value.length === 0) return null;
  if (value === '~') return os.homedir();
  if (value.startsWith('~/')) return path.join(os.homedir(), value.slice(2));
  return value;
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function resolveInputPath(packageDirectory, configured, fallbackName) {
  const localFallback = path.join(packageDirectory, fallbackName);
  const expanded = expandHomePath(configured);
  if (expanded === null) return localFallback;
  const resolved = path.isAbsolute(expanded) ? expanded : path.resolve(packageDirectory, expanded);
  if (!existsSync(resolved) && existsSync(localFallback)) return localFallback;
  return resolved;
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function resolveCrystalInputPaths({ packageDirectory, ticketsPath, status }) {
  const record = isPlainRecord(status) ? status : {};
  const sourceFile = resolveInputPath(packageDirectory, record.sourceFile, 'RFC.md');
  const graphFile = resolveInputPath(packageDirectory, record.graphFile, 'RFC-GRAPH.json');
  const dirsFile = path.join(packageDirectory, 'RFC-Dirs-Tree.json');
  const boundaryFile = path.join(packageDirectory, BOUNDARY_STATE_FILE_NAME);
  return {
    tickets: ticketsPath ?? path.join(packageDirectory, 'Tickets.json'),
    boundary: boundaryFile,
    rfc: sourceFile,
    graph: graphFile,
    dirs: dirsFile,
  };
}

/** Deep, key-sorted plain value for deterministic hashing. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!isPlainRecord(value)) return value;
  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    sorted[key] = stableValue(value[key]);
  }
  return sorted;
}

/**
 * Remove the timestamps a forced boundary rerun moves without changing boundary
 * semantics, and normalize a matching legacy digest to its canonical spelling.
 */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function normalizeSemanticBoundaryState(state, ticketsData) {
  if (!isPlainRecord(state)) return state;
  const normalized = JSON.parse(JSON.stringify(state));
  const normalizeRecord = (record) => {
    if (!isPlainRecord(record)) return;
    for (const key of VOLATILE_BOUNDARY_TIMESTAMP_KEYS) delete record[key];
    for (const value of Object.values(record)) normalizeRecord(value);
  };
  normalizeRecord(normalized);
  if (
    ticketsData !== null
    && typeof ticketsData === 'object'
    && typeof normalized.ticketSetDigest === 'string'
    && ticketSetDigestMatches(normalized.ticketSetDigest, ticketsData)
  ) {
    normalized.ticketSetDigest = computeCanonicalTicketSetDigest(ticketsData);
  }
  return normalized;
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function computeSemanticBoundaryDigest(state, ticketsData) {
  if (!isPlainRecord(state)) return null;
  const normalized = normalizeSemanticBoundaryState(state, ticketsData);
  return digestString(JSON.stringify(stableValue(normalized)));
}

/** Compute the current semantic digest of every crystalize input. */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function computeCrystalInputDigests({ packageDirectory, ticketsPath, status = null }) {
  const inputs = resolveCrystalInputPaths({ packageDirectory, ticketsPath, status });
  const ticketsData = readJsonFile(inputs.tickets);
  const boundaryData = readJsonFile(inputs.boundary);
  return {
    tickets: isPlainRecord(ticketsData) ? computeCanonicalTicketSetDigest(ticketsData) : null,
    boundary: computeSemanticBoundaryDigest(boundaryData, ticketsData),
    rfc: digestFile(inputs.rfc),
    graph: digestFile(inputs.graph),
    dirs: digestFile(inputs.dirs),
  };
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function parseCompletionInstant(status) {
  if (!isPlainRecord(status)) return null;
  const steps = isPlainRecord(status.steps) ? status.steps : null;
  const stepDone = steps?.[CRYSTALIZE_FINAL_STEP] === 'done';
  const completedAt = typeof status.completed_at === 'string' && status.completed_at.length > 0;
  if (!stepDone && !completedAt) return null;
  for (const field of COMPLETION_INSTANT_FIELDS) {
    const value = status[field];
    if (typeof value !== 'string' || !INSTANT_WITH_TIME.test(value)) continue;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function completionInstantOf(status) {
  return parseCompletionInstant(status);
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function isCrystalizeArtifactFresh(input) {
  if (!input.hasReadme) return false;
  if (TEMPLATE_MARKERS.some((marker) => input.readmeText.includes(marker))) return false;
  const completionInstant = parseCompletionInstant(input.status);
  if (completionInstant === null) return false;
  const changedAt = Number.isNaN(input.changedAtMs) ? 0 : input.changedAtMs;
  return completionInstant >= changedAt;
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function inputMtimeFresh(completionInstant, filePath) {
  if (!existsSync(filePath)) return true;
  try {
    return completionInstant >= statSync(filePath).mtimeMs;
  } catch {
    return false;
  }
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function readReceipt(statusPath) {
  const status = readJsonFile(statusPath);
  return isPlainRecord(status) && isPlainRecord(status.receipt) ? status.receipt : null;
}

const EVIDENCE_SKIP_DIRECTORIES = new Set(['node_modules', 'target', 'dist', '.git']);

function walkEvidenceFiles(directory, files = []) {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    if (EVIDENCE_SKIP_DIRECTORIES.has(entry.name)) continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) walkEvidenceFiles(fullPath, files);
    else if (entry.isFile()) files.push(fullPath);
  }
  return files;
}

function sha256Text(value) {
  return createHash('sha256').update(value).digest('hex');
}

function digestTextFile(filePath) {
  if (!existsSync(filePath)) return null;
  try {
    return sha256Text(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Reproduce the package evidence digest crystalize-readme records in
 * status.grill.evidence.digest. This works for legacy status documents where
 * per-input input_digests were never written.
 */
function computeLegacyEvidenceDigest({ packageDirectory, rfcPath, graphPath }) {
  const graphText = existsSync(graphPath) ? readFileSync(graphPath, 'utf8') : null;
  const sourceText = existsSync(rfcPath) ? readFileSync(rfcPath, 'utf8') : '';
  const examples = walkEvidenceFiles(path.join(packageDirectory, 'examples'))
    .sort()
    .map((file) => ({ path: file, digest: digestTextFile(file) }));
  const digests = {
    graph: graphText !== null ? sha256Text(graphText) : sha256Text('missing-graph'),
    source: sha256Text(sourceText),
    seed: digestTextFile(path.join(packageDirectory, 'RFC-SEED.md')),
    obligation: digestTextFile(path.join(packageDirectory, 'OBLIGATION.json')),
    stepContracts: digestTextFile(path.join(packageDirectory, 'RFC-STEP-CONTRACTS.json')),
    specs: sha256Text(JSON.stringify([])),
    examples: sha256Text(JSON.stringify(examples)),
  };
  return sha256Text(JSON.stringify(
    Object.keys(digests).sort().map((key) => [key, digests[key]]),
  ));
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function normalizeDigestSpelling(value) {
  if (typeof value !== 'string' || value.length === 0) return null;
  return value.startsWith('sha256:') ? value : `sha256:${value}`;
}

function receiptProof(digest, expectedValues) {
  const expected = expectedValues
    .map(normalizeDigestSpelling)
    .filter((value) => value !== null);
  if (expected.length === 0) return null;
  if (digest === null) return false;
  return expected.some((value) => value === digest);
}

/**
 * Legacy statuses have no input_digests. Existing stage receipts and the boundary
 * proof still carry content identity; any input without such proof falls back to
 * the historical mtime comparison.
 */
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function isLegacyFresh({ packageDirectory, ticketsPath, status, completionInstant }) {
  const inputs = resolveCrystalInputPaths({ packageDirectory, ticketsPath, status });
  const ticketsData = readJsonFile(inputs.tickets);
  const boundaryData = readJsonFile(inputs.boundary);
  const boundaryHasDigest = isPlainRecord(boundaryData)
    && typeof boundaryData.ticketSetDigest === 'string';
  const boundaryProof = boundaryHasDigest && isPlainRecord(ticketsData)
    ? ticketSetDigestMatches(boundaryData.ticketSetDigest, ticketsData)
    : null;

  const graphifyReceipt = readReceipt(path.join(packageDirectory, GRAPHIFY_STATUS_FILE_NAME));
  const boundifyReceipt = readReceipt(path.join(packageDirectory, BOUNDIFY_STATUS_FILE_NAME));
  const boundifyInputs = isPlainRecord(boundifyReceipt?.inputDigests)
    ? boundifyReceipt.inputDigests
    : {};
  const rfcProof = receiptProof(digestFile(inputs.rfc), [
    graphifyReceipt?.sourceDigest,
    boundifyReceipt?.sourceDigest,
  ]);
  const graphProof = receiptProof(digestFile(inputs.graph), [
    graphifyReceipt?.outputDigest,
    boundifyInputs.graph,
  ]);
  const dirsProof = receiptProof(digestFile(inputs.dirs), [
    boundifyReceipt?.outputDigest,
  ]);

  const recordedEvidence = isPlainRecord(status?.grill?.evidence)
    && typeof status.grill.evidence.digest === 'string'
    && status.grill.evidence.digest.length > 0;
  const evidenceProof = recordedEvidence
    ? computeLegacyEvidenceDigest({
      packageDirectory,
      rfcPath: inputs.rfc,
      graphPath: inputs.graph,
    }) === status.grill.evidence.digest
    : null;
  const rfcFresh = evidenceProof === true
    || rfcProof === true
    || inputMtimeFresh(completionInstant, inputs.rfc);
  const graphFresh = evidenceProof === true
    || graphProof === true
    || inputMtimeFresh(completionInstant, inputs.graph);
  const checks = [
    ['tickets', boundaryProof === true || inputMtimeFresh(completionInstant, inputs.tickets)],
    ['boundary', boundaryProof === true || inputMtimeFresh(completionInstant, inputs.boundary)],
    ['rfc', rfcFresh],
    ['graph', graphFresh],
    ['dirs', dirsProof === true || inputMtimeFresh(completionInstant, inputs.dirs)],
  ];
  const failed = checks.find(([, fresh]) => fresh !== true);
  return {
    fresh: failed === undefined,
    reason: failed === undefined ? 'legacy-proof' : `legacy-stale:${failed[0]}`,
  };
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function readCrystalFreshness(packageDirectory, ticketsPath) {
  const readmePath = path.join(packageDirectory, README_FILE_NAME);
  if (!existsSync(readmePath)) {
    return { completionInstant: null, fresh: false, reason: 'readme-missing' };
  }
  let readmeText;
  try {
    readmeText = readFileSync(readmePath, 'utf8');
  } catch {
    return { completionInstant: null, fresh: false, reason: 'readme-unreadable' };
  }
  const status = readJsonFile(path.join(packageDirectory, CRYSTALIZE_STATUS_FILE_NAME));
  const completionInstant = parseCompletionInstant(status);
  if (completionInstant === null) {
    return { completionInstant: null, fresh: false, reason: 'status-incomplete' };
  }
  if (TEMPLATE_MARKERS.some((marker) => readmeText.includes(marker))) {
    return { completionInstant, fresh: false, reason: 'template-marker' };
  }
  const recorded = isPlainRecord(status) && isPlainRecord(status.input_digests)
    ? status.input_digests
    : null;
  if (recorded !== null && INPUT_DIGEST_KEYS.every((key) => Object.prototype.hasOwnProperty.call(recorded, key))) {
    const current = computeCrystalInputDigests({ packageDirectory, ticketsPath, status });
    const changed = INPUT_DIGEST_KEYS.find((key) => recorded[key] !== current[key]);
    return {
      completionInstant,
      fresh: changed === undefined,
      reason: changed === undefined ? 'content-digest' : `content-changed:${changed}`,
    };
  }
  const legacy = isLegacyFresh({ packageDirectory, ticketsPath, status, completionInstant });
  return { completionInstant, fresh: legacy.fresh, reason: legacy.reason };
}

module.exports = {
  CRYSTALIZE_STATUS_FILE_NAME,
  README_FILE_NAME,
  INPUT_DIGEST_KEYS,
  TEMPLATE_MARKERS,
  computeCrystalInputDigests,
  computeLegacyEvidenceDigest,
  computeSemanticBoundaryDigest,
  normalizeSemanticBoundaryState,
  parseCompletionInstant,
  completionInstantOf,
  isCrystalizeArtifactFresh,
  readCrystalFreshness,
};
