// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
// [::TICKET::] PX-313 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-313 --for-spec --no-implementation-order`.
/**
 * Derive the implementation order from the edge records, and read one package out of it.
 *
 * The rule is the one stage one already proved and stage two already re-proved: a package
 * sits at level zero when it depends on nothing, and one level after its deepest provider
 * otherwise. This command re-derives it and then requires the result to equal the published
 * order, so the picture can never contradict the manifest it claims to show.
 *
 * The rule is deliberately not re-implemented as the authority here. The command reads the
 * published order as the authority and re-derivation as the check.
 */
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { displayWidth } from './display-width.mjs';
import { readPipelineStageMarks } from './pipeline-cells.mjs';
import {
  createCrystalCompletionCache,
  readCrystalDisplayToken,
} from './crystal-completion.mjs';

import {
  findRootArtifact,
  loadPackageRoles,
  loadPackageResidualUnits,
  loadPackageView,
  loadImplementationOrder,
  IMPLEMENTATION_ORDER_FILE_NAME,
  SEED_FILE_NAME,
} from './workspace.mjs';
import {
  flattenTickets,
  loadTicketsDocument,
  readTicketLedger,
} from './tickets.mjs';
import {
  activeOperationIdsOf,
  derivePackagePrecedence,
  ownersFromViewsDetailed,
  rolesFromTickets,
  topologicalOrder,
} from '../../sequences-slice/lib/implementation-order.mjs';
import { digestValue } from '../../sequences-slice/lib/digest.mjs';
import { WorkspacifyOrderError } from './errors.mjs';

/** The smallest gap between the longest path and the first field. */
export const MINIMUM_GAP = 1;

/** The per-package view whose absence makes the live derivation unavailable. */
const VIEW_FILE_NAME = 'SEQUENCES.json';

export { displayWidth };

/** The two spaces, the critical marker or a space, and the space before the path. */
export const PREFIX_WIDTH = displayWidth('  * ');

/**
 * The width of the prefix when every line carries a crystal token.
 *
 * The token column sits between the indent and the marker column: the token, one space,
 * the critical marker and one space. A three-column token such as C10 widens every line,
 * never only its own.
 *
 * @param {number} crystalTokenWidth — the widest token in the workspace
 * @returns {number}
 */
// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
export function prefixWidthFor(crystalTokenWidth) {
  return PREFIX_WIDTH + crystalTokenWidth + 1;
}

/**
 * The column one gap after the longest rendered path.
 *
 * The column is exact, not a tab stop: a tab stop is a viewer setting, so rounding to one
 * would only align readers whose terminals agree with the renderer. One space after the
 * longest prefix is the smallest common column every line can reach.
 *
 * @param {number} maxPathWidth
 * @param {number} crystalTokenWidth — zero when no package carries a token
 * @returns {number}
 */
// [::TICKET::] PX-282 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-282 --for-spec --no-implementation-order`.
// [::TICKET::] PX-482 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-482 --for-spec --no-implementation-order`.
export function markColumnFor(maxPathWidth, crystalTokenWidth = 0) {
  const prefixWidth = crystalTokenWidth === 0 ? PREFIX_WIDTH : prefixWidthFor(crystalTokenWidth);
  return prefixWidth + maxPathWidth + MINIMUM_GAP;
}

/** Provider-first levels: the rule computeImplementationOrder in stage one applies. */
export function deriveLevels({ packageIds, edges }) {
  const providersOf = new Map(packageIds.map((id) => [id, []]));
  for (const edge of edges) {
    providersOf.get(edge.from).push(edge.to);
  }

  const depthMemo = new Map();
  const depthOf = (id) => {
    if (depthMemo.has(id)) return depthMemo.get(id);
    depthMemo.set(id, 0);
    const providers = providersOf.get(id);
    const depth = providers.length === 0 ? 0 : Math.max(...providers.map(depthOf)) + 1;
    depthMemo.set(id, depth);
    return depth;
  };

  const byDepth = [];
  for (const id of packageIds) {
    const depth = depthOf(id);
    byDepth[depth] = byDepth[depth] ?? [];
    byDepth[depth].push(id);
  }
  return byDepth.map((level) => [...level].sort());
}

