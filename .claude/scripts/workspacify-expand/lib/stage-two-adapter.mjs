// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
/**
 * Stage-two (workspacify-allocate) adapter for the mandatory-role self-heal.
 *
 * It appends packages to the tree manifest, scoped boundaries to the manifest,
 * and seed authoring entries to the allocate decisions. Existing entries are
 * never rewritten.
 */

import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { buildBoundaryContractScope } from '../../workspacify-tree/lib/contract-clauses.mjs';
import { extendImplementationOrder } from '../../workspacify-tree/lib/dag.mjs';
import { computeSelfHash } from '../../workspacify-tree/lib/render.mjs';
import { buildAuthoringPacket, buildPersistenceAuthoringPacket } from './authoring.mjs';
import { createIdAllocator } from './plan.mjs';
import {
  PERSISTENCE_SUFFIXES,
  STORE_CONTRACT_FIELDS,
  derivePersistenceBoundaries,
  findSuitePackage,
  normalizeBackendStatus,
} from './persistence-policy.mjs';
import { roleSuffixOf } from './policy.mjs';
import { runLawApplies } from './subject.mjs';

const OWNER_KEYS = Object.freeze(['semantic', 'state', 'side_effect', 'port', 'adapter']);
const LIST_CLAUSES = new Set(['preconditions', 'postconditions', 'invariants', 'errors', 'tests']);

/** The full dependency order over the manifest edges plus the newly appended boundaries. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function deriveSafeOrder({ packages, manifest, boundaries }) {
  const canonical = (manifest?.dependencies?.dag?.canonical_edges ?? []).flatMap((edge) => (
    typeof edge?.from === 'string' && typeof edge?.to === 'string' ? [{ from: edge.from, to: edge.to }] : []
  ));
  const scoped = (boundaries ?? []).flatMap((boundary) => {
    const from = boundary.consumer_package ?? boundary.consumer;
    const to = boundary.provider_package ?? boundary.provider;
    return typeof from === 'string' && typeof to === 'string' ? [{ from, to }] : [];
  });
  return extendImplementationOrder({
    nodeIds: packages.map((pkg) => pkg.id),
    edges: [...canonical, ...scoped],
    existingOrder: manifest?.dependencies?.dag?.implementation_order ?? null,
  });
}

// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function writeJson(filePath, value) {
  mkdirSync(dirname(filePath), { recursive: true });
  const temporary = `${filePath}.self-heal.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(temporary, filePath);
}

// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function clausesFor(boundary) {
  const scope = boundary.stage2_contract_scope
    ?? buildBoundaryContractScope(boundary.connection_kind ?? 'typed_protocol_input');
  return Object.fromEntries(scope.map((clause) => [
    clause,
    LIST_CLAUSES.has(clause)
      ? [`${clause} obligation for ${boundary.id}`]
      : `${clause} obligation for ${boundary.id}`,
  ]));
}

// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function contractEdgeFor(boundary, packageId) {
  const isConsumer = boundary.consumer_package === packageId;
  return {
    contract_id: `contract-${boundary.id}`,
    boundary_id: boundary.id,
    direction: isConsumer ? 'consumer_to_provider' : 'provider_to_consumer',
    connection_kind: boundary.connection_kind,
    consumer_package: boundary.consumer_package,
    provider_package: boundary.provider_package,
    owners: Object.fromEntries(OWNER_KEYS.map((key) => [key, boundary.provider_package])),
    clauses: clausesFor(boundary),
    source_refs: [boundary.id],
  };
}

// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
// [::TICKET::] PX-463, PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-463|PX-465) --for-spec --no-implementation-order`.
function findPersistenceEntry(pkg, persistenceContext) {
  if (persistenceContext === null) return null;
  const { portPackage, backendPrefix } = persistenceContext;
  if (pkg.name === portPackage) return 'port';
  if (typeof backendPrefix === 'string' && backendPrefix.length > 0) {
    const prefixWithDash = `${backendPrefix}-`;
    if (pkg.name.startsWith(prefixWithDash)) {
      const suffix = pkg.name.slice(prefixWithDash.length);
      if (PERSISTENCE_SUFFIXES.includes(suffix)) return suffix;
    }
    if (pkg.name === `${backendPrefix}-conformance` || pkg.name === `${backendPrefix}-store-suite`) return 'suite';
  }
  if (pkg.kind === 'conformance' && pkg.layer === 'conformance') return 'suite';
  return null;
}

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function seedSectionsFor(pkg, prefix, persistenceContext = null) {
  const persistenceEntry = findPersistenceEntry(pkg, persistenceContext);
  const packet = persistenceEntry !== null
    ? buildPersistenceAuthoringPacket({ entry: persistenceEntry, packageName: pkg.name })
    : buildAuthoringPacket({
      missingRoles: [roleSuffixOf(pkg.name, prefix ?? 'project') ?? 'interface'],
      prefix: prefix ?? 'project',
    });
  const sections = { ...(packet.seedSections[0]?.sections ?? {}) };
  // A derived package carries its own responsibility text; the generic role
  // packet cannot know it, so section 4 states the authored responsibility.
  if (Array.isArray(pkg.responsibilities) && pkg.responsibilities.length > 0) {
    sections[4] = pkg.responsibilities.join(' ');
  }
  return sections;
}

/** Fill every missing seed decision and every missing contract edge. */
export function ensureSeedDecisions({ manifest, decisions, prefix = null, persistenceContext = null }) {
  decisions.seeds = decisions.seeds ?? [];
  for (const pkg of manifest.workspace?.packages ?? []) {
    if (pkg.seed_required === false) continue;
    let seed = decisions.seeds.find((entry) => entry.packageId === pkg.id);
    if (!seed) {
      seed = { packageId: pkg.id, aiSections: seedSectionsFor(pkg, prefix, persistenceContext), contractEdges: [] };
      decisions.seeds.push(seed);
    }
    for (const boundary of manifest.dependencies?.boundaries ?? []) {
      if (boundary.consumer_package !== pkg.id && boundary.provider_package !== pkg.id) continue;
      const contractId = `contract-${boundary.id}`;
      if (!seed.contractEdges.some((edge) => edge.contract_id === contractId)) {
        seed.contractEdges.push(contractEdgeFor(boundary, pkg.id));
      }
    }
  }
  return decisions;
}

