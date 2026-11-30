/**
 * Mandatory persistence-package policy.
 *
 * Only a relational store enters the SeaORM matrix. KVS, graph, document,
 * object and non-relational serverless stores keep their own seam and are never
 * assigned a SQL backend. The five matrix entries are one StorePort package plus
 * the memory, SQLite, PostgreSQL and MySQL backends.
 */

import { createHash } from 'node:crypto';

import { buildBoundaryContractScope } from '../../workspacify-tree/lib/contract-clauses.mjs';
import { extendImplementationOrder } from '../../workspacify-tree/lib/dag.mjs';
import { classifyPackageRole, inferProjectPrefix } from './policy.mjs';
import { createIdAllocator } from './plan.mjs';
import { appendTreeChild } from './tree-edit.mjs';

export const PERSISTENCE_SUFFIXES = Object.freeze(['memory', 'sqlite', 'postgres', 'mysql']);
export const PERSISTENCE_ENTRIES = Object.freeze(['port', ...PERSISTENCE_SUFFIXES]);
export const PERSISTENCE_STATUSES = Object.freeze(['required', 'deferred']);
export const STORE_CONTRACT_FIELDS = Object.freeze([
  'open',
  'from_connection',
  'injected_not_closed',
  'single_pool',
  'engine_validation',
  'no_global',
  'no_cross_crate_tx',
]);
export const NON_RELATIONAL_ENGINES = Object.freeze(['kvs', 'graph', 'document', 'object', 'external']);
export const SHARED_SUITE_SUFFIX = 'store-suite';

const REQUIRED_BACKENDS = new Set(['memory', 'sqlite']);
const NON_RELATIONAL_DOMAIN = new Set(['non-relational', 'external']);
const NON_RELATIONAL_OPERATIONAL = new Set(['external', 'none']);
const ENGINE_TYPE_PATTERN = /\b(sea_orm|sqlx|DatabaseConnection|DatabaseTransaction)\b/g;
const SQL_ENGINE_PATTERN = /^(sqlite|postgres|postgresql|mysql)$/i;
const SEA_ORM_PATTERN = /sea[-_ ]?orm/i;
const REQUIRED_ENGINE_SUFFIXES = Object.freeze({
  sqlite: 'sqlite',
  postgres: 'postgres',
  postgresql: 'postgres',
  mysql: 'mysql',
});
const FALLBACK_PROJECT_PREFIX = 'workspace';

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function createEmptyOwns() {
  return { objects: [], claims: [], invariants: [], state_machines: [], error_codes: [], required_tests: [] };
}

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function asString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function isNonRelationalDomain(domainStore) {
  return NON_RELATIONAL_DOMAIN.has(asString(domainStore));
}

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function isNonRelationalOperational(operationalStore) {
  const value = asString(operationalStore);
  return value === '' || NON_RELATIONAL_OPERATIONAL.has(value);
}

/**
 * Detect whether the persistence matrix applies to this workspace.
 *
 * Applicability is declaration-driven: `applicable: true`, a relational domain
 * store, or a required operational store. A non-relational-only workspace never
 * enables the SQL matrix.
 */
