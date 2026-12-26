// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
/**
 * ticket-set-digest — ESM boundary to the shared canonical ticket-set digest.
 *
 * The CommonJS owner under tickets/lib is callable by every ticket writer and the
 * crystal status writer; this facade gives conver and the display modules the
 * same implementation without a second digest formula.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const shared = require('../../tickets/lib/ticket-set-digest.cjs');

export const canonicalPhaseOrder = shared.canonicalPhaseOrder;
export const orderDocumentPhases = shared.orderDocumentPhases;
export const computeCanonicalTicketSetDigest = shared.computeCanonicalTicketSetDigest;
export const computeLegacyTicketSetDigest = shared.computeLegacyTicketSetDigest;
export const ticketSetDigestMatches = shared.ticketSetDigestMatches;
export const isPhaseOrderOnlyTicketsChange = shared.isPhaseOrderOnlyTicketsChange;
export default shared;
