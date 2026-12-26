const fs = require("fs"),
  path = require("path");
const { validateTickets, validateResidueResolutionForNewTicket } = require("../lib/validate-tickets");
const { toHomeRelativeDeep } = require("../lib/path-utils.js");
const { DEFAULT_EXCLUDED_PHASES } = require("./lib/ticket-identity-renumber.js");
const { pruneEmptyPhases } = require("./lib/phase-consolidation.js");
const { prepareOrderedDocument } = require("./lib/order-write.js");
const { writeTemporaryThenRename } = require('./lib/atomic-write.js');

/**
 * Resolve a phase from the argument (phaseArg).
 *
 * - "PX" → id=-1 (detached phase)
 * - "P{n}" → id=n
 * - otherwise → prefix match on name
 *
 * @param {Object[]} phases — phases array from Tickets.json
 * @param {string} phaseArg — phase specifier
 * @returns {Object|null} matching phase or null
 */
function resolvePhase(phases, phaseArg) {
  if (phaseArg === "PX")
    return phases.find(function (p) {
      return p.id === -1;
    });
  const matchResult = phaseArg.match(/^P(-?\d+)$/);
  if (matchResult)
    return phases.find(function (p) {
      return p.id === parseInt(matchResult[1], 10);
    });
  return phases.find(function (p) {
    return p.name.startsWith(phaseArg);
  });
}

/**
 * Add one ticket to an existing Tickets.json (non-destructive: rollback on validation failure).
 *
 * @param {string} ticketsJsonPath — path to Tickets.json
 * @param {string} phaseArg — phase specifier ("PX", "P{n}", phase name)
 * @param {Object} ticketData — ticket data to add (phaseName is stripped if present)
 * @returns {{ success: boolean, ticketKey?: string, phase?: string, path?: string, error?: string }}
 */
// [::TICKET::] PX-486, PX-503, PX-504, PX-518, PX-529, PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-486|PX-503|PX-504|PX-518|PX-529|PX-537)' --for-spec --no-implementation-order`.
function addTicket(ticketsJsonPath, phaseArg, ticketData) {
  // A committed ticket must name no machine, including a path embedded in prose.
  ticketData = toHomeRelativeDeep(ticketData);
  const resolvedPath = path.resolve(ticketsJsonPath);
  let data = JSON.parse(fs.readFileSync(resolvedPath, "utf8"));
  let phase = resolvePhase(data.phases, phaseArg);
  if (!phase) {
    const phaseName = ticketData.phaseName || phaseArg;
    if (!phaseName) {
      return {
        success: false,
        error: 'Phase "' + phaseArg + '" not found. Specify phaseName.',
      };
    }
    // PX の場合は id=-1（独立フェーズ）に固定。それ以外は既存フェーズ id の最大値 + 1 で自動採番
    // （PX の -1 は最大値に影響しないため、配列長ではなく max+1 を使う — data.phases.length は PX を数えてしまう）
    const maxPhaseId = data.phases.reduce((max, p) => Math.max(max, p.id), 0);
    const phaseId = phaseArg === "PX" ? -1 : maxPhaseId + 1;
    phase = { id: phaseId, name: phaseName, tickets: [] };
    if (phaseId === -1) {
      data.phases.unshift(phase);
    } else {
      data.phases.push(phase);
    }
  }
  // The target phase is the one this write fills, so it is exempt from the
  // prune; every other zero-ticket shell leaves before the ticket is added.
  data = pruneEmptyPhases(data, {
    excludedPhases: [...DEFAULT_EXCLUDED_PHASES, phase.id],
  }).document;
  let maxId = 0;
  for (const existingTicket of phase.tickets || []) {
    if (existingTicket.id > maxId) maxId = existingTicket.id;
  }
  const newId = maxId + 1;
  const { phaseName, ...cleanTicketData } = ticketData;
  const ticket = { id: newId, phaseId: phase.id, status: "todo", ...cleanTicketData };
  const residueErrors = validateResidueResolutionForNewTicket(ticket);
  if (residueErrors.length > 0) {
    return { success: false, error: "residueResolution validation failed", errors: residueErrors };
  }
  phase.tickets.push(ticket);
  const producedKey = (phase.id === -1 ? "PX" : "P" + phase.id) + "-" + newId;
  const prepared = prepareOrderedDocument(data, { targetPath: resolvedPath });
  data = prepared.document;
  const finalKey = prepared.keyMap.get(producedKey) ?? producedKey;
  const validationResult = validateTickets(data);
  if (!validationResult.valid) {
    phase.tickets.pop();
    return {
      success: false,
      error: "Validation failed",
      errors: validationResult.errors,
    };
  }
  writeTemporaryThenRename(resolvedPath, JSON.stringify(data, null, 2) + "\n");
  return {
    success: true,
    ticketKey: finalKey,
    phase: phase.name,
    path: resolvedPath,
  };
}

function main() {
  const ticketsJsonPath = process.argv[2],
    phaseArg = process.argv[3];
  if (!ticketsJsonPath || !phaseArg) {
    console.log(
      JSON.stringify({
        success: false,
        error:
          "Usage: node add-ticket.js <PATH to Tickets.json> <P{id}|phase-name>",
      }),
    );
    process.exit(1);
  }
  let ticketData;
  try {
    ticketData = JSON.parse(fs.readFileSync("/dev/stdin", "utf8"));
  } catch (e) {
    console.log(JSON.stringify({ success: false, error: "stdin parse fail" }));
    process.exit(1);
  }
  const result = addTicket(ticketsJsonPath, phaseArg, ticketData);
  if (!result.success) {
    console.log(JSON.stringify(result));
    process.exit(1);
  }
  console.log(JSON.stringify(result));
}
if (require.main === module) main();
module.exports = { main, addTicket };