/** Refuse to draw a picture whose order differs from the one the manifests published. */
export function assertMatchesPublished({ derivedLevels, allocateManifest }) {
  const published = allocateManifest?.implementation_order;
  if (
    published === undefined ||
    published === null ||
    !Array.isArray(published.levels) ||
    !Array.isArray(published.serial)
  ) {
    throw new WorkspacifyOrderError(
      'stage-two manifest has no implementation_order; derived order has nothing to check against',
      { artefact: 'implementation_order' },
    );
  }
  if (JSON.stringify(derivedLevels) !== JSON.stringify(published.levels)) {
    throw new WorkspacifyOrderError(
      `the derived order disagrees with the published implementation_order at level ${firstDisagreeingLevel(derivedLevels, published.levels)}`,
      { artefact: 'implementation_order' },
    );
  }
}

/**
 * Refuse an order whose provider is not in an earlier level than its consumer.
 *
 * The edge orientation is the manifest's: `from` is the consumer and `to` is
 * the provider. The check runs on whichever order is about to be rendered, so a
 * sidecar, an artifact derivation and the build order are held to the same rule.
 *
 * @param {{ levels: string[][], edges?: Array<object>, label?: string }} input
 * @returns {boolean}
 */
export function assertOrderRespectsEdges({ levels, edges = [], label = 'implementation order' }) {
  const levelOf = new Map();
  levels.forEach((ids, index) => ids.forEach((id) => levelOf.set(id, index)));
  for (const edge of edges) {
    const consumer = edge.from ?? edge.consumer_package;
    const provider = edge.to ?? edge.provider_package;
    if (!levelOf.has(consumer) || !levelOf.has(provider)) {
      throw new WorkspacifyOrderError(
        `${label} does not hold both endpoints of ${consumer}->${provider}`,
        { artefact: 'implementation_order' },
      );
    }
    if (levelOf.get(provider) >= levelOf.get(consumer)) {
      throw new WorkspacifyOrderError(
        `${label} places provider ${provider} at level ${levelOf.get(provider)} and consumer ${consumer} at level ${levelOf.get(consumer)} (edge ${consumer}->${provider} from ${edge.source ?? 'declared'})`,
        { artefact: 'implementation_order' },
      );
    }
  }
  return true;
}

/**
 * Whether a package carries machine-verifiable implementation evidence.
 *
 * A non-null view alone is not evidence: the projection writes an empty view for
 * a package that carries no unit. At least one owned unit, or a ticket
 * distribution unit, is required.
 */
export function hasImplementationEvidence(view, tickets = null) {
  const unitKeys = ['ownedOperationUnits', 'ownedSequenceUnits', 'crossBoundarySequenceUnits', 'obligationUnits'];
  if (view !== null && typeof view === 'object' && unitKeys.some((key) => Array.isArray(view[key]) && view[key].length > 0)) {
    return true;
  }
  return flattenTickets(tickets).some((ticket) => (
    Array.isArray(ticket?.distribution?.units) && ticket.distribution.units.length > 0
  ));
}

/** The packages whose implementation evidence is missing. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function collectImplementationEvidenceGaps({ root, packages }) {
  return packages
    .filter((pkg) => !hasImplementationEvidence(
      loadPackageView(root, pkg.path),
      loadTicketsDocument({ root, packagePath: pkg.path }),
    ))
    .map((pkg) => pkg.id)
    .sort();
}

/** Refuse a sidecar order that does not partition the package list exactly. */
// [::TICKET::] PX-323 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-323 --for-spec --no-implementation-order`.
function assertImplementationOrderCoversPackages(levels, packages) {
  if (!Array.isArray(levels) || levels.some((level) => !Array.isArray(level))) {
    throw new WorkspacifyOrderError(
      `${IMPLEMENTATION_ORDER_FILE_NAME}.implementationOrder.levels must be an array of arrays`,
      { artefact: IMPLEMENTATION_ORDER_FILE_NAME },
    );
  }
  const expected = new Set(packages.map((pkg) => pkg.id));
  const seen = new Set();
  for (const id of levels.flat()) {
    if (!expected.has(id)) {
      throw new WorkspacifyOrderError(
        `${IMPLEMENTATION_ORDER_FILE_NAME} names ${id}, which this workspace does not hold`,
        { artefact: IMPLEMENTATION_ORDER_FILE_NAME },
      );
    }
    if (seen.has(id)) {
      throw new WorkspacifyOrderError(
        `${IMPLEMENTATION_ORDER_FILE_NAME} lists ${id} more than once`,
        { artefact: IMPLEMENTATION_ORDER_FILE_NAME },
      );
    }
    seen.add(id);
  }
  if (seen.size !== expected.size) {
    const missing = [...expected].filter((id) => !seen.has(id));
    throw new WorkspacifyOrderError(
      `${IMPLEMENTATION_ORDER_FILE_NAME} omits ${missing.join(', ')}`,
      { artefact: IMPLEMENTATION_ORDER_FILE_NAME },
    );
  }
}

