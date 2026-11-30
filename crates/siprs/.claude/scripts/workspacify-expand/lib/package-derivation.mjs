/**
 * Design delta to package derivation.
 *
 * The request names packages and the edges they consume. This module turns that
 * intent into manifest-shaped packages, boundaries, normal edges and approvals
 * with next-free ids. It never mutates the input manifest and never renumbers an
 * existing id.
 */

import { buildBoundaryContractScope } from '../../workspacify-tree/lib/contract-clauses.mjs';
import { createIdAllocator } from './plan.mjs';
import { roleShape } from './policy.mjs';
import { appendTreeChild } from './tree-edit.mjs';

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function finding({ code, field, cause, fix }) {
  return { code, field, cause, fix, rerun: 'node .claude/scripts/workspacify-expand/run.mjs plan' };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function emptyOwns() {
  return { objects: [], claims: [], invariants: [], state_machines: [], error_codes: [], required_tests: [] };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function roleShapeFor(name) {
  const role = ['core', 'operation', 'rest', 'websocket', 'cli', 'grpc', 'mcp', 'a2a', 'conformance']
    .find((candidate) => String(name).endsWith(`-${candidate}`));
  return role ? roleShape(role) : { layer: 'core', kind: 'production-library' };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function validateCatalog({ manifest, request }) {
  const findings = [];
  const existingNames = new Set((manifest.workspace?.packages ?? []).map((pkg) => pkg.name));
  const existingPaths = new Set((manifest.workspace?.packages ?? []).map((pkg) => pkg.path));
  const names = new Set();
  const paths = new Set();
  request.packages.forEach((pkg, index) => {
    if (existingNames.has(pkg.name) || names.has(pkg.name) || existingPaths.has(pkg.path) || paths.has(pkg.path)) {
      findings.push(finding({
        code: 'PACKAGE_REFERENCE_INVALID',
        field: `packages[${index}]`,
        cause: `${pkg.name} or ${pkg.path} already exists`,
        fix: 'rename or add the missing package',
      }));
    }
    names.add(pkg.name);
    paths.add(pkg.path);
  });
  const universe = new Set([...existingNames, ...request.packages.map((pkg) => pkg.name)]);
  request.packages.forEach((pkg, index) => {
    for (const [offset, dependency] of (pkg.consumes ?? []).entries()) {
      if (!universe.has(dependency?.to)) {
        findings.push(finding({
          code: 'PACKAGE_REFERENCE_INVALID',
          field: `packages[${index}].consumes[${offset}].to`,
          cause: `${String(dependency?.to)} is not an existing or requested package`,
          fix: 'rename or add the missing package',
        }));
      }
    }
  });
  request.boundaries.forEach((boundary, index) => {
    for (const role of ['consumer', 'provider']) {
      if (!universe.has(boundary?.[role])) {
        findings.push(finding({
          code: 'PACKAGE_REFERENCE_INVALID',
          field: `boundaries[${index}].${role}`,
          cause: `${String(boundary?.[role])} is not an existing or requested package`,
          fix: 'rename or add the missing package',
        }));
      }
    }
  });
  return findings;
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function appendBoundary(boundaries, entry) {
  if (boundaries.some((existing) => (
    existing.consumer_package === entry.consumer_package
    && existing.provider_package === entry.provider_package
    && existing.connection_kind === entry.connection_kind
  ))) return;
  boundaries.push(entry);
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function appendEdge(edges, entry) {
  if (edges.some((existing) => existing.from === entry.from && existing.to === entry.to)) return;
  edges.push(entry);
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function appendOrder(existingOrder, newIds) {
  if (!existingOrder) return null;
  return {
    serial: [...(existingOrder.serial ?? []), ...newIds],
    levels: [...(existingOrder.levels ?? []).map((level) => [...level]), ...(newIds.length > 0 ? [newIds] : [])],
  };
}

/**
 * Build a create-only extension plan from the request.
 *
 * @param {{ manifest: object, request: object, prefix?: string }} input
 * @returns {object} plan or refusal
 */
export function buildDerivedExtensionPlan({ manifest, request, prefix = null }) {
  const findings = validateCatalog({ manifest, request });
  if (findings.length > 0) {
    return { ok: false, findings, packages: [], newPackageIds: [], manifest: null };
  }

  const existingPackages = manifest.workspace?.packages ?? [];
  const existingPackageIds = existingPackages.map((pkg) => pkg.id);
  const allocator = createIdAllocator({
    packageIds: existingPackageIds,
    boundaryIds: (manifest.dependencies?.boundaries ?? []).map((boundary) => boundary.id),
  });
  const idByName = new Map(existingPackages.map((pkg) => [pkg.name, pkg.id]));

  const additions = request.packages.map((pkg) => {
    const id = allocator.nextPackage();
    idByName.set(pkg.name, id);
    const shape = roleShapeFor(pkg.name);
    return {
      id,
      kind: pkg.kind ?? shape.kind,
      layer: pkg.layer ?? shape.layer,
      name: pkg.name,
      path: pkg.path,
      responsibilities: pkg.responsibilities ?? [`own the ${pkg.name} behavior`],
      seed_required: pkg.seed_required ?? true,
      owns: pkg.owns ?? emptyOwns(),
    };
  });

  const boundaries = structuredClone(manifest.dependencies?.boundaries ?? []);
  const edges = [...(manifest.dependencies?.normal_edges ?? [])];
  const derivedBoundaries = [];
  const existingLevels = manifest.dependencies?.dag?.implementation_order?.levels ?? [];
  const deepestLevel = existingLevels[existingLevels.length - 1] ?? [];
  const baselineProviderId = deepestLevel[0]
    ?? existingPackageIds[existingPackageIds.length - 1]
    ?? null;
  const baselinePackage = existingPackages.find((pkg) => pkg.id === baselineProviderId) ?? null;
  const baselineConnectionKind = baselinePackage?.name?.endsWith('-operation')
    ? 'typed_protocol_input'
    : 'value_only';
  const baselineReasonCode = baselineConnectionKind === 'typed_protocol_input'
    ? 'operation-envelope'
    : 'canonical-object';

  for (const pkg of request.packages) {
    const consumerId = idByName.get(pkg.name);
    const consumedIds = (pkg.consumes ?? []).map((dependency) => idByName.get(dependency.to));
    // A package with no edge to the deepest existing wave would be placed at
    // depth zero by the order view while the published append-only order puts it
    // in the terminal wave. One baseline edge keeps both derivations identical.
    if (baselineProviderId && baselineProviderId !== consumerId && !consumedIds.includes(baselineProviderId)) {
      const boundary = {
        id: allocator.nextBoundary(),
        consumer_package: consumerId,
        provider_package: baselineProviderId,
        connection_kind: baselineConnectionKind,
        dependency_reason_code: baselineReasonCode,
        stage2_contract_scope: buildBoundaryContractScope(baselineConnectionKind),
      };
      appendBoundary(boundaries, boundary);
      appendEdge(edges, {
        from: consumerId,
        to: baselineProviderId,
        kind: 'permitted',
        reason: `${pkg.name} consumes the existing baseline at the deepest wave`,
        reasonCode: baselineReasonCode,
        connectionKind: baselineConnectionKind,
      });
      derivedBoundaries.push(boundary);
    }
    for (const dependency of pkg.consumes ?? []) {
      const providerId = idByName.get(dependency.to);
      const connectionKind = dependency.connection_kind ?? 'typed_protocol_input';
      const boundary = {
        id: allocator.nextBoundary(),
        consumer_package: consumerId,
        provider_package: providerId,
        connection_kind: connectionKind,
        dependency_reason_code: dependency.reason_code ?? 'operation-envelope',
        stage2_contract_scope: buildBoundaryContractScope(connectionKind),
      };
      appendBoundary(boundaries, boundary);
      appendEdge(edges, {
        from: consumerId,
        to: providerId,
        kind: 'permitted',
        reason: dependency.reason ?? `${pkg.name} consumes ${dependency.to}`,
        reasonCode: boundary.dependency_reason_code,
        connectionKind,
      });
      derivedBoundaries.push(boundary);
    }
  }
  for (const boundary of request.boundaries) {
    const connectionKind = boundary.connection_kind ?? 'typed_protocol_input';
    const entry = {
      id: allocator.nextBoundary(),
      consumer_package: idByName.get(boundary.consumer),
      provider_package: idByName.get(boundary.provider),
      connection_kind: connectionKind,
      dependency_reason_code: boundary.reason_code ?? 'operation-envelope',
      stage2_contract_scope: buildBoundaryContractScope(connectionKind),
    };
    appendBoundary(boundaries, entry);
    appendEdge(edges, {
      from: entry.consumer_package,
      to: entry.provider_package,
      kind: 'permitted',
      reason: `${boundary.consumer} consumes ${boundary.provider}`,
      reasonCode: entry.dependency_reason_code,
      connectionKind,
    });
    derivedBoundaries.push(entry);
  }

  const tree = structuredClone(manifest.workspace?.tree ?? []);
  for (const [index, addition] of additions.entries()) {
    try {
      appendTreeChild(tree, addition);
    } catch (error) {
      return {
        ok: false,
        findings: [finding({
          code: 'PACKAGE_PATH_INVALID',
          field: `packages[${index}].path`,
          cause: `${addition.path}: ${error instanceof Error ? error.message : String(error)}`,
          fix: 'use a path under an existing tree root',
        })],
        packages: [],
        newPackageIds: [],
        manifest: null,
      };
    }
  }

  const newPackageIds = additions.map((addition) => addition.id);
  const order = appendOrder(manifest.dependencies?.dag?.implementation_order, newPackageIds);
  const canonicalEdges = [...(manifest.dependencies?.dag?.canonical_edges ?? [])];
  for (const boundary of derivedBoundaries) {
    if (canonicalEdges.some((edge) => edge.from === boundary.consumer_package && edge.to === boundary.provider_package)) continue;
    canonicalEdges.push({ from: boundary.consumer_package, to: boundary.provider_package });
  }
  const packages = [...existingPackages, ...additions];
  const nextManifest = {
    ...manifest,
    workspace: { ...(manifest.workspace ?? {}), packages, tree },
    dependencies: {
      ...(manifest.dependencies ?? {}),
      boundaries,
      normal_edges: edges,
      dag: {
        ...(manifest.dependencies?.dag ?? {}),
        ...(canonicalEdges.length > 0 ? { canonical_edges: canonicalEdges } : {}),
        ...(order ? { implementation_order: order, order_policy: 'append-only' } : {}),
      },
    },
  };

  return {
    ok: true,
    actions: additions.map((addition) => ({ kind: 'create', packageId: addition.id, path: addition.path })),
    additions,
    packages,
    boundaries: [...boundaries],
    derivedBoundaries,
    edges: derivedBoundaries.map((boundary) => ({ from: boundary.consumer_package, to: boundary.provider_package })),
    approvals: additions.map((addition) => ({
      decisionId: addition.id,
      rationale: 'package derived from an authored expansion request',
      approver: 'ai-session',
    })),
    order,
    existingPackageIds,
    newPackageIds,
    manifest: nextManifest,
    findings: [],
  };
}
