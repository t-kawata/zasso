const fs = require("fs"),
  path = require("path");
const { validateTickets, parseTicketKey } = require("../lib/validate-tickets");
const { pruneEmptyPhases } = require("./lib/phase-consolidation.js");
const { prepareOrderedDocument } = require("./lib/order-write.js");
const { writeTemporaryThenRename } = require('./lib/atomic-write.js');
// [::TICKET::] PX-486, PX-503, PX-504, PX-518 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-486|PX-503|PX-504|PX-518)' --for-spec --no-implementation-order`.
function main() {
  const jp = process.argv[2],
    key = process.argv[3];
  if (!jp || !key) {
    console.log(JSON.stringify({ success: false, error: "Usage: ..." }));
    process.exit(1);
  }
  const k = parseTicketKey(key);
  if (!k) {
    console.log(
      JSON.stringify({
        success: false,
        error: "Invalid key. Use P{phaseID}-{ticketID}",
      }),
    );
    process.exit(1);
  }
  const rp = path.resolve(jp);
  let data = JSON.parse(fs.readFileSync(rp, "utf8"));
  let found = false;
  for (const phase of data.phases || []) {
    const ticketIndex = (phase.tickets || []).findIndex(function (ticket) {
      return ticket.phaseId === k.phaseId && ticket.id === k.ticketId;
    });
    if (ticketIndex !== -1) {
      phase.tickets.splice(ticketIndex, 1);
      found = true;
      break;
    }
  }
  if (!found) {
    console.log(JSON.stringify({ success: false, error: "Not found: " + key }));
    process.exit(1);
  }
  data = pruneEmptyPhases(data, { excludedPhases: data.identity?.excludedPhases }).document;
  data = prepareOrderedDocument(data, { targetPath: rp }).document;
  const vr = validateTickets(data);
  if (!vr.valid) {
    console.log(
      JSON.stringify({
        success: false,
        error: "Validation failed",
        errors: vr.errors,
      }),
    );
    process.exit(1);
  }
  writeTemporaryThenRename(rp, JSON.stringify(data, null, 2) + "\n");
  console.log(JSON.stringify({ success: true, ticketKey: key, deleted: true }));
}
if (require.main === module) main();
module.exports = { main };
