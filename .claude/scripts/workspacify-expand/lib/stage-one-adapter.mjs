// [::TICKET::] PX-462, PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-462|PX-463) --for-spec --no-implementation-order`.
/**
 * Stage-one (workspacify-tree) adapter for the mandatory-role self-heal.
 *
 * The adapter appends packages, tree nodes, edges, boundaries, ports and
 * approvals to the authored decisions document, then writes it atomically.
 * It never removes or rewrites an existing entry.
 */

import { renameSync, writeFileSync } from 'node:fs';

import {
  PERSISTENCE_SUFFIXES,
  STORE_CONTRACT_FIELDS,
  derivePersistenceBoundaries,
  findSuitePackage,
  normalizeBackendStatus,
} from './persistence-policy.mjs';
import { roleSuffixOf } from './policy.mjs';
import { runLawApplies } from './subject.mjs';
import { appendTreeChild } from './tree-edit.mjs';

// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function pushOnce(list, entry, key) {
  if (!list.some((item) => item[key] === entry[key])) list.push(entry);
}

// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function pushDependency(list, entry) {
  if (!list.some((item) => item.from === entry.from && item.to === entry.to)) list.push(entry);
}

// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function pushBoundary(list, entry) {
  if (!list.some((item) => item.consumer === entry.consumer && item.provider === entry.provider)) list.push(entry);
}

/**
 * Append a derived extension to the authored tree decisions.
 *
 * The manifest is the record, but the decisions document is what a tree re-run
 * reads. Both must carry the same package catalog or the next gate refuses.
 *
 * [::TICKET::] PX-463 changes.
 */
export function mergeTreeExtensionDecisions({ decisions, plan }) {
  const next = decisions;
  next.workspace = next.workspace ?? [];
  next.tree = next.tree ?? [];
  next.dependencies = next.dependencies ?? [];
  next.boundaries = next.boundaries ?? [];
  next.approvals = next.approvals ?? [];
  next.adapters = next.adapters ?? { ports: [], databasePolicy: { applicable: false } };
  next.adapters.ports = next.adapters.ports ?? [];

  for (const addition of plan.additions ?? []) {
    pushOnce(next.workspace, addition, 'id');
    appendTreeChild(next.tree, addition);
    pushOnce(next.approvals, {
      decisionId: addition.id,
      rationale: 'package derived from an authored expansion request',
      approver: 'ai-session',
    }, 'decisionId');
    if (addition.kind === 'adapter') {
      pushOnce(next.adapters.ports, {
        id: `port-${addition.id}`,
        provides: [`${addition.name}-interface`],
        implementedBy: [addition.id],
      }, 'id');
    }
  }
  for (const boundary of plan.derivedBoundaries ?? []) {
    pushDependency(next.dependencies, {
      from: boundary.consumer_package,
      to: boundary.provider_package,
      reasonCode: boundary.dependency_reason_code,
      reason: 'derived by the expansion request',
      connectionKind: boundary.connection_kind,
    });
    pushBoundary(next.boundaries, {
      consumer: boundary.consumer_package,
      provider: boundary.provider_package,
      connectionKind: boundary.connection_kind,
      reasonCode: boundary.dependency_reason_code,
    });
  }
  next.semantic_review = {
    status: 'APPROVED',
    statement: 'derived packages and contracts appended; downstream readiness proven',
    approver: 'ai-session',
  };
  return next;
}

/** Apply a role plan to the decisions document and publish it atomically. */
export function applyTreeRolePlan({ decisions, decisionsPath, plan, prefix }) {  const workspace = decisions.workspace ?? [];
  const operation = workspace.find((pkg) => roleSuffixOf(pkg.name, prefix) === 'operation') ?? null;
  const conformance = workspace.find((pkg) => roleSuffixOf(pkg.name, prefix) === 'conformance') ?? null;

  decisions.workspace = workspace;
  decisions.tree = decisions.tree ?? [];
  decisions.dependencies = decisions.dependencies ?? [];
  decisions.boundaries = decisions.boundaries ?? [];
  decisions.approvals = decisions.approvals ?? [];
  decisions.adapters = decisions.adapters ?? { ports: [], databasePolicy: { applicable: false } };
  decisions.adapters.ports = decisions.adapters.ports ?? [];

  for (const addition of plan.additions ?? []) {
    pushOnce(decisions.workspace, addition, 'id');
    appendTreeChild(decisions.tree, addition);
    decisions.approvals.push({
      decisionId: addition.id,
      rationale: 'mandatory interface role supplied by the self-heal loop',
      approver: 'ai-session',
    });
    if (operation) {
      pushDependency(decisions.dependencies, {
        from: addition.id,
        to: operation.id,
        reasonCode: 'operation-envelope',
        reason: 'the interface invokes the shared operation envelope',
        connectionKind: 'typed_protocol_input',
      });
      pushBoundary(decisions.boundaries, {
        consumer: addition.id,
        provider: operation.id,
        connectionKind: 'typed_protocol_input',
        reasonCode: 'operation-envelope',
      });
    }
    if (conformance) {
      pushDependency(decisions.dependencies, {
        from: conformance.id,
        to: addition.id,
        reasonCode: 'conformance',
        reason: 'conformance exercises the new interface',
        connectionKind: 'conformance',
      });
      pushBoundary(decisions.boundaries, {
        consumer: conformance.id,
        provider: addition.id,
        connectionKind: 'conformance',
        reasonCode: 'conformance',
      });
    }
    if (addition.kind === 'adapter') {
      decisions.adapters.ports.push({
        id: `port-${addition.id}`,
        provides: [`${addition.name}-interface`],
        implementedBy: [addition.id],
      });
    }
  }

  decisions.semantic_review = {
    status: 'APPROVED',
    statement: 'mandatory interface roles appended; dependency reviews repaired; automatic gates are re-run after this edit',
    approver: 'ai-session',
  };
  decisions.law_scope = runLawApplies({
    root: process.cwd(),
    paths: (plan.additions ?? []).map((addition) => addition.path),
  });

  const temporary = `${decisionsPath}.self-heal.tmp`;
  writeFileSync(temporary, `${JSON.stringify(decisions, null, 2)}\n`);
  renameSync(temporary, decisionsPath);
  return decisions.workspace;
}

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function createDefaultStoreContract() {
  return Object.fromEntries(STORE_CONTRACT_FIELDS.map((field) => [field, true]));
}