/** Apply a role plan to the manifest and the allocate decisions. */
export function applyAllocateRolePlan(input = {}) {
  const {
    manifest,
    plan,
    decisions,
    prefix,
    manifestPath,
    decisionsPath,
  } = input;
  const next = structuredClone(plan.manifest ?? manifest);
  next.workspace = next.workspace ?? {};
  next.workspace.packages = [...(manifest.workspace?.packages ?? []), ...(plan.additions ?? [])]
    .filter((pkg, index, list) => list.findIndex((entry) => entry.id === pkg.id) === index);
  next.dependencies = next.dependencies ?? {};
  next.dependencies.boundaries = [...(manifest.dependencies?.boundaries ?? [])];

  const operation = next.workspace.packages.find((pkg) => roleSuffixOf(pkg.name, prefix) === 'operation') ?? null;
  const conformance = next.workspace.packages.find((pkg) => roleSuffixOf(pkg.name, prefix) === 'conformance') ?? null;
  const allocator = createIdAllocator({
    packageIds: next.workspace.packages.map((pkg) => pkg.id),
    boundaryIds: next.dependencies.boundaries.map((boundary) => boundary.id),
  });

  for (const addition of plan.additions ?? []) {
    if (operation) {
      next.dependencies.boundaries.push({
        id: allocator.nextBoundary(),
        consumer_package: addition.id,
        provider_package: operation.id,
        connection_kind: 'typed_protocol_input',
        stage2_contract_scope: buildBoundaryContractScope('typed_protocol_input'),
      });
    }
    if (conformance) {
      next.dependencies.boundaries.push({
        id: allocator.nextBoundary(),
        consumer_package: conformance.id,
        provider_package: addition.id,
        connection_kind: 'conformance',
        stage2_contract_scope: buildBoundaryContractScope('conformance'),
      });
    }
  }

  const order = deriveSafeOrder({
    packages: next.workspace.packages,
    manifest,
    boundaries: next.dependencies.boundaries,
  });
  next.dependencies.dag = {
    ...(next.dependencies.dag ?? {}),
    implementation_order: order,
  };
  next.law_scope = runLawApplies({
    root: dirname(manifestPath),
    paths: (plan.additions ?? []).map((addition) => addition.path),
  });
  next.integrity = { ...(next.integrity ?? {}), manifest_hash: '' };
  next.integrity.manifest_hash = computeSelfHash(next);

  ensureSeedDecisions({ manifest: next, decisions, prefix });
  decisions.semantic_review = {
    ...(decisions.semantic_review ?? {}),
    status: 'APPROVED',
    statement: 'mandatory interface roles appended; seeds and contracts generated; gates are re-run',
    approver: 'ai-session',
  };

  writeJson(manifestPath, next);
  writeJson(decisionsPath, decisions);
  return { manifest: next, decisions, packages: next.workspace.packages };
}

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function createDefaultStoreContract() {
  return Object.fromEntries(STORE_CONTRACT_FIELDS.map((field) => [field, true]));
}

