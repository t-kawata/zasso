#!/usr/bin/env node
'use strict';

/**
 * PX-437 — non-interactive /find-omissions full flow.
 *
 * Inventory -> test index -> coverage -> proofs -> ordered gate -> minimal
 * ticket/repair plan -> machine report. Exit 0 means complete, exit 10 means
 * work or repair remains. A project condition never produces another exit.
 */

const fs = require('node:fs');
const path = require('node:path');

const { writeTemporaryThenRename } = require('./lib/atomic-write.js');
const { loadConfiguration } = require('./build-contract-inventory.js');
const { buildInventory } = require('./lib/inventory.js');
const { buildTestIndex, resolveAdapters } = require('./build-test-index.js');
const { coverageDigestOf, scanClauseCoverage } = require('./lib/coverage-map.js');
const { runDetectionGate } = require('./omission-detection-gate.js');
const { planOmissionTickets } = require('./apply-omission-findings.js');
const { isCompletedStatus } = require('./lib/ticket-status.js');
const { acquirePackageLock, releasePackageLock } = require('./lib/package-lock.js');
const { requireSupportedVersion } = require('./lib/versioned-json.js');
const { reconcileLegacy } = require('./lib/legacy-reconcile.js');
const { repairKeyOf, runRepairLadder } = require('./lib/repair-ladder.js');
const { DISPOSITIONS_FILE_NAME, loadDispositions } = require('./lib/dispositions.js');
const { verifyOmissionPlan } = require('./lib/omission-plan-gate.js');
const { runMutationGate } = require('./ticket-mutation-gate.js');
const { WORKLOAD_COMPONENTS, parseWorkBudget } = require('./lib/ticket-workload.js');
const {
  buildProofEntries,
  buildProofInputsByKey,
  proofCacheOf,
  runProofEntries,
} = require('./lib/proof-plan.js');
const { blockerEntriesOf } = require('./lib/blocker-plan.js');
const { migrateArtifacts, writeMigratedArtifacts } = require('./lib/proof-migration.js');
const { pruneEmptyPhases } = require('./lib/phase-consolidation.js');
const { isOpenRepair } = require('./lib/repair-status.js');
const { invalidationReasonOf } = require('./lib/proof-inputs.js');

const INVENTORY_FILE_NAME = 'CONTRACT-INVENTORY.json';
const INDEX_FILE_NAME = 'TEST-INDEX.json';
const COVERAGE_FILE_NAME = 'CONTRACT-COVERAGE.json';
const REPAIRS_FILE_NAME = 'OMISSION-REPAIRS.json';
const WORKLIST_FILE_NAME = 'OMISSION-CLASSIFICATION-WORKLIST.json';
const CONVERGENCE_V3_FILE_NAME = 'OMISSION-CONVERGENCE-V3.json';
const MAX_V3_RUNS = 10;
const EMPTY_COVERAGE = Object.freeze({ version: 1, inventoryDigest: null, testIndexDigest: null, clauses: [] });
// [::TICKET::] PX-491 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-491 --for-spec --no-implementation-order`.
// A mutation forces the crate to rebuild before the mapped test can run, and the
// first proof in a fresh workspace also pays the cold compile. On a native crate
// that rebuild alone can exceed one minute, so the per-proof budget must cover it;
// a shorter budget reports a real proof as UNSTABLE and hides the detection.
const DEFAULT_PROOF_TIMEOUT_MS = 180000;