export function detectPersistencePolicy({ databasePolicy = null, packages = [] } = {}) {
  const applicable = databasePolicy?.applicable === true;
  const domainStore = asString(databasePolicy?.domain_store);
  const operationalStore = asString(databasePolicy?.operational_store);
  const requiredEntries = [...PERSISTENCE_ENTRIES];
  const relationalStore = {
    domain: domainStore === 'relational',
    operational: operationalStore === 'required',
  };

  if (isNonRelationalDomain(domainStore) && isNonRelationalOperational(operationalStore)) {
    return {
      enabled: false,
      reason: applicable ? 'NON_RELATIONAL_SCOPE' : 'NO_RELATIONAL_STORE',
      requiredEntries,
      relationalStore,
      evidence: { applicable, domainStore, operationalStore },
    };
  }
  if (domainStore === 'relational') {
    return {
      enabled: true,
      reason: 'RELATIONAL_DOMAIN_STORE',
      requiredEntries,
      relationalStore,
      evidence: { applicable, domainStore, operationalStore },
    };
  }
  if (operationalStore === 'required') {
    return {
      enabled: true,
      reason: 'RELATIONAL_OPERATIONAL_STORE',
      requiredEntries,
      relationalStore,
      evidence: { applicable, domainStore, operationalStore },
    };
  }
  // A legacy declaration already names the SQL engines it intends to support.
  // That is relational evidence, not an opt-in flag, so it enables the matrix.
  if (hasLegacyRelationalEvidence(databasePolicy)) {
    return {
      enabled: true,
      reason: 'RELATIONAL_LEGACY_EVIDENCE',
      requiredEntries,
      relationalStore,
      evidence: { applicable, domainStore, operationalStore, legacy: true },
    };
  }
  // A legacy `applicable: true` without any matrix field keeps the previous
  // raw-SQL-only behavior. A workspace opts into the matrix by declaring a
  // relational role or at least one persistence field.
  const explicitMatrix = applicable && (
    domainStore !== ''
    || operationalStore !== ''
    || asString(databasePolicy?.port_package) !== ''
    || asString(databasePolicy?.backend_prefix) !== ''
    || databasePolicy?.backend_status !== undefined
  );
  if (explicitMatrix) {
    return {
      enabled: true,
      reason: 'EXPLICIT_APPLICABLE',
      requiredEntries,
      relationalStore,
      evidence: { applicable, domainStore, operationalStore },
    };
  }
  return {
    enabled: false,
    reason: applicable ? 'LEGACY_APPLICABLE_WITHOUT_MATRIX' : 'NO_RELATIONAL_STORE',
    requiredEntries,
    relationalStore,
    evidence: { applicable, domainStore, operationalStore },
  };
}

/** The SQL engine suffixes a legacy declaration names. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function collectRequiredEngineSuffixes(databasePolicy) {
  const engines = Array.isArray(databasePolicy?.required_engines)
    ? databasePolicy.required_engines
    : [];
  return engines
    .map((engine) => REQUIRED_ENGINE_SUFFIXES[String(engine).trim().toLowerCase()] ?? null)
    .filter((suffix) => suffix !== null);
}

/** Whether a legacy declaration names a relational engine. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function hasLegacyRelationalEvidence(databasePolicy) {
  if (collectRequiredEngineSuffixes(databasePolicy).length > 0) return true;
  const engine = asString(databasePolicy?.engine);
  if (engine !== '' && SQL_ENGINE_PATTERN.test(engine)) return true;
  const orm = asString(databasePolicy?.orm);
  return orm !== '' && SEA_ORM_PATTERN.test(orm);
}

/** The package that owns the StorePort, or null when none is declared. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function findStorePortOwner(packages = []) {
  const portsPackage = packages.find((pkg) => pkg?.layer === 'ports'
    && String(pkg?.responsibilities ?? '').includes('StorePort'));
  if (portsPackage !== undefined) return portsPackage.name;
  const named = packages.find((pkg) => String(pkg?.name ?? '').endsWith('-ports'));
  return named?.name ?? null;
}

/** The unique prefix shared by the existing backend family, or null. */
export function inferBackendFamily(packages = []) {
  const counts = new Map();
  for (const pkg of packages) {
    const match = /^(.*)-(memory|sqlite|postgres|mysql)$/.exec(String(pkg?.name ?? ''));
    if (!match) continue;
    counts.set(match[1], (counts.get(match[1]) ?? 0) + 1);
  }
  if (counts.size === 0) return null;
  return [...counts.entries()]
    .sort((left, right) => (right[1] === left[1] ? left[0].localeCompare(right[0]) : right[1] - left[1]))[0][0];
}

/** The project prefix, or a stable fallback when the catalog carries no role. */
// [::TICKET::] PX-468 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-468 --for-spec --no-implementation-order`.
function resolveProjectPrefix(packages = []) {
  return inferProjectPrefix(packages) ?? FALLBACK_PROJECT_PREFIX;
}

