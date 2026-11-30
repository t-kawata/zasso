// [::TICKET::] PX-177 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-177 --for-spec --no-implementation-order`.
/**
 * Database policy checks (§10.2).
 *
 * When RDBMS persistence is applicable, raw SQL is prohibited and DB-specific
 * types must not leak into domain/protocol/core/interfaces packages. Migration
 * atomicity is never a substitute for domain operation atomicity. The
 * persistence matrix adds the five-entry check, the injection contract and the
 * deferred isolation check; a non-relational workspace answers PASS with empty
 * findings.
 */

import {
  PERSISTENCE_SUFFIXES,
  evaluatePersistenceMatrix,
  validateDeferredIsolation,
  validateStoreContracts,
} from '../../workspacify-expand/lib/persistence-policy.mjs';

const LEAK_PRONE_LAYERS = new Set(['domain', 'protocol', 'core', 'interfaces']);

/**
 * Check the five-entry persistence matrix and its injection contract.
 *
 * @param {{ databasePolicy: object, packages: Array<object>, storeContract?: object,
 *           boundaries?: Array<object>, defaultBinaries?: Array<object|string>, tickets?: Array<object>|null }} input
 * @returns {{ ok: boolean, matrix: object, findings: Array<object> }}
 */
// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
export function checkPersistenceMatrix(input = {}) {
  const {
    databasePolicy,
    packages = [],
    storeContract = null,
    boundaries = [],
    defaultBinaries = [],
    tickets = null,
  } = input;
  const matrix = evaluatePersistenceMatrix({ packages, databasePolicy });
  const findings = [...matrix.findings];
  if (!matrix.applied) return { ok: true, matrix, findings: [] };

  const contracts = validateStoreContracts({ storeContract, packages, databasePolicy });
  findings.push(...contracts.findings);

  const deferred = PERSISTENCE_SUFFIXES
    .filter((suffix) => databasePolicy?.backend_status?.[suffix] === 'deferred')
    .map((suffix) => packages.find((pkg) => pkg.name === `${matrix.backendPrefix}-${suffix}`)?.id)
    .filter((packageId) => packageId !== undefined);
  findings.push(...validateDeferredIsolation({ deferred, packages, boundaries, defaultBinaries, tickets }));

  return { ok: findings.length === 0, matrix, findings };
}

/** Check only the backend injection contracts. */
export function checkStoreContract({ storeContract = null, packages = [], databasePolicy = null }) {
  return validateStoreContracts({ storeContract, packages, databasePolicy });
}

/**
 * Check a database policy model.
 *
 * @param {{ databasePolicy: object, packages: Array<object>, storeContract?: object,
 *           boundaries?: Array<object>, defaultBinaries?: Array<object|string>, tickets?: Array<object>|null }} model
 *   packages: [{ id, layer, rawSqlFragments?: string[], dbSpecificTypes?: string[], migrationAsAtomicity?: boolean }]
 * @returns {{ raw_sql_count: number, db_type_leak_count: number,
 *             migration_atomicity_misuse_count: number, persistence_ok: boolean,
 *             persistence_findings: Array<object>, details: Array<string> }}
 */
// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
export function checkDatabasePolicy(input = {}) {
  const {
    databasePolicy,
    packages,
    storeContract = null,
    boundaries = [],
    defaultBinaries = [],
    tickets = null,
  } = input;
  const details = [];
  const applicable = Boolean(databasePolicy?.applicable);
  const persistence = checkPersistenceMatrix({
    databasePolicy,
    packages,
    storeContract,
    boundaries,
    defaultBinaries,
    tickets,
  });
  for (const finding of persistence.findings) details.push(finding.detail);
  if (!applicable) {
    return {
      raw_sql_count: 0,
      db_type_leak_count: 0,
      migration_atomicity_misuse_count: 0,
      persistence_ok: persistence.ok,
      persistence_findings: persistence.findings,
      details,
    };
  }

  const rawSqlProhibited = databasePolicy.rawSqlProhibited !== false;
  let rawSqlCount = 0;
  let dbTypeLeakCount = 0;
  let migrationAtomicityMisuseCount = 0;

  for (const pkg of packages ?? []) {
    const rawSqlFragments = pkg.rawSqlFragments ?? [];
    if (rawSqlProhibited && rawSqlFragments.length > 0) {
      rawSqlCount += rawSqlFragments.length;
      details.push(`${pkg.id} uses raw SQL`);
    }
    const dbSpecificTypes = pkg.dbSpecificTypes ?? [];
    if (LEAK_PRONE_LAYERS.has(pkg.layer) && dbSpecificTypes.length > 0) {
      dbTypeLeakCount += dbSpecificTypes.length;
      details.push(`${pkg.id} leaks DB-specific types into layer ${pkg.layer}`);
    }
    if (pkg.migrationAsAtomicity === true && (pkg.layer === 'domain' || pkg.layer === 'protocol')) {
      migrationAtomicityMisuseCount += 1;
      details.push(`${pkg.id} treats migration atomicity as domain atomicity`);
    }
  }

  return {
    raw_sql_count: rawSqlCount,
    db_type_leak_count: dbTypeLeakCount,
    migration_atomicity_misuse_count: migrationAtomicityMisuseCount,
    persistence_ok: persistence.ok,
    persistence_findings: persistence.findings,
    details,
  };
}
