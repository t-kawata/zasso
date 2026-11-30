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