/**
 * Normalize a persistence declaration before the matrix runs.
 *
 * Legacy evidence enables the matrix and the missing port binding and backend
 * prefix are inferred from the catalog and persisted. A caller that stores the
 * returned declaration makes the next run byte-identical.
 */
export function resolvePersistenceDeclaration({ databasePolicy = null, packages = [] } = {}) {
  const policy = detectPersistencePolicy({ databasePolicy, packages });
  const base = databasePolicy ?? {};
  if (!policy.enabled) {
    return {
      enabled: false,
      reason: policy.reason,
      databasePolicy: base,
      portPackage: null,
      backendPrefix: null,
      requiredEntries: policy.requiredEntries,
    };
  }

  const backendPrefix = asString(base.backend_prefix)
    || inferBackendFamily(packages)
    || `${resolveProjectPrefix(packages)}-store`;
  const portPackage = asString(base.port_package)
    || findStorePortOwner(packages)
    || `${resolveProjectPrefix(packages)}-store-port`;
  const { status, reason } = normalizeBackendStatus(base);
  for (const suffix of collectRequiredEngineSuffixes(base)) status[suffix] = 'required';
  status.memory = 'required';
  status.sqlite = 'required';

  return {
    enabled: true,
    reason: policy.reason,
    databasePolicy: {
      ...base,
      applicable: true,
      backend_prefix: backendPrefix,
      port_package: portPackage,
      backend_status: status,
      backend_status_reason: reason,
    },
    portPackage,
    backendPrefix,
    requiredEntries: policy.requiredEntries,
  };
}

/** The prefix shared by the backend package names. */
export function inferBackendPrefix({ databasePolicy = null, packages = [] } = {}) {
  const explicit = asString(databasePolicy?.backend_prefix);
  if (explicit !== '') return explicit;
  return inferProjectPrefix(packages);
}

/**
 * Fill the status of a backend that has no declaration yet.
 *
 * A missing declaration is repaired; an explicit invalid value is not, because
 * the evaluator reports it as a refusal before this helper runs.
 */
export function normalizeBackendStatus(databasePolicy = null) {
  const status = { ...(databasePolicy?.backend_status ?? {}) };
  const reason = { ...(databasePolicy?.backend_status_reason ?? {}) };
  for (const suffix of PERSISTENCE_SUFFIXES) {
    if (!PERSISTENCE_STATUSES.includes(status[suffix])) {
      status[suffix] = REQUIRED_BACKENDS.has(suffix) ? 'required' : 'deferred';
    }
    if (status[suffix] === 'deferred' && asString(reason[suffix]) === '') {
      reason[suffix] = 'deferred by default until the product selects this engine';
    }
  }
  return { status, reason };
}

/** The shared conformance suite package, if the workspace already carries one. */
export function findSuitePackage(packages = [], backendPrefix = null) {
  if (typeof backendPrefix === 'string' && backendPrefix.length > 0) {
    const named = packages.find((pkg) => pkg.name === `${backendPrefix}-conformance`)
      ?? packages.find((pkg) => pkg.name === `${backendPrefix}-${SHARED_SUITE_SUFFIX}`);
    if (named !== undefined) return named;
  }
  return packages.find((pkg) => pkg.kind === 'conformance' && pkg.layer === 'conformance') ?? null;
}

