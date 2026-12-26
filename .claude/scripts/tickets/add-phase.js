/**
 * add-phase.js — Add a phase to Tickets.json (id auto-assigned)
 *
 * Usage:
 *   echo '{"name":"Phase 0: ...","externalDependencies":"..."}' | \
 *     node add-phase.js <PATH to Tickets.json>
 *
 * The id is auto-assigned as max existing id + 1.
 */
const fs = require("fs"),
  path = require("path");
const { validateTickets } = require("../lib/validate-tickets");
const { prepareOrderedDocument } = require('./lib/order-write.js');
const { writeTemporaryThenRename } = require('./lib/atomic-write.js');

// [::TICKET::] PX-518, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-518|PX-537)' --for-spec --no-implementation-order`.
function main() {
  const jp = process.argv[2];
  if (!jp) {
    console.log(
      JSON.stringify({
        success: false,
        error: "Usage: node add-phase.js <PATH to Tickets.json>",
      }),
    );
    process.exit(1);
  }
  const rp = path.resolve(jp);
  const data = JSON.parse(fs.readFileSync(rp, "utf8"));
  let pd;
  try {
    pd = JSON.parse(fs.readFileSync("/dev/stdin", "utf8"));
  } catch (e) {
    console.log(JSON.stringify({ success: false, error: "stdin parse fail" }));
    process.exit(1);
  }
  if (!pd.name) {
    console.log(JSON.stringify({ success: false, error: "name required" }));
    process.exit(1);
  }
  let maxId = -1;
  for (const p of data.phases || []) {
    if (p.id > maxId) maxId = p.id;
  }
  // PX-92: Added phaseId (=id) and status to ensure schema completeness.
  // Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-92 --for-spec --no-implementation-order`
  const ph = {
    id: maxId + 1,
    phaseId: maxId + 1,
    status: 'draft',
    name: pd.name,
    externalDependencies: pd.externalDependencies || "",
    tickets: [],
  };
  data.phases.push(ph);
  const vr = validateTickets(data);
  if (!vr.valid) {
    data.phases.pop();
    console.log(
      JSON.stringify({
        success: false,
        error: "Validation failed",
        errors: vr.errors,
      }),
    );
    process.exit(1);
  }
  const prepared = prepareOrderedDocument(data, { targetPath: rp });
  writeTemporaryThenRename(rp, JSON.stringify(prepared.document, null, 2) + "\n");
  console.log(JSON.stringify({ success: true, phaseId: ph.id, name: ph.name }));
}
if (require.main === module) main();
module.exports = { main };
