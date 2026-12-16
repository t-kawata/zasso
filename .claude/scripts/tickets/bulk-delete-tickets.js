const fs = require('fs'), path = require('path');
const { validateTickets, parseTicketKey } = require('../lib/validate-tickets');
const { pruneEmptyPhases } = require('./lib/phase-consolidation.js');
const { prepareOrderedDocument } = require('./lib/order-write.js');
const { writeTemporaryThenRename } = require('./lib/atomic-write.js');
// [::TICKET::] PX-486, PX-503, PX-504, PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-486|PX-503|PX-504|PX-518)' --for-spec --no-implementation-order`.
function main() {
  const jp = process.argv[2];
  if (!jp) { console.log(JSON.stringify({ success: false, error: 'Usage: ...' })); process.exit(1); }
  const rp = path.resolve(jp);
  let data = JSON.parse(fs.readFileSync(rp, 'utf8'));
  let keys;
  try { keys = JSON.parse(fs.readFileSync('/dev/stdin', 'utf8')); } catch (e) { console.log(JSON.stringify({ success: false, error: 'stdin fail' })); process.exit(1); }
  if (!Array.isArray(keys)) { console.log(JSON.stringify({ success: false, error: 'Must be array' })); process.exit(1); }
  const deleted = [], nf = [];
  for (const raw of keys) {
    const k = parseTicketKey(raw);
    if (!k) { nf.push(raw); continue; }
    let found = false;
    for (const phase of (data.phases || [])) {
      const ticketIndex = (phase.tickets || []).findIndex(function(ticket) { return ticket.phaseId === k.phaseId && ticket.id === k.ticketId; });
      if (ticketIndex !== -1) { phase.tickets.splice(ticketIndex, 1); deleted.push(raw); found = true; break; }
    }
    if (!found) nf.push(raw);
  }
  data = pruneEmptyPhases(data, { excludedPhases: data.identity?.excludedPhases }).document;
  data = prepareOrderedDocument(data, { targetPath: rp }).document;
  const vr = validateTickets(data);
  if (!vr.valid) { console.log(JSON.stringify({ success: false, error: 'Validation failed', errors: vr.errors })); process.exit(1); }
  writeTemporaryThenRename(rp, JSON.stringify(data, null, 2) + '\n');
  console.log(JSON.stringify({ success: true, deleted: deleted.length, deletedIds: deleted, notFound: nf }));
}
if (require.main === module) main(); module.exports = { main };