/** The layer and kind a new persistence package must carry. */
export function persistenceRoleShape(entry) {
  if (entry === 'port') return { layer: 'core', kind: 'production-library' };
  if (entry === 'suite') return { layer: 'conformance', kind: 'conformance' };
  if (PERSISTENCE_SUFFIXES.includes(entry)) return { layer: 'adapters', kind: 'adapter' };
  throw new Error(`UNKNOWN_PERSISTENCE_ENTRY: ${String(entry)}`);
}

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function makeFinding(code, detail, extra = {}) {
  return { code, detail, ...extra };
}

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function collectBackendStatusFindings({ databasePolicy, backendStatus }) {
  const findings = [];
  if (backendStatus === null || typeof backendStatus !== 'object' || Array.isArray(backendStatus)) {
    findings.push(makeFinding('BACKEND_STATUS_REQUIRED', 'database_policy.backend_status must declare memory, sqlite, postgres and mysql'));
    return { findings, deferred: [] };
  }
  const deferred = [];
  for (const suffix of PERSISTENCE_SUFFIXES) {
    const status = backendStatus[suffix];
    if (!PERSISTENCE_STATUSES.includes(status)) {
      findings.push(makeFinding('INVALID_BACKEND_STATUS', `backend_status.${suffix} must be required or deferred`, { suffix }));
      continue;
    }
    if (REQUIRED_BACKENDS.has(suffix) && status !== 'required') {
      findings.push(makeFinding('REQUIRED_BACKEND_DEFERRED', `backend_status.${suffix} must be required`, { suffix }));
    }
    if (status === 'deferred') {
      deferred.push(suffix);
      const reason = asString(databasePolicy?.backend_status_reason?.[suffix]);
      if (reason === '') {
        findings.push(makeFinding('DEFERRED_REASON_REQUIRED', `backend_status.${suffix} is deferred without a reason`, { suffix }));
      }
    }
  }
  return { findings, deferred };
}

/**
 * Evaluate the five-entry matrix over the bound store scope.
 *
 * The port is bound by name because its prefix is free; backend names use the
 * explicit backend prefix so a KVS or graph -memory test backend is never counted.
 */
export function evaluatePersistenceMatrix({ packages = [], databasePolicy = null } = {}) {
  const policy = detectPersistencePolicy({ databasePolicy, packages });
  if (!policy.enabled) {
    return {
      applied: false,
      ok: true,
      policy,
      port: null,
      backendPrefix: null,
      present: [],
      missing: [],
      duplicates: [],
      findings: [],
      deferred: [],
      suite: null,
    };
  }

  const findings = [];
  const portPackage = asString(databasePolicy?.port_package);
  const backendPrefix = inferBackendPrefix({ databasePolicy, packages });
  if (portPackage === '') {
    findings.push(makeFinding('PORT_NOT_BOUND', 'database_policy.port_package must name the StorePort package'));
  }
  if (backendPrefix === null || backendPrefix === '') {
    findings.push(makeFinding('BACKEND_PREFIX_NOT_BOUND', 'database_policy.backend_prefix or an interface-role prefix must resolve'));
  }
  if (portPackage !== '' && classifyPackageRole(portPackage) !== null) {
    findings.push(makeFinding('PORT_ROLE_COLLISION', `port package ${portPackage} ends with an interface-role suffix`, { packageName: portPackage }));
  }

  const port = portPackage === '' ? null : packages.find((pkg) => pkg.name === portPackage) ?? null;
  const present = [];
  const missing = [];
  const duplicates = [];
  for (const suffix of PERSISTENCE_SUFFIXES) {
    const exact = backendPrefix === null ? [] : packages.filter((pkg) => pkg.name === `${backendPrefix}-${suffix}`);
    if (exact.length === 0) missing.push(suffix);
    else present.push(suffix);
    if (exact.length > 1) {
      duplicates.push({
        suffix,
        packageIds: exact.map((pkg) => pkg.id),
        paths: exact.map((pkg) => pkg.path),
      });
    }
  }
  if (port !== null) present.unshift('port');
  else missing.unshift('port');

  if (backendPrefix !== null && backendPrefix !== '') {
    const prefixWithDash = `${backendPrefix}-`;
    for (const pkg of packages) {
      if (typeof pkg.name !== 'string' || !pkg.name.startsWith(prefixWithDash)) continue;
      const remainder = pkg.name.slice(prefixWithDash.length);
      if (PERSISTENCE_SUFFIXES.includes(remainder)) continue;
      if (PERSISTENCE_SUFFIXES.some((suffix) => remainder.startsWith(suffix))) {
        findings.push(makeFinding('INVALID_BACKEND_SUFFIX', `${pkg.name} is not an exact persistence backend suffix`, { packageId: pkg.id, packageName: pkg.name }));
      }
    }
  }

  const statusResult = collectBackendStatusFindings({ databasePolicy, backendStatus: databasePolicy?.backend_status });
  findings.push(...statusResult.findings);
  for (const duplicate of duplicates) {
    findings.push(makeFinding('DUPLICATE_BACKEND_SUFFIX', `more than one package ends with -${duplicate.suffix}`, duplicate));
  }

  const suite = backendPrefix === null ? null : findSuitePackage(packages, backendPrefix);
  if (suite === null) {
    findings.push(makeFinding('SHARED_SUITE_MISSING', 'no shared conformance suite package is present'));
  }

  return {
    applied: true,
    ok: missing.length === 0 && duplicates.length === 0 && findings.length === 0,
    policy,
    port,
    portPackage,
    backendPrefix,
    present,
    missing,
    duplicates,
    findings,
    deferred: statusResult.deferred,
    suite,
  };
}

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function findBackend(packages, backendPrefix, suffix) {
  if (backendPrefix === null) return null;
  return packages.find((pkg) => pkg.name === `${backendPrefix}-${suffix}`) ?? null;
}