/**
 * Apply a persistence plan to the allocate manifest and decisions.
 *
 * Existing packages, boundary ids and seed sections are preserved. The
 * relational port is bound by name; non-relational ports are left untouched.
 */
export function applyAllocatePersistencePlan(input = {}) {
  const {
    manifest,
    plan,
    decisions,
    portPackage,
    backendPrefix,
    manifestPath,
    decisionsPath,
  } = input;
  const next = structuredClone(manifest);
  next.workspace = next.workspace ?? {};
  next.workspace.packages = [...(manifest.workspace?.packages ?? []), ...(plan.additions ?? [])]
    .filter((pkg, index, list) => list.findIndex((entry) => entry.id === pkg.id) === index);
  next.dependencies = next.dependencies ?? {};
  next.dependencies.boundaries = [...(manifest.dependencies?.boundaries ?? [])];
  next.adapters = next.adapters ?? {};

  const incomingPolicy = next.adapters.database_policy ?? {};
  const { status, reason } = normalizeBackendStatus(incomingPolicy);
  const databasePolicy = {
    ...incomingPolicy,
    applicable: true,
    port_package: portPackage ?? incomingPolicy.port_package,
    backend_prefix: backendPrefix ?? incomingPolicy.backend_prefix,
    backend_status: status,
    backend_status_reason: reason,
    authority_map: incomingPolicy.authority_map ?? { facts: [] },
  };
  next.adapters.database_policy = databasePolicy;
  next.adapters.store_contract = { ...(next.adapters.store_contract ?? {}) };

  const port = next.workspace.packages.find((pkg) => pkg.name === portPackage) ?? null;
  const backends = PERSISTENCE_SUFFIXES
    .map((suffix) => {
      const pkg = next.workspace.packages.find((entry) => entry.name === `${backendPrefix}-${suffix}`);
      if (pkg === undefined) return null;
      return { ...pkg, status: status[suffix] };
    })
    .filter((entry) => entry !== null);
  const suite = findSuitePackage(next.workspace.packages, backendPrefix);

  for (const backend of backends) {
    if (next.adapters.store_contract[backend.id] === undefined) {
      next.adapters.store_contract[backend.id] = createDefaultStoreContract();
    }
  }

  const allocator = createIdAllocator({
    packageIds: next.workspace.packages.map((pkg) => pkg.id),
    boundaryIds: next.dependencies.boundaries.map((boundary) => boundary.id),
  });
  for (const boundary of derivePersistenceBoundaries({ port, backends, suite })) {
    const exists = next.dependencies.boundaries.some((entry) => (
      entry.consumer_package === boundary.consumer_package
      && entry.provider_package === boundary.provider_package
      && entry.connection_kind === boundary.connection_kind
    ));
    if (exists) continue;
    next.dependencies.boundaries.push({
      id: allocator.nextBoundary(),
      consumer_package: boundary.consumer_package,
      provider_package: boundary.provider_package,
      connection_kind: boundary.connection_kind,
      stage2_contract_scope: boundary.stage2_contract_scope ?? buildBoundaryContractScope(boundary.connection_kind),
    });
  }

  const order = deriveSafeOrder({
    packages: next.workspace.packages,
    manifest,
    boundaries: next.dependencies.boundaries,
  });
  next.dependencies.dag = {
    ...(next.dependencies.dag ?? {}),
    implementation_order: order,
  };

  if ((plan.additions ?? []).length > 0) {
    next.law_scope = runLawApplies({
      root: dirname(manifestPath),
      paths: plan.additions.map((addition) => addition.path),
    });
  }
  next.integrity = { ...(next.integrity ?? {}), manifest_hash: '' };
  next.integrity.manifest_hash = computeSelfHash(next);

  decisions.adapters = decisions.adapters ?? {};
  decisions.adapters.databasePolicy = {
    ...(decisions.adapters.databasePolicy ?? {}),
    ...databasePolicy,
  };
  decisions.adapters.store_contract = {
    ...(decisions.adapters.store_contract ?? {}),
    ...next.adapters.store_contract,
  };
  ensureSeedDecisions({
    manifest: next,
    decisions,
    prefix: backendPrefix,
    persistenceContext: { portPackage, backendPrefix },
  });
  decisions.semantic_review = {
    ...(decisions.semantic_review ?? {}),
    status: 'APPROVED',
    statement: 'persistence packages appended; injection contracts and boundaries generated; gates are re-run',
    approver: 'ai-session',
  };

  writeJson(manifestPath, next);
  writeJson(decisionsPath, decisions);
  return { manifest: next, decisions, packages: next.workspace.packages, order };
}
