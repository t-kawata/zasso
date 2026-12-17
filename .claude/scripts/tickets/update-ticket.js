const fs = require("fs"),
  path = require("path");
const { validateTickets, parseTicketKey, validateResidueResolutionForUpdate } = require("../lib/validate-tickets");
const { prepareOrderedDocument } = require("./lib/order-write.js");
const { writeTemporaryThenRename } = require('./lib/atomic-write.js');

/** Fields a status-only update may carry without repairing ticket order. */
const STATUS_ONLY_FIELDS = new Set([
  "status",
  "startedAt",
  "completedAt",
  "made_at",
  "planned_at",
  "done_at",
  "reviewed_at",
]);
const { normalizePath } = require("../lib/malfeasance-utils");
const { pruneEmptyPhases } = require("./lib/phase-consolidation.js");
const { toHomeRelativeDeep } = require("../lib/path-utils.js");
const { recordRunHistory } = require("../lib/run-history-recorder.cjs");
// [::TICKET::] P22-10 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P22-10 --for-spec --no-implementation-order`.
// The reverse-only field vocabulary is declared once, in the reverse tree, so this
// writer cannot drift from the artefacts whose schema it guards.
const {
  FORWARD_ARTIFACT_KINDS,
  MODE,
  detectReverseContamination,
  reverseModeOf,
} = require("../workspacify-allocate/lib/forward-extensions.mjs");
// [::TICKET::] PX-85, PX-86, PX-87 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-85|PX-86|PX-87) --for-spec --no-implementation-order`.
// [::TICKET::] PX-91: Fields that must never use --append (idempotent overwrite only).
// Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-91 --for-spec --no-implementation-order`
const IDEMPOTENT_FIELDS = new Set(['targetStubs', 'targetCrimes']);

/**
 * The status a command writes as its last act → the command whose run it closes.
 * Every pipeline command ends by publishing this status, so the writer is the
 * one terminal script all four share.
 */
const COMPLETION_RUN = {
  made: { command: 'make-ticket', stage: 'make' },
  planned: { command: 'plan-ticket', stage: 'plan' },
  done: { command: 'start-ticket', stage: 'start' },
  reviewed: { command: 'review-ticket', stage: 'review' },
};

/**
 * The precise completion field each terminal pipeline status owns. A status
 * change stamps exactly one field; a repeated status is a no-op so a re-run
 * never moves the instant that a later animation reads.
 */
const STAGE_TIMESTAMP_FIELD = Object.freeze({
  made: 'made_at',
  planned: 'planned_at',
  done: 'done_at',
  reviewed: 'reviewed_at',
});

/**
 * The reverse-only ticket fields an update would put on a ticket that has not
 * declared a reverse origin, or null when the update is legitimate.
 *
 * A forward ticket gaining `driving_claim_ids` is the failure this guards: silence
 * would allow a forward output to drift into a reverse shape unnoticed.
 */