/**
 * Derive the implementation order from the artifact and the package views.
 *
 * The sidecar is the recorded answer; this is the same derivation before split writes it.
 * It is used only when the sidecar is absent and the artifact exists, so the display can
 * show the implementation order instead of calling the build order by that name.
 */
// [::TICKET::] PX-323, PX-325, PX-328 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-323|PX-325|PX-328) --for-spec --no-implementation-order`.
// [::TICKET::] PX-467, PX-468, PX-504 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-467|PX-468|PX-504)' --for-spec --no-implementation-order`.
function inspectArtifactImplementationOrder({ root, packages, treeManifest, allocateManifest }) {
  const artifactPath = findRootArtifact(root);
  if (artifactPath === null) return { status: 'none' };
  let artifact;
  try {
    artifact = JSON.parse(readFileSync(artifactPath, 'utf8'));
  } catch {
    return { status: 'none' };
  }
  const views = Object.fromEntries(packages.map((pkg) => [pkg.id, loadPackageView(root, pkg.path)]));
  // Before the first projection no package has a view: the build order is then the only
  // order the workspace states. A partial projection is unavailable rather than refused:
  // the caller falls back to the build order and names the packages still missing.
  if (Object.values(views).every((view) => view === null)) return { status: 'none' };
  const hasDistribution = (artifact.sequences?.length ?? 0) > 0
    || (artifact.steps?.length ?? 0) > 0
    || (artifact.operations?.length ?? 0) > 0;
  if (hasDistribution) {
    const missingViews = packages
      .filter((pkg) => views[pkg.id] === null)
      .map((pkg) => pkg.id)
      .sort();
    const missingEvidence = packages
      .filter((pkg) => !hasImplementationEvidence(
        views[pkg.id],
        loadTicketsDocument({ root, packagePath: pkg.path }),
      ))
      .map((pkg) => pkg.id)
      .sort();
    if (missingViews.length > 0) return { status: 'unavailable', missingViews, missingEvidence };
    if (missingEvidence.length > 0) return { status: 'unavailable', missingViews: [], missingEvidence };
  }

  const roles = {};
  const residualUnitIds = new Set();
  for (const pkg of packages) {
    const packageRoles = loadPackageRoles({ root, packagePath: pkg.path });
    rolesFromTickets(flattenPackageTickets(root, pkg.path), packageRoles);
    roles[pkg.id] = packageRoles;
    for (const unitId of loadPackageResidualUnits({ root, packagePath: pkg.path })) residualUnitIds.add(unitId);
  }
  const activeOperationIds = activeOperationIdsOf(artifact, { residualUnitIds });
  const owners = ownersFromViewsDetailed({ packages, views, roles, activeOperationIds });
  if (owners.findings.length > 0) {
    throw new WorkspacifyOrderError(
      owners.findings.map((entry) => `${entry.code}: ${entry.message}`).join('; '),
      { artefact: 'artifact-implementation-order' },
    );
  }

  const precedence = derivePackagePrecedence({
    treeManifest,
    registry: allocateManifest?.contract_registry ?? [],
    artifact,
    operationOwners: owners.owners,
    activeOperationIds,
  });
  if (precedence.findings.length > 0) {
    throw new WorkspacifyOrderError(
      precedence.findings.map((entry) => `${entry.code}: ${entry.message}`).join('; '),
      { artefact: 'artifact-implementation-order' },
    );
  }
  const order = topologicalOrder({
    nodes: packages.map((pkg) => pkg.id),
    edges: precedence.orderingEdges.map((edge) => ({ from: edge.fromPackage, to: edge.toPackage, source: edge.source })),
  });
  if (!order.ok) {
    throw new WorkspacifyOrderError(
      `the artifact-derived implementation order is not acyclic: ${order.findings.map((entry) => entry.message).join('; ')}`,
      { artefact: 'artifact-implementation-order' },
    );
  }
  return {
    status: 'ok',
    order,
    // Precedence edges point from the prerequisite to the dependent. The display
    // assertion uses the manifest orientation (from = consumer, to = provider).
    edges: precedence.edges.map((edge) => ({
      from: edge.toPackage,
      to: edge.fromPackage,
      source: edge.source,
    })),
    orderingEdges: precedence.orderingEdges.map((edge) => ({
      from: edge.toPackage,
      to: edge.fromPackage,
      source: edge.source,
    })),
  };
}