/** Read `--name=value` from the argument list. */
// [::TICKET::] PX-437 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-437 --for-spec --no-implementation-order`.
function argumentValue(args, name) {
  const prefix = '--' + name + '=';
  const match = args.find((argument) => argument.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

/**
 * The per-proof timeout a run uses.
 *
 * The default covers a native mutation rebuild plus the cold compile a fresh
 * workspace pays; an explicit --proof-timeout-ms still wins so a caller can
 * bound a known-fast package.
 *
 * @param {string[]} args
 * @returns {number}
 */
// [::TICKET::] PX-491 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-491 --for-spec --no-implementation-order`.
function proofTimeoutOf(args) {
  return Number.parseInt(
    argumentValue(args, 'proof-timeout-ms') ?? String(DEFAULT_PROOF_TIMEOUT_MS),
    10,
  );
}

/** Read JSON or a fallback. */
// [::TICKET::] PX-437 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-437 --for-spec --no-implementation-order`.
function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

/** The calibrated work budget and the components it declares. */
// [::TICKET::] PX-443, PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-443|PX-533)' --for-spec --no-implementation-order`.
function resolveFindBudgetArtifacts() {
  const parsed = parseWorkBudget(readJson(path.join(__dirname, 'ticket-work-budget.json'), null));
  return parsed.valid
    ? { budget: parsed.budget, components: parsed.components, minContracts: parsed.minContracts, maxContracts: parsed.maxContracts }
    : { budget: null, components: WORKLOAD_COMPONENTS, minContracts: null, maxContracts: null };
}

/** The key of one ticket record. */
// [::TICKET::] PX-437 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-437 --for-spec --no-implementation-order`.
function ticketKeyOfRecord(phaseId, ticketId) {
  return phaseId === -1 ? 'PX-' + String(ticketId) : 'P' + String(phaseId) + '-' + String(ticketId);
}

/** Count tickets that are still work. */
// [::TICKET::] PX-437 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-437 --for-spec --no-implementation-order`.
function openTicketCount(ticketsData) {
  return (ticketsData?.phases ?? []).flatMap((phase) => phase.tickets ?? [])
    .filter((ticket) => !isCompletedStatus(ticket.status)).length;
}

/** The canonical keys of the open tickets. */
// [::TICKET::] PX-440 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-440 --for-spec --no-implementation-order`.
function openTicketKeysOf(ticketsData) {
  return new Set((ticketsData?.phases ?? []).flatMap((phase) => (phase.tickets ?? [])
    .filter((ticket) => !isCompletedStatus(ticket.status))
    .map((ticket) => ticketKeyOfRecord(phase.id, ticket.id))));
}

/** Every ticket key in phase-array then ticket-array order. */
// [::TICKET::] PX-517 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-517 --for-spec --no-implementation-order`.
function allTicketKeysOf(ticketsData) {
  return (ticketsData?.phases ?? []).flatMap((phase) => (phase.tickets ?? [])
    .map((ticket) => ticketKeyOfRecord(phase.id, ticket.id)));
}

const HANDOFF_EXPECTED_MESSAGE = 'exit 10 is expected: all open tickets were added by this /find-omissions run. This is a normal handoff; return to the implementation loop.';

/**
 * Explain whether exit 10 is the expected handoff for tickets added by this run.
 *
 * The added set is the canonical key difference between the snapshot before
 * this run and the final Tickets.json; open tickets compare against the same
 * final snapshot. Refusal, pending repair, or a pre-existing open ticket makes
 * the result an ordinary incomplete run rather than a clean handoff.
 */
// [::TICKET::] PX-517 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-517 --for-spec --no-implementation-order`.
function classifyHandoff({
  beforeTicketKeys,
  finalTicketsData,
  reportOnly,
  refused,
  pendingRepairs,
}) {
  const addedTicketKeys = allTicketKeysOf(finalTicketsData)
    .filter((key) => !beforeTicketKeys.has(key));
  const openTicketKeys = [...openTicketKeysOf(finalTicketsData)];
  const addedKeySet = new Set(addedTicketKeys);
  const expected = !reportOnly
    && refused === null
    && pendingRepairs === 0
    && addedTicketKeys.length > 0
    && openTicketKeys.length === addedTicketKeys.length
    && openTicketKeys.every((key) => addedKeySet.has(key));
  return {
    expected,
    addedTicketKeys,
    openTicketKeys,
    message: expected ? HANDOFF_EXPECTED_MESSAGE : null,
  };
}

/** The clauses a person or AI must disposition before coverage can be measured. */
// [::TICKET::] PX-440 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-440 --for-spec --no-implementation-order`.
function buildClassificationWorklist({ inventory, coverage }) {
  const inventoryByKey = new Map((inventory?.clauses ?? []).map((clause) => [clause.key, clause]));
  const clauses = (coverage?.clauses ?? [])
    .filter((clause) => clause.status === 'UNCLASSIFIED')
    .map((clause) => {
      const source = inventoryByKey.get(clause.key) ?? {};
      return {
        key: clause.key,
        contractId: source.contractId ?? null,
        element: source.element ?? null,
        text: source.text ?? null,
        source: source.source ?? [],
        owners: source.owners ?? [],
      };
    })
    .sort((left, right) => (left.key < right.key ? -1 : left.key > right.key ? 1 : 0));
  return { version: 1, inventoryDigest: inventory?.digest ?? null, clauses };
}

/** The blocker entries the ticket planner consumes. */
// [::TICKET::] PX-437, PX-442 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-437|PX-442) --for-spec --no-implementation-order`.
function remainderEntriesOf({ inventory, coverage }) {
  return blockerEntriesOf({ inventory, coverage });
}

/** Build the machine report. */
// [::TICKET::] PX-437 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-437 --for-spec --no-implementation-order`.
function reportOf({ gate, plan, ticketsData, repairs, reportOnly }) {
  const complete = gate.complete;
  return {
    coverageComplete: complete,
    remainder: gate.counts.remainder,
    debt: gate.counts.debt,
    notApplicable: gate.counts.clauses.notApplicable,
    createdTickets: reportOnly ? 0 : plan.created.length,
    reusedTickets: plan.reusedTickets,
    plannedCreated: plan.created.length,
    phasesCreated: reportOnly ? 0 : plan.phasesCreated,
    openTickets: openTicketCount(ticketsData),
    blockers: gate.gates.filter((entry) => !entry.ok).map((entry) => ({ gate: entry.name, problem: entry.problem ?? null })),
    sinks: {
      tickets: plan.created.length,
      repairs: (plan.repairs ?? []).length,
      classifications: (plan.classifications ?? []).length,
      unprojectable: (plan.unprojectable ?? []).length,
    },
    unprojectable: (plan.unprojectable ?? []).map((entry) => ({
      code: 'OMISSION_CONTRACT_UNPROJECTABLE',
      contractId: entry.contractId ?? null,
      group: entry.group ?? null,
      clauses: [...(entry.clauses ?? [])].sort(),
    })),
    repairs,
    reportOnly,
  };
}

/** Add or replace one repair record in the ledger. */
// [::TICKET::] PX-437 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-437 --for-spec --no-implementation-order`.
function upsertRepairRecord(records, record) {
  const remaining = (records ?? []).filter((entry) => entry.repairKey !== record.repairKey);
  return [...remaining, record].sort((left, right) => (left.repairKey < right.repairKey ? -1 : left.repairKey > right.repairKey ? 1 : 0));
}

/** A schema-valid process contract for a repair ticket. */
// [::TICKET::] PX-443 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-443 --for-spec --no-implementation-order`.
function repairContractOf(record) {
  const suffix = String(record?.repairKey ?? 'unknown').replace(/^sha256:/, '').slice(0, 16);
  return {
    id: 'contract-repair-' + suffix,
    sourceEdge: 'repair:' + String(record?.kind ?? 'unknown'),
    precondition: 'The repair blocker is present in the package',
    postcondition: 'The repair completes or the diagnostic ticket carries the remaining work',
    invariant: 'No unresolved blocker is silently dropped',
  };
}

/** Append one repair ticket, idempotent by repairKey, through the mutation gate. */
// [::TICKET::] PX-437, PX-443 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-437|PX-443) --for-spec --no-implementation-order`.
function appendRepairTicket({ cwd, record, reportOnly }) {
  if (reportOnly) return record.ticketKey ?? '(planned)';
  const ticketsPath = path.join(cwd, 'Tickets.json');
  const ticketsData = readJson(ticketsPath, { phases: [] });
  const records = (ticketsData.phases ?? []).flatMap((phase) => (phase.tickets ?? []).map((ticket) => ({ phase, ticket })));
  const existing = records.find((entry) => entry.ticket.repairKey === record.repairKey);
  if (existing !== undefined) return ticketKeyOfRecord(existing.phase.id, existing.ticket.id);

  const phases = ticketsData.phases ?? [];
  const realIds = phases.filter((phase) => phase.id >= 0).map((phase) => phase.id);
  const phaseId = realIds.length === 0 ? 0 : Math.max(...realIds) + 1;
  let phase = phases.find((candidate) => candidate.id === phaseId);
  if (phase === undefined) {
    phase = { id: phaseId, name: 'Repairs', characteristics: '', tickets: [] };
    phases.push(phase);
  }
  const id = phase.tickets.length === 0 ? 1 : Math.max(...phase.tickets.map((ticket) => ticket.id)) + 1;
  phase.tickets.push({
    id,
    phaseId,
    status: 'todo',
    title: 'Repair: ' + record.kind,
    repairKey: record.repairKey,
    contracts: [repairContractOf(record)],
    testUnit: [],
    testIntegration: [],
    acceptanceCriteria: [],
    origin: { kind: 'repair', sourceTicket: null },
  });
  const ticketKey = ticketKeyOfRecord(phaseId, id);
  const gate = runMutationGate({
    ticketsPath,
    manifest: { command: 'find-omissions', reason: 'repair ticket', added: [ticketKey], origin: 'repair' },
    afterDocument: ticketsData,
    verify: () => [],
    packageDirectory: cwd,
    filesChanged: false,
  });
  if (!gate.ok) {
    const error = new Error(gate.findings.map((finding) => finding.code + ': ' + finding.message).join('; '));
    error.code = 'REPAIR_TICKET_REFUSED';
    throw error;
  }
  return ticketKey;
}

/**
 * Run the repair ladder for the first failed gate.
 *
 * A blocker is a work item: an automatic repair or one deduplicated repair
 * ticket. It is never a process failure.
 */
// [::TICKET::] PX-437, PX-440, PX-443 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-437|PX-440|PX-443) --for-spec --no-implementation-order`.
function applyRepairLadder({ cwd, gate, reportOnly, worklist = null }) {
  // A null problem is an unnamed state, and `repair` / `open-tickets` are
  // consequences of the open repair already recorded. Neither is a new work
  // item: creating a record for them duplicates the sink that owns the work.
  const blockerGate = (gate.gates ?? []).find((entry) => !entry.ok
    && entry.problem !== null
    && entry.name !== 'repair'
    && entry.name !== 'open-tickets');
  if (blockerGate === undefined) return null;
  const unclassified = blockerGate.name === 'coverage' && (worklist?.clauses?.length ?? 0) > 0;
  const blocker = unclassified
    ? { kind: 'unclassified-clause', artifact: WORKLIST_FILE_NAME, error: worklist.clauses.length + ' unclassified clause(s)' }
    : { kind: blockerGate.name, artifact: 'gate', error: blockerGate.problem ?? blockerGate.name };
  const ledgerPath = path.join(cwd, REPAIRS_FILE_NAME);
  const ledger = readJson(ledgerPath, { version: 1, records: [] });
  const repairKey = repairKeyOf(blocker);
  const previous = (ledger.records ?? []).find((entry) => entry.repairKey === repairKey) ?? null;

  const record = runRepairLadder({
    blocker,
    previous,
    io: {
      readState: () => previous,
      writeState: (next) => {
        if (reportOnly) return;
        ledger.records = upsertRepairRecord(ledger.records, next);
        writeTemporaryThenRename(ledgerPath, JSON.stringify(ledger, null, 2) + '\n');
      },
      stateDigest: () => 'gate:' + blockerGate.name,
      rediscoverConfig: () => ({ ok: false }),
      synthesizeAdapter: () => ({ ok: false }),
      synthesizeRunner: () => ({ ok: false }),
      repairArtifact: () => ({ ok: false }),
      repairClause: () => ({ ok: false }),
      createRepairTicket: () => ({ ok: true, ticketKey: appendRepairTicket({ cwd, record: { repairKey, kind: blocker.kind }, reportOnly }) }),
      createDiagnosticTicket: () => ({ ok: true, ticketKey: appendRepairTicket({ cwd, record: { repairKey, kind: blocker.kind }, reportOnly }) }),
    },
  });
  if (reportOnly) {
    // A prediction must be byte-identical across runs; the recorded instants
    // belong to the committed repair ledger, not to the report-only projection.
    const { createdAt, verifiedAt, ...prediction } = record;
    return prediction;
  }
  return record;
}

/** CLI entry point. */
// [::TICKET::] PX-437, PX-440, PX-441, PX-442, PX-443, PX-444, PX-486, PX-491, PX-517, PX-533 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-437|PX-440|PX-441|PX-442|PX-443|PX-444|PX-486|PX-491|PX-517|PX-533)' --for-spec --no-implementation-order`.
function main() {
  const args = process.argv.slice(2);
  const cwd = path.resolve(argumentValue(args, 'cwd') ?? process.cwd());
  const configPath = argumentValue(args, 'config');
  const reportOnly = args.includes('--report-only');

  const lock = acquirePackageLock({ cwd });
  if (!lock.acquired) {
    process.stdout.write(JSON.stringify({
      ok: false,
      code: 'LOCKED',
      holder: lock.holder,
      coverageComplete: false,
      remainder: null,
      handoff: { expected: false, addedTicketKeys: [], openTicketKeys: [], message: null },
    }) + '\n');
    process.exit(10);
    return;
  }

  let exitCode = 10;
  try {
    const configuration = loadConfiguration({ cwd, configPath: configPath ? path.resolve(cwd, configPath) : null });
    const inventory = buildInventory({ adapter: configuration.adapter, sources: configuration.sources });
    const adapters = resolveAdapters({ cwd, configPath: configPath ? path.resolve(cwd, configPath) : null });
    const testIndex = buildTestIndex({ cwd, adapters });
    const ticketsPath = path.join(cwd, 'Tickets.json');
    const rawTickets = readJson(ticketsPath, { phases: [] });
    // A writer may have left a zero-ticket shell. Pruning here keeps migration,
    // planning and the mutation manifest on one document, and the removed ids
    // are reported rather than silently dropped.
    const initialPrune = pruneEmptyPhases(rawTickets, {
      excludedPhases: rawTickets?.identity?.excludedPhases,
    });
    const initialTickets = initialPrune.document;
    const removedPhases = initialPrune.removed;
    const beforeTicketKeys = new Set(allTicketKeysOf(initialTickets));

    const coveragePath = path.join(cwd, COVERAGE_FILE_NAME);
    const existingCoverage = readJson(coveragePath, null);
    if (existingCoverage !== null) requireSupportedVersion(existingCoverage, [1], coveragePath);

    const migration = migrateArtifacts({
      cwd,
      coverage: existingCoverage ?? EMPTY_COVERAGE,
      ledger: readJson(path.join(cwd, 'OMISSION-JUDGMENT-LEDGER.json'), null),
      repairs: readJson(path.join(cwd, REPAIRS_FILE_NAME), null),
      ticketsData: initialTickets,
      inventory,
      testIndex,
      adapters,
      reportOnly,
    });
    if (!reportOnly) writeMigratedArtifacts({ cwd, artifacts: migration, forceTickets: removedPhases.length > 0 });

    const ticketsData = migration.ticketsData ?? initialTickets;
    const repairs = migration.repairs?.records ?? [];
    const migrationTickets = migration.report.ticketsCreated;

    const loaded = loadDispositions({
      cwd,
      clauseKeys: new Set((inventory.clauses ?? []).map((clause) => clause.key)),
      openTicketKeys: openTicketKeysOf(ticketsData),
    });
    const dispositions = [...loaded.byKey.values()];

    const initialCoverage = migration.coverage ?? EMPTY_COVERAGE;
    const initialInputs = buildProofInputsByKey({
      cwd,
      inventory,
      testIndex,
      coverage: initialCoverage,
      dispositions,
      adapters,
    });
    let scan = scanClauseCoverage({
      inventory,
      testIndex,
      coverage: initialCoverage,
      dispositions,
      proofInputsByKey: initialInputs.byKey,
    });
    let currentInputs = initialInputs.byKey;
    const proofPlan = buildProofEntries({ cwd, inventory, testIndex, coverage: scan.coverage, dispositions, adapters });
    const requestedProofMode = argumentValue(args, 'proofs') === 'all'
      ? 'all'
      : argumentValue(args, 'proofs') === 'none' ? 'none' : 'changed';
    const proofTimeoutMs = proofTimeoutOf(args);
    const proofBudget = Number.parseInt(argumentValue(args, 'proof-budget') ?? '0', 10);
    const freshProofCount = proofPlan.entries
      .filter((entry) => invalidationReasonOf({ proof: entry.proof, inputs: entry.inputs, inputsOk: true }) === null).length;
    const proofRun = reportOnly || requestedProofMode === 'none'
      ? {
          mode: 'changed',
          ran: 0,
          skipped: freshProofCount,
          notRun: proofPlan.entries.length - freshProofCount,
          results: [],
        }
      : runProofEntries({
          entries: proofPlan.entries,
          mode: requestedProofMode,
          budget: proofBudget,
          timeoutMs: proofTimeoutMs,
          cwd,
          workspaceRoots: configuration.proofWorkspaceRoots,
        });
    if (!reportOnly && proofRun.results.length > 0) {
      const proofByKey = new Map(scan.coverage.clauses.map((clause) => [clause.key, clause]));
      for (const result of proofRun.results) {
        const clause = proofByKey.get(result.clauseKey);
        if (clause !== undefined) {
          clause.proof = result;
          clause.proofDropped = null;
        }
      }
      const refreshed = buildProofInputsByKey({
        cwd,
        inventory,
        testIndex,
        coverage: scan.coverage,
        dispositions,
        adapters,
      });
      currentInputs = refreshed.byKey;
      scan = scanClauseCoverage({
        inventory,
        testIndex,
        coverage: scan.coverage,
        dispositions,
        proofInputsByKey: currentInputs,
      });
    }
    const proofCache = proofCacheOf({
      total: proofPlan.entries.length + proofPlan.missing.length,
      entries: proofPlan.entries,
      run: proofRun,
      missing: proofPlan.missing,
    });
    const worklist = buildClassificationWorklist({ inventory, coverage: scan.coverage });
    const legacyBaseline = readJson(path.join(cwd, 'OMISSION-CONVERGENCE.json'), { baseline: [] }).baseline ?? [];
    const legacyJudgments = migration.ledger?.judgments ?? [];
    const legacy = reconcileLegacy({
      legacyStableKeys: legacyBaseline,
      inventory,
      coverage: scan.coverage,
      judgments: legacyJudgments,
    });

    if (!reportOnly) {
      writeTemporaryThenRename(path.join(cwd, INVENTORY_FILE_NAME), JSON.stringify(inventory, null, 2) + '\n');
      writeTemporaryThenRename(path.join(cwd, INDEX_FILE_NAME), JSON.stringify(testIndex, null, 2) + '\n');
      writeTemporaryThenRename(coveragePath, JSON.stringify(scan.coverage, null, 2) + '\n');
      if (worklist.clauses.length > 0) {
        writeTemporaryThenRename(path.join(cwd, WORKLIST_FILE_NAME), JSON.stringify(worklist, null, 2) + '\n');
      }
    }

    const budgetArtifacts = resolveFindBudgetArtifacts();
    const plan = planOmissionTickets({
      remainder: blockerEntriesOf({ inventory, coverage: scan.coverage, testIndex }),
      inventory,
      budget: budgetArtifacts.budget,
      components: budgetArtifacts.components,
      minContracts: budgetArtifacts.minContracts,
      maxContracts: budgetArtifacts.maxContracts,
      context: {},
      ticketsData,
      phases: ticketsData.phases ?? [],
      projectDir: cwd,
    });
    const addedOmissionKeys = plan.created.map((ticket) => ticketKeyOfRecord(ticket.phaseId, ticket.id));
    const planVerification = plan.created.length === 0
      ? { ok: true, findings: [] }
      : verifyOmissionPlan({
        before: ticketsData,
        candidate: plan.ticketsData,
        addedKeys: addedOmissionKeys,
        artifacts: {
          coverage: scan.coverage,
          repairs: { records: [...(repairs ?? []), ...(plan.repairs ?? []), ...(plan.unprojectable ?? [])] },
          worklist,
          designQueue: readJson(path.join(cwd, 'DESIGN-AMENDMENT-QUEUE.json'), { findings: [] }),
          budget: budgetArtifacts.budget,
          components: budgetArtifacts.components,
          minContracts: budgetArtifacts.minContracts,
          maxContracts: budgetArtifacts.maxContracts,
          context: {},
          mergeStatusPolicy: 'todo',
        },
      });
    let refused = planVerification.ok ? null : planVerification.findings;
    if (!reportOnly && refused === null && (plan.created.length > 0 || migrationTickets > 0 || removedPhases.length > 0)) {
      const mutation = runMutationGate({
        ticketsPath,
        manifest: {
          command: 'find-omissions',
          reason: 'omission tickets',
          added: addedOmissionKeys,
          origin: 'omission',
          ...(removedPhases.length > 0 ? { removedPhases } : {}),
        },
        afterDocument: plan.ticketsData,
        extraVerify: () => planVerification.findings,
        verify: () => [],
        packageDirectory: cwd,
        filesChanged: false,
      });
      if (!mutation.ok) refused = mutation.findings;
    }
    const writtenTickets = refused === null ? plan.created.length + migrationTickets : 0;
    const v3StatePath = path.join(cwd, CONVERGENCE_V3_FILE_NAME);
    const v3State = readJson(v3StatePath, { version: 1, runs: [] });
    const previousRun = (v3State.runs ?? []).length > 0 ? v3State.runs[v3State.runs.length - 1] : null;
    const previousDebt = previousRun?.debt ?? scan.remainder.debt;
    const gate = runDetectionGate({
      cwd,
      v3Artifacts: { inventory, testIndex, coverage: scan.coverage, dispositionFindings: loaded.findings },
      proofInputsByKey: currentInputs,
      repairs,
      openTickets: openTicketCount(ticketsData),
      dispositions,
      convergenceState: { debtBefore: previousDebt, newTickets: writtenTickets, previous: previousRun },
    });
    if (!reportOnly) {
      const runs = [...(v3State.runs ?? []), {
        inventoryDigest: inventory.digest ?? null,
        coverageDigest: coverageDigestOf(scan.coverage),
        remainder: scan.remainder.remainder,
        debt: scan.remainder.debt,
        proofCache: { reused: proofCache.reused, rerun: proofCache.rerun, missing: proofCache.missing },
        at: new Date().toISOString(),
      }].slice(-MAX_V3_RUNS);
      writeTemporaryThenRename(v3StatePath, JSON.stringify({ version: 1, runs }, null, 2) + '\n');
    }

    let repairRecords = repairs;
    // A changed measurement is re-measured, not repaired: the next identical
    // run is the fixed-point check. Creating a repair ticket here would make
    // every real change leave an open item that blocks the run that confirms it.
    const firstFailedGate = (gate.gates ?? []).find((entry) => !entry.ok
      && entry.problem !== null
      && entry.name !== 'repair'
      && entry.name !== 'open-tickets');
    const convergenceOnly = firstFailedGate?.name === 'convergence';
    if (!gate.complete && !convergenceOnly && plan.created.length === 0 && plan.reusedTickets === 0 && migrationTickets === 0) {
      const repair = applyRepairLadder({ cwd, gate, reportOnly, worklist });
      if (repair !== null) repairRecords = upsertRepairRecord(repairs, repair);
    }

    // A report-only prediction must be byte-identical across runs. The closed
    // timestamp belongs to the committed repair ledger, not to the projection.
    const volatileRepairFields = new Set(['closedAt', 'verifiedAt', 'createdAt']);
    const reportedRepairs = reportOnly
      ? repairRecords.map((record) => Object.fromEntries(
          Object.entries(record).filter(([field]) => !volatileRepairFields.has(field)),
        ))
      : repairRecords;
    const report = reportOf({ gate, plan, ticketsData: refused === null ? plan.ticketsData : ticketsData, repairs: reportedRepairs, reportOnly });
    report.removedPhases = removedPhases;
    report.createdTickets = reportOnly ? 0 : writtenTickets;
    report.plannedCreated = plan.created.length + migrationTickets;
    if (refused !== null) report.refused = refused;
    report.reusedTickets = plan.reusedTickets + migration.report.ticketsReused;
    report.migration = migration.report;
    report.worklist = { unclassified: worklist.clauses.length, path: worklist.clauses.length > 0 ? WORKLIST_FILE_NAME : null };
    report.proofCache = proofCache;
    report.dispositions = {
      ledger: loaded.exists ? DISPOSITIONS_FILE_NAME : null,
      valid: dispositions.length,
      invalid: loaded.findings.length,
    };
    report.legacy = {
      mapped: Object.keys(legacy.mapping).length,
      ambiguous: legacy.ambiguous.length,
      unmapped: legacy.unmapped.length,
      debt: legacy.legacyDebt.length,
      passWithoutProof: legacy.legacyPassWithoutProof.length,
      ticketsChanged: legacy.ticketsChanged,
    };
    const pendingRepairs = (report.repairs ?? []).filter((record) => isOpenRepair({ repair: record })).length;
    const finalTicketsData = readJson(ticketsPath, { phases: [] });
    report.handoff = classifyHandoff({
      beforeTicketKeys,
      finalTicketsData,
      reportOnly,
      refused,
      pendingRepairs,
    });
    process.stdout.write(JSON.stringify(report) + '\n');
    if (report.handoff.expected) {
      process.stderr.write(`[find-omissions] HANDOFF: ${report.handoff.message}\n`);
    }
    const complete = refused === null && gate.complete && report.createdTickets === 0 && report.openTickets === 0 && pendingRepairs === 0;
    exitCode = complete ? 0 : 10;
  } catch (error) {
    // [::TICKET::] PX-444: a malformed package note is a named refusal, not an internal defect.
    const named = error?.code === 'UNSUPPORTED_VERSION' || error?.code === 'OMISSION_TICKET_NOTES_INVALID' || error?.code === 'EMPTY_PHASE_PERSISTED';
    process.stdout.write(JSON.stringify({
      coverageComplete: false,
      remainder: null,
      code: named ? error.code : 'INTERNAL_DEFECT',
      problem: error instanceof Error ? error.message : String(error),
      handoff: { expected: false, addedTicketKeys: [], openTicketKeys: [], message: null },
    }) + '\n');
    exitCode = 10;
  } finally {
    releasePackageLock({ cwd });
  }
  process.exit(exitCode);
}

if (require.main === module) main();

module.exports = {
  COVERAGE_FILE_NAME,
  DEFAULT_PROOF_TIMEOUT_MS,
  INVENTORY_FILE_NAME,
  INDEX_FILE_NAME,
  REPAIRS_FILE_NAME,
  WORKLIST_FILE_NAME,
  buildClassificationWorklist,
  openTicketCount,
  openTicketKeysOf,
  proofTimeoutOf,
  remainderEntriesOf,
  reportOf,
  ticketKeyOfRecord,
};