/** Build the create-only additions for the missing entries and the missing suite. */
export function buildPersistenceAdditions(input = {}) {
  const {
    missing = [],
    portPackage = null,
    backendPrefix = null,
    packages = [],
    databasePolicy = null,
    resolvePath = null,
  } = input;
  const allocator = createIdAllocator({ packageIds: packages.map((pkg) => pkg.id) });
  const additions = [];
  const missingSet = new Set(missing);
  const placementFor = (entry, name) => {
    const placement = typeof resolvePath === 'function' ? resolvePath({ entry, name }) : null;
    return {
      path: placement?.path ?? `crates/${name}`,
      ...(placement?.layer ? { layer: placement.layer } : {}),
    };
  };

  if (missingSet.has('port') && typeof portPackage === 'string' && portPackage.length > 0) {
    additions.push({
      id: allocator.nextPackage(),
      name: portPackage,
      ...persistenceRoleShape('port'),
      ...placementFor('port', portPackage),
      responsibilities: ['own the StorePort contract; no SQL engine types in signatures'],
      seed_required: true,
      engine_model: 'relational',
      owns: createEmptyOwns(),
    });
  }

  for (const suffix of PERSISTENCE_SUFFIXES) {
    if (!missingSet.has(suffix)) continue;
    const name = `${backendPrefix}-${suffix}`;
    additions.push({
      id: allocator.nextPackage(),
      name,
      ...persistenceRoleShape(suffix),
      ...placementFor(suffix, name),
      responsibilities: [`implement the ${suffix} StorePort backend with open and from_connection`],
      seed_required: true,
      owns: createEmptyOwns(),
    });
  }

  const suiteMissing = findSuitePackage(packages, backendPrefix) === null;
  if (suiteMissing && typeof backendPrefix === 'string' && backendPrefix.length > 0) {
    const name = `${backendPrefix}-${SHARED_SUITE_SUFFIX}`;
    additions.push({
      id: allocator.nextPackage(),
      name,
      ...persistenceRoleShape('suite'),
      ...placementFor('suite', name),
      responsibilities: ['run the shared StorePort conformance suite for every required backend'],
      seed_required: true,
      owns: createEmptyOwns(),
    });
  }

  return { additions, missing: [...missing], suiteMissing };
}

/**
 * Derive persistence boundaries.
 *
 * A backend depends on the port; the shared suite depends on each required
 * backend. A deferred backend has no conformance edge.
 */
export function derivePersistenceBoundaries({ port = null, backends = [], suite = null } = {}) {
  if (port === null) return [];
  const boundaries = [];
  const seen = new Set();
  const push = (consumer, provider, connectionKind, reasonCode) => {
    const key = `${consumer}:${provider}:${connectionKind}`;
    if (consumer === provider || seen.has(key)) return;
    seen.add(key);
    boundaries.push({
      consumer_package: consumer,
      provider_package: provider,
      connection_kind: connectionKind,
      dependency_reason_code: reasonCode,
      stage2_contract_scope: buildBoundaryContractScope(connectionKind),
    });
  };

  for (const backend of backends) {
    const status = backend.status ?? 'required';
    push(backend.id, port.id, 'store_adapter', 'store-port');
    if (status === 'required' && suite !== null) {
      push(suite.id, backend.id, 'conformance', 'conformance');
    }
  }
  return boundaries;
}