// [::TICKET::] P22-10 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=P22-10 --for-spec --no-implementation-order`.
// [::TICKET::] PX-206, PX-207 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-206|PX-207) --for-spec --no-implementation-order`.
function firstReverseFieldOnForwardTicket(ticket, updates) {
  const leaked = detectReverseContamination(updates, FORWARD_ARTIFACT_KINDS.TICKET);
  if (leaked.length === 0) {
    return null;
  }
  return reverseModeOf({ ...ticket, ...updates }) === MODE.REVERSE ? null : leaked;
}
// [::TICKET::] P22-10, PX-366, PX-401, PX-486, PX-503, PX-504, PX-518, PX-529 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(P22-10|PX-366|PX-401|PX-486|PX-503|PX-504|PX-518|PX-529)' --for-spec --no-implementation-order`.
function main() {
  const pendingWarnings = [];
  const args = process.argv.slice(2);
  const jp = args[0],
    key = args[1],
    appendFlag = args[2] === '--append';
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
  let updates;
  try {
    updates = JSON.parse(fs.readFileSync("/dev/stdin", "utf8"));
  } catch (e) {
    console.log(JSON.stringify({ success: false, error: "stdin fail" }));
    process.exit(1);
  }
  // A committed ticket must name no machine, including a path embedded in prose.
  // Convert every string before the field-specific normalisation below.
  updates = toHomeRelativeDeep(updates);
  // PX-92: Normalize file path fields in update data for cross-machine portability.
  // Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-92 --for-spec --no-implementation-order`
  if (updates.file && typeof updates.file === 'string') {
    updates.file = normalizePath(updates.file);
  }
  // Normalize file paths inside targetStubs/targetCrimes arrays
  for (const arrField of ['targetStubs', 'targetCrimes']) {
    const arr = updates[arrField];
    if (Array.isArray(arr)) {
      for (const entry of arr) {
        if (entry.file && typeof entry.file === 'string') {
          entry.file = normalizePath(entry.file);
        }
      }
    }
  }

  let found = null;
  for (const p of data.phases || []) {
    for (let i = 0; i < (p.tickets || []).length; i++) {
      if (
        p.tickets[i].phaseId === k.phaseId &&
        p.tickets[i].id === k.ticketId
      ) {
        const { id, phaseId, ...safe } = updates;
        const reverseLeak = firstReverseFieldOnForwardTicket(p.tickets[i], safe);
        if (reverseLeak !== null) {
          console.log(JSON.stringify({
            success: false,
            error: 'reverse-only ticket field(s) on a forward ticket: ' + reverseLeak.join(', '),
          }));
          process.exit(1);
        }
        const previousStatus = p.tickets[i].status;
        const previousTicket = JSON.parse(JSON.stringify(p.tickets[i]));
        if (appendFlag) {
          // PX-91: Reject --append for idempotent fields (targetStubs, targetCrimes).
          // These must always be replaced (not appended) to prevent unbounded accumulation.
          for (const f of Object.keys(safe)) {
            if (IDEMPOTENT_FIELDS.has(f)) {
              console.log(JSON.stringify({
                success: false,
                error: '--append is not allowed for field "' + f + '". Use direct assignment (omit --append) instead.'
              }));
              process.exit(1);
            }
          }
          // --append mode: merge string/array fields, replace others
          for (const f of Object.keys(safe)) {
            const existing = p.tickets[i][f];
            const incoming = safe[f];
            if (typeof existing === 'string' && typeof incoming === 'string') {
              p.tickets[i][f] = existing + '\n' + incoming;
            } else if (Array.isArray(existing) && Array.isArray(incoming)) {
              p.tickets[i][f] = existing.concat(incoming);
            } else {
              p.tickets[i][f] = incoming;
            }
          }
        } else {
          // Check for non-empty string field overwrite without --append (PX-85)
          for (const f of Object.keys(safe)) {
            const existing = p.tickets[i][f];
            if (typeof existing === 'string' && existing.length > 0 && typeof safe[f] === 'string') {
              // Buffered: a warning about content that was never written would mislead
              // the caller when the update is rejected by validation below.
              pendingWarnings.push('[WARNING] Field "' + f + '" already has content (' + existing.length + ' chars). Use --append to concatenate.');
            }
          }
          p.tickets[i] = { ...p.tickets[i], ...safe };
        }
        const nextStatus = p.tickets[i].status;
        const timestampField = STAGE_TIMESTAMP_FIELD[nextStatus];
        if (timestampField && nextStatus !== previousStatus && !p.tickets[i][timestampField]) {
          p.tickets[i][timestampField] = new Date().toISOString();
        }
        const residueErrors = validateResidueResolutionForUpdate(previousTicket, p.tickets[i], safe);
        if (residueErrors.length > 0) {
          console.log(JSON.stringify({ success: false, error: 'residueResolution validation failed', errors: residueErrors }));
          console.error('[ERROR] Update rejected: ' + residueErrors.join('; '));
          process.exit(1);
        }
        found = p.tickets[i];
        break;
      }
    }
    if (found) break;
  }
  if (!found) {
    console.log(JSON.stringify({ success: false, error: "Not found: " + key }));
    process.exit(1);
  }
  const updateFields = Object.keys(updates);
  const statusOnly = updateFields.length > 0
    && updateFields.every((field) => STATUS_ONLY_FIELDS.has(field));
  let prepared;
  try {
    prepared = prepareOrderedDocument(data, { targetPath: rp, statusOnly });
  } catch (error) {
    if (error.code === "ORDER_REPAIR_REQUIRED") {
      console.log(JSON.stringify({ success: false, error: error.message, code: error.code }));
      process.exit(1);
    }
    throw error;
  }
  data = prepared.document;
  const updatedKey = prepared.keyMap.get(key) ?? key;
  data = pruneEmptyPhases(data, { excludedPhases: data.identity?.excludedPhases }).document;
  const vr = validateTickets(data);
  if (!vr.valid) {
    // The machine-readable result stays on stdout; the human-readable reason also
    // goes to stderr so a caller that separates the streams still sees the cause.
    console.log(
      JSON.stringify({
        success: false,
        error: "Validation failed",
        errors: vr.errors,
      }),
    );
    console.error('[ERROR] Update rejected: validation failed (nothing was written)');
    for (const detail of vr.errors) {
      console.error('[ERROR]   ' + detail);
    }
    console.error('[Action] Fix the field type or shape named above: array fields require arrays, string fields require strings, then re-run the update.');
    process.exit(1);
  }
  for (const warning of pendingWarnings) {
    console.error(warning);
  }
  writeTemporaryThenRename(rp, JSON.stringify(data, null, 2) + "\n");
  const completedRun = COMPLETION_RUN[updates.status];
  if (require.main === module && completedRun) {
    recordRunHistory('finish', { ...completedRun, status: 'COMPLETE' });
  }
  console.log(
    JSON.stringify({ success: true, ticketKey: updatedKey, updated: found }),
  );
}
if (require.main === module) main();
// Exported so the regression gate can freeze this guard's decision table. A
// guard whose four outcomes are asserted only by its own unit test is asserted by
// whoever wrote it; a frozen table asserts it against a known-good record.
// [::TICKET::] PX-207 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-207 --for-spec --no-implementation-order`.
module.exports = { main, firstReverseFieldOnForwardTicket };
