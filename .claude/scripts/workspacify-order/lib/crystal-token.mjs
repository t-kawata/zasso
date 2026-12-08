// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
/**
 * crystal-token — the one crystalize-readme token formatter and reader.
 *
 * conver's terminal header and the workspacify-order plan both read this module. The
 * header must not own a second copy of the precedence: a token that disagrees with the
 * other surface is a false statement about the workspace.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The status document crystalize-readme leaves beside a package. */
export const CRYSTALIZE_STATUS_FILE_NAME = 'CRYSTALIZE-Status.json';
/** The document whose markers decide whether the run produced a finished README. */
export const README_FILE_NAME = 'README.md';
/** No README was ever written. */
export const CRYSTAL_TOKEN_ABSENT = '--';
/** The README carries no residue marker and the run is complete. */
export const CRYSTAL_TOKEN_COMPLETE = '💎';
/** The status or the run count cannot prove a state. */
export const CRYSTAL_TOKEN_UNKNOWN = 'C?';

/** Residue markers the crystalize loop writes into README.md. */
const README_RESIDUE_MARKERS = ['<::README-RESIDUE::>', '<::EXAMPLES-RESIDUE::>'];
/** Work-unit markers that prove the README is not finished yet. */
const README_TEMPLATE_MARKERS = ['<::TEMPLATE-README::>', '<::TEMPLATE-EXAMPLES::>'];

/** The status step whose completion proves the crystalize loop finished. */
const CRYSTALIZE_FINAL_STEP = '3';
/** A status written before `runs` existed records one completed run. */
const LEGACY_CRYSTAL_RUN_COUNT = 1;
/** Status fields that may carry the completion instant, strongest first. */
const COMPLETION_INSTANT_FIELDS = Object.freeze(['completed_at', 'updated_at']);
/** An instant must carry a time; a date-only value is not a completion clock. */
const INSTANT_WITH_TIME = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/**
 * @typedef {object} CrystalStatusDocument
 * @property {Readonly<Record<string, unknown>>} [steps]
 * @property {unknown} [completed_at]
 * @property {unknown} [runs]
 */

/**
 * @typedef {object} CrystalTokenInput
 * @property {boolean} hasReadme
 * @property {string} readmeText
 * @property {CrystalStatusDocument | null} status
 */

/** True when the status records a completed crystalize run. */
// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
function isCompletedCrystalStatus(status) {
  if (status.steps?.[CRYSTALIZE_FINAL_STEP] === 'done') return true;
  return typeof status.completed_at === 'string' && status.completed_at.length > 0;
}

/** The completed runs the token may print, or null when the count is not provable. */
// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
function resolveCrystalRunCount(status) {
  if (status.runs === undefined || status.runs === null) {
    // Legacy completed status: one completed run before the field existed.
    return LEGACY_CRYSTAL_RUN_COUNT;
  }
  const recordedRuns = status.runs;
  return Number.isInteger(recordedRuns) && recordedRuns >= 1 ? recordedRuns : null;
}

// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
function containsAnyMarker(text, markers) {
  return markers.some((marker) => text.includes(marker));
}

/**
 * Render the crystalize token from the documents the crystalize loop leaves behind.
 *
 * The precedence reads as prose: no README, no completion proof, unfinished template,
 * clean README, residue without a provable count, residue with a count.
 *
 * @param {CrystalTokenInput} input
 * @returns {string}
 */
// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
export function formatCrystalToken(input) {
  if (!input.hasReadme) return CRYSTAL_TOKEN_ABSENT;
  if (input.status === null || !isCompletedCrystalStatus(input.status)) {
    return CRYSTAL_TOKEN_UNKNOWN;
  }
  if (containsAnyMarker(input.readmeText, README_TEMPLATE_MARKERS)) return CRYSTAL_TOKEN_UNKNOWN;
  if (!containsAnyMarker(input.readmeText, README_RESIDUE_MARKERS)) return CRYSTAL_TOKEN_COMPLETE;
  const runs = resolveCrystalRunCount(input.status);
  return runs === null ? CRYSTAL_TOKEN_UNKNOWN : `C${runs}`;
}

/**
 * Read the crystalize status document, or null when it is absent or unreadable.
 * The token and the completion instant share this one read.
 *
 * @param {string} packageDirectory
 * @returns {object | null}
 */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function readStatusDocument(packageDirectory) {
  const statusPath = join(packageDirectory, CRYSTALIZE_STATUS_FILE_NAME);
  if (!existsSync(statusPath)) return null;
  try {
    return JSON.parse(readFileSync(statusPath, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * The completion instant a finished status records, or null.
 * A later `updated_at` is used only when `completed_at` is absent.
 *
 * @param {CrystalStatusDocument | null} status
 * @returns {number | null}
 */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
function parseCompletionInstant(status) {
  if (status === null) return null;
  for (const field of COMPLETION_INSTANT_FIELDS) {
    const value = status[field];
    if (typeof value !== 'string' || !INSTANT_WITH_TIME.test(value)) continue;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * Read the one crystal decision for a package directory.
 *
 * The token is the shared formatter; the completion instant is returned only for
 * a complete token, so a badge and its clock can never disagree.
 *
 * @param {string} packageDirectory
 * @returns {{ token: string, completedAt: number | null }}
 */
// [::TICKET::] PX-489 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-489 --for-spec --no-implementation-order`.
export function readCrystalState(packageDirectory) {
  const readmePath = join(packageDirectory, README_FILE_NAME);
  if (!existsSync(readmePath)) return { token: CRYSTAL_TOKEN_ABSENT, completedAt: null };
  let readmeText;
  try {
    readmeText = readFileSync(readmePath, 'utf8');
  } catch {
    return { token: CRYSTAL_TOKEN_UNKNOWN, completedAt: null };
  }
  const status = readStatusDocument(packageDirectory);
  const token = formatCrystalToken({ hasReadme: true, readmeText, status });
  return {
    token,
    completedAt: token === CRYSTAL_TOKEN_COMPLETE ? parseCompletionInstant(status) : null,
  };
}

/**
 * Read the crystalize token for one package directory.
 *
 * README.md decides whether the run produced a visible document; the status file proves
 * completion and carries the run count. Absence is a fact, not an error.
 *
 * @param {string} packageDirectory
 * @returns {string}
 */
// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
export function readCrystalToken(packageDirectory) {
  return readCrystalState(packageDirectory).token;
}
