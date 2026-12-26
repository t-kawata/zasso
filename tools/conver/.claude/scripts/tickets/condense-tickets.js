'use strict';

/**
 * condense-tickets — deterministic ticket condensation for an existing Tickets.json.
 *
 * The command is a thin entry point; the split final gate calls the same functions in
 * this module, so the two paths cannot diverge. The apply path is mechanical:
 * partition, merge, merge phases that fell below the ticket floor, recompute derived
 * fields, archive, write atomically, verify, and restore the archive on any failure.
 * A phase merge is re-condensed in the same apply, so a second identical apply writes
 * nothing.
 */

const fs = require('node:fs');
const path = require('node:path');
const { writeTicketsJsonAtomically } = require('./lib/atomic-write.js');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const {
  WORKLOAD_COMPONENTS,
  parseWorkBudget,
  collectPartitionFindings,
} = require('./lib/ticket-workload.js');
const {
  condensePlan,
  partitionDigest,
  ticketKeyOf,
  LEDGER_RECORD_FIELD,
  resolveCondensePolicy,
} = require('./lib/ticket-partition.js');
const { canonicalOrder, repairTicketOrderDetailed } = require('./lib/canonical-order.js');
const { prepareOrderedDocument } = require('./lib/order-write.js');
const { neutralizeUnresolvedReferences } = require('./normalize-ticket-ids.js');
const {
  attachPrerequisites,
  writeTicketDistributionAggregate,
  refreshTicketDistributionDigests,
  writeJsonAtomically,
  resolveReferenceSection,
} = require('./add-tickets-for-phase.js');
const { mergeContracts, registryForPackage } = require('./merge-contracts-to-tickets.js');
const { mergeFormulasToTickets } = require('./merge-formulas-to-tickets.js');
const { generateRelatedTicketIds } = require('./generate-related-ticket-ids.js');
const { remapTicketKeyReferences } = require('./consolidate-phase-tickets.js');
const { buildCondenseKeyMap, acceptanceMap } = require('./condense-rebase.js');
const {
  remapDocumentWithKeyMap,
  renumberDocument,
  validateIdentity,
} = require('./lib/ticket-identity-renumber.js');
const {
  MIN_TICKETS_PER_PHASE,
  pruneEmptyPhases,
  mergeSmallPhases,
  planPhaseMerges,
  collectPhaseFloorFindings,
} = require('./lib/phase-consolidation.js');
const { normalizeContractRange, isMergeableTicket, remapRangeValue } = require('./lib/ticket-contract-range.js');
const { repairTicketDerivedState } = require('./lib/ticket-derived-repair.js');
const { refreshOwnerMetadata } = require('./lib/owner-metadata-refresh.js');
const { validateTickets } = require('../lib/validate-tickets.js');
const { isCompletedStatus } = require('./lib/ticket-status.js');
const { emitDiagnostic } = require('../lib/diagnostic');
const { buildNodeToFileMap } = require('../rfc-graph/validate-phasify.js');
const {
  findAllocateManifest,
  findSingleSiblingPath,
  TREE_MANIFEST_NAME,
} = require('../lib/package-artifacts.js');

const EXIT_SUCCESS = 0;
const EXIT_FAILURE = 1;
const EXIT_ARG_ERROR = 2;
const DEFAULT_BUDGET_PATH = path.join(__dirname, 'ticket-work-budget.json');
const ARCHIVE_PREFIX = 'Tickets.pre-condense-';
const EXCLUDED_SEGMENTS = new Set(['node_modules', '.git']);
const SKIP_UNSPLIT = 'unsplit';
const SKIP_MISSING_DIRECTORY = 'missing-directory';

