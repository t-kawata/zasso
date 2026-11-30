/**
 * Authoring packet for a missing interface role.
 *
 * The packet names the semantic content the AI must author. It never invents
 * business operations; it only points at the operation catalog and the role
 * responsibility.
 */

export function buildAuthoringPacket({ missingRoles = [], prefix, operationCatalog = [] } = {}) {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  const seedSections = missingRoles.map((role) => ({
    packageName: `${prefix}-${role}`,
    sections: {
      4: `Own the ${role} protocol handling and operation invocation.`,
      5: 'Consume the operation envelope; never own business state.',
      6: 'Decode the request, extract credentials, invoke the operation, encode the response.',
      7: 'Map protocol failures to the shared error algebra.',
      8: 'Expose every catalog operation or declare a reason it is not applicable.',
      9: 'Use the shared authentication requirement; never invent identity.',
      10: 'Emit request ids and correlation ids.',
      11: 'Reject malformed or unauthorised input before invocation.',
      12: 'Cover normal, type-boundary, rejection and cancellation cases.',
      13: 'Record the conformance oracle for this interface.',
    },
  }));

  const gaps = operationCatalog.length === 0
    ? [{
      code: 'CONTRACT_SCOPE_GAP',
      detail: 'the operation catalog is empty; contract clauses cannot be derived',
      required: missingRoles,
    }]
    : [];

  return { missingRoles, seedSections, gaps };
}

/** Structured EOF supplement blocks; append-only so existing line anchors hold. */
export function buildSupplementBlocks({ prefix, roles = [] } = {}) {
  const lines = ['## Mandatory Interface Supplement', ''];
  for (const role of roles) {
    lines.push(`### ${prefix}-${role}`, '');
    lines.push(`The ${role} interface exposes the operation catalog through the shared operation envelope.`);
    lines.push('');
  }
  return `${lines.join('\n')}\n`;
}

/** Sections 4 through 13 for the StorePort package. */
// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function buildPortSections() {
  return {
    4: 'Own the StorePort contract. Signatures use canonical or domain types only; no sea_orm, sqlx, DatabaseConnection or DatabaseTransaction.',
    5: 'Depend on no backend. One StorePort per store role; no port spans two stores.',
    6: 'Expose canonical operations; the port carries no connection, pool or transaction handle.',
    7: 'Map domain failures to the shared port error algebra; never leak an engine error.',
    8: 'Declare the authority map: one fact has one authority; no cross-store transaction.',
    9: 'Keep raw SQL, engine DDL and migration checks inside the adapter, never the port.',
    10: 'The caller injects nothing into the port; injection is an adapter constructor concern.',
    11: 'Reject an operation that would require a second store authority.',
    12: 'Test canonical signatures, domain errors and authority boundaries.',
    13: 'Reference the shared conformance suite; every required backend must pass it unchanged.',
  };
}

/** Sections 4 through 13 for a backend adapter. */
// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function buildBackendSections(suffix) {
  return {
    4: `Implement the ${suffix} backend for the StorePort; own no domain state.`,
    5: 'Depend only on the port; never name another backend.',
    6: 'Provide open(config) and from_connection(DatabaseConnection); both produce the same behavior.',
    7: 'Map every engine error to exactly one port error; commit failure is Unknown(CommitAmbiguous), never success.',
    8: 'Migration verifies schema version and checksum before the first operation; stale or missing schema refuses.',
    9: 'Authority map: one fact has one authority; no cross-store transaction.',
    10: 'A caller-supplied connection is used as-is; from_connection creates no second pool and the adapter never closes it. The caller owns pool, close and health.',
    11: 'Validate the engine variant at construction; mismatch fails closed. No global singleton or ambient connection; no DatabaseTransaction across crate boundaries.',
    12: 'Test injected in-memory SQLite, injected mock, mismatched engine refusal and not-closed-on-drop.',
    13: 'Pass the shared conformance suite unchanged; a deferred backend has no run until promoted to required.',
  };
}

/** Sections 4 through 13 for the shared conformance suite. */
// [::TICKET::] PX-465 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-465 --for-spec --no-implementation-order`.
function buildSuiteSections() {
  return {
    4: 'Own the shared StorePort conformance suite; it is the single oracle for memory, SQLite, PostgreSQL and MySQL.',
    5: 'Depend on every required backend; never on a deferred backend.',
    6: 'Run the same suite source unchanged for all required backends.',
    7: 'Report a backend that fails the suite as invalid; never register it.',
    8: 'Cover byte preservation, key ordering, put/get, range scan, compare-and-swap, atomic batch, commit/rollback, error mapping and migration checksum.',
    9: 'Authority and cross-store rules are asserted, not reimplemented.',
    10: 'Injection and non-close behavior are part of the suite.',
    11: 'Engine-specific tests may extend, never weaken, the shared suite.',
    12: 'Record the conformance oracle for each required backend.',
    13: 'Conformance is the registration gate; a deferred backend is skipped until required.',
  };
}

/**
 * The authoring packet for a persistence package.
 *
 * The packet names the semantic content the AI must author; it never invents
 * product operations. Every section is fixed so the generated seed is
 * deterministic and gate-readable.
 */
export function buildPersistenceAuthoringPacket({ entry, packageName } = {}) {
  const sections = entry === 'port'
    ? buildPortSections()
    : entry === 'suite'
      ? buildSuiteSections()
      : buildBackendSections(entry);
  return {
    entry,
    packageName,
    seedSections: [{ packageName, sections }],
    gaps: [],
  };
}
