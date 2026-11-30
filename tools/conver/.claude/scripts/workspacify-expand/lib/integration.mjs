/**
 * Self-healing integration for the stage-one and stage-two commands.
 *
 * The loop never publishes while a gate is red. It is finite: at the iteration
 * budget it returns SELF_HEAL_NONCONVERGENT with the per-iteration findings.
 */

import { createIdAllocator } from './plan.mjs';
import {
  detectMandatoryRolePolicy,
  evaluateMandatoryRoles,
  roleShape,
} from './policy.mjs';

/** Run evaluate -> plan -> apply until complete or the budget is exhausted. */
export function runSelfHealLoop({ evaluate, plan, apply, maxIterations = 8 }) {
  const log = [];
  for (let iterations = 1; iterations <= maxIterations; iterations += 1) {
    const evaluation = evaluate();
    if (evaluation.ok) {
      return { status: 'COMPLETE', iterations, evaluation, log };
    }
    const actions = plan(evaluation.missing ?? []);
    log.push({ iteration: iterations, missing: evaluation.missing ?? [], actionCount: actions?.length ?? 0 });
    if (!actions || actions.length === 0) {
      throw new Error(`SELF_HEAL_NO_PLAN: ${JSON.stringify(evaluation.missing ?? [])}`);
    }
    apply(actions);
  }
  throw new Error(`SELF_HEAL_NONCONVERGENT: ${maxIterations} iterations: ${JSON.stringify(log)}`);
}

// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
function buildRoleAdditions({ missing, prefix, packages }) {
  const allocator = createIdAllocator({ packageIds: (packages ?? []).map((pkg) => pkg.id) });
  return missing.map((role) => ({
    id: allocator.nextPackage(),
    name: `${prefix}-${role}`,
    path: `crates/${prefix}-${role}`,
    ...roleShape(role),
    responsibilities: [`own the ${role} interface behavior and its operation bindings`],
    seed_required: true,
    owns: { objects: [], claims: [], invariants: [], state_machines: [], error_codes: [], required_tests: [] },
  }));
}

/**
 * Enforce the nine roles. A missing role is turned into a self-heal plan; the
 * caller supplies the filesystem/manifest apply and the reload.
 */
export function enforceMandatoryRoles(input = {}) {
  const {
    packages = [],
    prefix = null,
    profile = null,
    units = [],
    apply = null,
    reload = null,
    maxIterations = 8,
  } = input;
  const policy = detectMandatoryRolePolicy({ profile, units, packages });
  if (!policy.enabled) {
    return { status: 'SKIPPED', policy, before: null, missing: [] };
  }

  const before = evaluateMandatoryRoles({ packages, prefix });
  if (before.ok) {
    return { status: 'PASS', policy, before, missing: [] };
  }
  if (typeof apply !== 'function') {
    const additions = buildRoleAdditions({ missing: before.missing, prefix, packages });
    return { status: 'REVIEW_REQUIRED', policy, before, missing: before.missing, plan: { additions, missing: before.missing } };
  }

  const history = [];
  let current = before;
  let currentPackages = packages;
  for (let iterations = 1; iterations <= maxIterations; iterations += 1) {
    const additions = buildRoleAdditions({ missing: current.missing, prefix, packages: currentPackages });
    const plan = { additions, missing: current.missing };
    const applied = apply(plan);
    currentPackages = typeof reload === 'function'
      ? reload()
      : (Array.isArray(applied) ? applied : currentPackages);
    const after = evaluateMandatoryRoles({ packages: currentPackages, prefix });
    if (after.ok) {
      return { status: 'SELF_HEALED', policy, before, after, missing: [], plan, iterations };
    }
    history.push({ iteration: iterations, missing: after.missing });
    current = after;
  }
  return { status: 'SELF_HEAL_INCOMPLETE', policy, before, missing: current.missing, iterations: maxIterations, history };
}
