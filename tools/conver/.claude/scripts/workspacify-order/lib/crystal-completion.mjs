// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
/**
 * crystal-completion — the shared fully-crystallized verdict for every display.
 *
 * Raw crystal proof (README markers + status completion) belongs to the scheduler's
 * token vocabulary. A display diamond additionally requires conver's own completion
 * judgment: endpoint READY, terminal tickets, fresh inputs and no active residue.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import {
  CRYSTAL_TOKEN_ABSENT,
  CRYSTAL_TOKEN_COMPLETE,
  CRYSTAL_TOKEN_UNKNOWN,
  readCrystalState,
} from './crystal-token.mjs';
import { readCrystalFreshness } from './crystal-freshness.mjs';
import { isPackageEndpoint, isRecord, isTicketSetTerminal } from './boundary-endpoint.mjs';

const TICKETS_FILE_NAME = 'Tickets.json';
const BOUNDARY_STATE_FILE_NAME = '.conver-boundary.json';
const README_FILE_NAME = 'README.md';
const CRYSTALIZE_STATUS_FILE_NAME = 'CRYSTALIZE-Status.json';
const RESIDUE_TOKEN_PATTERN = /^C[1-9]\d*$/;
const CACHE_STAT_FILES = Object.freeze([
  README_FILE_NAME,
  CRYSTALIZE_STATUS_FILE_NAME,
  TICKETS_FILE_NAME,
  BOUNDARY_STATE_FILE_NAME,
  'RFC.md',
  'RFC-GRAPH.json',
  'RFC-Dirs-Tree.json',
  'RFC-GRAPHIFY-Status.json',
  'RFC-BOUNDIFY-Status.json',
]);

/** Create one per-render cache keyed by package directory and input stat signature. */
export function createCrystalCompletionCache() {
  return new Map();
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function cacheSignature(packageDirectory) {
  return CACHE_STAT_FILES.map((name) => {
    const file = join(packageDirectory, name);
    if (!existsSync(file)) return `${name}:missing`;
    try {
      const stats = statSync(file);
      return `${name}:${stats.mtimeMs}:${stats.size}`;
    } catch {
      return `${name}:unreadable`;
    }
  }).join('|');
}

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function readJsonFile(file) {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Pure predicate over the facts conver itself uses. A package is fully
 * crystallized only when every condition holds at the same time.
 */
export function isFullyCrystallizedState(input) {
  const {
    rawToken,
    crystalFresh,
    endpointReady,
    ticketsTerminal,
    activeResidueIds = [],
  } = input;
  return rawToken === CRYSTAL_TOKEN_COMPLETE
    && crystalFresh === true
    && endpointReady === true
    && ticketsTerminal === true
    && activeResidueIds.length === 0;
}

/** Format the display token: raw complete proof becomes C? until conver judges full. */
export function formatCrystalDisplayToken({ rawToken, fullyCrystallized }) {
  if (rawToken === CRYSTAL_TOKEN_COMPLETE && fullyCrystallized !== true) {
    return CRYSTAL_TOKEN_UNKNOWN;
  }
  return rawToken;
}

/** Evaluate conver's fully-crystallized judgment for one package directory. */
export function evaluateFullyCrystallized({
  packageDirectory,
  ticketsPath = join(packageDirectory, TICKETS_FILE_NAME),
  cache = undefined,
}) {
  const signature = cacheSignature(packageDirectory);
  const cacheKey = packageDirectory;
  if (cache !== undefined) {
    const cached = cache.get(cacheKey);
    if (cached && cached.signature === signature) return cached.value;
  }
  const tickets = readJsonFile(ticketsPath);
  const boundary = readJsonFile(join(packageDirectory, BOUNDARY_STATE_FILE_NAME));
  const crystalState = readCrystalState(packageDirectory);
  const freshness = readCrystalFreshness(packageDirectory, ticketsPath);
  const rawToken = crystalState.token;
  const ticketsTerminal = isRecord(tickets) ? isTicketSetTerminal(tickets) : false;
  const endpointReady = isRecord(tickets) ? isPackageEndpoint(tickets, boundary) : false;
  const activeResidueIds = RESIDUE_TOKEN_PATTERN.test(rawToken) ? [rawToken] : [];
  const fullyCrystallized = isFullyCrystallizedState({
    rawToken,
    crystalFresh: freshness.fresh,
    endpointReady,
    ticketsTerminal,
    activeResidueIds,
  });
  const value = {
    rawToken,
    token: formatCrystalDisplayToken({ rawToken, fullyCrystallized }),
    fullyCrystallized,
    completedAt: fullyCrystallized ? crystalState.completedAt : null,
    fresh: freshness.fresh,
    endpointReady,
    ticketsTerminal,
    activeResidueIds,
    reason: fullyCrystallized ? 'fully-crystallized' : (freshness.reason ?? rawToken),
  };
  if (cache !== undefined) cache.set(cacheKey, { signature, value });
  return value;
}

/** Read the display token and badge clock for one package directory. */
export function readCrystalDisplayState(packageDirectory, cache = undefined) {
  return evaluateFullyCrystallized({ packageDirectory, cache });
}

/** Read only the display token for one package directory. */
export function readCrystalDisplayToken(packageDirectory, cache = undefined) {
  return readCrystalDisplayState(packageDirectory, cache).token;
}

export { CRYSTAL_TOKEN_ABSENT, CRYSTAL_TOKEN_COMPLETE, CRYSTAL_TOKEN_UNKNOWN };
