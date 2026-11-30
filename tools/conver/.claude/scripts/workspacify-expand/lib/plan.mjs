/**
 * The additive extension plan.
 *
 * A plan is pure data: create-only actions, next-free ids, appended tree nodes,
 * appended boundaries, and an order change set. Nothing here writes.
 */

import { extendImplementationOrder } from '../../workspacify-tree/lib/dag.mjs';
import { roleShape, roleSuffixOf } from './policy.mjs';
import { appendTreeChild } from './tree-edit.mjs';

const PACKAGE_ID_WIDTH = 4;
const BOUNDARY_ID_WIDTH = 3;
const BOUNDARY_ID_MAX = 999;

// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
function numericId(prefix, value, width) {
  return `${prefix}-${String(value).padStart(width, '0')}`;
}

// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
function maxNumeric(ids, prefix) {
  let max = 0;
  for (const id of ids) {
    const match = new RegExp(`^${prefix}-(\\d+)$`).exec(String(id));
    if (match) max = Math.max(max, Number(match[1]));
  }
  return max;
}

/** Next-free package and boundary ids, with an explicit capacity failure. */
export function createIdAllocator({ packageIds = [], boundaryIds = [] } = {}) {
  let nextPackageNumber = maxNumeric(packageIds, 'pkg') + 1;
  let nextBoundaryNumber = maxNumeric(boundaryIds, 'boundary') + 1;
  const usedBoundaries = [...boundaryIds];
  return {
// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
    nextPackage() {
      const id = numericId('pkg', nextPackageNumber, PACKAGE_ID_WIDTH);
      nextPackageNumber += 1;
      return id;
    },
// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
    nextBoundary() {
      if (nextBoundaryNumber > BOUNDARY_ID_MAX) {
        throw new Error(`ID_CAPACITY_EXCEEDED: boundary ids are limited to ${BOUNDARY_ID_MAX}`);
      }
      const id = numericId('boundary', nextBoundaryNumber, BOUNDARY_ID_WIDTH);
      nextBoundaryNumber += 1;
      usedBoundaries.push(id);
      return id;
    },
// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
    get usedBoundaries() {
      return [...usedBoundaries];
    },
  };
}

// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
function appendBoundary(boundaries, consumer, provider, connectionKind, reasonCode) {
  if (consumer === provider || consumer == null || provider == null) return;
  if (boundaries.some((entry) => entry.consumer === consumer && entry.provider === provider)) return;
  boundaries.push({ consumer, provider, connectionKind, reasonCode });
}

/** Build a create-only extension plan and the manifest it would publish. */
export function buildExtensionPlan({ manifest, prefix, additions = [] }) {
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
  const current = structuredClone(manifest);
  const existingPackageIds = (current.workspace?.packages ?? []).map((pkg) => pkg.id);
  const allocator = createIdAllocator({
    packageIds: existingPackageIds,
    boundaryIds: (current.dependencies?.boundaries ?? []).map((entry) => entry.id ?? entry.boundary_id),
  });

  const normalized = additions.map((addition) => ({
    ...addition,
    id: addition.id ?? allocator.nextPackage(),
    owns: addition.owns ?? { objects: [], claims: [], invariants: [], state_machines: [], error_codes: [], required_tests: [] },
  }));

  const packages = [...(current.workspace?.packages ?? []), ...normalized];
  const operation = packages.find((pkg) => roleSuffixOf(pkg.name, prefix) === 'operation') ?? null;
  const conformance = packages.find((pkg) => roleSuffixOf(pkg.name, prefix) === 'conformance') ?? null;

  const boundaries = [...(current.dependencies?.boundaries ?? [])];
  for (const addition of normalized) {
    if (operation) appendBoundary(boundaries, addition.id, operation.id, 'typed_protocol_input', 'operation-envelope');
    if (conformance) appendBoundary(boundaries, conformance.id, addition.id, 'conformance', 'conformance');
  }

  const tree = structuredClone(current.workspace?.tree ?? []);
  for (const addition of normalized) appendTreeChild(tree, addition);

  const existingOrder = current.dependencies?.dag?.implementation_order ?? null;
  const implementationOrder = extendImplementationOrder({
    nodeIds: packages.map((pkg) => pkg.id),
    edges: boundaries.flatMap((boundary) => {
      const from = boundary.consumer_package ?? boundary.consumer;
      const to = boundary.provider_package ?? boundary.provider;
      return typeof from === 'string' && typeof to === 'string' ? [{ from, to }] : [];
    }),
    existingOrder,
  });

  const nextManifest = {
    ...current,
    workspace: { ...(current.workspace ?? {}), packages, tree },
    dependencies: {
      ...(current.dependencies ?? {}),
      boundaries,
      dag: {
        ...(current.dependencies?.dag ?? {}),
        implementation_order: implementationOrder,
      },
    },
  };

  return {
    actions: normalized.map((addition) => ({ kind: 'create', packageId: addition.id, path: addition.path })),
    additions: normalized.map((addition) => ({
      ...addition,
      responsibilities: addition.responsibilities ?? [`own the ${addition.name} interface behavior`],
      ...roleShape(roleSuffixOf(addition.name, prefix) ?? 'rest'),
    })),
    packages,
    boundaries,
    order: implementationOrder,
    existingPackageIds,
    newPackageIds: normalized.map((addition) => addition.id),
    manifest: nextManifest,
    writes: [],
  };
}

/** Reject any plan that is not append-only over the existing catalog. */
export function assertAdditivePlan({ plan, manifest }) {
  (plan.actions ?? []).forEach((action, index) => {
    if (action.kind !== 'create') {
      throw new Error(`NON_ADDITIVE_CHANGE: actions[${index}] is ${action.kind}`);
    }
  });

  const currentById = new Map((manifest.workspace?.packages ?? []).map((pkg) => [pkg.id, pkg]));
  const nextById = new Map((plan.packages ?? []).map((pkg) => [pkg.id, pkg]));
  for (const id of plan.existingPackageIds ?? []) {
    const before = currentById.get(id);
    const after = nextById.get(id);
    if (!before || !after) {
      throw new Error(`NON_ADDITIVE_CHANGE: ${id}.presence`);
    }
    for (const field of ['path', 'layer', 'kind', 'name']) {
      if (before[field] !== after[field]) {
        throw new Error(`NON_ADDITIVE_CHANGE: ${id}.${field}`);
      }
    }
  }
  return true;
}

/** The manifest after the plan; the input manifest is not mutated. */
export function applyPlanToManifest(manifest, plan) {
  return plan.manifest ?? structuredClone(manifest);
}
