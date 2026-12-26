const fs = require('fs'), path = require('path');
const { resolveTicketsPath, reportResolvedPath } = require('../lib/package-artifacts');
const CB = {
  todo: '[ ]',
  made: '[_]',
  planned: '[|]',
  done: '[/]',
  reviewed: '[x]',
  remanded: '[!]'
};

// Sentinel phase id for the independent PX phase, which always renders first.
const PX_PHASE_ID = -1;

/**
 * Resolve the markdown checkbox for a ticket status.
 * Round-aware statuses (R1, R2, ...) render as '[R<N>]'; all other statuses use
 * the CB lookup with '[ ]' as the fallback for unknown values.
 *
 * @param {string} status — Ticket status
 * @returns {string} — Markdown checkbox string
 */
// [::TICKET::] PX-114 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-114 --for-spec --no-implementation-order`.
function resolveCheckbox(status) {
  return /^R[1-9]\d*$/.test(status) ? '[' + status + ']' : (CB[status] || CB.todo);
}

/**
 * Build the markdown lines for a Tickets.json structure.
 * Pure function — no side effects, returns the lines array.
 *
 * @param {object} data — Parsed Tickets.json with phases[{id, name, tickets}]
 * @returns {string[]} — Markdown lines
 */
// [::TICKET::] PX-114, PX-144, PX-145, PX-146 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-114|PX-144|PX-145|PX-146) --for-spec --no-implementation-order`.
function renderTicketLines(data) {
  const lines = [];
  for (const p of (data.phases || [])) {
    const phaseLabel = p.id === PX_PHASE_ID ? 'PX' : 'P' + p.id;
    const allReviewed = (p.tickets || []).length > 0 && (p.tickets || []).every(function(t) {
      // PX-144: forNextRound tickets are deferred to the next round and do not
      // count as pending work for the phase completion display.
      return t.forNextRound === true || t.status === 'reviewed' || /^R[1-9]\d*$/.test(t.status);
    });
    lines.push('- ' + (allReviewed ? CB.reviewed : CB.todo) + ' ' + phaseLabel + ': ' + (p.name || ''));
    for (const t of (p.tickets || [])) {
      // PX-144: forNextRound tickets render with a distinct marker ([→] = next round).
      const checkbox = t.forNextRound === true ? '[→]' : resolveCheckbox(t.status);
      lines.push('    - ' + checkbox + ' ' + phaseLabel + '-' + t.id + ': ' + (t.title || ''));
    }
  }
  return lines;
}

/**
 * Order phases so the PX phase (id === -1) is always first.
 * Pure function — returns the input array unchanged when no reorder is needed,
 * and a new array (PX first, others in original relative order) otherwise.
 * Returning the same reference lets callers detect "nothing changed" cheaply.
 *
 * @param {Array<object>|undefined} phases — Phases from Tickets.json
 * @returns {Array<object>|undefined} — Reordered array, or the same reference when unchanged
 */
function orderPhasesPxFirst(phases) {
  if (!phases) return phases;
  const pxIndex = phases.findIndex(function (p) { return p.id === PX_PHASE_ID; });
  if (pxIndex <= 0) return phases; // PX absent or already first
  const pxPhase = phases[pxIndex];
  return [pxPhase].concat(phases.slice(0, pxIndex), phases.slice(pxIndex + 1));
}

/**
 * Load Tickets.json, render the PX-first order in memory, and print the
 * phase/ticket markdown listing. A listing command never writes protected state:
 * the file bytes and mtime remain untouched.
 */
// [::TICKET::] PX-99, PX-100, PX-101, PX-114, PX-334, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-99|PX-100|PX-101|PX-114|PX-334|PX-537)' --for-spec --no-implementation-order`.
function main() {
  let ticketsPath = process.argv[2];
  if (!ticketsPath) {
    ticketsPath = resolveTicketsPath({ cwd: process.cwd() });
    reportResolvedPath('tickets', ticketsPath);
  }
  const resolvedPath = path.resolve(ticketsPath);
  const ticketsData = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
  const displayData = { ...ticketsData, phases: orderPhasesPxFirst(ticketsData.phases) };
  console.log(renderTicketLines(displayData).join('\n'));
}
if (require.main === module) main();
module.exports = { main, CB, resolveCheckbox, renderTicketLines, orderPhasesPxFirst };