/** Validate a single backend store contract. */
export function validateStoreContract(storeContract) {
  const contract = storeContract !== null && typeof storeContract === 'object' ? storeContract : {};
  const missing = STORE_CONTRACT_FIELDS.filter((field) => contract[field] !== true);
  return { ok: missing.length === 0, missing };
}

/** Validate the store contract of every required backend. */
export function validateStoreContracts({ storeContract = null, packages = [], databasePolicy = null } = {}) {
  const matrix = evaluatePersistenceMatrix({ packages, databasePolicy });
  if (!matrix.applied) return { ok: true, findings: [] };
  const contractMap = storeContract !== null && typeof storeContract === 'object' ? storeContract : {};
  const findings = [];
  for (const suffix of PERSISTENCE_SUFFIXES) {
    const status = databasePolicy?.backend_status?.[suffix];
    if (status !== 'required') continue;
    const backend = findBackend(packages, matrix.backendPrefix, suffix);
    if (backend === null) continue;
    const contract = contractMap[backend.id] ?? contractMap[backend.name] ?? null;
    const verdict = validateStoreContract(contract);
    if (!verdict.ok) {
      findings.push(makeFinding('STORE_CONTRACT_INCOMPLETE', `backend ${backend.name} is missing ${verdict.missing.join(', ')}`, {
        packageId: backend.id,
        missing: verdict.missing,
      }));
    }
  }
  return { ok: findings.length === 0, findings };
}

// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function matchesToken(value, tokens) {
  const text = String(value ?? '');
  for (const token of tokens) {
    if (token === '') continue;
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^A-Za-z0-9_-])${escaped}([^A-Za-z0-9_-]|$)`).test(text)) return token;
  }
  return null;
}

/** Deferred backends stay manifest-only: no product dependency, build or ticket. */
export function validateDeferredIsolation(input = {}) {
  const {
    deferred = [],
    packages = [],
    boundaries = [],
    defaultBinaries = [],
    tickets = null,
  } = input;
  if (deferred.length === 0) return [];
  const tokens = new Set(deferred.map((entry) => String(entry)));
  for (const pkg of packages) {
    if (tokens.has(pkg.id) || tokens.has(pkg.name)) {
      tokens.add(pkg.id);
      tokens.add(pkg.name);
    }
  }
  const findings = [];
  const seen = new Set();
  const push = (code, detail, packageId) => {
    const key = `${code}:${packageId}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push(makeFinding(code, detail, { packageId }));
  };

  for (const boundary of boundaries) {
    const provider = String(boundary.provider_package ?? boundary.provider ?? '');
    if (!tokens.has(provider)) continue;
    const consumer = String(boundary.consumer_package ?? boundary.consumer ?? '');
    const consumerPkg = packages.find((pkg) => pkg.id === consumer || pkg.name === consumer) ?? null;
    if (consumerPkg !== null && consumerPkg.kind === 'conformance') continue;
    push('DEFERRED_PRODUCT_DEPENDENCY', `${consumer} depends on deferred backend ${provider}`, provider);
  }

  for (const binary of defaultBinaries) {
    const value = typeof binary === 'string' ? binary : String(binary?.packageId ?? binary?.name ?? binary?.path ?? '');
    const token = matchesToken(value, tokens);
    if (token !== null) push('DEFERRED_DEFAULT_BINARY', `default binary names deferred backend ${token}`, token);
  }

  for (const ticket of tickets ?? []) {
    const text = JSON.stringify(ticket);
    const token = matchesToken(text, tokens);
    if (token !== null) push('DEFERRED_TICKET_REFERENCE', `ticket names deferred backend ${token}`, token);
  }

  return findings;
}

/** Reject SQL engine types in StorePort signatures. */
export function scanStorePortPurity(text) {
  const matches = String(text ?? '').match(ENGINE_TYPE_PATTERN) ?? [];
  const violations = [...new Set(matches)];
  return { ok: violations.length === 0, violations };
}