/** The tickets of one package, flattened in phase order. */
// [::TICKET::] PX-325, PX-393 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-325|PX-393) --for-spec --no-implementation-order`.
function flattenPackageTickets(root, packagePath) {
  return flattenTickets(loadTicketsDocument({ root, packagePath }));
}

/** The digest of a value, or null when the value is absent. */
// [::TICKET::] PX-325 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-325 --for-spec --no-implementation-order`.
function digestOrNull(value) {
  return value === null || value === undefined ? null : digestValue(value);
}

/**
 * Decide whether a recorded sidecar still describes the documents it names.
 *
 * A sidecar is a recorded answer, not an authority over a later artifact. A digest
 * mismatch means the implementation order may have moved, so the sidecar is ignored
 * and the caller falls back to the build order with the reasons named. A sidecar that
 * is digest-fresh but disagrees with the live derivation is a contradiction, not a
 * fallback, and remains a refusal.
 */
// [::TICKET::] PX-325, PX-467 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-325|PX-467) --for-spec --no-implementation-order`.
// [::TICKET::] PX-467 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-467 --for-spec --no-implementation-order`.
function inspectSidecarFreshness({ root, packages, manifests, sidecar, artifactResult }) {
  const { treeManifest, allocateManifest } = manifests;
  if (sidecar === null || sidecar === undefined) {
    return { usable: false, staleReasons: [], contradiction: null };
  }
  const artifactPath = findRootArtifact(root);
  const artifact = artifactPath === null ? null : JSON.parse(readFileSync(artifactPath, 'utf8'));
  const views = Object.fromEntries(packages.map((pkg) => [pkg.id, loadPackageView(root, pkg.path)]));

  if (sidecar.sourceDigests === undefined || sidecar.sourceDigests === null) {
    if (artifactResult.status === 'ok'
      && JSON.stringify(artifactResult.order.levels) !== JSON.stringify(sidecar.implementationOrder?.levels)) {
      return {
        usable: false,
        staleReasons: [],
        contradiction: 'sidecar has no source digests and disagrees with fresh derivation',
      };
    }
    return { usable: true, staleReasons: [], contradiction: null };
  }

  const stored = sidecar.sourceDigests;
  const staleReasons = [];
  if (digestOrNull(artifact) !== (stored.artifact ?? null)) {
    staleReasons.push('the artifact changed after the sidecar was written');
  }
  for (const pkg of packages) {
    if (digestOrNull(views[pkg.id]) !== (stored.views?.[pkg.id] ?? null)) {
      staleReasons.push(`the view of ${pkg.id} changed after the sidecar was written`);
    }
  }
  if (digestOrNull(treeManifest) !== (stored.treeManifest ?? null)) {
    staleReasons.push('the tree manifest changed after the sidecar was written');
  }
  if (digestValue(allocateManifest?.contract_registry ?? []) !== stored.registry) {
    staleReasons.push('the contract registry changed after the sidecar was written');
  }
  return { usable: staleReasons.length === 0, staleReasons, contradiction: null };
}

// [::TICKET::] PX-460 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-460 --for-spec --no-implementation-order`.
// [::TICKET::] PX-223 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-223 --for-spec --no-implementation-order`.
function firstDisagreeingLevel(derivedLevels, publishedLevels) {
  const shared = Math.min(derivedLevels.length, publishedLevels.length);
  for (let index = 0; index < shared; index += 1) {
    if (JSON.stringify(derivedLevels[index]) !== JSON.stringify(publishedLevels[index])) return index;
  }
  return shared;
}

/**
 * The longest dependency chain, one package per level.
 *
 * It is the floor on the number of stages, so it is the one thing that cannot be
 * parallelised away. Every step is taken through a declared edge: walking to any package one
 * level up would draw a spine the manifests never asserted.
 */
