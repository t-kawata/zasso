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
import {
  buildPersistenceAdditions,
  detectPersistencePolicy,
  evaluatePersistenceMatrix,
} from './persistence-policy.mjs';

/** The finite budget shared by every self-healing loop. */
const DEFAULT_SELF_HEAL_ITERATIONS = 8;

// A finding outside this set cannot be repaired by adding a package. The caller
// must refuse and report it instead of looping forever over the same defect.
const NON_SELF_HEALABLE_PERSISTENCE_FINDINGS = new Set([
  'PORT_NOT_BOUND',
  'BACKEND_PREFIX_NOT_BOUND',
  'PORT_ROLE_COLLISION',
  'INVALID_BACKEND_SUFFIX',
  'INVALID_BACKEND_STATUS',
  'DUPLICATE_BACKEND_SUFFIX',
]);

/** Run evaluate -> plan -> apply until complete or the budget is exhausted. */
export function runSelfHealLoop({ evaluate, plan, apply, maxIterations = DEFAULT_SELF_HEAL_ITERATIONS }) {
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

// [::TICKET::] PX-462, PX-463, PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463|PX-468) --for-spec --no-implementation-order`.
function buildRoleAdditions({ missing, prefix, packages, resolvePath = null }) {
  const allocator = createIdAllocator({ packageIds: (packages ?? []).map((pkg) => pkg.id) });
  return missing.map((role) => {
    const shape = roleShape(role);
    const placement = typeof resolvePath === 'function' ? resolvePath({ prefix, role }) : null;
    return {
      id: allocator.nextPackage(),
      name: `${prefix}-${role}`,
      path: placement?.path ?? `crates/${prefix}-${role}`,
      ...shape,
      ...(placement?.layer ? { layer: placement.layer } : {}),
      responsibilities: [`own the ${role} interface behavior and its operation bindings`],
      seed_required: true,
      owns: { objects: [], claims: [], invariants: [], state_machines: [], error_codes: [], required_tests: [] },
    };
  });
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
    resolvePath = null,
    maxIterations = DEFAULT_SELF_HEAL_ITERATIONS,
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
    const additions = buildRoleAdditions({ missing: before.missing, prefix, packages, resolvePath });
    return { status: 'REVIEW_REQUIRED', policy, before, missing: before.missing, plan: { additions, missing: before.missing } };
  }

  const history = [];
  let current = before;
  let currentPackages = packages;
  for (let iterations = 1; iterations <= maxIterations; iterations += 1) {
    const additions = buildRoleAdditions({ missing: current.missing, prefix, packages: currentPackages, resolvePath });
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

/**
 * Enforce the five-entry persistence matrix.
 *
 * Missing entries and a missing shared suite are self-healed. A free-prefix port
 * that is unbound, a role-suffix collision, an invalid status or a suffixed
 * variant is refused because adding a package cannot repair the declaration.
 */
// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
export function enforcePersistenceMatrix(input = {}) {
  const {
    packages = [],
    databasePolicy = null,
    apply = null,
    reload = null,
    resolvePath = null,
    maxIterations = DEFAULT_SELF_HEAL_ITERATIONS,
  } = input;
  const policy = detectPersistencePolicy({ databasePolicy, packages });
  if (!policy.enabled) {
    return { status: 'SKIPPED', policy, before: null, missing: [], findings: [] };
  }

  const before = evaluatePersistenceMatrix({ packages, databasePolicy });
  const blocking = before.findings.filter((entry) => NON_SELF_HEALABLE_PERSISTENCE_FINDINGS.has(entry.code));
  if (blocking.length > 0) {
    return { status: 'REVIEW_REQUIRED', policy, before, missing: before.missing, findings: blocking };
  }
  if (before.ok) {
    return { status: 'PASS', policy, before, missing: [], findings: [] };
  }
  if (typeof apply !== 'function') {
    const additionsPlan = buildPersistenceAdditions({
      missing: before.missing,
      portPackage: before.portPackage,
      backendPrefix: before.backendPrefix,
      packages,
      databasePolicy,
      resolvePath,
    });
    return {
      status: 'REVIEW_REQUIRED',
      policy,
      before,
      missing: before.missing,
      findings: before.findings,
      plan: { additions: additionsPlan.additions, missing: before.missing, suiteMissing: additionsPlan.suiteMissing },
    };
  }

  let current = before;
  let currentPackages = packages;
  for (let iterations = 1; iterations <= maxIterations; iterations += 1) {
    const additionsPlan = buildPersistenceAdditions({
      missing: current.missing,
      portPackage: current.portPackage,
      backendPrefix: current.backendPrefix,
      packages: currentPackages,
      databasePolicy,
      resolvePath,
    });
    const plan = {
      additions: additionsPlan.additions,
      missing: current.missing,
      suiteMissing: additionsPlan.suiteMissing,
    };
    const applied = apply(plan);
    currentPackages = typeof reload === 'function'
      ? reload()
      : (Array.isArray(applied) ? applied : currentPackages);
    const after = evaluatePersistenceMatrix({ packages: currentPackages, databasePolicy });
    if (after.ok) {
      return { status: 'SELF_HEALED', policy, before, after, missing: [], plan, iterations };
    }
    const afterBlocking = after.findings.filter((entry) => NON_SELF_HEALABLE_PERSISTENCE_FINDINGS.has(entry.code));
    if (afterBlocking.length > 0) {
      return {
        status: 'REVIEW_REQUIRED',
        policy,
        before,
        after,
        missing: after.missing,
        findings: afterBlocking,
        iterations,
      };
    }
    current = after;
  }
  return {
    status: 'SELF_HEAL_INCOMPLETE',
    policy,
    before,
    missing: current.missing,
    findings: current.findings,
    iterations: maxIterations,
  };
}