/**
 * Build the complete persistence plan.
 *
 * The plan is pure data: create-only actions, next-free ids, appended tree
 * nodes, appended boundaries and the full provider-first order. Nothing here writes.
 */
export function buildPersistencePlan({ manifest, databasePolicy = null } = {}) {
  const packages = manifest?.workspace?.packages ?? [];
  const policy = detectPersistencePolicy({ databasePolicy, packages });
  const planHash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  if (!policy.enabled) {
    return {
      applied: false,
      planHash: planHash({ status: 'SKIPPED' }),
      actions: [],
      additions: [],
      newPackageIds: [],
      manifest,
      order: manifest?.dependencies?.dag?.implementation_order ?? null,
    };
  }

  const evaluation = evaluatePersistenceMatrix({ packages, databasePolicy });
  const portPackage = asString(databasePolicy?.port_package);
  const backendPrefix = inferBackendPrefix({ databasePolicy, packages });
  const additionsPlan = buildPersistenceAdditions({
    missing: evaluation.missing,
    portPackage,
    backendPrefix,
    packages,
    databasePolicy,
  });
  const additions = additionsPlan.additions;
  const nextPackages = [...packages, ...additions];
  const nextManifest = structuredClone(manifest);
  nextManifest.workspace = nextManifest.workspace ?? {};
  nextManifest.dependencies = nextManifest.dependencies ?? {};
  nextManifest.workspace.packages = nextPackages;
  nextManifest.workspace.tree = structuredClone(manifest?.workspace?.tree ?? []);
  for (const addition of additions) appendTreeChild(nextManifest.workspace.tree, addition);

  const port = portPackage === '' ? null : nextPackages.find((pkg) => pkg.name === portPackage) ?? null;
  const backends = PERSISTENCE_SUFFIXES
    .map((suffix) => {
      const pkg = findBackend(nextPackages, backendPrefix, suffix);
      if (pkg === null) return null;
      return { ...pkg, status: databasePolicy?.backend_status?.[suffix] ?? 'required' };
    })
    .filter((entry) => entry !== null);
  const suite = findSuitePackage(nextPackages, backendPrefix);
  const derivedBoundaries = derivePersistenceBoundaries({ port, backends, suite });

  const existingBoundaries = structuredClone(manifest?.dependencies?.boundaries ?? []);
  for (const boundary of derivedBoundaries) {
    const duplicate = existingBoundaries.some((entry) => (
      entry.consumer_package === boundary.consumer_package
      && entry.provider_package === boundary.provider_package
      && entry.connection_kind === boundary.connection_kind
    ));
    if (!duplicate) existingBoundaries.push(boundary);
  }
  nextManifest.dependencies.boundaries = existingBoundaries;

  const existingOrder = manifest?.dependencies?.dag?.implementation_order ?? null;
  const canonicalEdges = [...(manifest?.dependencies?.dag?.canonical_edges ?? [])];
  for (const boundary of derivedBoundaries) {
    const exists = canonicalEdges.some((edge) => (
      edge.from === boundary.consumer_package && edge.to === boundary.provider_package
    ));
    if (!exists) canonicalEdges.push({ from: boundary.consumer_package, to: boundary.provider_package });
  }
  const order = extendImplementationOrder({
    nodeIds: nextPackages.map((pkg) => pkg.id),
    edges: canonicalEdges,
    existingOrder,
  });
  nextManifest.dependencies.dag = {
    ...(nextManifest.dependencies.dag ?? {}),
    implementation_order: order,
  };

  return {
    applied: true,
    planHash: planHash({
      portPackage,
      backendPrefix,
      additions: additions.map((addition) => ({ id: addition.id, name: addition.name })),
      boundaries: derivedBoundaries,
      order,
    }),
    actions: additions.map((addition) => ({ kind: 'create', packageId: addition.id, path: addition.path })),
    additions,
    newPackageIds: additions.map((addition) => addition.id),
    manifest: nextManifest,
    order,
    boundaries: derivedBoundaries,
    evaluation,
  };
}