export function findCriticalChain({ levels, edges }) {
  const levelOf = new Map();
  levels.forEach((level, index) => level.forEach((id) => levelOf.set(id, index)));
  const providersOf = new Map();
  for (const edge of edges) {
    if (!providersOf.has(edge.from)) providersOf.set(edge.from, []);
    providersOf.get(edge.from).push(edge.to);
  }

  const chain = [];
  let current = levels.at(-1)[0];
  while (current !== undefined) {
    chain.unshift(current);
    const level = levelOf.get(current);
    if (level === 0) break;
    current = (providersOf.get(current) ?? []).filter((id) => levelOf.get(id) === level - 1).sort()[0];
  }
  return chain;
}

/**
 * The one package a seed path names.
 *
 * The path must be a seed inside the workspace, and its directory must be a package path
 * exactly. A path that matches nothing, or matches only as a prefix, fails rather than
 * resolving to the nearest candidate.
 */
export function focusPackage({ root, seedPath, packages, baseDirectory = process.cwd() }) {
  const absolute = resolve(baseDirectory, seedPath);
  if (basename(absolute) !== SEED_FILE_NAME) {
    throw new WorkspacifyOrderError(
      `the argument must be a path to a ${SEED_FILE_NAME}: ${seedPath}`,
      { artefact: SEED_FILE_NAME },
    );
  }

  const directory = dirname(absolute);
  const rootPath = resolve(root);
  if (directory !== rootPath && !directory.startsWith(rootPath + sep)) {
    throw new WorkspacifyOrderError(
      `the seed is outside the workspace root: ${seedPath} is not under ${rootPath}`,
      { artefact: SEED_FILE_NAME },
    );
  }

  const owner = packages.find((pkg) => resolve(rootPath, pkg.path) === directory);
  if (owner === undefined) {
    throw new WorkspacifyOrderError(
      `no package owns this directory: ${directory}`,
      { artefact: SEED_FILE_NAME },
    );
  }
  return owner;
}

/** The package list, or a message naming the field the manifest is missing. */
// [::TICKET::] PX-223 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-223 --for-spec --no-implementation-order`.
function requirePackageList(treeManifest) {
  const packages = treeManifest?.workspace?.packages;
  if (!Array.isArray(packages)) {
    throw new WorkspacifyOrderError(
      'stage-one manifest has no workspace.packages; no order to draw',
      { artefact: 'workspace.packages' },
    );
  }
  if (packages.length === 0) {
    throw new WorkspacifyOrderError(
      'stage-one manifest lists no packages; no order to draw',
      { artefact: 'workspace.packages' },
    );
  }
  return packages;
}

/** The edge records, or a message naming the field the manifest is missing. */
// [::TICKET::] PX-223 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-223 --for-spec --no-implementation-order`.
function requireEdgeRecords(treeManifest) {
  const edges = treeManifest?.dependencies?.dag?.canonical_edges;
  if (!Array.isArray(edges)) {
    throw new WorkspacifyOrderError(
      'stage-one manifest has no dependencies.dag.canonical_edges; levels cannot be derived',
      { artefact: 'dependencies.dag.canonical_edges' },
    );
  }
  return edges;
}

/** The manifest fields this command prints. A missing one would reach the page as undefined. */
const REQUIRED_PACKAGE_FIELDS = Object.freeze(['id', 'name', 'path']);

/** Every package must carry what the plan prints, or the plan would show blanks. */
// [::TICKET::] PX-223 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-223 --for-spec --no-implementation-order`.
function assertEveryPackageIsComplete(packages) {
  packages.forEach((pkg, index) => {
    const missing = REQUIRED_PACKAGE_FIELDS.filter((field) => typeof pkg?.[field] !== 'string' || pkg[field] === '');
    if (missing.length > 0) {
      throw new WorkspacifyOrderError(
        `package ${index} of the stage-one manifest has no ${missing.join(' and no ')}`,
        { artefact: 'workspace.packages' },
      );
    }
  });
}

/** An edge naming a package the workspace does not hold would be dropped silently. */
// [::TICKET::] PX-223 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-223 --for-spec --no-implementation-order`.
function assertEdgesReferencePackages(packages, edges) {
  const knownIds = new Set(packages.map((pkg) => pkg.id));
  const unknown = edges.find((edge) => !knownIds.has(edge.from) || !knownIds.has(edge.to));
  if (unknown !== undefined) {
    throw new WorkspacifyOrderError(
      `the edge ${unknown.from} -> ${unknown.to} names a package this workspace does not hold`,
      { artefact: 'dependencies.dag.canonical_edges' },
    );
  }
}

