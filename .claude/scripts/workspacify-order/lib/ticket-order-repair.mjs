// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
/**
 * ticket-order-repair — ESM boundary to the canonical ticket order owner.
 *
 * conver's mechanical work repair uses the same writer-side order repair and
 * serialization as every ticket writer; a second sorting implementation would
 * let the two paths disagree about canonical order.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const orderWrite = require('../../tickets/lib/order-write.js');
const canonicalOrderModule = require('../../tickets/lib/canonical-order.js');

export const prepareOrderedDocument = orderWrite.prepareOrderedDocument;
export const serializeTicketDocument = orderWrite.serializeTicketDocument;
export const canonicalOrder = canonicalOrderModule.canonicalOrder;
export const repairTicketOrderDetailed = canonicalOrderModule.repairTicketOrderDetailed;
// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
export default { ...orderWrite, ...canonicalOrderModule };