// [::TICKET::] PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-394 --for-spec --no-implementation-order`.
function readJson(filePath) {
  if (typeof filePath !== 'string' || !fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

// [::TICKET::] PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-394 --for-spec --no-implementation-order`.
function readText(filePath) {
  return typeof filePath === 'string' && fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : null;
}

// [::TICKET::] PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-394 --for-spec --no-implementation-order`.
function isExcludedRelative(relativePath) {
  const parts = relativePath.split(path.sep);
  if (parts.some((part) => EXCLUDED_SEGMENTS.has(part))) return true;
  return relativePath.includes(`${path.sep}tests${path.sep}fixtures${path.sep}`)
    || relativePath.startsWith(`tests${path.sep}fixtures${path.sep}`);
}

/** Package in a workspace with a readable ledger but no distribution artifacts. */
// [::TICKET::] PX-395 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-395 --for-spec --no-implementation-order`.
function readableTicketsDocument(directory) {
  try {
    return readJson(path.join(directory, 'Tickets.json'));
  } catch {
    return null;
  }
}

/** Root ledger that aggregates a workspace instead of naming one package. */
// [::TICKET::] PX-395 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-395 --for-spec --no-implementation-order`.
function isRootAggregate(root) {
  const hasLedger = fs.existsSync(path.join(root, 'Tickets.json'));
  const hasDistribution = fs.existsSync(path.join(root, 'RFC-GRAPH.json'))
    && fs.existsSync(path.join(root, 'RFC-Dirs-Tree.json'));
  return hasLedger && !hasDistribution;
}

/** Depth-first walk of the directories below a root, skipping excluded trees. */
// [::TICKET::] PX-395 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-395 --for-spec --no-implementation-order`.
function walkDirectories(root, visit) {
  const resolvedRoot = path.resolve(root);
  const walk = (directory) => {
    const relative = path.relative(resolvedRoot, directory);
    if (relative.length > 0 && isExcludedRelative(relative)) return;
    visit(directory, relative);
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (EXCLUDED_SEGMENTS.has(entry.name)) continue;
      walk(path.join(directory, entry.name));
    }
  };
  walk(resolvedRoot);
}

/** Ledgers below the root that no manifest row names. */
// [::TICKET::] PX-395 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-395 --for-spec --no-implementation-order`.
function collectUnlistedPackages(root, manifestDirectories) {
  const unlisted = [];
  walkDirectories(root, (directory, relative) => {
    const ledgerPresent = fs.existsSync(path.join(directory, 'Tickets.json'));
    const isManifestPackage = manifestDirectories.has(path.resolve(directory));
    const isWorkspaceAggregate = relative.length === 0 && isRootAggregate(root);
    if (ledgerPresent && !isManifestPackage && !isWorkspaceAggregate) unlisted.push(directory);
  });
  return unlisted.sort();
}

/** Package directories that hold Tickets.json, RFC-GRAPH.json and RFC-Dirs-Tree.json. */
// [::TICKET::] PX-394, PX-395 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-394|PX-395) --for-spec --no-implementation-order`.
function discoverFilesystemPackages(root) {
  const found = [];
  walkDirectories(root, (directory, relative) => {
    if (relative.length === 0) return;
    if (!fs.existsSync(path.join(directory, 'Tickets.json'))) return;
    if (!fs.existsSync(path.join(directory, 'RFC-GRAPH.json'))) return;
    if (!fs.existsSync(path.join(directory, 'RFC-Dirs-Tree.json'))) return;
    found.push(directory);
  });
  return found.sort();
}

/** The package list a manifest workspace declares, with its skipped and unlisted rows. */
// [::TICKET::] PX-395 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-395 --for-spec --no-implementation-order`.
function discoverManifestPackages(root) {
  const resolvedRoot = path.resolve(root);
  const manifestPath = path.join(resolvedRoot, TREE_MANIFEST_NAME);
  let manifest = null;
  try {
    manifest = readJson(manifestPath);
  } catch {
    manifest = null;
  }
  if (manifest === null || !Array.isArray(manifest?.workspace?.packages)) {
    const error = new Error(`tree manifest is unreadable: ${manifestPath}`);
    error.code = 'MISSING_TREE_MANIFEST';
    throw error;
  }
  const targets = [];
  const skipped = [];
  const manifestDirectories = new Set();
  for (const row of manifest.workspace.packages) {
    if (typeof row?.path !== 'string') continue;
    const directory = path.resolve(resolvedRoot, row.path);
    if (manifestDirectories.has(directory)) continue;
    manifestDirectories.add(directory);
    if (!fs.existsSync(directory)) {
      skipped.push({ path: directory, reason: SKIP_MISSING_DIRECTORY });
      continue;
    }
    if (readableTicketsDocument(directory) === null) {
      skipped.push({ path: directory, reason: SKIP_UNSPLIT });
      continue;
    }
    targets.push(directory);
  }
  return {
    targets,
    skipped,
    unlisted: collectUnlistedPackages(resolvedRoot, manifestDirectories),
  };
}

/**
 * The workspace target set: manifest rows when the workspace declares them,
 * the legacy artifact walk otherwise.
 */
// [::TICKET::] PX-395 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-395 --for-spec --no-implementation-order`.
function discoverWorkspacePackages(root) {
  const resolvedRoot = path.resolve(root);
  if (fs.existsSync(path.join(resolvedRoot, TREE_MANIFEST_NAME))) {
    return { source: 'manifest', ...discoverManifestPackages(resolvedRoot) };
  }
  return {
    source: 'filesystem',
    targets: discoverFilesystemPackages(resolvedRoot),
    skipped: [],
    unlisted: [],
  };
}

/** PX-394 name for the filesystem walk; kept so existing callers cannot drift. */
const discoverPackages = discoverFilesystemPackages;

/** The budget document supplied as an option, a path, or the shipped default. */
// [::TICKET::] PX-394, PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-394|PX-533)' --for-spec --no-implementation-order`.
function resolveBudget(options = {}) {
  if (options.budget !== undefined && options.budget !== null) {
    return {
      budget: options.budget,
      components: options.components ?? WORKLOAD_COMPONENTS,
      mode: options.mode ?? 'v2',
      policy: options.policy ?? 'contiguous-minimum',
      minContracts: Number.isInteger(options.minContracts) ? options.minContracts : null,
      maxContracts: Number.isInteger(options.maxContracts) ? options.maxContracts : null,
      path: null,
    };
  }
  const budgetPath = options.budgetPath ?? DEFAULT_BUDGET_PATH;
  const parsed = parseWorkBudget(readJson(budgetPath));
  if (!parsed.valid) {
    const error = new Error(parsed.errors.join('; '));
    error.code = 'WORK_BUDGET_INVALID';
    throw error;
  }
  return {
    budget: parsed.budget,
    components: parsed.components,
    mode: parsed.mode,
    policy: parsed.policy ?? 'merge-evidence',
    minContracts: parsed.minContracts ?? null,
    maxContracts: parsed.maxContracts ?? null,
    path: budgetPath,
  };
}

/** Load the artifacts a package's condensation reads. */
// [::TICKET::] PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-394 --for-spec --no-implementation-order`.
async function loadArtifacts(options = {}) {
  const ticketsPath = path.resolve(options.ticketsPath ?? path.join(options.cwd ?? process.cwd(), 'Tickets.json'));
  const directory = path.dirname(ticketsPath);
  const graphPath = options.graphPath ?? path.join(directory, 'RFC-GRAPH.json');
  const dirsTreePath = options.dirsTreePath ?? path.join(directory, 'RFC-Dirs-Tree.json');
  const viewPath = options.viewPath ?? path.join(directory, 'SEQUENCES.json');
  const allocatePath = findAllocateManifest(directory);
  const workspaceRoot = allocatePath === null ? null : path.dirname(allocatePath);
  const registryRows = allocatePath === null ? [] : (readJson(allocatePath)?.contract_registry ?? []);
  const artifactPath = options.artifactPath
    ?? (workspaceRoot === null ? null : findSingleSiblingPath(workspaceRoot, '-sequences.json'));
  const rfcPath = path.join(directory, 'RFC.md');
  const map = readText(rfcPath) === null
    ? null
    : (await import('../rfc-graph/lib/unit-ids.mjs')).readDistributionMap(readText(rfcPath));
  return {
    ticketsPath,
    directory,
    workspaceRoot,
    graph: readJson(graphPath),
    dirsTree: readJson(dirsTreePath),
    view: readJson(viewPath),
    map,
    artifactPath,
    stepSidecar: readJson(path.join(directory, 'RFC-STEP-CONTRACTS.json')),
    formulaSidecarPath: fs.existsSync(path.join(directory, 'RFC-FORMULAS.json')) ? path.join(directory, 'RFC-FORMULAS.json') : null,
    registry: registryRows,
    ticketsDocument: readJson(ticketsPath),
    ...resolveBudget(options),
  };
}

/** The context the workload and partition read. */
// [::TICKET::] PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-394 --for-spec --no-implementation-order`.
function buildWorkloadContext(artifacts) {
  return {
    graph: artifacts.graph,
    dirsTree: artifacts.dirsTree,
    view: artifacts.view,
    nodeToFileMap: artifacts.dirsTree === null ? {} : buildNodeToFileMap(artifacts.dirsTree),
  };
}

/** Build the condensation plan without writing anything. */
// [::TICKET::] PX-415, PX-416, PX-394, PX-402, PX-503, PX-504, PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-415|PX-416|PX-394|PX-402|PX-503|PX-504|PX-533|PX-534)' --for-spec --no-implementation-order`.
function buildPlan(artifacts, options = {}) {
  if (artifacts.ticketsDocument === null || artifacts.ticketsDocument === undefined) {
    const error = new Error('Tickets.json is unreadable');
    error.code = 'TICKETS_MISSING';
    throw error;
  }
  const context = buildWorkloadContext(artifacts);
  const skipped = context.graph === null || context.dirsTree === null || context.view === null
    ? 'no-distribution'
    : null;
  const policy = resolveCondensePolicy(artifacts.ticketsDocument, {
    minContracts: artifacts.minContracts ?? null,
    maxContracts: artifacts.maxContracts ?? null,
    mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
    preserveCompleted: artifacts.preserveCompleted === true,
  });
  const phases = (artifacts.ticketsDocument.phases ?? []).map((phase) => (
    condensePlan(phase, context, artifacts.budget, {
      components: artifacts.components,
      preserveCompleted: artifacts.preserveCompleted === true,
      mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
      minContracts: artifacts.minContracts ?? null,
      maxContracts: artifacts.maxContracts ?? null,
      excludedPhases: policy.excludedPhases,
      merge: options.merge !== false,
      rebuildContracts: options.rebuildContracts === true,
      generation: options.generation ?? 0,
    })
  ));
  const totalBefore = phases.reduce((total, phase) => total + phase.before, 0);
  const totalAfter = phases.reduce((total, phase) => total + phase.after, 0);
  const digest = createHash('sha256')
    .update(phases.map((phase) => phase.digest).join(':'))
    .digest('hex');
  // Condensation is per phase; the floor is decided on its output. Preview the
  // merge here so --plan and --apply report the same phase count.
  const mergeStatusPolicy = artifacts.mergeStatusPolicy ?? 'todo';
  const barrierPhaseIds = mergeStatusPolicy === 'todo'
    ? (artifacts.ticketsDocument?.phases ?? [])
      .filter((phase) => (phase.tickets ?? []).some((ticket) => ticket.status !== 'todo'))
      .map((phase) => phase.id)
    : [];
  const phaseConsolidation = planPhaseMerges(
    phases.map((phase) => ({ id: phase.phaseId, name: '', summary: '', nodeIds: [], tickets: [] })),
    phases.map((phase) => phase.after),
    { excludedPhases: artifacts.ticketsDocument?.identity?.excludedPhases, mergeStatusPolicy, barrierPhaseIds },
  );
  return { phases, totalBefore, totalAfter, digest, skipped, phaseConsolidation };
}

/** A sequence unit carries an ordered step subset. */
// [::TICKET::] PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-394 --for-spec --no-implementation-order`.
function isSequenceKind(kind) {
  return kind === 'sequence' || kind === 'cross-boundary-sequence';
}

/** Union two step lists by stepId, preserving the declared order. */
// [::TICKET::] PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-394 --for-spec --no-implementation-order`.
function unionSteps(left, right) {
  const byId = new Map();
  for (const step of [...(left ?? []), ...(right ?? [])]) {
    if (typeof step?.stepId === 'string') byId.set(step.stepId, step);
  }
  return [...byId.values()].sort((first, second) => (first.order ?? 0) - (second.order ?? 0));
}

/** Merge two records of the same unit from two adjacent tickets. */
// [::TICKET::] PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-394 --for-spec --no-implementation-order`.
function mergeUnitRecord(existing, incoming) {
  if (isSequenceKind(existing.kind) && isSequenceKind(incoming.kind)) {
    const left = existing.obligation ?? {};
    const right = incoming.obligation ?? {};
    const steps = unionSteps(left.steps, right.steps);
    const mode = left.mode === 'steps' || right.mode === 'steps' || steps.length > 0 ? 'steps' : (left.mode ?? right.mode ?? 'flow');
    existing.obligation = {
      mode,
      outcome: left.outcome ?? right.outcome ?? null,
      ...(mode === 'steps' ? { steps } : {}),
    };
    if (incoming.role === 'implementer') existing.role = 'implementer';
    return;
  }
  if (existing.kind === 'operation' && incoming.kind === 'operation') {
    // One operation has one implementer. If the absorbed ticket implemented it and the
    // survivor referenced it, the survivor takes over the implementation.
    if (incoming.obligation?.mode === 'implement' && existing.obligation?.mode !== 'implement') {
      existing.obligation = JSON.parse(JSON.stringify(incoming.obligation));
      existing.role = 'implementer';
    } else if (incoming.role === 'implementer') {
      existing.role = 'implementer';
    }
    return;
  }
  if (existing.obligation === undefined || existing.obligation === null) {
    existing.obligation = incoming.obligation === undefined || incoming.obligation === null
      ? existing.obligation
      : JSON.parse(JSON.stringify(incoming.obligation));
  }
}

/**
 * The distribution of a merged group, built from the split-time per-ticket records.
 *
 * Re-deriving from the current view would let a newer view overwrite a role or step
 * assignment the existing split recorded. Condensation owns the ticket boundary, not
 * the distribution; it therefore unions the records and lets the coverage gates prove
 * the result.
 */
// [::TICKET::] PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-394 --for-spec --no-implementation-order`.
function mergeGroupDistribution(originalTicketsByKey, group) {
  const members = group.members
    .map((key) => originalTicketsByKey.get(key))
    .filter((ticket) => ticket !== undefined);
  if (members.length === 0) return null;
  const source = members.find((ticket) => ticket.distribution !== undefined)?.distribution;
  if (source === undefined || source === null) return null;
  const unitById = new Map();
  for (const ticket of members) {
    for (const unit of ticket.distribution?.units ?? []) {
      const cloned = JSON.parse(JSON.stringify(unit));
      const existing = unitById.get(cloned.unitId);
      if (existing === undefined) unitById.set(cloned.unitId, cloned);
      else mergeUnitRecord(existing, cloned);
    }
  }
  return {
    sourceMapDigest: source.sourceMapDigest ?? null,
    sourceViewDigest: source.sourceViewDigest ?? null,
    units: [...unitById.values()].sort((first, second) => first.unitId.localeCompare(second.unitId)),
    digest: null,
  };
}

/** Attach the merged distribution to each planned survivor. */
// [::TICKET::] PX-394, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-394|PX-534)' --for-spec --no-implementation-order`.
function applyGroupDistributions(plan, originalTicketsByKey) {
  for (const phasePlan of plan.phases ?? []) {
    for (let index = 0; index < phasePlan.groups.length; index += 1) {
      const group = phasePlan.groups[index];
      if ((group?.members ?? []).length <= 1) continue;
      const distribution = mergeGroupDistribution(originalTicketsByKey, group);
      if (distribution !== null) phasePlan.tickets[index].distribution = distribution;
    }
  }
}

/** Every absorbed key mapped to the survivor that now owns it. */
// [::TICKET::] PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-394 --for-spec --no-implementation-order`.
function buildKeyMap(plan) {
  const keyMap = new Map();
  for (const phasePlan of plan.phases ?? []) {
    for (const group of phasePlan.groups ?? []) {
      const survivor = group.members[0];
      for (const member of group.members.slice(1)) keyMap.set(member, survivor);
    }
  }
  return keyMap;
}

/** Every absorbed contract id paired with the survivor that absorbed it. */
// [::TICKET::] PX-396, PX-402 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-396|PX-402) --for-spec --no-implementation-order`.
function collectLedgerContractIds(document) {
  const entries = [];
  for (const entry of collectLedgerTickets(document)) {
    for (const contract of entry[LEDGER_RECORD_FIELD]?.contracts ?? []) {
      entries.push({ contractId: contract.id, ownerKey: entry.originKey, generation: entry.generation });
    }
  }
  return entries;
}

/** Every ledger record carried by the document. */
// [::TICKET::] PX-396 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-396 --for-spec --no-implementation-order`.
function collectLedgerTickets(document) {
  const entries = [];
  for (const phase of document.phases ?? []) {
    for (const ticket of phase.tickets ?? []) {
      for (const entry of ticket.condensedFrom?.tickets ?? []) entries.push(entry);
    }
  }
  return entries;
}

/** How many absorbed records the document carries. */
// [::TICKET::] PX-396 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-396 --for-spec --no-implementation-order`.
function countLedgerRecords(document) {
  return collectLedgerTickets(document).length;
}

/**
 * Audit contract ownership across the package.
 *
 * A contract absent from the survivor is not a loss when another ticket in the
 * same package owns it. Only an id owned nowhere is `CONTRACT_NOT_REBUILT`.
 */
// [::TICKET::] PX-396, PX-402 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-396|PX-402) --for-spec --no-implementation-order`.
function auditContractOwnership(tickets, absorbedContractIds) {
  const owned = new Set();
  for (const ticket of tickets) {
    for (const contract of ticket.contracts ?? []) owned.add(contract.id);
  }
  return absorbedContractIds
    .map((entry) => (typeof entry === 'string'
      ? { contractId: entry, ownerKey: null, generation: null }
      : entry))
    .filter((entry) => !owned.has(entry.contractId))
    .map((entry) => ({
      code: 'CONTRACT_NOT_REBUILT',
      contractId: entry.contractId,
      ownerKey: entry.ownerKey,
      generation: entry.generation,
    }));
}

/**
 * Re-attach a missing contract from the absorbed ticket's ledger record.
 *
 * The graph and sidecar remain the authority for derived contracts. This repair
 * only restores a clause the merge dropped; the package gates still prove the
 * reconstructed document before it is written.
 */
// [::TICKET::] PX-396, PX-402 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-396|PX-402) --for-spec --no-implementation-order`.
function repairContractsFromLedger(tickets, findings, ledgerTickets, document = null) {
  const contractById = new Map();
  const ownerByContractId = new Map();
  const aliases = document?.identity?.aliases ?? {};
  const currentGeneration = document?.identity?.generation ?? 0;
  for (const entry of ledgerTickets) {
    for (const contract of entry[LEDGER_RECORD_FIELD]?.contracts ?? []) {
      if (!contractById.has(contract.id)) contractById.set(contract.id, contract);
      if (!ownerByContractId.has(contract.id)) {
        ownerByContractId.set(contract.id, {
          ownerKey: entry.originKey,
          generation: entry.generation ?? currentGeneration,
        });
      }
    }
  }
  const ticketByKey = new Map(tickets.map((ticket) => [ticketKeyOf(ticket), ticket]));
  const resolveOwner = (ownerKey, generation) => {
    if (ownerKey === null || ownerKey === undefined) return undefined;
    if (ticketByKey.has(ownerKey) && (generation === null || generation === undefined || generation === currentGeneration)) {
      return ownerKey;
    }
    const alias = aliases[`${ownerKey}@g${generation ?? currentGeneration}`];
    return typeof alias === 'string' && ticketByKey.has(alias) ? alias : undefined;
  };
  const remaining = [];
  for (const finding of findings) {
    const contract = contractById.get(finding.contractId);
    const ownerRef = finding.ownerKey !== null && finding.ownerKey !== undefined
      ? { ownerKey: finding.ownerKey, generation: finding.generation }
      : ownerByContractId.get(finding.contractId);
    const ownerKey = ownerRef === undefined ? undefined : resolveOwner(ownerRef.ownerKey, ownerRef.generation);
    const owner = ownerKey === undefined ? undefined : ticketByKey.get(ownerKey);
    if (contract === undefined || owner === undefined) {
      remaining.push(finding);
      continue;
    }
    owner.contracts = owner.contracts ?? [];
    if (!owner.contracts.some((entry) => entry.id === contract.id)) {
      owner.contracts.push(JSON.parse(JSON.stringify(contract)));
    }
  }
  return remaining;
}

/** Prove every survivor carries a complete ledger record. */
// [::TICKET::] PX-396 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-396 --for-spec --no-implementation-order`.
function auditLedgerCompleteness(document) {
  const findings = [];
  for (const phase of document.phases ?? []) {
    for (const ticket of phase.tickets ?? []) {
      const condensed = ticket.condensedFrom;
      if (condensed === undefined || condensed === null) continue;
      const ticketKey = ticketKeyOf(ticket);
      if (typeof condensed.originKey !== 'string' || condensed.originKey.length === 0) {
        findings.push({ code: 'CONDENSE_LEDGER_INVALID', ticketKey, detail: 'originKey is missing' });
      }
      for (const entry of condensed.tickets ?? []) {
        if (entry[LEDGER_RECORD_FIELD] === undefined || entry[LEDGER_RECORD_FIELD] === null) {
          findings.push({ code: 'CONDENSE_LEDGER_INVALID', ticketKey, detail: `${entry.key} has no record` });
        }
      }
    }
  }
  return findings;
}

/** Recompute every derived field after the partition changed. */
// [::TICKET::] PX-394, PX-396, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-394|PX-396|PX-534)' --for-spec --no-implementation-order`.
async function rehydrate(artifacts, document, decisions = {}) {
  const hasDistribution = artifacts.graph !== null && artifacts.dirsTree !== null && artifacts.view !== null;
  if ((decisions.keyMap ?? new Map()).size > 0) {
    document.phases = remapTicketKeyReferences(document, decisions.keyMap).phases;
  }
  const policy = resolveCondensePolicy(document, {
    mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
    preserveCompleted: true,
  });
  const excludedSnapshots = [];
  for (const phase of document.phases ?? []) {
    for (const ticket of phase.tickets ?? []) {
      ticket.phaseId = phase.id;
      if (!policy.excludedPhases.has(phase.id)) continue;
      excludedSnapshots.push({ ticket, original: JSON.parse(JSON.stringify(ticket)) });
    }
  }
  const allTickets = (document.phases ?? [])
    .filter((phase) => !policy.excludedPhases.has(phase.id))
    .flatMap((phase) => (phase.tickets ?? []).map((ticket) => {
      ticket.phaseId = phase.id;
      return ticket;
    }));

  if (artifacts.graph !== null) {
    mergeContracts(allTickets, artifacts.graph, registryForPackage(artifacts.registry, artifacts.view), artifacts.stepSidecar);
    const relatedMap = generateRelatedTicketIds(allTickets, artifacts.graph.edges ?? []);
    for (const ticket of allTickets) {
      const related = relatedMap.get(`${ticket.phaseId}:${ticket.id}`);
      if (related) ticket.relatedTicketIds = related;
      else delete ticket.relatedTicketIds;
      const reference = resolveReferenceSection(ticket.nodeIds, artifacts.graph.nodes ?? [], artifacts.graph.sourceFile ?? 'RFC.md');
      // referenceSection is authored evidence. The graph may fill an absent field,
      // but it never overwrites or deletes a value a ticket already carries.
      const hasAuthoredReference = typeof ticket.referenceSection === 'string' && ticket.referenceSection.trim().length > 0;
      if (!hasAuthoredReference && reference.length > 0) ticket.referenceSection = reference;
      else if (!hasAuthoredReference) delete ticket.referenceSection;
    }
  }

  if (artifacts.formulaSidecarPath !== null) {
    const formulaResult = mergeFormulasToTickets({
      cwd: artifacts.directory,
      ticketsDocument: document,
      sidecarPath: artifacts.formulaSidecarPath,
      write: false,
      excludedPhases: [...policy.excludedPhases],
    });
    if (formulaResult.ok === false) {
      const error = new Error(formulaResult.findings.map((entry) => `${entry.code}: ${entry.message}`).join('; '));
      error.code = 'FORMULA_MERGE_FAILED';
      throw error;
    }
  }

  if (hasDistribution) {
    attachPrerequisites({
      ticketsDocument: document,
      graphData: artifacts.graph,
      view: artifacts.view,
      packageDirectory: artifacts.directory,
      map: artifacts.map,
    });
    writeTicketDistributionAggregate(document);
    refreshTicketDistributionDigests(document.phases ?? []);
  }
  for (const snapshot of excludedSnapshots) {
    for (const key of Object.keys(snapshot.ticket)) delete snapshot.ticket[key];
    Object.assign(snapshot.ticket, JSON.parse(JSON.stringify(snapshot.original)));
  }
}

/**
 * Recompute the graph-derived prerequisite and distribution metadata of a document
 * whose tickets did not change shape.
 *
 * A derived-state repair can bring a new or relocated unit into a ticket without
 * changing the ticket count. The implementation-order gate still expects the derived
 * prerequisites and distribution digests, so this pass refreshes only those fields and
 * restores excluded phases byte-for-byte.
 */
async function attachDerivedMetadata(artifacts, document) {
  const hasDistribution = artifacts.graph !== null && artifacts.dirsTree !== null && artifacts.view !== null;
  if (!hasDistribution) return { changed: false, document };
  const before = JSON.stringify(document);
  const excludedSnapshot = snapshotExcludedPhases(document);
  await attachPrerequisites({
    ticketsDocument: document,
    graphData: artifacts.graph,
    view: artifacts.view,
    packageDirectory: artifacts.directory,
    map: artifacts.map,
  });
  writeTicketDistributionAggregate(document);
  refreshTicketDistributionDigests(document.phases ?? []);
  restoreExcludedPhases(document, excludedSnapshot);
  return { changed: before !== JSON.stringify(document), document };
}

/** The version-3 partition findings for every phase of a document. */
// [::TICKET::] PX-415, PX-416, PX-394, PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-415|PX-416|PX-394|PX-533|PX-534)' --for-spec --no-implementation-order`.
function partitionFindingsForDocument(artifacts, document) {
  if (artifacts.graph === null || artifacts.dirsTree === null || artifacts.view === null) return [];
  const context = buildWorkloadContext(artifacts);
  const policy = resolveCondensePolicy(document, {
    minContracts: artifacts.minContracts ?? null,
    maxContracts: artifacts.maxContracts ?? null,
    mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
    preserveCompleted: artifacts.preserveCompleted !== false,
  });
  const findings = [];
  for (const phase of document.phases ?? []) {
    if (policy.excludedPhases.has(phase.id)) continue;
    findings.push(...collectPartitionFindings(phase, artifacts.budget, context, {
      components: artifacts.components,
      preserveCompleted: artifacts.preserveCompleted !== false,
      mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
      minContracts: artifacts.minContracts ?? null,
      maxContracts: artifacts.maxContracts ?? null,
    }));
  }
  return findings;
}

/** The omission tickets that carry no measured work or no live unit payload. */
// [::TICKET::] PX-443, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-443|PX-534)' --for-spec --no-implementation-order`.
function collectOmissionFindings(document, options = {}) {
  const policy = resolveCondensePolicy(document, {
    mergeStatusPolicy: options.mergeStatusPolicy ?? 'todo',
    excludedPhases: options.excludedPhases,
  });
  const findings = [];
  for (const phase of document?.phases ?? []) {
    if (policy.excludedPhases.has(phase.id)) continue;
    for (const ticket of phase.tickets ?? []) {
      if (ticket?.origin?.kind !== 'omission') continue;
      if (isCompletedStatus(ticket?.status)) continue;
      const key = ticket.phaseId === -1 || phase.id === -1
        ? `PX-${ticket.id}`
        : `P${phase.id}-${ticket.id}`;
      if ((ticket.testUnit ?? []).length + (ticket.testIntegration ?? []).length === 0) {
        findings.push(`${key}: OMISSION_TICKET_UNMEASURED`);
      }
      if ((ticket.omissionUnits ?? []).length === 0) {
        findings.push(`${key}: OMISSION_EVIDENCE_TICKET`);
      }
    }
  }
  return findings;
}

/** Run the post-write gates for a package. */
// [::TICKET::] PX-415, PX-416, PX-394, PX-443, PX-503, PX-504, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-415|PX-416|PX-394|PX-443|PX-503|PX-504|PX-534)' --for-spec --no-implementation-order`.
function runGates(artifacts, document) {
  const omissionFindings = collectOmissionFindings(document, {
    mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
  });
  if (omissionFindings.length > 0) {
    const error = new Error(omissionFindings.join('; '));
    error.code = 'CONDENSE_GATE_FAILED';
    throw error;
  }
  const partitionFindings = partitionFindingsForDocument(artifacts, document);
  if (partitionFindings.length > 0) {
    const error = new Error(partitionFindings.map((entry) => `${entry.code}: ${entry.message}`).join('; '));
    error.code = 'CONDENSE_GATE_FAILED';
    throw error;
  }
  const floorFindings = collectPhaseFloorFindings(document, {
    excludedPhases: document.identity?.excludedPhases,
    mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
  });
  if (floorFindings.length > 0) {
    const error = new Error(floorFindings.map((entry) => `${entry.code}: ${entry.message}`).join('; '));
    error.code = 'CONDENSE_GATE_FAILED';
    throw error;
  }
  const scripts = [
    ['tickets/verify-all-ticket-coverage.js', [artifacts.ticketsPath]],
    ['tickets/verify-ticket-closure.js', [`--tickets=${artifacts.ticketsPath}`]],
  ];
  if (artifacts.artifactPath !== null) {
    scripts.push([
      'sequences-slice/verify-chain.mjs',
      ['--stage=split', `--package=${artifacts.directory}`, `--artifact=${artifacts.artifactPath}`, '--require-tickets'],
    ]);
  }
  scripts.push(['sequences-slice/verify-implementation-order.mjs', [`--package=${artifacts.directory}`, '--write']]);
  for (const [relative, args] of scripts) {
    const result = spawnSync(process.execPath, [path.join(__dirname, '..', resolveScriptRoot(relative), path.basename(relative)), ...args], { encoding: 'utf8' });
    if (result.status !== 0) {
      const error = new Error(`${relative}: ${(result.stderr || result.stdout || '').trim()}`);
      error.code = 'CONDENSE_GATE_FAILED';
      throw error;
    }
  }
  const order = canonicalOrder(document);
  if (order.findings.length > 0 || order.changed) {
    const detail = order.findings.length > 0
      ? order.findings.map((entry) => `${entry.code}: ${entry.phaseId ?? '?'}`).join('; ')
      : 'ticket order is not canonical';
    const error = new Error(`canonical order: ${detail}`);
    error.code = 'CONDENSE_GATE_FAILED';
    throw error;
  }
}

// [::TICKET::] PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-394 --for-spec --no-implementation-order`.
function resolveScriptRoot(relative) {
  return relative.split('/')[0];
}

/** Undo a failed apply from the archive. */
// [::TICKET::] PX-394, PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-394|PX-521)' --for-spec --no-implementation-order`.
function restoreArchive(archivePath, ticketsPath) {
  if (!fs.existsSync(archivePath)) return;
  writeTicketsJsonAtomically(ticketsPath, fs.readFileSync(archivePath));
  fs.rmSync(archivePath, { force: true });
}

/** The ticket-set digest conver records at the package boundary. */
// [::TICKET::] PX-415, PX-416 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-415|PX-416) --for-spec --no-implementation-order`.
function computeTicketSetDigest(document) {
  const lines = (document?.phases ?? []).flatMap((phase) => (
    (phase.tickets ?? []).map((ticket) => `${phase.id}:${ticket.id}:${ticket.status}`)
  ));
  return 'sha256:' + createHash('sha256').update(lines.join('\n')).digest('hex');
}

/**
 * Apply the plan.
 *
 * @param {object} options — { ticketsPath, cwd, budget, verify, preserveCompleted, ...artifact overrides }
 * @returns {Promise<object>}
 */
/**
 * Condense and merge phases in memory until the document is stable.
 *
 * One pass condenses each phase, renumbers its tickets, and merges every phase
 * that fell below the floor. A merge changes the phase's ticket set, so the next
 * pass condenses that set; the loop stops when a pass merges nothing. Phase
 * count never grows, so the pass bound is the starting phase count plus one.
 */
// [::TICKET::] PX-415, PX-416, PX-394, PX-396, PX-402, PX-407, PX-486, PX-503, PX-504, PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-415|PX-416|PX-394|PX-396|PX-402|PX-407|PX-486|PX-503|PX-504|PX-533|PX-534)' --for-spec --no-implementation-order`.
function condenseToFixedPoint(artifacts, startDocument) {
  let current = JSON.parse(JSON.stringify(startDocument));
  let changed = false;
  let ticketChanged = false;
  let renumbered = false;
  let lastMergeCount = 0;
  let firstPlan = null;
  const maxPasses = Math.max(1, (startDocument.phases ?? []).length + 1);
  let rangeAudits = null;
  let derivedRepair = { changed: false, changes: [] };
  const repaired = repairTicketDerivedState(current, { graph: artifacts.graph ?? null });
  if (!repaired.ok) {
    return {
      ok: false,
      code: repaired.findings[0]?.code ?? 'DERIVED_REPAIR_FAILED',
      findings: repaired.findings,
      error: JSON.stringify(repaired.findings.slice(0, 3)),
    };
  }
  if (repaired.changed) {
    current = repaired.document;
    changed = true;
    derivedRepair = { changed: true, changes: repaired.changes };
  }
  if (Number.isInteger(artifacts.minContracts) || Number.isInteger(artifacts.maxContracts)) {
    const context = buildWorkloadContext(artifacts);
    const normalized = normalizeContractRange(current, {
      minContracts: artifacts.minContracts,
      maxContracts: artifacts.maxContracts,
      budget: artifacts.budget,
      components: artifacts.components,
      mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
      preserveCompleted: artifacts.preserveCompleted === true,
      context,
    });
    if (normalized.changed && !normalized.conservation.ok) {
      return { ok: false, code: 'CONDENSE_INFORMATION_LOST', findings: normalized.conservation.findings, error: JSON.stringify(normalized.conservation.findings.slice(0, 3)) };
    }
    if (normalized.changed && !normalized.referenceAudit.ok) {
      return { ok: false, code: 'CONDENSE_REFERENCE_DANGLING', findings: normalized.referenceAudit.findings, error: JSON.stringify(normalized.referenceAudit.findings.slice(0, 3)) };
    }
    current = normalized.document;
    changed = changed || normalized.changed;
    ticketChanged = ticketChanged || normalized.changed;
    rangeAudits = { conservation: normalized.conservation, referenceAudit: normalized.referenceAudit };
  }

  for (let pass = 0; pass < maxPasses; pass += 1) {
    // The plan and the renumber below read every phase. A shell that survived a
    // writer would make both measure work that does not exist, so it is removed
    // before either runs; mergeSmallPhases repeats the same idempotent prune.
    const pruned = pruneEmptyPhases(current, {
      excludedPhases: current.identity?.excludedPhases,
    });
    if (pruned.changed) {
      current = pruned.document;
      changed = true;
      ticketChanged = true;
    }
    // The partition measures work in array order. Canonicalize before measuring so
    // a scrambled writer output never decides which tickets merge.
    let canonical;
    try {
      canonical = repairTicketOrderDetailed(current);
    } catch (error) {
      return { ok: false, code: error.code ?? 'ORDER_REPAIR_REQUIRED', findings: error.findings ?? [] };
    }
    if (canonical.document !== current) {
      current = canonical.document;
      changed = true;
      ticketChanged = true;
      // A canonical pass can densify ids before renumberDocument sees them; the
      // result is still a renumbering the caller must report.
      renumbered = true;
    }
    const plan = buildPlan({ ...artifacts, ticketsDocument: current }, {
      merge: true,
      rebuildContracts: artifacts.graph !== null,
      generation: current.identity?.generation ?? 0,
    });
    if (firstPlan === null) firstPlan = plan;

    const planByPhase = new Map(plan.phases.map((phase) => [phase.phaseId, phase]));
    const originalTicketsByKey = new Map();
    for (const phase of current.phases ?? []) {
      for (const ticket of phase.tickets ?? []) {
        originalTicketsByKey.set(ticketKeyOf({ ...ticket, phaseId: phase.id }), ticket);
      }
    }
    applyGroupDistributions(plan, originalTicketsByKey);

    let next = JSON.parse(JSON.stringify(current));
    next.phases = (next.phases ?? []).map((phase) => {
      const phasePlan = planByPhase.get(phase.id);
      return { ...phase, tickets: phasePlan === undefined ? phase.tickets : phasePlan.tickets };
    });

    // A dangling key would make the renumber refuse. Neutralize it first — the
    // replacement is a plain label, so the renumber sees no unresolved live key.
    const neutralized = neutralizeUnresolvedReferences(next, {
      excludedPhases: next.identity?.excludedPhases,
      preserveExcluded: true,
    });
    if (neutralized.changed) {
      next = neutralized.document;
      next.identity = {
        ...(next.identity ?? {}),
        generation: next.identity?.generation ?? 0,
        excludedPhases: next.identity?.excludedPhases ?? [-1],
        ...(Object.keys(neutralized.legacyReferences).length > 0
          ? { legacyReferences: neutralized.legacyReferences }
          : {}),
      };
      changed = true;
      ticketChanged = true;
    }

    // New condensedFrom records are stamped with this generation. Preserved
    // records still carry keys from older generations, and validation reads
    // every key inside a record at that record's generation, so copy the
    // existing labels forward and compose their targets through this plan.
    const planGeneration = current.identity?.generation ?? 0;
    const planKeyMap = buildKeyMap(plan);
    if (next.identity?.aliases !== undefined) {
      const aliases = next.identity.aliases;
      for (const [aliasKey, target] of Object.entries(aliases)) {
        const historicalKey = aliasKey.replace(/@g\d+$/, '');
        aliases[`${historicalKey}@g${planGeneration}`] = planKeyMap.get(target) ?? target;
      }
    }
    if (next.identity?.legacyReferences !== undefined) {
      const legacyReferences = next.identity.legacyReferences;
      for (const [legacyKey, label] of Object.entries(legacyReferences)) {
        const historicalKey = legacyKey.replace(/@g\d+$/, '');
        legacyReferences[`${historicalKey}@g${planGeneration}`] = label;
      }
    }

    const renumber = renumberDocument(next, {
      excludedPhases: next.identity?.excludedPhases,
    });
    if (renumber.findings.length > 0) {
      return { ok: false, code: renumber.findings[0].code, findings: renumber.findings, error: JSON.stringify(renumber.findings.slice(0, 3)) };
    }
    let condensed = renumber.document;

    const merge = mergeSmallPhases(condensed.phases, {
      excludedPhases: condensed.identity?.excludedPhases,
      mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
      generation: condensed.identity?.generation ?? 0,
    });
    if (merge.changed) {
      const remapped = remapDocumentWithKeyMap(
        { ...condensed, phases: merge.phases },
        merge.keyMap,
        {
          generationBefore: condensed.identity?.generation ?? 0,
          excludedPhases: condensed.identity?.excludedPhases,
          assignIds: false,
          idsMoved: true,
        },
      );
      if (remapped.findings.length > 0) {
        return { ok: false, code: remapped.findings[0].code, findings: remapped.findings, error: JSON.stringify(remapped.findings.slice(0, 3)) };
      }
      condensed = remapped.document;
      // A later condensation flattens every nested record under one generation.
      // Every historical key must therefore resolve at the generation the merge
      // produced, not only the keys this merge moved: preserved records carry
      // keys from earlier generations, and validateIdentity reads them at the
      // generation of the record that holds them.
      const mergedGeneration = condensed.identity?.generation;
      if (mergedGeneration !== undefined) {
        const aliases = condensed.identity.aliases;
        for (const [aliasKey, target] of Object.entries(aliases)) {
          const historicalKey = aliasKey.replace(/@g\d+$/, '');
          aliases[`${historicalKey}@g${mergedGeneration}`] = target;
        }
        for (const [oldKey, newKey] of merge.keyMap) {
          aliases[`${oldKey}@g${mergedGeneration}`] = newKey;
        }
        for (const [aliasKey, target] of merge.absorbedAliases ?? []) {
          aliases[aliasKey] = target;
        }
        const legacyReferences = condensed.identity.legacyReferences ?? {};
        for (const [legacyKey, label] of Object.entries(legacyReferences)) {
          const historicalKey = legacyKey.replace(/@g\d+$/, '');
          legacyReferences[`${historicalKey}@g${mergedGeneration}`] = label;
        }
        if (Object.keys(legacyReferences).length > 0) {
          condensed.identity.legacyReferences = legacyReferences;
        }
      }
    }

    const passChanged = plan.totalBefore !== plan.totalAfter
      || renumber.changed
      || merge.changed;
    if (passChanged) stampCurrentGenerationIdentity(condensed);
    changed = changed || passChanged;
    ticketChanged = ticketChanged || passChanged;
    renumbered = renumbered || renumber.changed || merge.changed;
    lastMergeCount = merge.mergedCount;
    current = condensed;
    if (merge.mergedCount === 0) break;
  }

  if (lastMergeCount > 0) {
    return {
      ok: false,
      code: 'PHASE_CONSOLIDATION_NOT_CONVERGENT',
      error: `phases still need merging after ${maxPasses} passes`,
    };
  }
  return { ok: true, document: current, changed, ticketChanged, renumbered, firstPlan, rangeAudits, derivedRepair };
}

/** Copy every historical alias label onto the document's current generation. */
function stampCurrentGenerationIdentity(document) {
  const generation = document?.identity?.generation;
  if (!Number.isInteger(generation)) return;
  const identity = document.identity;
  for (const field of ['aliases', 'legacyReferences']) {
    const table = identity?.[field];
    if (table === null || typeof table !== 'object') continue;
    for (const [key, value] of Object.entries({ ...table })) {
      if (!/@g\d+$/.test(key)) continue;
      const historicalKey = key.replace(/@g\d+$/, '');
      table[`${historicalKey}@g${generation}`] = value;
    }
  }
}

/** Remove aliases whose target is not a live ticket key. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function pruneInvalidIdentityAliases(document) {
  const liveKeys = new Set((document.phases ?? []).flatMap((phase) => (
    (phase.tickets ?? []).map((ticket) => ticketKeyOf({ ...ticket, phaseId: phase.id }))
  )));
  const previous = document.identity?.aliases ?? {};
  const aliases = {};
  let changed = false;
  for (const [aliasKey, target] of Object.entries(previous)) {
    if (typeof target === 'string' && liveKeys.has(target)) aliases[aliasKey] = target;
    else changed = true;
  }
  if (!changed) return { document, changed: false };
  return { document: { ...document, identity: { ...(document.identity ?? {}), aliases } }, changed: true };
}

/** Original locked tickets that range normalization must leave byte-identical. */
// [::TICKET::] PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-533 --for-spec --no-implementation-order`.
function snapshotLockedTickets(document, mergeStatusPolicy) {
  const snapshots = [];
  for (const phase of document?.phases ?? []) {
    for (const ticket of phase.tickets ?? []) {
      if (isMergeableTicket(ticket, mergeStatusPolicy)) continue;
      snapshots.push({
        key: ticketKeyOf({ ...ticket, phaseId: phase.id }),
        phaseId: phase.id,
        ticket: JSON.parse(JSON.stringify(ticket)),
      });
    }
  }
  return snapshots;
}

/** Restore locked tickets after rehydration while remapping their live references. */
// [::TICKET::] PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-533|PX-534)' --for-spec --no-implementation-order`.
function restoreLockedTickets(document, snapshots, originalDocument, fixedDocument) {
  if (snapshots.length === 0) return;
  const aliases = fixedDocument.identity?.aliases ?? {};
  const currentGeneration = fixedDocument.identity?.generation ?? 0;
  const fixedByKey = new Map();
  for (const phase of fixedDocument.phases ?? []) {
    for (const ticket of phase.tickets ?? []) {
      fixedByKey.set(ticketKeyOf({ ...ticket, phaseId: phase.id }), ticket);
    }
  }
  const originalByKey = new Map();
  for (const phase of originalDocument.phases ?? []) {
    for (const ticket of phase.tickets ?? []) {
      originalByKey.set(ticketKeyOf({ ...ticket, phaseId: phase.id }), ticket);
    }
  }
  const liveKeys = new Set(fixedByKey.keys());
  const hasSameTicketAtKey = (key) => {
    const originalTicket = originalByKey.get(key);
    const fixedTicket = fixedByKey.get(key);
    return originalTicket !== undefined && fixedTicket !== undefined
      && originalTicket.status === fixedTicket.status
      && originalTicket.title === fixedTicket.title;
  };
  const resolveCurrentKey = (key) => {
    // A key that still names the same ticket in both documents is not a historical
    // alias; a propagated old-generation alias cannot override that live ticket.
    if (liveKeys.has(key) && hasSameTicketAtKey(key)) return key;
    const current = aliases[`${key}@g${currentGeneration}`];
    if (typeof current === 'string' && liveKeys.has(current)) return current;
    if (liveKeys.has(key)) return key;
    let best = null;
    for (const [aliasKey, target] of Object.entries(aliases)) {
      const match = String(aliasKey).match(/^(.+?)@g(\d+)$/);
      if (match === null || match[1] !== key) continue;
      const generation = parseInt(match[2], 10);
      if (generation > currentGeneration || !liveKeys.has(target)) continue;
      if (best === null || generation > best.generation) best = { generation, target };
    }
    return best === null ? key : best.target;
  };
  const rangeKeyMap = new Map();
  for (const phase of originalDocument.phases ?? []) {
    for (const ticket of phase.tickets ?? []) {
      const key = ticketKeyOf({ ...ticket, phaseId: phase.id });
      rangeKeyMap.set(key, resolveCurrentKey(key));
    }
  }
  for (const aliasKey of Object.keys(aliases)) {
    const match = /^(.+?)@g\d+$/.exec(aliasKey);
    if (match === null || rangeKeyMap.has(match[1])) continue;
    rangeKeyMap.set(match[1], resolveCurrentKey(match[1]));
  }
  const splitAliases = new Map(Object.entries(fixedDocument.identity?.splitAliases ?? {}));
  const restoredByKey = new Map();
  const originalGeneration = originalDocument.identity?.generation ?? 0;
  for (const snapshot of snapshots) {
    const targetKey = resolveCurrentKey(snapshot.key);
    const snapshotTicket = JSON.parse(JSON.stringify(snapshot.ticket));
    if (snapshotTicket.condensedFrom !== null
        && typeof snapshotTicket.condensedFrom === 'object'
        && snapshotTicket.condensedFrom.generation === undefined) {
      snapshotTicket.condensedFrom.generation = originalGeneration;
    }
    restoredByKey.set(targetKey, {
      ticket: remapRangeValue(snapshotTicket, rangeKeyMap, splitAliases, `$.locked.${snapshot.key}`),
      phaseId: snapshot.phaseId,
    });
  }
  for (const phase of document.phases ?? []) {
    phase.tickets = (phase.tickets ?? []).map((ticket) => {
      const key = ticketKeyOf({ ...ticket, phaseId: phase.id });
      const snapshot = restoredByKey.get(key);
      if (snapshot === undefined) return ticket;
      const restored = { ...snapshot.ticket, id: ticket.id, phaseId: ticket.phaseId };
      for (const field of ['distribution', 'formulaObligations']) {
        if (Object.prototype.hasOwnProperty.call(ticket, field)) restored[field] = ticket[field];
        else delete restored[field];
      }
      return restored;
    });
  }
}

/** Copy excluded phases out of the document before any condense pass. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function snapshotExcludedPhases(document) {
  const excluded = new Set(
    (Array.isArray(document?.identity?.excludedPhases) ? document.identity.excludedPhases : [-1])
      .filter((phaseId) => Number.isInteger(phaseId)),
  );
  return new Map((document?.phases ?? [])
    .filter((phase) => excluded.has(phase?.id))
    .map((phase) => [phase.id, JSON.parse(JSON.stringify(phase))]));
}

/** Restore excluded phases byte-for-byte after internal passes and before gates. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function restoreExcludedPhases(document, snapshot) {
  if (snapshot === null || snapshot === undefined || snapshot.size === 0) return document;
  for (const [phaseId, original] of snapshot) {
    const index = (document?.phases ?? []).findIndex((phase) => phase?.id === phaseId);
    if (index === -1) continue;
    document.phases[index] = JSON.parse(JSON.stringify(original));
  }
  return document;
}

// [::TICKET::] PX-415, PX-416, PX-394, PX-396, PX-402, PX-407, PX-533, PX-534, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-415|PX-416|PX-394|PX-396|PX-402|PX-407|PX-533|PX-534|PX-537)' --for-spec --no-implementation-order`.
async function applyPlan(options = {}) {
  const artifacts = await loadArtifacts(options);
  artifacts.preserveCompleted = options.preserveCompleted !== false;
  artifacts.mergeStatusPolicy = options.mergeStatusPolicy ?? 'todo';
  if (options.refreshOwnerMetadata !== false) {
    const workspaceRoot = artifacts.workspaceRoot ?? artifacts.directory;
    const owner = await refreshOwnerMetadata({
      workspaceRoot,
      targets: [artifacts.directory],
      services: options.ownerMetadataServices,
    });
    if (owner.ok !== true) {
      const findings = owner.findings ?? (owner.failures ?? []).flatMap((failure) => failure.findings ?? []);
      return {
        ok: false,
        code: owner.code ?? owner.failures?.[0]?.code ?? 'OWNER_METADATA_FAILED',
        error: findings.map((finding) => (typeof finding === 'string' ? finding : `${finding.code}: ${finding.message ?? ''}`.trim())).join('; '),
        findings,
      };
    }
  }
  const excludedSnapshot = snapshotExcludedPhases(artifacts.ticketsDocument);
  const generationBefore = artifacts.ticketsDocument.identity?.generation ?? 0;
  const identityBefore = validateIdentity(artifacts.ticketsDocument, { requireDense: true });
  const derivedLockedSnapshots = snapshotLockedTickets(artifacts.ticketsDocument, artifacts.mergeStatusPolicy);

  const fixedPoint = condenseToFixedPoint(artifacts, artifacts.ticketsDocument);
  if (!fixedPoint.ok) return fixedPoint;
  const plan = fixedPoint.firstPlan;
  if (!fixedPoint.changed && identityBefore.ok) {
    const attached = await attachDerivedMetadata(artifacts, JSON.parse(JSON.stringify(fixedPoint.document)));
    restoreLockedTickets(attached.document, derivedLockedSnapshots, artifacts.ticketsDocument, fixedPoint.document);
    const unchanged = JSON.stringify(attached.document) === JSON.stringify(artifacts.ticketsDocument);
    if (!attached.changed || unchanged) {
      return {
        ok: true,
        noChange: true,
        renumbered: false,
        before: plan.totalBefore,
        after: plan.totalAfter,
        digest: plan.digest,
        skipped: plan.skipped,
        ledgerRecords: countLedgerRecords(artifacts.ticketsDocument),
        repaired: 0,
        keyMap: new Map(),
        acceptanceMap: new Map(),
        postCondenseDigest: computeTicketSetDigest(artifacts.ticketsDocument),
      };
    }
    fixedPoint.document = attached.document;
    fixedPoint.changed = true;
  }
  if (!fixedPoint.changed) {
    const repairedIdentity = pruneInvalidIdentityAliases(artifacts.ticketsDocument);
    let repairedDocument = repairedIdentity.document;
    const neutralized = neutralizeUnresolvedReferences(repairedDocument, {
      excludedPhases: repairedDocument.identity?.excludedPhases,
      preserveExcluded: true,
    });
    const neutralizedChanged = neutralized.changed;
    if (neutralizedChanged) {
      repairedDocument = neutralized.document;
      repairedDocument.identity = {
        ...(repairedDocument.identity ?? {}),
        legacyReferences: {
          ...(repairedDocument.identity?.legacyReferences ?? {}),
          ...neutralized.legacyReferences,
        },
      };
    }
    restoreExcludedPhases(repairedDocument, excludedSnapshot);
    const repairedValidation = validateIdentity(repairedDocument, { requireDense: true });
    if ((!repairedIdentity.changed && !neutralizedChanged) || !repairedValidation.ok) {
      return { ok: false, code: repairedValidation.findings[0]?.code ?? identityBefore.findings[0]?.code ?? 'IDENTITY_INVALID', findings: repairedValidation.findings };
    }
    const archivePath = path.join(artifacts.directory, `${ARCHIVE_PREFIX}${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    fs.copyFileSync(artifacts.ticketsPath, archivePath);
    writeJsonAtomically(
      artifacts.ticketsPath,
      prepareOrderedDocument(repairedDocument, { targetPath: artifacts.ticketsPath }).document,
    );
    try {
      if (typeof options.verify === 'function') {
        const verdict = await options.verify({ artifacts, document: repairedDocument });
        if (verdict !== undefined && verdict !== null && verdict.ok === false) {
          throw Object.assign(new Error('verification returned not ok'), { code: verdict.code ?? 'CONDENSE_GATE_FAILED' });
        }
      } else {
        runGates(artifacts, repairedDocument);
      }
    } catch (error) {
      restoreArchive(archivePath, artifacts.ticketsPath);
      return { ok: false, code: error.code ?? 'CONDENSE_GATE_FAILED', error: error.message };
    }
    return {
      ok: true,
      noChange: false,
      identityRepaired: true,
      renumbered: false,
      generationBefore,
      generationAfter: repairedDocument.identity?.generation ?? generationBefore,
      before: plan.totalBefore,
      after: plan.totalAfter,
      digest: plan.digest,
      archivePath,
      skipped: plan.skipped,
      ledgerRecords: countLedgerRecords(repairedDocument),
      repaired: 0,
      keyMap: new Map(),
      acceptanceMap: new Map(),
      postCondenseDigest: computeTicketSetDigest(repairedDocument),
    };
  }

  if (!fixedPoint.ticketChanged) {
    // Only graph-derived metadata changed; rehydrating the ticket bodies would
    // rewrite authored formula/prerequisite fields that no condensation touched.
    let document = fixedPoint.document;
    const repairedAliases = pruneInvalidIdentityAliases(document);
    if (repairedAliases.changed) document = repairedAliases.document;
    const neutralized = neutralizeUnresolvedReferences(document, {
      excludedPhases: document.identity?.excludedPhases,
      preserveExcluded: true,
    });
    if (neutralized.changed) {
      document = neutralized.document;
      document.identity = {
        ...(document.identity ?? {}),
        legacyReferences: {
          ...(document.identity?.legacyReferences ?? {}),
          ...neutralized.legacyReferences,
        },
      };
    }
    restoreExcludedPhases(document, excludedSnapshot);
    const attached = await attachDerivedMetadata(artifacts, document);
    document = attached.document;
    restoreLockedTickets(document, derivedLockedSnapshots, artifacts.ticketsDocument, fixedPoint.document);
    const derivedIdentity = validateIdentity(document, { requireDense: true });
    if (!derivedIdentity.ok) {
      return { ok: false, code: derivedIdentity.findings[0].code, findings: derivedIdentity.findings };
    }
    const validation = validateTickets(document);
    if (!validation.valid) {
      return { ok: false, code: 'CONDENSE_VALIDATION_FAILED', errors: validation.errors };
    }
    const archivePath = path.join(artifacts.directory, `${ARCHIVE_PREFIX}${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    fs.copyFileSync(artifacts.ticketsPath, archivePath);
    writeJsonAtomically(
      artifacts.ticketsPath,
      prepareOrderedDocument(document, { targetPath: artifacts.ticketsPath }).document,
    );
    try {
      if (typeof options.verify === 'function') {
        const verdict = await options.verify({ artifacts, document });
        if (verdict !== undefined && verdict !== null && verdict.ok === false) {
          throw Object.assign(new Error('verification returned not ok'), { code: verdict.code ?? 'CONDENSE_GATE_FAILED' });
        }
      } else {
        runGates(artifacts, document);
      }
    } catch (error) {
      restoreArchive(archivePath, artifacts.ticketsPath);
      return { ok: false, code: error.code ?? 'CONDENSE_GATE_FAILED', error: error.message };
    }
    return {
      ok: true,
      noChange: false,
      renumbered: false,
      generationBefore,
      generationAfter: document.identity?.generation ?? generationBefore,
      before: plan.totalBefore,
      after: plan.totalAfter,
      digest: plan.digest,
      archivePath,
      skipped: plan.skipped,
      ledgerRecords: countLedgerRecords(document),
      repaired: 0,
      repairedDerived: fixedPoint.derivedRepair?.changes?.length ?? 0,
      keyMap: new Map(),
      acceptanceMap: new Map(),
      postCondenseDigest: computeTicketSetDigest(document),
    };
  }

  let document = fixedPoint.document;
  const originalDocument = artifacts.ticketsDocument;

  try {
    await rehydrate(artifacts, document, { keyMap: new Map() });
  } catch (error) {
    return { ok: false, code: error.code ?? 'CONDENSE_REHYDRATE_FAILED', error: error.message };
  }
  const neutralizedAfterRehydrate = neutralizeUnresolvedReferences(document, {
    excludedPhases: document.identity?.excludedPhases,
    preserveExcluded: true,
  });
  if (neutralizedAfterRehydrate.changed) {
    document = neutralizedAfterRehydrate.document;
    document.identity = {
      ...(document.identity ?? {}),
      legacyReferences: {
        ...(document.identity?.legacyReferences ?? {}),
        ...neutralizedAfterRehydrate.legacyReferences,
      },
    };
  }
  const repairedAliases = pruneInvalidIdentityAliases(document);
  if (repairedAliases.changed) document = repairedAliases.document;

  const identity = validateIdentity(document, { requireDense: true });
  if (!identity.ok) {
    return { ok: false, code: identity.findings[0].code, findings: identity.findings };
  }

  const allTickets = [];
  for (const phase of document.phases ?? []) {
    for (const ticket of phase.tickets ?? []) {
      ticket.phaseId = phase.id;
      allTickets.push(ticket);
    }
  }
  const ledgerTickets = collectLedgerTickets(document);
  const absorbedContracts = collectLedgerContractIds(document);
  const contractFindings = auditContractOwnership(allTickets, absorbedContracts);
  const remainingFindings = repairContractsFromLedger(allTickets, contractFindings, ledgerTickets, document);
  if (remainingFindings.length > 0) {
    return { ok: false, code: 'CONTRACT_NOT_REBUILT', findings: remainingFindings };
  }

  restoreLockedTickets(document, derivedLockedSnapshots, artifacts.ticketsDocument, fixedPoint.document);
  const neutralizedAfterRestore = neutralizeUnresolvedReferences(document, {
    excludedPhases: document.identity?.excludedPhases,
    preserveExcluded: true,
  });
  if (neutralizedAfterRestore.changed) {
    document = neutralizedAfterRestore.document;
    document.identity = {
      ...(document.identity ?? {}),
      legacyReferences: {
        ...(document.identity?.legacyReferences ?? {}),
        ...neutralizedAfterRestore.legacyReferences,
      },
    };
  }
  restoreExcludedPhases(document, excludedSnapshot);
  const restoredIdentity = validateIdentity(document, { requireDense: true });
  if (!restoredIdentity.ok) {
    return { ok: false, code: restoredIdentity.findings[0].code, findings: restoredIdentity.findings };
  }
  if (artifacts.graph !== null && artifacts.dirsTree !== null && artifacts.view !== null) {
    writeTicketDistributionAggregate(document);
  }

  const validation = validateTickets(document);
  if (!validation.valid) {
    return { ok: false, code: 'CONDENSE_VALIDATION_FAILED', errors: validation.errors };
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const archivePath = path.join(artifacts.directory, `${ARCHIVE_PREFIX}${stamp}.json`);
  fs.copyFileSync(artifacts.ticketsPath, archivePath);
  writeJsonAtomically(
    artifacts.ticketsPath,
    prepareOrderedDocument(document, { targetPath: artifacts.ticketsPath }).document,
  );

  try {
    if (typeof options.verify === 'function') {
      const verdict = await options.verify({ artifacts, document });
      if (verdict !== undefined && verdict !== null && verdict.ok === false) {
        throw Object.assign(new Error('verification returned not ok'), { code: verdict.code ?? 'CONDENSE_GATE_FAILED' });
      }
    } else {
      runGates(artifacts, document);
    }
  } catch (error) {
    restoreArchive(archivePath, artifacts.ticketsPath);
    return { ok: false, code: error.code ?? 'CONDENSE_GATE_FAILED', error: error.message };
  }

  const finalTicketCount = (document.phases ?? [])
    .reduce((total, phase) => total + (phase.tickets ?? []).length, 0);
  return {
    ok: true,
    noChange: false,
    renumbered: fixedPoint.renumbered,
    generationBefore,
    generationAfter: document.identity?.generation ?? generationBefore,
    before: plan.totalBefore,
    after: finalTicketCount,
    digest: plan.digest,
    archivePath,
    skipped: plan.skipped,
    ledgerRecords: ledgerTickets.length,
    repaired: contractFindings.length - remainingFindings.length,
    repairedDerived: fixedPoint.derivedRepair?.changes?.length ?? 0,
    keyMap: buildCondenseKeyMap(artifacts.ticketsDocument, document),
    acceptanceMap: acceptanceMap(artifacts.ticketsDocument, document),
    postCondenseDigest: computeTicketSetDigest(document),
  };
}

/** The read-only gate used by the split final step. */
// [::TICKET::] PX-415, PX-416, PX-394, PX-396, PX-402, PX-443, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-415|PX-416|PX-394|PX-396|PX-402|PX-443|PX-534)' --for-spec --no-implementation-order`.
async function gateTickets(options = {}) {
  const artifacts = await loadArtifacts(options);
  artifacts.preserveCompleted = options.preserveCompleted !== false;
  artifacts.mergeStatusPolicy = options.mergeStatusPolicy ?? 'todo';
  let planDocument = artifacts.ticketsDocument;
  let rangeChanged = false;
  if (Number.isInteger(artifacts.minContracts) || Number.isInteger(artifacts.maxContracts)) {
    let normalized;
    try {
      normalized = normalizeContractRange(artifacts.ticketsDocument, {
        minContracts: artifacts.minContracts,
        maxContracts: artifacts.maxContracts,
        budget: artifacts.budget,
        components: artifacts.components,
        mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
        preserveCompleted: artifacts.preserveCompleted === true,
        context: buildWorkloadContext(artifacts),
      });
    } catch (error) {
      if (error?.code === 'CONDENSE_CONTRACT_RANGE_INFEASIBLE') {
        return { ok: false, code: 'CONDENSE_REQUIRED', findings: [`range normalization infeasible: ${error.message}`], plan: null };
      }
      if (typeof error?.code === 'string' && error.code.length > 0) {
        return { ok: false, code: error.code, findings: [error.message], plan: null };
      }
      throw error;
    }
    planDocument = normalized.document;
    rangeChanged = normalized.changed === true;
  }
  let plan;
  try {
    plan = buildPlan({ ...artifacts, ticketsDocument: planDocument }, { merge: false });
  } catch (error) {
    if (error?.code === 'CONDENSE_CONTRACT_RANGE_INFEASIBLE') {
      return { ok: false, code: 'CONDENSE_REQUIRED', findings: [`range partition infeasible: ${error.message}`], plan: null };
    }
    if (typeof error?.code === 'string' && error.code.length > 0) {
      return { ok: false, code: error.code, findings: [error.message], plan: null };
    }
    throw error;
  }
  if (rangeChanged || plan.totalBefore !== plan.totalAfter) {
    const findings = plan.phases
      .filter((phase) => phase.before !== phase.after || rangeChanged)
      .map((phase) => `P${phase.phaseId}: ${phase.before} -> ${phase.after}`);
    if (rangeChanged) findings.unshift('range normalization required');
    return { ok: false, code: 'CONDENSE_REQUIRED', findings, plan };
  }
  if (artifacts.graph !== null && artifacts.graph !== undefined) {
    const derived = repairTicketDerivedState(artifacts.ticketsDocument, { graph: artifacts.graph });
    if (!derived.ok) {
      return {
        ok: false,
        code: derived.findings[0]?.code ?? 'DERIVED_REPAIR_FAILED',
        findings: derived.findings.map((finding) => finding.code ?? JSON.stringify(finding)),
        plan,
      };
    }
    if (derived.changed) {
      return {
        ok: false,
        code: 'DERIVED_REPAIR_REQUIRED',
        findings: derived.changes.map((change) => `${change.kind}:${change.phaseId ?? change.ticketKey ?? ''}`),
        plan,
      };
    }
  }
  const omissionFindings = collectOmissionFindings(artifacts.ticketsDocument, {
    mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
  });
  if (omissionFindings.length > 0) {
    return { ok: false, code: 'OMISSION_TICKET_UNMEASURED', findings: omissionFindings, plan };
  }
  const identity = validateIdentity(artifacts.ticketsDocument, { requireDense: true });
  if (!identity.ok) {
    return {
      ok: false,
      code: identity.findings[0].code,
      findings: identity.findings,
      plan,
    };
  }
  const partitionFindings = partitionFindingsForDocument(artifacts, artifacts.ticketsDocument);
  if (partitionFindings.length > 0) {
    return {
      ok: false,
      code: 'CONDENSE_REQUIRED',
      findings: partitionFindings.map((entry) => `${entry.code}: ${entry.message}`),
      plan,
    };
  }
  const floorFindings = collectPhaseFloorFindings(artifacts.ticketsDocument, {
    excludedPhases: artifacts.ticketsDocument.identity?.excludedPhases,
    mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
  });
  if (floorFindings.length > 0) {
    return {
      ok: false,
      code: 'PHASE_BELOW_MIN_TICKETS',
      findings: floorFindings.map((entry) => entry.message),
      plan,
    };
  }
  const ledgerFindings = auditLedgerCompleteness(artifacts.ticketsDocument);
  if (ledgerFindings.length > 0) {
    return {
      ok: false,
      code: 'CONDENSE_LEDGER_INVALID',
      findings: ledgerFindings.map((entry) => `${entry.code}: ${entry.ticketKey} ${entry.detail}`),
      plan,
    };
  }
  const allTickets = (artifacts.ticketsDocument.phases ?? [])
    .flatMap((phase) => (phase.tickets ?? []));
  const contractFindings = auditContractOwnership(allTickets, collectLedgerContractIds(artifacts.ticketsDocument));
  if (contractFindings.length > 0) {
    return {
      ok: false,
      code: 'CONTRACT_NOT_REBUILT',
      findings: contractFindings.map((entry) => `${entry.code}: ${entry.contractId}`),
      plan,
    };
  }
  return { ok: true, plan };
}

/** Render a plan as Markdown. */
// [::TICKET::] PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-394 --for-spec --no-implementation-order`.
function renderPlan(plan, label) {
  const lines = [`# Condense plan: ${label}`, '', `Tickets: ${plan.totalBefore} -> ${plan.totalAfter}`];
  if (plan.phaseConsolidation?.changed) {
    lines.push(
      `Phases: ${plan.phaseConsolidation.beforeCounts.length} -> ${plan.phaseConsolidation.afterCounts.length}` +
      ` (floor ${MIN_TICKETS_PER_PHASE})`,
    );
  }
  lines.push('');
  for (const phase of plan.phases) {
    lines.push(`## P${phase.phaseId}: ${phase.before} -> ${phase.after}`);
    for (const group of phase.groups) {
      const members = group.members.join(', ');
      lines.push(`- [${members}] budget=${JSON.stringify(group.workload)}${group.irreducible ? ' irreducible' : ''}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

// [::TICKET::] PX-415, PX-416, PX-394 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-415|PX-416|PX-394) --for-spec --no-implementation-order`.
function parseArgs(argv) {
  const args = argv.slice(2);
  const options = {
    plan: args.includes('--plan'),
    apply: args.includes('--apply'),
    gate: args.includes('--gate'),
    workspace: null,
    ticketsPath: null,
    budgetPath: null,
    out: null,
    preserveCompleted: !args.includes('--no-preserve-completed'),
    mergeStatusPolicy: args.includes('--no-preserve-completed') ? 'non-completed' : 'todo',
  };
  for (const arg of args) {
    if (arg.startsWith('--merge-status=')) options.mergeStatusPolicy = arg.slice('--merge-status='.length);
    if (arg.startsWith('--workspace=')) options.workspace = arg.slice('--workspace='.length);
    else if (arg.startsWith('--tickets=')) options.ticketsPath = arg.slice('--tickets='.length);
    else if (arg.startsWith('--budget=')) options.budgetPath = arg.slice('--budget='.length);
    else if (arg.startsWith('--out=')) options.out = arg.slice('--out='.length);
  }
  return options;
}

/** Build the read-only plan for one package, normalizing range in memory first. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function buildPackagePlan(artifacts) {
  let planDocument = artifacts.ticketsDocument;
  if (Number.isInteger(artifacts.minContracts) || Number.isInteger(artifacts.maxContracts)) {
    const normalized = normalizeContractRange(artifacts.ticketsDocument, {
      minContracts: artifacts.minContracts,
      maxContracts: artifacts.maxContracts,
      budget: artifacts.budget,
      components: artifacts.components,
      mergeStatusPolicy: artifacts.mergeStatusPolicy ?? 'todo',
      preserveCompleted: artifacts.preserveCompleted === true,
      context: buildWorkloadContext(artifacts),
    });
    planDocument = normalized.document;
  }
  return buildPlan({ ...artifacts, ticketsDocument: planDocument }, { merge: false });
}

/** Run one package action and return a typed result entry. */
// [::TICKET::] PX-395, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-395|PX-534)' --for-spec --no-implementation-order`.
async function runPackageAction(packageOptions, directory) {
  if (packageOptions.plan) {
    const artifacts = await loadArtifacts(packageOptions);
    return { kind: 'plan', directory, plan: buildPackagePlan(artifacts) };
  }
  if (packageOptions.gate) {
    const result = await gateTickets(packageOptions);
    if (!result.ok) throw Object.assign(new Error(result.findings.join('; ')), { code: result.code });
    return { kind: 'gate', directory, result };
  }
  const result = await applyPlan(packageOptions);
  if (!result.ok) throw Object.assign(new Error(result.error ?? result.code), { code: result.code });
  return { kind: 'apply', directory, result };
}

/** Regenerate the workspace implementation order once. */
// [::TICKET::] PX-395 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-395 --for-spec --no-implementation-order`.
function runWorkspaceOrderWriter(workspaceRoot) {
  const script = path.join(__dirname, '..', 'sequences-slice', 'verify-implementation-order.mjs');
  const result = spawnSync(process.execPath, [script, `--workspace=${workspaceRoot}`, '--write'], { encoding: 'utf8' });
  if (result.status !== 0) {
    return {
      ok: false,
      code: 'WORKSPACE_ORDER_FAILED',
      message: (result.stderr || result.stdout || '').trim(),
    };
  }
  return { ok: true };
}

/**
 * Run every manifest package.
 *
 * A package failure is carried into the summary instead of throwing, so one broken
 * package never suppresses the remaining targets or their independent archives.
 */
// [::TICKET::] PX-395, PX-396 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-395|PX-396) --for-spec --no-implementation-order`.
async function runWorkspace(options) {
  const workspaceRoot = path.resolve(options.workspace);
  const discovery = discoverWorkspacePackages(workspaceRoot);
  const summary = {
    source: discovery.source,
    targetCount: discovery.targets.length,
    applied: 0,
    noChange: 0,
    repaired: 0,
    ledgerRecords: 0,
    failed: [],
    skipped: discovery.skipped,
    unlisted: discovery.unlisted,
    results: [],
    orderWritten: false,
  };
  const ownerBlocked = new Map();
  let ownerBlockedAll = false;
  if (options.apply && options.refreshOwnerMetadata !== false) {
    const owner = await refreshOwnerMetadata({
      workspaceRoot,
      targets: discovery.targets,
      services: options.ownerMetadataServices,
    });
    summary.ownerMetadata = owner.report;
    if (owner.ok !== true && owner.code) {
      ownerBlockedAll = true;
      summary.failed.push({
        directory: workspaceRoot,
        code: owner.code,
        error: (owner.findings ?? []).join('; '),
      });
    } else {
      for (const failure of owner.failures ?? []) ownerBlocked.set(failure.directory, failure);
    }
  }
  for (const directory of discovery.targets) {
    if (ownerBlockedAll) break;
    const blocked = ownerBlocked.get(directory);
    if (blocked !== undefined) {
      const detail = (blocked.findings ?? []).map((finding) => (typeof finding === 'string' ? finding : `${finding.code ?? ''} ${finding.message ?? ''}`.trim())).join('; ');
      summary.failed.push({ directory, code: blocked.code ?? 'OWNER_METADATA_FAILED', error: detail });
      continue;
    }
    const packageOptions = {
      ...options,
      ticketsPath: path.join(directory, 'Tickets.json'),
      refreshOwnerMetadata: false,
    };
    try {
      const entry = await runPackageAction(packageOptions, directory);
      summary.results.push(entry);
      if (entry.kind === 'apply') {
        if (entry.result.noChange) summary.noChange += 1;
        else summary.applied += 1;
        summary.repaired += entry.result.repaired ?? 0;
        summary.ledgerRecords += entry.result.ledgerRecords ?? 0;
      }
    } catch (error) {
      summary.failed.push({
        directory,
        code: error.code ?? 'CONDENSE_FAILED',
        error: error.message,
      });
    }
  }
  if (options.apply && summary.applied > 0) {
    const writeWorkspaceOrder = options.writeWorkspaceOrder ?? runWorkspaceOrderWriter;
    const verdict = writeWorkspaceOrder(workspaceRoot);
    if (verdict.ok === false) {
      summary.failed.push({
        directory: workspaceRoot,
        code: verdict.code ?? 'WORKSPACE_ORDER_FAILED',
        error: verdict.message ?? '',
      });
    } else {
      summary.orderWritten = true;
    }
  }
  return summary;
}

/** One Markdown block per package result. */
// [::TICKET::] PX-395 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-395 --for-spec --no-implementation-order`.
function renderWorkspaceEntry(entry) {
  if (entry.kind === 'plan') return renderPlan(entry.plan, entry.directory).trimEnd();
  if (entry.kind === 'gate') return `gate ${entry.directory}: GATE_OK`;
  const result = entry.result;
  const suffix = result.noChange ? ' NO_CHANGE' : '';
  return `condense ${entry.directory}: ${result.before} -> ${result.after}${suffix}`;
}

/** The workspace report: discovery counts, package results, skips, unlisted, failures. */
// [::TICKET::] PX-395, PX-396 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-395|PX-396) --for-spec --no-implementation-order`.
function renderWorkspaceReport(summary, workspaceRoot) {
  const lines = [
    `workspace ${workspaceRoot}: source=${summary.source} targets=${summary.targetCount} skipped=${summary.skipped.length} unlisted=${summary.unlisted.length}`,
  ];
  for (const entry of summary.results) lines.push(renderWorkspaceEntry(entry));
  if (summary.ownerMetadata && (summary.ownerMetadata.formulaRefreshed.length > 0 || summary.ownerMetadata.smoothRun || summary.ownerMetadata.receiptWritten)) {
    lines.push(`owner-metadata: formulaRefreshed=${summary.ownerMetadata.formulaRefreshed.length} smoothRun=${summary.ownerMetadata.smoothRun} receiptWritten=${summary.ownerMetadata.receiptWritten}`);
  }
  for (const entry of summary.skipped) lines.push(`skipped ${entry.path}: ${entry.reason}`);
  for (const directory of summary.unlisted) lines.push(`unlisted ${directory}`);
  for (const failure of summary.failed) lines.push(`FAILED ${failure.directory} ${failure.code}: ${failure.error}`);
  lines.push(`workspace summary: applied=${summary.applied} noChange=${summary.noChange} repaired=${summary.repaired} ledgerRecords=${summary.ledgerRecords} failed=${summary.failed.length} skipped=${summary.skipped.length} unlisted=${summary.unlisted.length}`);
  return `${lines.join('\n')}\n`;
}

// [::TICKET::] PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-484 --for-spec --no-implementation-order`.
// [::TICKET::] PX-394, PX-395, PX-533, PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-394|PX-395|PX-533|PX-534)' --for-spec --no-implementation-order`.
async function main(argv = process.argv) {
  const options = parseArgs(argv);
  if (options.workspace !== null) {
    const summary = await runWorkspace(options);
    process.stdout.write(renderWorkspaceReport(summary, path.resolve(options.workspace)));
    return summary.failed.length > 0 ? EXIT_FAILURE : EXIT_SUCCESS;
  }
  const packageOptions = { ...options };
  if (options.plan) {
    const artifacts = await loadArtifacts(packageOptions);
    const plan = buildPackagePlan(artifacts);
    const markdown = renderPlan(plan, artifacts.directory);
    if (options.out !== null) fs.writeFileSync(options.out, markdown);
    else process.stdout.write(markdown);
    return EXIT_SUCCESS;
  }
  if (options.gate) {
    const result = await gateTickets(packageOptions);
    if (!result.ok) {
      process.stderr.write(`${result.code}: ${result.findings.join('; ')}\n`);
      return EXIT_FAILURE;
    }
    return EXIT_SUCCESS;
  }
  if (options.apply) {
    const result = await applyPlan(packageOptions);
    if (!result.ok) {
      process.stderr.write(`${result.code}: ${result.error ?? JSON.stringify(result.errors ?? [])}\n`);
      return EXIT_FAILURE;
    }
    process.stdout.write(`condense: ${result.before} -> ${result.after}${result.noChange ? ' NO_CHANGE' : ''}\n`);
    return EXIT_SUCCESS;
  }
  process.stderr.write('Usage: condense-tickets.js --plan|--apply|--gate [--tickets=<Tickets.json>] [--workspace=<root>]\n');
  return EXIT_ARG_ERROR;
}

if (require.main === module) {
  main().then((code) => process.exit(code)).catch((error) => {
    emitDiagnostic({
      code: error.code ?? 'CONDENSE_FAILED',
      problem: error.message,
      cause: 'the condensation could not complete its archive, write or gate',
      why: 'partial condensation leaves ticket identity inconsistent',
      remedy: 'repair named finding; rerun condense-tickets with same arguments',
      recheck: 'command exits 0; ticket set at contiguous minimum',
    });
    process.exit(EXIT_FAILURE);
  });
}

module.exports = {
  discoverPackages,
  discoverFilesystemPackages,
  discoverManifestPackages,
  discoverWorkspacePackages,
  loadArtifacts,
  buildPlan,
  applyPlan,
  gateTickets,
  collectOmissionFindings,
  condenseDocument: condenseToFixedPoint,
  resolveBudget,
  rehydrate,
  auditContractOwnership,
  repairContractsFromLedger,
  auditLedgerCompleteness,
  collectLedgerTickets,
  collectLedgerContractIds,
  countLedgerRecords,
  renderPlan,
  renderWorkspaceReport,
  runGates,
  runWorkspace,
  runWorkspaceOrderWriter,
  parseArgs,
};