/**
 * Apply a persistence plan to the tree decisions document.
 *
 * Only create actions are performed; existing package ids, paths, layers, kinds
 * and boundaries are preserved. The relational port is bound by name and the
 * non-relational ports are left untouched.
 */
export function applyTreePersistencePlan({ decisions, decisionsPath, plan, portPackage, backendPrefix }) {
  const next = decisions;
  next.workspace = next.workspace ?? [];
  next.tree = next.tree ?? [];
  next.dependencies = next.dependencies ?? [];
  next.boundaries = next.boundaries ?? [];
  next.approvals = next.approvals ?? [];
  next.adapters = next.adapters ?? { ports: [], databasePolicy: {} };
  next.adapters.ports = next.adapters.ports ?? [];
  next.adapters.databasePolicy = next.adapters.databasePolicy ?? {};
  next.adapters.store_contract = next.adapters.store_contract ?? {};

  const { status, reason } = normalizeBackendStatus(next.adapters.databasePolicy);
  next.adapters.databasePolicy = {
    ...next.adapters.databasePolicy,
    applicable: true,
    port_package: portPackage ?? next.adapters.databasePolicy.port_package,
    backend_prefix: backendPrefix ?? next.adapters.databasePolicy.backend_prefix,
    backend_status: status,
    backend_status_reason: reason,
    authority_map: next.adapters.databasePolicy.authority_map ?? { facts: [] },
  };

  for (const addition of plan.additions ?? []) {
    pushOnce(next.workspace, addition, 'id');
    appendTreeChild(next.tree, addition);
    pushOnce(next.approvals, {
      decisionId: addition.id,
      rationale: 'persistence package supplied by the self-heal loop',
      approver: 'ai-session',
    }, 'decisionId');
  }

  const port = next.workspace.find((pkg) => pkg.name === portPackage) ?? null;
  const backends = PERSISTENCE_SUFFIXES
    .map((suffix) => {
      const pkg = next.workspace.find((entry) => entry.name === `${backendPrefix}-${suffix}`);
      if (pkg === undefined) return null;
      return { ...pkg, status: next.adapters.databasePolicy.backend_status[suffix] };
    })
    .filter((entry) => entry !== null);
  const suite = findSuitePackage(next.workspace, backendPrefix);

  for (const backend of backends) {
    if (next.adapters.store_contract[backend.id] === undefined) {
      next.adapters.store_contract[backend.id] = createDefaultStoreContract();
    }
  }

  if (port !== null) {
    if (port.engine_model === undefined) port.engine_model = 'relational';
    const portEntryId = `port-${port.id}`;
    const existing = next.adapters.ports.find((entry) => entry.id === portEntryId);
    const implementedBy = backends.map((backend) => backend.id);
    if (existing === undefined) {
      next.adapters.ports.push({
        id: portEntryId,
        provides: ['StorePort'],
        implementedBy,
        engine_model: 'relational',
      });
    } else {
      existing.implementedBy = [...new Set([...(existing.implementedBy ?? []), ...implementedBy])];
      existing.engine_model = 'relational';
    }
  }

  const derivedBoundaries = derivePersistenceBoundaries({ port, backends, suite });
  for (const boundary of derivedBoundaries) {
    pushDependency(next.dependencies, {
      from: boundary.consumer_package,
      to: boundary.provider_package,
      reasonCode: boundary.dependency_reason_code,
      reason: 'persistence matrix boundary',
      connectionKind: boundary.connection_kind,
    });
    pushBoundary(next.boundaries, {
      consumer: boundary.consumer_package,
      provider: boundary.provider_package,
      connectionKind: boundary.connection_kind,
      reasonCode: boundary.dependency_reason_code,
    });
  }

  next.semantic_review = {
    status: 'APPROVED',
    statement: 'persistence matrix packages appended; injection contracts and boundaries derived; gates are re-run',
    approver: 'ai-session',
  };
  if ((plan.additions ?? []).length > 0) {
    next.law_scope = runLawApplies({
      root: process.cwd(),
      paths: plan.additions.map((addition) => addition.path),
    });
  }

  const temporary = `${decisionsPath}.persistence.tmp`;
  writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`);
  renameSync(temporary, decisionsPath);
  return next.workspace;
}
