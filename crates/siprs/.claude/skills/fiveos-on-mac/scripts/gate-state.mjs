// Pending-gate classification from durable state flags.
//
// A keychain consent or console requirement is a first-class pending gate, not
// an unclassified blocker. The flags are cleared when the predicate passes.
//

export const KEYCHAIN_PENDING_GATE = 'K01';
export const CONSOLE_PENDING_GATE = 'G01';

export const STAGE_ORDER = Object.freeze([
  'S00', 'S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07',
  'S08', 'S09', 'S10', 'S11', 'S12', 'S13', 'S14', 'S15',
]);

// Last-resort gate for a stage that returned 3 without recording one. The
// stage contract still requires an exact registration; this only prevents a
// dead-end block when a stage has a single unambiguous human gate.
export const STAGE_DEFAULT_GATE = Object.freeze({
  S01: 'M02',
  S05: 'X01',
  S07: 'M02',
  S13: 'M08',
});

/**
 * @param {object} state — the parsed state manifest
 * @returns {string|null} the first stage that is not ready
 */
export function findFirstIncompleteStage(state) {
  for (const stage of STAGE_ORDER) {
    if (state?.stages?.[stage]?.state !== 'ready') return stage;
  }
  return null;
}

/**
 * Recover the exact gate a stage intended to wait on. Manual state is the
 * durable record the stage writes; filter it by the incomplete stage and pick
 * the newest entry so a stale earlier step cannot win.
 *
 * @param {object} state — the parsed state manifest
 * @param {object} registry — the parsed gates registry
 * @param {string|null} stage — the incomplete stage
 * @returns {string|null} the gate id or null
 */
export function resolveStageGate(state, registry, stage = findFirstIncompleteStage(state)) {
  if (!stage) return null;
  const steps = registry?.steps ?? [];
  const manual = state?.manual_steps ?? {};
  const candidates = [];
  for (const [id, entry] of Object.entries(manual)) {
    const gateState = entry?.state;
    if (gateState !== 'awaiting_user' && gateState !== 'denied') continue;
    const gate = steps.find((step) => step.id === id);
    if (!gate) continue;
    const stages = gate.stages ?? [gate.stage];
    if (!stages.includes(stage)) continue;
    candidates.push({ id, updatedAt: entry.updated_at ?? '' });
  }
  if (candidates.length > 0) {
    candidates.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    return candidates[0].id;
  }
  return STAGE_DEFAULT_GATE[stage] ?? null;
}

/**
 * @param {object} registry — the parsed gates registry
 * @param {string|null} stage — the incomplete stage
 * @returns {string[]} the gate ids declared for the stage
 */
export function listStageCandidateGates(registry, stage) {
  if (!stage) return [];
  return (registry?.steps ?? [])
    .filter((step) => (step.stages ?? [step.stage]).includes(stage))
    .map((step) => step.id);
}

/**
 * @param {object} state — the parsed state manifest
 * @returns {string|null} the gate id that the flags require, or null
 */
export function resolvePendingGateId(state) {
  if (state?.windows?.keychain_consent === 'pending') return KEYCHAIN_PENDING_GATE;
  if (state?.windows?.console_required === 'pending') return CONSOLE_PENDING_GATE;
  return null;
}