/**
 * Everything the renderer needs, indexed by package id.
 *
 * @param {{ root: string, treeManifest: object, allocateManifest: object }} input
 * @returns {object} the model the renderer draws from
 */
// [::TICKET::] PX-228 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-228 --for-spec --no-implementation-order`.
// [::TICKET::] PX-459 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-459 --for-spec --no-implementation-order`.
// [::TICKET::] PX-467 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-467 --for-spec --no-implementation-order`.
export function buildModel({ root, treeManifest, allocateManifest }) {
// [::TICKET::] PX-309 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-309 --for-spec --no-implementation-order`.
// [::TICKET::] PX-269 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-269 --for-spec --no-implementation-order`.
// [::TICKET::] PX-330 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-330 --for-spec --no-implementation-order`.
  const packageRecords = requirePackageList(treeManifest);
  assertEveryPackageIsComplete(packageRecords);
  const packages = packageRecords.map((pkg) => ({
    id: pkg.id,
    name: pkg.name,
    path: pkg.path,
    layer: pkg.layer,
  }));
  const edges = requireEdgeRecords(treeManifest);
  assertEdgesReferencePackages(packages, edges);
  const buildLevels = deriveLevels({ packageIds: packages.map((pkg) => pkg.id), edges });
  assertMatchesPublished({ derivedLevels: buildLevels, allocateManifest });

  // The stage-1 DAG order is the build order. The artifact-derived sidecar, when it exists,
  // is the implementation order: the same packages, ordered by the sequence and boundary
  // prerequisites the DAG cannot see. The sidecar never replaces the build order in the
  // manifest; it is displayed beside it.
  const implementationSidecar = loadImplementationOrder(root);
  // The derivation also reads the ticket-declared roles, which the sidecar's source
  // digests do not cover. Re-deriving is what keeps a recorded order from being labelled
  // implementation order after a ticket edit moved the real one.
  const artifactResult = inspectArtifactImplementationOrder({ root, packages, treeManifest, allocateManifest });
  const sidecarInspection = inspectSidecarFreshness({
    root,
    packages,
    manifests: { treeManifest, allocateManifest },
    sidecar: implementationSidecar,
    artifactResult,
  });
  if (sidecarInspection.contradiction !== null) {
    throw new WorkspacifyOrderError(
      `STALE_IMPLEMENTATION_ORDER: ${sidecarInspection.contradiction}`,
      { artefact: 'implementation-order' },
    );
  }
  const evidenceGaps = artifactResult.missingEvidence
    ?? (artifactResult.status === 'ok' ? [] : collectImplementationEvidenceGaps({ root, packages }));
  const sidecarLevels = sidecarInspection.usable && evidenceGaps.length === 0
    ? implementationSidecar?.implementationOrder?.levels ?? null
    : null;
  const artifactLevels = artifactResult.status === 'ok' ? artifactResult.order.levels : null;
  if (sidecarLevels !== null
    && artifactLevels !== null
    && JSON.stringify(artifactLevels) !== JSON.stringify(sidecarLevels)) {
    throw new WorkspacifyOrderError(
      'STALE_IMPLEMENTATION_ORDER: sidecar disagrees with live ticket roles, artifact, or views',
      { artefact: 'implementation-order' },
    );
  }
  const implementationLevels = sidecarLevels ?? artifactLevels;
  const orderNotes = [];
  if (implementationSidecar !== null && !sidecarInspection.usable) {
    orderNotes.push(
      `sidecar ${IMPLEMENTATION_ORDER_FILE_NAME} is stale: ${sidecarInspection.staleReasons.join('; ')}`,
    );
  }
  if (implementationLevels === null && artifactResult.status === 'unavailable') {
    if ((artifactResult.missingViews ?? []).length > 0) {
      orderNotes.push(
        `implementation order unavailable: no ${VIEW_FILE_NAME} for ${artifactResult.missingViews.join(', ')}`,
      );
    }
    if ((artifactResult.missingEvidence ?? []).length > 0) {
      orderNotes.push(
        `implementation order unavailable: no implementation evidence for ${artifactResult.missingEvidence.join(', ')}`,
      );
    }
  }
  const artifactAlreadyNamedEvidence = artifactResult.status === 'unavailable'
    && (artifactResult.missingEvidence ?? []).length > 0;
  if (implementationLevels === null && implementationSidecar !== null && evidenceGaps.length > 0
    && !artifactAlreadyNamedEvidence) {
    orderNotes.push(
      `implementation order unavailable: no implementation evidence for ${evidenceGaps.join(', ')}`,
    );
  }
  if (implementationLevels !== null) {
    assertImplementationOrderCoversPackages(implementationLevels, packages);
  }
  const levels = implementationLevels ?? buildLevels;
  const orderSource = implementationLevels === null ? 'build' : 'implementation';
  const orderSourceDetail = sidecarLevels !== null ? 'sidecar' : (artifactLevels !== null ? 'derived' : 'none');

  const precedenceEdges = [
    ...edges.map((edge) => ({ from: edge.from, to: edge.to, source: 'build' })),
    ...(allocateManifest?.contract_registry ?? [])
      .filter((row) => typeof row?.consumer_package === 'string' && typeof row?.provider_package === 'string')
      .map((row) => ({
        from: row.consumer_package,
        to: row.provider_package,
        source: `boundary:${row.boundary_id}`,
      })),
    ...(artifactResult.status === 'ok' ? artifactResult.orderingEdges : []),
  ];
  // The implementation order must satisfy every edge it was derived from. The build
  // fallback is a labelled build order, so it is held to the build edges it claims.
  assertOrderRespectsEdges({
    levels,
    edges: implementationLevels === null ? edges.map((edge) => ({ from: edge.from, to: edge.to, source: 'build' })) : precedenceEdges,
    label: orderSource === 'build' ? 'build order' : 'implementation order',
  });

  const levelOf = new Map();
  levels.forEach((level, index) => level.forEach((id) => levelOf.set(id, index)));
  const providersOf = new Map(packages.map((pkg) => [pkg.id, []]));
  const consumersOf = new Map(packages.map((pkg) => [pkg.id, []]));
  for (const edge of edges) {
    providersOf.get(edge.from).push(edge.to);
    consumersOf.get(edge.to).push(edge.from);
  }
  for (const list of providersOf.values()) list.sort();
  for (const list of consumersOf.values()) list.sort();

  // The marks are settled once per package, and only after the manifest is proven complete, so a
  // package with no path fails with the message that names the field rather than reaching the
  // filesystem with an undefined segment. The first two are probes that read nothing; the third is
  // a verdict, so it is read from the directory's own documents and answers for every package
  // whether or not they are there.
  const stageMarks = readPipelineStageMarks({ root, packages });

  // The ledger is read once here, beside the other per-directory documents, so the
  // renderer never reaches the filesystem and an unreadable ledger is absent rather
  // than a zero count the directory never stated.
  const ticketLedgers = new Map(
    packages
      .map((pkg) => [pkg.id, readTicketLedger(loadTicketsDocument({ root, packagePath: pkg.path }))])
      .filter(([, ledger]) => ledger !== null),
  );
  const pathWidth = Math.max(...packages.map((pkg) => displayWidth(pkg.path)));

  // The crystalize token is read once per package, beside the other per-directory
  // documents. The widest token reserves the column for every line, so a three-column
  // C10 never moves only its own package's fields.
  const crystalCache = createCrystalCompletionCache();
  const crystalTokens = new Map(
    packages.map((pkg) => [pkg.id, readCrystalDisplayToken(join(root, pkg.path), crystalCache)]),
  );
  const crystalTokenWidth = Math.max(0, ...[...crystalTokens.values()].map((token) => displayWidth(token)));

  return {
    workspaceName: basename(resolve(root)),
    packages,
    ...stageMarks,
    ticketLedgers,
    levels,
    buildLevels,
    orderSource,
    orderSourceDetail,
    orderNotes,
    buildSerial: buildLevels.flat(),
    implementationSerial: levels.flat(),
    levelOf,
    serialIndex: new Map(levels.flat().map((id, index) => [id, index])),
    providersOf,
    consumersOf,
    criticalChain: findCriticalChain({ levels: buildLevels, edges }),
    pathOf: new Map(packages.map((pkg) => [pkg.id, pkg.path])),
    nameOf: new Map(packages.map((pkg) => [pkg.id, pkg.name])),
    crystalTokens,
    crystalTokenWidth,
    pathWidth,
    markColumn: markColumnFor(pathWidth, crystalTokenWidth),
    edgeCount: edges.length,
  };
}
