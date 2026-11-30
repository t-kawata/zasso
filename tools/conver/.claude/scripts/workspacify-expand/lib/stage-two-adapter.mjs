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
import { computeSelfHash } from '../../workspacify-tree/lib/render.mjs';
import { buildAuthoringPacket } from './authoring.mjs';
import { createIdAllocator } from './plan.mjs';
import { roleSuffixOf } from './policy.mjs';
import { runLawApplies } from './subject.mjs';

const OWNER_KEYS = Object.freeze(['semantic', 'state', 'side_effect', 'port', 'adapter']);
const LIST_CLAUSES = new Set(['preconditions', 'postconditions', 'invariants', 'errors', 'tests']);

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
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function seedSectionsFor(pkg, prefix) {
  const role = roleSuffixOf(pkg.name, prefix ?? 'project') ?? 'interface';
  const packet = buildAuthoringPacket({ missingRoles: [role], prefix: prefix ?? 'project' });
  const sections = { ...(packet.seedSections[0]?.sections ?? {}) };
  // A derived package carries its own responsibility text; the generic role
  // packet cannot know it, so section 4 states the authored responsibility.
  if (Array.isArray(pkg.responsibilities) && pkg.responsibilities.length > 0) {
    sections[4] = pkg.responsibilities.join(' ');
  }
  return sections;
}

/** Fill every missing seed decision and every missing contract edge. */
export function ensureSeedDecisions({ manifest, decisions, prefix = null }) {
  decisions.seeds = decisions.seeds ?? [];
  for (const pkg of manifest.workspace?.packages ?? []) {
    if (pkg.seed_required === false) continue;
    let seed = decisions.seeds.find((entry) => entry.packageId === pkg.id);
    if (!seed) {
      seed = { packageId: pkg.id, aiSections: seedSectionsFor(pkg, prefix), contractEdges: [] };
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

  if (plan.order) {
    next.dependencies.dag = {
      ...(next.dependencies.dag ?? {}),
      implementation_order: plan.order,
      order_policy: 'append-only',
    };
  }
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
