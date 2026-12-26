// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
/**
 * crystal-freshness — ESM facade over the shared freshness core.
 *
 * conver's snapshot and the crystal status writer both consume the CommonJS
 * owner; this facade keeps one implementation for the TypeScript callers.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const shared = require('./crystal-freshness.cjs');

export const CRYSTALIZE_STATUS_FILE_NAME = shared.CRYSTALIZE_STATUS_FILE_NAME;
export const README_FILE_NAME = shared.README_FILE_NAME;
export const INPUT_DIGEST_KEYS = shared.INPUT_DIGEST_KEYS;
export const computeCrystalInputDigests = shared.computeCrystalInputDigests;
export const computeSemanticBoundaryDigest = shared.computeSemanticBoundaryDigest;
export const normalizeSemanticBoundaryState = shared.normalizeSemanticBoundaryState;
export const parseCompletionInstant = shared.parseCompletionInstant;
export const completionInstantOf = shared.completionInstantOf;
export const isCrystalizeArtifactFresh = shared.isCrystalizeArtifactFresh;
export const readCrystalFreshness = shared.readCrystalFreshness;
export default shared;
